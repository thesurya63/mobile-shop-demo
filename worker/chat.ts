import Anthropic from '@anthropic-ai/sdk'
import { z } from 'zod'
import { checkAnswer, costOf, fixedAnswer, KEEP_CHAT_DAYS, languageOf, MOST_LETTERS, MOST_MESSAGES, offersCall, onlyStyle, pickCards, systemPrompt, withReminder, type ChatAnswer, type Kind, type SavedChat } from '../lib/assistant.ts'
import { hideNumbers } from '../lib/hide.ts'
import { todayInIndia } from '../lib/offers.ts'
import { publicCatalog } from '../lib/public.ts'
import type { PublicCatalog } from '../lib/schema.ts'
import { isTool, runTool, tools, type Card, type ToolName } from '../lib/tools.ts'
import { load } from './store.ts'

const sentSchema = z.strictObject({
  chat: z.uuid().nullable(),
  text: z.string().trim().min(1).max(MOST_LETTERS),
  language: z.enum(['en', 'te']),
})

const MOST_CALLS = 7
const MOST_TOKENS = 2000
const oldest = (now: number) => now - KEEP_CHAT_DAYS * 86_400_000

/** Takes the most a request could cost out of the day's money first, so many chats at once cannot pass the limit. */
async function reserve(env: Env, day: string, most: number): Promise<boolean> {
  const limit = Math.floor(Number(env.ASSISTANT_DAILY_USD) * 1_000_000)
  if (!(limit > 0)) return false
  const [, taken] = await env.DB.batch([
    env.DB.prepare('INSERT INTO chat_spend (day, spent) VALUES (?, 0) ON CONFLICT (day) DO NOTHING').bind(day),
    env.DB.prepare('UPDATE chat_spend SET spent = spent + ?1 WHERE day = ?2 AND spent + ?1 <= ?3').bind(most, day, limit),
  ])
  return taken!.meta.changes === 1
}
const giveBack = (env: Env, day: string, amount: number) => env.DB.prepare('UPDATE chat_spend SET spent = spent - ? WHERE day = ?').bind(amount, day).run()

type Outcome = { kind: Exclude<Kind, 'full'>; answer: string; cards: Card[]; ran: ToolName[]; turn: Anthropic.MessageParam[] }

