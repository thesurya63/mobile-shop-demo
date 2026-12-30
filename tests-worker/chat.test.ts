import { applyD1Migrations, createScheduledController } from 'cloudflare:test'
import { env, exports } from 'cloudflare:workers'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { catalog } from '../catalog/index.ts'
import type { ChatAnswer, SavedChat } from '../lib/assistant.ts'
import { todayInIndia } from '../lib/offers.ts'
import { hashPin } from '../lib/pin.ts'
import { toRecords } from '../lib/records.ts'
import { chat } from '../worker/chat.ts'
import worker from '../worker/index.ts'
import { store } from '../worker/store.ts'

const SITE = 'https://shop.test'
const DAY = 86_400_000
const ASK = "I don't have that. Please ask the shop."
const call = (path: string, init: RequestInit = {}) => (exports as unknown as { default: { fetch: typeof fetch } }).default.fetch(`${SITE}${path}`, init)
let cookie = ''
let address = 0

type Sent = { model: string; messages: { role: string; content: string | Record<string, unknown>[] }[]; tools: { name: string }[]; tool_choice: { type: string }; system: { text: string }[] }
type Step = { say: string } | { use: string; input: unknown } | { stop: string } | { status: number }
let sent: Sent[] = []
let headers: Headers[] = []
let steps: Step[] = []
const usage = { input_tokens: 1000, output_tokens: 100, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 }
/** In place of Claude: it gives the next step of the test. */
const claude = async (input: RequestInfo | URL, init?: RequestInit) => {
  const request = new Request(input, init)
  expect(new URL(request.url).host).toBe('claude.invalid')
  sent.push(await request.json())
  headers.push(request.headers)
  const step = steps.shift()
  if (!step) throw new Error('No step is left')
  if ('status' in step) return Response.json({ type: 'error', error: { type: 'api_error', message: 'no' } }, { status: step.status, headers: { 'x-should-retry': 'false' } })
  const content = 'say' in step ? [{ type: 'thinking', thinking: '', signature: 's' }, { type: 'text', text: step.say }] : 'use' in step ? [{ type: 'thinking', thinking: '', signature: 's' }, { type: 'tool_use', id: `t${sent.length}`, name: step.use, input: step.input }] : []
  return Response.json({ id: 'm', type: 'message', role: 'assistant', model: 'anthropic/claude-haiku-5.5', content, stop_reason: 'say' in step ? 'end_turn' : 'use' in step ? 'tool_use' : step.stop, stop_sequence: null, usage })
}
const findIphone: Step = { use: 'find_product', input: { words: 'iPhone 17', brand: 'any', type: 'any' } }
const workOut: Step = { use: 'work_out_emi', input: { variant_id: 'iphone-17-256-gb', offer_id: null, months: 12, down_payment: null, add_item_ids: [] } }

const post = (body: unknown, more: Record<string, string> = {}) => call('/api/chat', { method: 'POST', body: JSON.stringify(body), headers: { Origin: SITE, 'CF-Connecting-IP': `10.2.0.${++address}`, ...more } })
const ask = async (text: string, id: string | null = null, language = 'en') => {
  const answer = await post({ chat: id, text, language })
  expect(answer.status).toBe(200)
  return (await answer.json()) as ChatAnswer
}
const spent = async () => (await env.DB.prepare('SELECT spent FROM chat_spend WHERE day = ?').bind(todayInIndia()).first<{ spent: number }>())?.spent ?? 0
const staff = async <T>(path: string, body?: unknown) => {
  const answer = await call(`/api/staff/${path}`, { headers: { Cookie: cookie, Origin: SITE }, ...(body ? { method: 'POST', body: JSON.stringify(body) } : {}) })
  return { status: answer.status, body: (await answer.json()) as T }
}

beforeAll(async () => {
  await applyD1Migrations(env.DB, (env as unknown as { MIGRATIONS: Parameters<typeof applyD1Migrations>[1] }).MIGRATIONS)
  await store(env.DB, 0, toRecords(catalog).map((r) => ({ ...r, before: null })), { who: 'Setup', what: 'start' })
  await env.DB.prepare('INSERT INTO staff VALUES (?, ?, ?)').bind('asha rao', 'Asha Rao', await hashPin('480219', env.STAFF_KEY)).run()
  cookie = (await call('/api/staff/login', { method: 'POST', body: JSON.stringify({ name: 'Asha Rao', pin: '480219' }), headers: { Origin: SITE } })).headers.get('Set-Cookie')!.split(';')[0]!
})
beforeEach(async () => {
  sent = []
  headers = []
  steps = []
  await env.DB.batch(['chat_messages', 'chats', 'chat_spend'].map((t) => env.DB.prepare(`DELETE FROM ${t}`)))
  vi.stubGlobal('fetch', claude)
})
afterEach(() => vi.unstubAllGlobals())

