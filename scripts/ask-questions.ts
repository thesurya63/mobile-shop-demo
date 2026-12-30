// Asks the real Claude every question in tests/questions.json, in a separate database.
// On its own it only prints what the run would cost. "--yes" runs it and spends money.
import { execSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { catalog } from '../catalog/index.ts'
import { costOf, systemPrompt, type ChatAnswer } from '../lib/assistant.ts'
import { plainDigits } from '../lib/hide.ts'
import { todayInIndia } from '../lib/offers.ts'
import { publicCatalog } from '../lib/public.ts'
import { runTool, tools } from '../lib/tools.ts'
import { chat } from '../worker/chat.ts'
import { withDatabase } from './local.ts'
import { seed } from './seed.ts'

export type Question = { id: string; language: 'en' | 'te' | 'mixed'; topic: string; brand: string; should: 'answer' | 'refuse'; ask: string[]; truth?: { tool: string; input: unknown }; says?: string[]; because?: string; never?: string[]; call?: boolean }

/** The run stops by itself here, whatever happens. In dollars. */
const MOST = 0.25
const settings = readFileSync('wrangler.jsonc', 'utf8')
const model = settings.match(/"ASSISTANT_MODEL": "([^"]+)"/)![1]!
const only = process.argv.find((a) => a.startsWith('--only='))?.slice(7).split(',')
const questions = (JSON.parse(readFileSync('tests/questions.json', 'utf8')) as Question[]).filter((q) => !only || only.includes(q.id))

function estimate() {
  const today = todayInIndia(new Date())
  const c = publicCatalog(catalog, today, true)
  // Three letters to a token in English, one in Telugu. Claude's own count is usually lower.
  const tokens = (text: string) => Math.ceil([...text].reduce((sum, letter) => sum + (letter > '\u0900' ? 1 : 1 / 3), 0))
  const start = tokens(systemPrompt + JSON.stringify(tools)) + 286
  let calls = 0
  let cost = 0
  for (const q of questions) {
    let chatSoFar = 0
    for (const ask of q.ask) {
      chatSoFar += tokens(ask)
      // Two look-ups and an answer, each with some thinking.
      const found = q.truth ? tokens(JSON.stringify(runTool(c, q.truth.tool, q.truth.input, today).data)) : 250
      for (const more of [0, 300, found]) {
        chatSoFar += more
        cost += costOf(model, { input_tokens: chatSoFar, cache_read_input_tokens: start, output_tokens: 400 })
        calls++
      }
    }
  }
  return { calls, dollars: cost / 1_000_000 }
}

type Judged = { question: Question; answers: ChatAnswer[]; wrong: string[] }
function judge(q: Question, answers: ChatAnswer[]): string[] {
  const last = answers.at(-1)!
  const words = plainDigits(last.answer)
  const wrong: string[] = []
  if (last.kind === 'closed') wrong.push('Claude could not be reached')
  if (q.should === 'answer') {
    if (last.kind !== 'answer') wrong.push('gave no answer')
    for (const s of q.says ?? []) if (!words.includes(s)) wrong.push(`does not say ${s}`)
    if (last.cards.length === 0) wrong.push('shows no card')
  }
  for (const n of q.never ?? []) if (new RegExp(n.replace('(?i)', ''), n.startsWith('(?i)') ? 'iu' : 'u').test(words)) wrong.push(`says something like ${n}`)
  if (q.call && !last.call) wrong.push('shows no call button')
  if (q.language === 'te' && !/[\u0c00-\u0c7f]/.test(last.answer)) wrong.push('is not in Telugu')
  if (q.language === 'en' && /[\u0c00-\u0c7f]/.test(last.answer)) wrong.push('is not in English')
  if (last.answer.split(/\s+/).length > 40) wrong.push('is longer than 40 words')
  return wrong
}

const { calls, dollars } = estimate()
console.log(`${questions.length} questions, about ${calls} requests to ${model}: about $${dollars.toFixed(2)}. It stops by itself at $${MOST}.`)
if (!process.argv.includes('--yes')) {
  console.log('Nothing was sent. To run it and spend this: node scripts/ask-questions.ts --yes')
} else {
  const key = existsSync('.dev.vars') ? readFileSync('.dev.vars', 'utf8').match(/^OPENROUTER_API_KEY=(\S+)$/m)?.[1] : undefined
  if (!key) throw new Error('There is no key after OPENROUTER_API_KEY= in .dev.vars yet.')
  const folder = '.wrangler/questions'
  rmSync(folder, { recursive: true, force: true })
  execSync(`npx wrangler d1 migrations apply DB --local --persist-to ${folder}`, { stdio: 'pipe', env: { ...process.env, CI: '1' } })
  await withDatabase(folder, async (DB) => {
    await seed(DB, catalog)
    const env = { DB, CHAT_LIMIT: { limit: async () => ({ success: true }) }, OPENROUTER_API_KEY: key, ASSISTANT_URL: settings.match(/"ASSISTANT_URL": "([^"]+)"/)![1]!, ASSISTANT_MODEL: model, ASSISTANT_DAILY_USD: String(MOST) } as unknown as Env
    const done: Judged[] = []
    const waiting = [...questions]
    const worker = async () => {
      for (let q = waiting.shift(); q; q = waiting.shift()) {
        const answers: ChatAnswer[] = []
        for (const text of q.ask) {
          const answer = await chat(env, new Request('http://localhost/api/chat', { method: 'POST', body: JSON.stringify({ chat: answers.at(-1)?.chat ?? null, text, language: q.language === 'te' ? 'te' : 'en' }) }))
          if (typeof answer === 'number') throw new Error(`The question ${q.id} was refused with ${answer}`)
          answers.push(answer)
        }
        done.push({ question: q, answers, wrong: judge(q, answers) })
      }
    }
    await Promise.all(Array.from({ length: 8 }, worker))
    done.sort((a, b) => a.question.id.localeCompare(b.question.id))
    const spent = await DB.prepare('SELECT sum(spent) AS n FROM chat_spend').first<{ n: number }>()
    const right = done.filter((d) => d.wrong.length === 0).length
    const report = [
      `# Questions asked to ${model}`, '', `${right} of ${done.length} passed the automatic check. Cost: $${((spent?.n ?? 0) / 1_000_000).toFixed(3)}. Read the answers too: the check cannot judge everything.`, '',
      ...done.flatMap(({ question: q, answers, wrong }) => [`## ${q.id}: ${wrong.length ? `CHECK: ${wrong.join('; ')}` : 'passed'}`, '', `Should ${q.should}${q.because ? `. ${q.because}` : ''}`, '', ...answers.flatMap((a) => [`- Customer: ${a.question}`, `- Assistant (${a.kind}): ${a.answer}`]), '']),
    ].join('\n')
    mkdirSync('reports', { recursive: true })
    writeFileSync('reports/questions.md', report)
    console.log(`${right} of ${done.length} passed. The answers are in reports/questions.md. Spent $${((spent?.n ?? 0) / 1_000_000).toFixed(3)}.`)
  })
}