/** One question: the model looks things up with the tools, and its answer is checked before anyone sees it. */
async function think(env: Env, c: PublicCatalog, earlier: Anthropic.MessageParam[], question: string, customer: string[], today: string): Promise<Outcome> {
  const ran: { name: ToolName; cards: Card[] }[] = []
  const looked: Anthropic.MessageParam[] = []
  const end = (kind: Outcome['kind'], answer = ''): Outcome => ({ kind, answer, cards: kind === 'closed' ? [] : pickCards(c, answer, ran), ran: ran.map((r) => r.name), turn: looked })
  if (!env.OPENROUTER_API_KEY) return end('closed')

  const client = new Anthropic({ apiKey: env.OPENROUTER_API_KEY, authToken: null, baseURL: env.ASSISTANT_URL, maxRetries: 1, timeout: 20_000 })
  const messages: Anthropic.MessageParam[] = [...earlier, { role: 'user', content: withReminder(question) }]
  const results = earlier.flatMap((m) => (Array.isArray(m.content) ? m.content : [])).flatMap((b) => (b.type === 'tool_result' && typeof b.content === 'string' ? [b.content] : []))
  let tries = 0

  for (let call = 1; call <= MOST_CALLS; call++) {
    const request: Anthropic.MessageCreateParamsNonStreaming & { provider: object } = {
      // OpenRouter's own setting. Only Anthropic answers, so the model and price stay the same, and nobody may train on the chat.
      provider: { only: ['anthropic'], allow_fallbacks: false, data_collection: 'deny' },
      model: env.ASSISTANT_MODEL,
      max_tokens: MOST_TOKENS,
      output_config: { effort: 'medium' },
      // The tools and rules are the same for every chat, so Claude keeps them ready for a tenth of the price.
      system: [{ type: 'text', text: systemPrompt, cache_control: { type: 'ephemeral' } }],
      tools: tools as Anthropic.Tool[],
      tool_choice: { type: call >= MOST_CALLS - 1 ? 'none' : 'auto' },
      messages,
    }
    // Two bytes for a token is more than any language here needs.
    const most = costOf(env.ASSISTANT_MODEL, { input_tokens: 0, cache_creation_input_tokens: Math.ceil(new TextEncoder().encode(JSON.stringify(request)).length / 2) + 500, output_tokens: MOST_TOKENS })
    if (!(await reserve(env, today, most))) return end('closed')
    let response: Anthropic.Message
    try {
      response = await client.messages.create(request)
    } catch (error) {
      // An answer that never came may still be paid for. A refused request is not.
      if (error instanceof Anthropic.APIError && error.status) await giveBack(env, today, most)
      console.error('Assistant:', error instanceof Anthropic.APIError ? `${error.status ?? 'no answer'} ${error.type ?? ''}` : 'failed')
      return end('closed')
    }
    await giveBack(env, today, most - costOf(env.ASSISTANT_MODEL, response.usage))

    if (response.stop_reason === 'tool_use') {
      const uses = response.content.filter((b) => b.type === 'tool_use')
      const answers = uses.map((use): Anthropic.ToolResultBlockParam => {
        const { data, cards } = runTool(c, use.name, use.input, today)
        if (isTool(use.name)) ran.push({ name: use.name, cards })
        const content = JSON.stringify(data)
        results.push(content)
        return { type: 'tool_result', tool_use_id: use.id, content, ...('problem' in data ? { is_error: true } : {}) }
      })
      messages.push({ role: 'assistant', content: response.content }, { role: 'user', content: answers })
      // Kept for the next question without the model's own thinking.
      looked.push({ role: 'assistant', content: uses.map(({ id, name, input }) => ({ type: 'tool_use', id, name, input })) }, { role: 'user', content: answers })
      continue
    }
    if (response.stop_reason !== 'end_turn') return end('ask')

    const answer = response.content.flatMap((b) => (b.type === 'text' ? [b.text] : [])).join(' ').trim()
    const problems = checkAnswer(answer, { tools: results, customer })
    if (problems.length === 0 || (tries > 0 && onlyStyle(problems))) return end('answer', answer)
    if (tries++ > 0) return end('ask')
    if (response.content.length) messages.push({ role: 'assistant', content: response.content })
    messages.push({ role: 'user', content: `[Automatic check, not the customer] Your answer was not shown. ${problems.map((p) => p.help).join(' ')} Answer the customer's last question again, following your rules. Do not mention this check.` })
  }
  return end('ask')
}

/** The answer, or the status to give. */
export async function chat(env: Env, request: Request, now = Date.now()): Promise<ChatAnswer | number> {
  // The address is only a key for Cloudflare's own counter. It is not saved.
  const { success } = await env.CHAT_LIMIT.limit({ key: request.headers.get('CF-Connecting-IP') ?? 'unknown' })
  if (!success) return 429
  const body = await request.text()
  if (body.length > 8000) return 413
  let json: unknown
  try {
    json = JSON.parse(body)
  } catch {
    return 400
  }
  const sent = sentSchema.safeParse(json)
  if (!sent.success) return 400

  const { text: question, hidden } = hideNumbers(sent.data.text)
  const language = languageOf(question, sent.data.language)
  // An old or made-up chat starts again as a new one.
  const known = sent.data.chat && (await env.DB.prepare('SELECT id FROM chats WHERE id = ? AND at >= ?').bind(sent.data.chat, oldest(now)).first<{ id: string }>())
  const id = known ? known.id : crypto.randomUUID()
  if (!known) await env.DB.prepare('INSERT INTO chats (id, at) VALUES (?, ?)').bind(id, now).run()
  const fixed = (kind: Exclude<Kind, 'answer'>, cards: Card[] = []): ChatAnswer => ({ chat: id, question, hidden, answer: fixedAnswer(kind, language), kind, call: true, cards })

  // Counted and written in one step, so sending two at once does not pass the limit.
  const row = await env.DB.prepare('INSERT INTO chat_messages (chat, at, question) SELECT ?1, ?2, ?3 WHERE (SELECT count(*) FROM chat_messages WHERE chat = ?1) < ?4 RETURNING id').bind(id, now, question, MOST_MESSAGES).first<{ id: number }>()
  if (!row) return fixed('full')

  const { results: before } = await env.DB.prepare('SELECT question, answer, turn FROM chat_messages WHERE chat = ? AND id < ? AND answer IS NOT NULL AND kind <> \'closed\' ORDER BY id').bind(id, row.id).all<{ question: string; answer: string; turn: string }>()
  const earlier = before.flatMap((m): Anthropic.MessageParam[] => [{ role: 'user', content: m.question }, ...(JSON.parse(m.turn) as Anthropic.MessageParam[]), { role: 'assistant', content: m.answer }])
  const today = todayInIndia(new Date(now))
  const c = publicCatalog((await load(env.DB)).catalog, today, true)
  const o = await think(env, c, earlier, question, [...before.map((m) => m.question), question], today)

  const answer: ChatAnswer = o.kind === 'answer' ? { chat: id, question, hidden, answer: o.answer, kind: 'answer', call: offersCall(o.answer, o.ran), cards: o.cards } : fixed(o.kind, o.cards)
  const names = [...new Set(answer.cards.map((card) => c.products.find((p) => p.id === c.variants.find((v) => v.id === card.variant)?.productId)?.name))]
  await env.DB.prepare('UPDATE chat_messages SET answer = ?, kind = ?, products = ?, turn = ? WHERE id = ?').bind(answer.answer, answer.kind, JSON.stringify(names), JSON.stringify(o.turn), row.id).run()
  return answer
}