describe('an answer', () => {
  it('comes from the tools, with a card that opens the statement', async () => {
    steps = [findIphone, workOut, { say: 'iPhone 17 is ₹8,325 for 12 months.' }]
    const a = await ask('iPhone 17 EMI for 12 months?')
    expect(a).toMatchObject({ kind: 'answer', answer: 'iPhone 17 is ₹8,325 for 12 months.', hidden: false, call: false, cards: [{ variant: 'iphone-17-256-gb', choice: { offer: 'bajaj-0-0-12' } }] })
    expect(sent[0]!.model).toBe('anthropic/claude-haiku-5.5')
    expect(sent[0]).toMatchObject({ provider: { only: ['anthropic'], allow_fallbacks: false, data_collection: 'deny' } })
    expect(sent[0]!.tools.map((t) => t.name)).toEqual(['find_product', 'live_offers', 'work_out_emi', 'what_fits', 'shop_details'])
    expect(JSON.stringify(sent[2]!.messages)).toContain('₹8,325')
    // The model's thinking goes back as it came while it is still looking things up.
    expect(JSON.stringify(sent[1]!.messages)).toContain('"thinking"')
  })
  it('sends the key only to Claude, never to the customer', async () => {
    steps = [{ say: 'Which phone?' }]
    const answer = await post({ chat: null, text: 'EMI?', language: 'en' })
    expect(headers[0]!.get('Authorization')).toBe('Bearer not-a-real-key')
    expect((await answer.text()) + JSON.stringify([...answer.headers])).not.toContain('not-a-real-key')
  })
  it('remembers the chat, with what was looked up and without old thinking', async () => {
    steps = [findIphone, { say: 'The Apple India price is ₹99,900.' }, { say: 'Yes, ₹99,900.' }]
    const first = await ask('iPhone 17 price?')
    const second = await ask('Are you sure?', first.chat)
    expect(second).toMatchObject({ chat: first.chat, kind: 'answer', answer: 'Yes, ₹99,900.' })
    expect(sent[2]!.messages.map((m) => m.role)).toEqual(['user', 'assistant', 'user', 'assistant', 'user'])
    expect(JSON.stringify(sent[2]!.messages)).not.toContain('thinking')
  })
  it('does not know the chat of someone else', async () => {
    steps = [{ say: 'Hello.' }]
    const made = crypto.randomUUID()
    expect((await ask('hello', made)).chat).not.toBe(made)
  })
})

describe('the check in code', () => {
  it('tries once more after a wrong amount, and shows the second answer', async () => {
    steps = [workOut, { say: 'It is ₹8,000 a month.' }, { say: 'It is ₹8,325 a month.' }]
    expect(await ask('EMI?')).toMatchObject({ kind: 'answer', answer: 'It is ₹8,325 a month.' })
    expect(JSON.stringify(sent[2]!.messages.at(-1))).toContain('8,000')
  })
  it.each([['a rupee amount', '₹8,000 a month.'], ['a percent', 'Interest is 14%.'], ['months', 'Pay over 36 months.'], ['a promise', 'Your loan will be approved.'], ['a private request', 'Please send your Aadhaar number.']])('shows "ask the shop" when %s is wrong twice', async (_, say) => {
    steps = [workOut, { say }, { say }]
    const a = await ask('EMI?')
    expect(a).toMatchObject({ kind: 'ask', answer: ASK, call: true })
    expect(sent).toHaveLength(3)
    expect(JSON.stringify((await staff<SavedChat[]>('chats')).body)).not.toContain(say)
  })
  it('gives the fixed answer in Telugu to Telugu', async () => {
    steps = [{ say: '₹5' }, { say: '₹5' }]
    expect((await ask('ధర ఎంత?')).answer).toBe('ఆ వివరం నా దగ్గర లేదు. దయచేసి షాపులో అడగండి.')
  })
  it('reminds Claude of Telugu letters, tries once more, and does not save the reminder', async () => {
    steps = [{ say: 'Ye phone?' }, { say: 'ఏ ఫోన్?' }, { say: 'Which?' }]
    expect((await ask('ధర ఎంత?')).answer).toBe('ఏ ఫోన్?')
    expect(JSON.stringify(sent[0]!.messages)).toContain('Answer in Telugu script')
    expect(JSON.stringify((await env.DB.prepare('SELECT * FROM chat_messages').all()).results)).not.toContain('Telugu script')
    await ask('price?')
    expect(JSON.stringify(sent[2]!.messages)).not.toContain('Telugu script')
  })
  it('tries once to shorten a long answer', async () => {
    const long = 'word '.repeat(45).trim()
    steps = [{ say: long }, { say: 'Short.' }, { say: long }, { say: long }]
    expect((await ask('hi')).answer).toBe('Short.')
    expect((await ask('hi')).answer).toBe(long)
  })
  it.each(['refusal', 'max_tokens'])('asks the shop when Claude stops with %s', async (stop) => {
    steps = [{ stop }]
    expect(await ask('hi')).toMatchObject({ kind: 'ask', call: true })
  })
  it('stops a model that only looks things up', async () => {
    steps = Array.from({ length: 20 }, () => findIphone)
    expect((await ask('hi')).kind).toBe('ask')
    expect(sent).toHaveLength(7)
    expect(sent.at(-1)!.tool_choice.type).toBe('none')
  })
})

