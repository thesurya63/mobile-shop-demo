import { applyD1Migrations, createScheduledController } from 'cloudflare:test'
import { env, exports } from 'cloudflare:workers'
import { beforeAll, describe, expect, it } from 'vitest'
import { catalog } from '../catalog/index.ts'
import { workOutEmi } from '../lib/emi.ts'
import { liveOffers, todayInIndia } from '../lib/offers.ts'
import { hashPin } from '../lib/pin.ts'
import { newCode, type MonthCount, type SavedQuote } from '../lib/quote.ts'
import { toRecords } from '../lib/records.ts'
import worker from '../worker/index.ts'
import { cleanUp, countQuotes, listQuotes, saveQuote } from '../worker/quotes.ts'
import { store } from '../worker/store.ts'

const SITE = 'https://shop.test'
const DAY = 86_400_000
const call = (path: string, init: RequestInit = {}) => (exports as unknown as { default: { fetch: typeof fetch } }).default.fetch(`${SITE}${path}`, init)
let cookie = ''
let address = 0
const post = (path: string, body: unknown, headers: Record<string, string> = {}) =>
  call(path, { method: 'POST', body: JSON.stringify(body), headers: { Origin: SITE, Cookie: cookie, ...headers } })
const get = async <T>(path: string) => (await (await call(`/api/staff/${path}`, { headers: { Cookie: cookie } })).json()) as T

const variant = catalog.variants.find((v) => v.productId === 'iphone-17')!
const price = variant.shopPrice ?? variant.brandPrice!.amount
const loan = liveOffers(catalog, variant.id, todayInIndia()).find((o) => o.kind === 'loan')!
const right = workOutEmi(price, loan)
const quote = (code = newCode()) => ({
  code,
  choice: { variant: variant.id, offer: loan.id as string | null, custom: null, estimateMonths: null, exchange: false, items: [] as { id: string; onLoan: boolean }[] },
  seen: { price, total: right.total, monthly: right.monthly },
})
/** Each one from another address, unless told. */
const send = (body: unknown, from = `10.0.0.${++address}`, headers = {}) => post('/api/quotes', body, { 'CF-Connecting-IP': from, Cookie: '', ...headers })
const saved = async (code: string) => (await get<SavedQuote[]>(`quotes?code=${code}`))[0]
const step = (code: string, name: string, on = true) => post('/api/staff/quotes/step', { code, step: name, on })
const rows = async () => (await env.DB.prepare('SELECT count(*) AS n FROM quotes').first<{ n: number }>())!.n
/** Saved now, with its time changed after: the offer was not there in January. */
const saveAt = async (at: number) => {
  const body = quote()
  expect(await saveQuote(env, new Request(SITE, { method: 'POST', body: JSON.stringify(body), headers: { 'CF-Connecting-IP': `10.1.0.${++address}` } }))).toBe(201)
  await env.DB.prepare('UPDATE quotes SET at = ? WHERE code = ?').bind(at, body.code).run()
  return body.code
}

beforeAll(async () => {
  await applyD1Migrations(env.DB, (env as unknown as { MIGRATIONS: Parameters<typeof applyD1Migrations>[1] }).MIGRATIONS)
  await store(env.DB, 0, toRecords(catalog).map((r) => ({ ...r, before: null })), { who: 'Setup', what: 'start' })
  await env.DB.prepare('INSERT INTO staff VALUES (?, ?, ?)').bind('asha rao', 'Asha Rao', await hashPin('480219', env.STAFF_KEY)).run()
  cookie = (await post('/api/staff/login', { name: 'Asha Rao', pin: '480219' })).headers.get('Set-Cookie')!.split(';')[0]!
})