/** Deletes chats older than 30 days. Runs each day, and when staff open the page. */
export async function cleanUpChats(db: D1Database, now = Date.now()): Promise<number> {
  const [, gone] = await db.batch([
    db.prepare('DELETE FROM chat_messages WHERE chat IN (SELECT id FROM chats WHERE at < ?)').bind(oldest(now)),
    db.prepare('DELETE FROM chats WHERE at < ?').bind(oldest(now)),
    db.prepare('DELETE FROM chat_spend WHERE day < ?').bind(todayInIndia(new Date(oldest(now)))),
  ])
  return gone!.meta.changes
}

const PAGE = 20
type Row = { id: number; chat: string; at: number; question: string; answer: string | null; kind: Kind | null; products: string; wrong_at: number | null; wrong_by: string }
const toMessage = (r: Row): SavedChat['messages'][number] => ({ id: r.id, at: r.at, question: r.question, answer: r.answer, kind: r.kind, products: JSON.parse(r.products) as string[], wrong: r.wrong_at ? { at: r.wrong_at, by: r.wrong_by } : null })

/** 20 at a time, newest first. */
export async function listChats(env: Env, params: URLSearchParams, now = Date.now()): Promise<SavedChat[]> {
  const { results: chats } = await env.DB.prepare(
    `SELECT id, at FROM chats WHERE at >= ?1 AND rowid < coalesce((SELECT rowid FROM chats WHERE id = ?2), 9e18)
     AND EXISTS (SELECT 1 FROM chat_messages m WHERE m.chat = chats.id AND (?3 = 0 OR m.wrong_at IS NOT NULL)) ORDER BY rowid DESC LIMIT ${PAGE}`,
  ).bind(oldest(now), params.get('before') ?? '', params.has('wrong') ? 1 : 0).all<{ id: string; at: number }>()
  if (chats.length === 0) return []
  const { results } = await env.DB.prepare('SELECT id, chat, at, question, answer, kind, products, wrong_at, wrong_by FROM chat_messages WHERE chat IN (SELECT value FROM json_each(?)) ORDER BY id').bind(JSON.stringify(chats.map((c) => c.id))).all<Row>()
  return chats.map((c) => ({ ...c, messages: results.filter((r) => r.chat === c.id).map(toMessage) }))
}

const wrongSchema = z.strictObject({ id: z.int().positive(), on: z.boolean() })
export async function markWrong(env: Env, who: string, body: unknown, now = Date.now()): Promise<SavedChat['messages'][number] | number> {
  const asked = wrongSchema.safeParse(body)
  if (!asked.success) return 400
  const { id, on } = asked.data
  const row = await env.DB.prepare('UPDATE chat_messages SET wrong_at = ?1, wrong_by = ?2 WHERE id = ?3 AND answer IS NOT NULL AND chat IN (SELECT id FROM chats WHERE at >= ?4) RETURNING *').bind(on ? now : null, on ? who : null, id, oldest(now)).first<Row>()
  return row ? toMessage(row) : 409
}