describe('private numbers', () => {
  it('are hidden before Claude reads them and before anything is saved', async () => {
    steps = [{ say: 'Please do not send such numbers. Which phone?' }]
    const a = await ask('My Aadhaar 2345 6789 0123, phone 98765 43210, PAN ABCDE1234F, mail me@example.com. EMI?')
    expect(a.hidden).toBe(true)
    const rows = await env.DB.prepare('SELECT * FROM chat_messages').all()
    for (const text of [JSON.stringify(sent), JSON.stringify(rows.results), JSON.stringify(a)]) expect(text).not.toMatch(/2345|6789|98765|43210|ABCDE|me@example/)
  })
  it('keeps nothing about where the message came from', async () => {
    steps = [{ say: 'Hello.' }]
    await post({ chat: null, text: 'hi', language: 'en' }, { 'CF-Connecting-IP': '203.0.113.88', 'User-Agent': 'Secret Phone 9' })
    const rows = await env.DB.batch(['chats', 'chat_messages', 'chat_spend'].map((t) => env.DB.prepare(`SELECT * FROM ${t}`)))
    expect(JSON.stringify(rows.map((r) => r.results))).not.toMatch(/203\.0|Secret/)
  })
})

describe('limits', () => {
  it('takes 20 messages in a chat, then asks to call', async () => {
    steps = Array.from({ length: 25 }, () => ({ say: 'Hello.' }))
    let id: string | null = null
    for (let i = 0; i < 20; i++) {
      const a: ChatAnswer = await ask('hi', id)
      expect(a.kind).toBe('answer')
      id = a.chat
    }
    expect(await ask('hi', id)).toMatchObject({ kind: 'full', call: true })
    expect(sent).toHaveLength(20)
    expect((await ask('hi')).kind).toBe('answer')
  })
  it('counts what Claude used, and stops for the day at the limit without asking Claude', async () => {
    steps = [{ say: 'Hello.' }, { say: 'Hello.' }]
    await ask('hi')
    expect(await spent()).toBe(150)
    await env.DB.prepare('UPDATE chat_spend SET spent = 999900').run()
    expect(await ask('hi')).toMatchObject({ kind: 'closed', call: true, answer: 'The assistant cannot answer right now. Please call the shop.' })
    expect(sent).toHaveLength(1)
    await env.DB.prepare('UPDATE chat_spend SET day = ?').bind('2026-01-01').run()
    expect((await ask('hi')).kind).toBe('answer')
  })
  it('does not pass the limit when many ask at once', async () => {
    await env.DB.prepare('INSERT INTO chat_spend VALUES (?, ?)').bind(todayInIndia(), 990_000).run()
    steps = Array.from({ length: 12 }, () => ({ say: 'Hello.' }))
    const kinds = (await Promise.all(Array.from({ length: 12 }, () => ask('hi')))).map((a) => a.kind)
    expect(kinds).toContain('closed')
    expect(await spent()).toBeLessThanOrEqual(1_000_000)
  })
  it('gives the money back when Claude refuses the request', async () => {
    steps = [{ status: 400 }]
    expect(await ask('hi')).toMatchObject({ kind: 'closed', call: true })
    expect(await spent()).toBe(0)
  })
  it('asks to call when there is no key, or the limit is not a number', async () => {
    const request = () => new Request(SITE, { method: 'POST', body: JSON.stringify({ chat: null, text: 'hi', language: 'en' }), headers: { 'CF-Connecting-IP': `10.3.0.${++address}` } })
    for (const change of [{ OPENROUTER_API_KEY: '' }, { ASSISTANT_DAILY_USD: 'a lot' }, { ASSISTANT_DAILY_USD: '0' }]) expect(await chat({ ...env, ...change } as Env, request())).toMatchObject({ kind: 'closed' })
    expect(sent).toHaveLength(0)
  })
  it('refuses other sites, wrong messages and too many at once', async () => {
    const good = { chat: null, text: 'hi', language: 'en' }
    expect((await post(good, { Origin: 'https://other.test' })).status).toBe(403)
    for (const bad of [{ ...good, text: '' }, { ...good, text: 'a'.repeat(501) }, { ...good, language: 'fr' }, { ...good, chat: 'x' }, { ...good, more: 1 }, 'hi']) expect((await post(bad)).status).toBe(400)
    expect((await post({ ...good, text: 'a'.repeat(9000) })).status).toBe(413)
    steps = Array.from({ length: 30 }, () => ({ say: 'Hello.' }))
    const same = await Promise.all(Array.from({ length: 25 }, () => post(good, { 'CF-Connecting-IP': '10.9.9.9' })))
    expect(same.map((r) => r.status)).toContain(429)
  })
})