describe('saving a quote', () => {
  it('keeps the code, product, options, way to pay, amounts and time, and nothing about the person', async () => {
    const q = quote()
    expect((await send(q, '203.0.113.77', { 'User-Agent': 'Secret Phone 9' })).status).toBe(201)
    const row = await env.DB.prepare('SELECT * FROM quotes WHERE code = ?').bind(q.code).first()
    expect(Object.keys(row!).sort()).toEqual(['at', 'called_at', 'called_by', 'code', 'id', 'note', 'outcome', 'outcome_at', 'outcome_by', 'quote', 'received_at', 'received_by'])
    expect(JSON.stringify(row)).not.toMatch(/203\.0|Secret/)
    const s = (await saved(q.code))!
    expect(s).toMatchObject({ code: q.code, received: null, called: null, outcome: null, note: '', quote: { product: { id: 'iphone-17' }, options: variant.options, price, way: 'loan', offer: { id: loan.id }, differs: false } })
    expect(s.quote.amounts).toMatchObject({ monthly: right.monthly, downPayment: right.downPayment, months: right.months, total: right.total })
    expect(Math.abs(Date.now() - s.at)).toBeLessThan(10_000)
  })
  it('works the amounts out again, and says when the customer saw others', async () => {
    const q = quote()
    await send({ ...q, seen: { price: 1, total: 1, monthly: 1 } })
    expect((await saved(q.code))!.quote).toMatchObject({ price, total: right.total, differs: true })
  })
  it('saves the same code once and never changes it', async () => {
    const q = quote()
    await send(q)
    const other = { ...q, choice: { ...q.choice, exchange: true } }
    expect((await send(other)).status).toBe(200)
    expect(await get<SavedQuote[]>(`quotes?code=${q.code}`)).toHaveLength(1)
    expect((await saved(q.code))!.quote.exchange).toBe(false)
  })
  it('refuses anything extra, broken or made up', async () => {
    const before = await rows()
    const q = quote()
    for (const wrong of [{ ...q, name: 'Ravi' }, { ...q, choice: { ...q.choice, phone: '98480' } }, { ...q, code: '123456' }, { ...q, code: "' OR 1=1" }, null, [], 'x'])
      expect((await send(wrong)).status).toBe(400)
    expect((await send({ ...q, choice: { ...q.choice, offer: 'nothing' } })).status).toBe(422)
    expect((await send({ ...q, pad: 'a'.repeat(7000) })).status).toBe(413)
    expect((await send(q, undefined, { Origin: 'https://other.test' })).status).toBe(403)
    expect((await call('/api/quotes')).status).toBe(404)
    expect(await rows()).toBe(before)
  })
  it('stops one address after 20 in a minute, and no other', async () => {
    const before = await rows()
    const all: number[] = []
    for (let i = 0; i < 25; i++) all.push((await send(quote(), '198.51.100.1')).status)
    expect(all.filter((s) => s === 201)).toHaveLength(20)
    expect(all.slice(20).every((s) => s === 429)).toBe(true)
    expect(await rows()).toBe(before + 20)
    expect((await send(quote(), '198.51.100.2')).status).toBe(201)
  })
})

describe('staff', () => {
  it('no one else can read or change a quote', async () => {
    for (const path of ['quotes', 'quotes/count']) expect((await call(`/api/staff/${path}`)).status).toBe(401)
    for (const path of ['quotes/step', 'quotes/note']) expect((await post(`/api/staff/${path}`, {}, { Cookie: '' })).status).toBe(401)
    expect((await post('/api/staff/quotes/step', {}, { Origin: 'https://other.test' })).status).toBe(403)
  })
  it('see the newest first, 30 at a time, and find one by the start of its code', async () => {
    while ((await rows()) < 35) await saveAt(Date.now())
    const first = await get<SavedQuote[]>('quotes')
    expect(first).toHaveLength(30)
    expect(first.map((q) => q.id)).toEqual(first.map((q) => q.id).toSorted((a, b) => b - a))
    const next = await get<SavedQuote[]>(`quotes?before=${first.at(-1)!.id}`)
    expect(next.every((q) => q.id < first.at(-1)!.id)).toBe(true)
    const { code } = first[3]!
    expect((await get<SavedQuote[]>(`quotes?code=${code.slice(0, 3)}%20${code.slice(3).toLowerCase()}`)).map((q) => q.code)).toEqual([code])
    expect((await get<SavedQuote[]>(`quotes?code=${code.slice(0, 4)}`)).map((q) => q.code)).toContain(code)
    expect(await get('quotes?code=%25')).toHaveLength(30)
    expect(await get('quotes?code=222222')).toEqual([])
  })
  it('press Message received first, then the rest, and can take each back', async () => {
    const code = await saveAt(Date.now())
    for (const early of ['called', 'bought', 'not_interested']) expect((await step(code, early)).status).toBe(409)
    expect(await (await step(code, 'received')).json()).toMatchObject({ received: { by: 'Asha Rao' }, called: null })
    expect((await get<SavedQuote[]>('quotes?open=1')).map((q) => q.code)).toContain(code)
    expect((await step(code, 'called')).status).toBe(200)
    expect((await step(code, 'received', false)).status).toBe(409)
    expect(await (await step(code, 'bought')).json()).toMatchObject({ called: { by: 'Asha Rao' }, outcome: { what: 'bought', by: 'Asha Rao' } })
    expect((await get<SavedQuote[]>('quotes?open=1')).map((q) => q.code)).not.toContain(code)
    expect(await (await step(code, 'not_interested')).json()).toMatchObject({ outcome: { what: 'not_interested' } })
    expect((await step(code, 'bought', false)).status).toBe(409)
    for (const back of ['not_interested', 'called', 'received']) expect((await step(code, back, false)).status).toBe(200)
    expect(await saved(code)).toMatchObject({ received: null, called: null, outcome: null })
    expect((await step(newCode(), 'received')).status).toBe(409)
    expect((await step(code, 'at')).status).toBe(400)
  })
  it('write a short note, but no long number', async () => {
    const code = await saveAt(Date.now())
    const note = (text: string) => post('/api/staff/quotes/note', { code, note: text })
    expect((await note('Early')).status).toBe(409)
    await step(code, 'received')
    expect(await (await note('  Wants blue ')).json()).toMatchObject({ note: 'Wants blue' })
    for (const bad of ['2345 6789 0123', 'a'.repeat(201)]) expect((await note(bad)).status).toBe(422)
    expect((await saved(code))!.note).toBe('Wants blue')
  })
})