describe('staff', () => {
  it('read chats and mark an answer as wrong, only when logged in', async () => {
    steps = [findIphone, { say: 'iPhone 17 is ₹99,900 at Apple India.' }, { say: 'Hello.' }]
    const one = await ask('iPhone 17 price?')
    await ask('hi')
    const { body: list } = await staff<SavedChat[]>('chats')
    expect(list).toHaveLength(2)
    expect(list[1]).toMatchObject({ id: one.chat, messages: [{ question: 'iPhone 17 price?', kind: 'answer', products: ['iPhone 17'], wrong: null }] })
    const id = list[1]!.messages[0]!.id
    expect((await staff<SavedChat['messages'][number]>('chats/wrong', { id, on: true })).body.wrong).toMatchObject({ by: 'Asha Rao' })
    expect((await staff<SavedChat[]>('chats?wrong=1')).body.map((c) => c.id)).toEqual([one.chat])
    expect((await staff<SavedChat['messages'][number]>('chats/wrong', { id, on: false })).body.wrong).toBe(null)
    expect((await staff('chats/wrong', { id: 99999, on: true })).status).toBe(409)
    expect((await staff('chats/wrong', { id: 'x', on: true })).status).toBe(400)
    expect((await call('/api/staff/chats')).status).toBe(401)
    expect((await call('/api/staff/chats/wrong', { method: 'POST', body: JSON.stringify({ id, on: true }), headers: { Origin: SITE } })).status).toBe(401)
  })
  it('get 20 at a time', async () => {
    await env.DB.batch(Array.from({ length: 23 }, (_, i) => [env.DB.prepare('INSERT INTO chats VALUES (?, ?)').bind(`c${i}`, Date.now()), env.DB.prepare('INSERT INTO chat_messages (chat, at, question) VALUES (?, ?, ?)').bind(`c${i}`, Date.now(), 'q')]).flat())
    const first = (await staff<SavedChat[]>('chats')).body
    expect(first).toHaveLength(20)
    expect((await staff<SavedChat[]>(`chats?before=${first.at(-1)!.id}`)).body.map((c) => c.id)).toEqual(['c2', 'c1', 'c0'])
  })
  it('never see a chat older than 30 days, and the daily job deletes it', async () => {
    steps = [{ say: 'Hello.' }, { say: 'Hello.' }, { say: 'Hello.' }]
    const old = await ask('old')
    const young = await ask('young')
    await env.DB.prepare('UPDATE chats SET at = ? WHERE id = ?').bind(Date.now() - 30 * DAY - 1000, old.chat).run()
    await env.DB.prepare('UPDATE chats SET at = ? WHERE id = ?').bind(Date.now() - 30 * DAY + 60_000, young.chat).run()
    // An old chat cannot be carried on either.
    expect((await ask('more', old.chat)).chat).not.toBe(old.chat)
    await worker.scheduled!(createScheduledController(), env)
    const left = (await env.DB.prepare('SELECT question FROM chat_messages ORDER BY id').all<{ question: string }>()).results.map((r) => r.question)
    expect(left).toEqual(['young', 'more'])
  })
})