describe('the monthly count and 90 days', () => {
  it('counts by month in India, keeps the totals, and deletes the quote with its note', async () => {
    await env.DB.batch([env.DB.prepare('DELETE FROM quotes'), env.DB.prepare('DELETE FROM quote_totals')])
    const now = Date.now()
    // One minute after midnight on 1 January 2026 in India is still December in UTC.
    const newYear = Date.parse('2026-01-01T00:01:00+05:30')
    const [a, b, never] = [await saveAt(newYear), await saveAt(newYear), await saveAt(newYear)]
    const [young, old] = [await saveAt(now - 89.9 * DAY), await saveAt(now - 90.1 * DAY)]
    await env.DB.prepare("UPDATE quotes SET received_at = 1, received_by = 'A', note = 'Private words' WHERE code IN (?, ?)").bind(a, b).run()
    await env.DB.prepare("UPDATE quotes SET called_at = 1, called_by = 'A', outcome = 'bought', outcome_at = 1, outcome_by = 'A' WHERE code = ?").bind(a).run()
    const january: MonthCount = { month: '2026-01', received: 2, called: 1, bought: 1, products: [{ name: 'iPhone 17', count: 2 }] }
    expect(await countQuotes(env)).toEqual([january])

    // Too old to be seen or changed, even before the daily run.
    expect((await listQuotes(env, new URLSearchParams())).map((q) => q.code)).toEqual([young])
    expect((await step(a, 'called', false)).status).toBe(409)

    await worker.scheduled(createScheduledController({ scheduledTime: now, cron: '30 20 * * *' }), env)
    const { results } = await env.DB.prepare('SELECT code FROM quotes').all<{ code: string }>()
    expect(results.map((r) => r.code)).toEqual([young])
    expect(await countQuotes(env)).toEqual([january])
    const totals = JSON.stringify((await env.DB.prepare('SELECT * FROM quote_totals').all()).results)
    for (const gone of [a, b, never, old, 'Private words']) expect(totals).not.toContain(gone)
  })
  it('running twice adds nothing, and a later run adds to the same month', async () => {
    const before = await countQuotes(env)
    expect(await cleanUp(env.DB)).toBe(0)
    expect(await countQuotes(env)).toEqual(before)
    const code = await saveAt(Date.parse('2026-01-20T12:00:00+05:30'))
    await env.DB.prepare("UPDATE quotes SET received_at = 1, received_by = 'A' WHERE code = ?").bind(code).run()
    expect(await cleanUp(env.DB)).toBe(1)
    expect((await countQuotes(env))[0]).toMatchObject({ month: '2026-01', received: 3, bought: 1, products: [{ count: 3 }] })
  })
})
