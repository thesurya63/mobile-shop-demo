import { z } from 'zod'
import { todayInIndia } from '../lib/offers.ts'
import { publicCatalog } from '../lib/public.ts'
import { goodCode, KEEP_DAYS, noteProblem, readCode, steps, workOutQuote, type MonthCount, type Quote, type SavedQuote } from '../lib/quote.ts'
import { load } from './store.ts'

// Anything not listed here is refused, so nothing about the customer can come along.
const id = z.string().min(1).max(120)
const months = z.int().min(1).max(120)
const sentSchema = z.strictObject({
  code: z.string().refine(goodCode),
  choice: z.strictObject({
    variant: id,
    offer: id.nullable(),
    custom: z.strictObject({ down: z.int().min(0), months, rate: z.number().min(0).max(100).optional() }).nullable(),
    estimateMonths: months.nullable(),
    exchange: z.boolean(),
    items: z.array(z.strictObject({ id, onLoan: z.boolean() })).max(20),
  }),
  /** What the customer's page showed. Only compared with the server's own amounts, never saved. */
  seen: z.strictObject({ price: z.number(), total: z.number(), monthly: z.number().nullable() }),
})

/** Gives the status to answer with. */
export async function saveQuote(env: Env, request: Request, now = Date.now()): Promise<number> {
  // The address is only a key for Cloudflare's own counter. It is not saved.
  const { success } = await env.QUOTE_LIMIT.limit({ key: request.headers.get('CF-Connecting-IP') ?? 'unknown' })
  if (!success) return 429
  const text = await request.text()
  if (text.length > 6000) return 413
  let body: unknown
  try {
    body = JSON.parse(text)
  } catch {
    return 400
  }
  const sent = sentSchema.safeParse(body)
  if (!sent.success) return 400

  const today = todayInIndia(new Date(now))
  const { code, choice, seen } = sent.data
  const quote = workOutQuote(publicCatalog((await load(env.DB)).catalog, today, true), choice, today)
  if (!quote) return 422
  const differs = quote.price !== seen.price || quote.total !== seen.total || (quote.amounts?.monthly ?? null) !== seen.monthly
  const { meta } = await env.DB.prepare('INSERT INTO quotes (code, at, quote) VALUES (?, ?, ?) ON CONFLICT (code) DO NOTHING').bind(code, now, JSON.stringify({ ...quote, differs })).run()
  return meta.changes ? 201 : 200
}

type Row = { id: number; code: string; at: number; quote: string; received_at: number | null; received_by: string; called_at: number | null; called_by: string; outcome: 'bought' | 'not_interested' | null; outcome_at: number; outcome_by: string; note: string }
const toSaved = (r: Row): SavedQuote => ({
  id: r.id,
  code: r.code,
  at: r.at,
  quote: JSON.parse(r.quote) as Quote & { differs: boolean },
  received: r.received_at ? { at: r.received_at, by: r.received_by } : null,
  called: r.called_at ? { at: r.called_at, by: r.called_by } : null,
  outcome: r.outcome && { what: r.outcome, at: r.outcome_at, by: r.outcome_by },
  note: r.note,
})
const oldest = (now: number) => now - KEEP_DAYS * 86_400_000

/** 30 at a time, newest first. */
export async function listQuotes(env: Env, params: URLSearchParams, now = Date.now()): Promise<SavedQuote[]> {
  const { results } = await env.DB.prepare(
    `SELECT * FROM quotes WHERE at >= ?1 AND id < ?2 AND substr(code, 1, length(?3)) = ?3
     AND (?4 = 0 OR (received_at IS NOT NULL AND outcome IS NULL)) ORDER BY id DESC LIMIT 30`,
  ).bind(oldest(now), Number(params.get('before')) || Number.MAX_SAFE_INTEGER, readCode(params.get('code') ?? ''), params.has('open') ? 1 : 0).all<Row>()
  return results.map(toSaved)
}

// Each quote counts in the month the button was pressed, in India's time. A quote nobody received counts nowhere.
const counted = `
  SELECT strftime('%Y-%m', at / 1000 + 19800, 'unixepoch') AS month, w.what AS what,
    CASE w.what WHEN 'product' THEN quote ->> '$.product.id' ELSE '' END AS id,
    max(CASE w.what WHEN 'product' THEN quote ->> '$.product.name' ELSE '' END) AS name, count(*) AS count
  FROM quotes JOIN (SELECT 'received' AS what UNION ALL SELECT 'called' UNION ALL SELECT 'bought' UNION ALL SELECT 'product') w
  WHERE received_at IS NOT NULL AND (w.what IN ('received', 'product') OR (w.what = 'called' AND called_at IS NOT NULL) OR (w.what = 'bought' AND outcome = 'bought'))`
const groups = 'GROUP BY 1, 2, 3'

/** Deletes quotes older than 90 days and keeps only their numbers. Runs each day, and when staff open the page. */
export async function cleanUp(db: D1Database, now = Date.now()): Promise<number> {
  const [, gone] = await db.batch([
    db.prepare(`INSERT INTO quote_totals (month, what, id, name, count) ${counted} AND at < ? ${groups} ON CONFLICT (month, what, id) DO UPDATE SET count = count + excluded.count, name = excluded.name`).bind(oldest(now)),
    db.prepare('DELETE FROM quotes WHERE at < ?').bind(oldest(now)),
  ])
  return gone!.meta.changes
}

export async function countQuotes(env: Env): Promise<MonthCount[]> {
  const { results } = await env.DB.prepare(
    `SELECT month, what, id, max(name) AS name, sum(count) AS count FROM (SELECT * FROM quote_totals UNION ALL SELECT * FROM (${counted} ${groups})) ${groups} ORDER BY month DESC, count DESC, name`,
  ).all<{ month: string; what: 'received' | 'called' | 'bought' | 'product'; name: string; count: number }>()
  const all = new Map<string, MonthCount>()
  for (const { month, what, name, count } of results) {
    const row = all.get(month) ?? { month, received: 0, called: 0, bought: 0, products: [] }
    if (what === 'product') row.products.push({ name, count })
    else row[what] = count
    all.set(month, row)
  }
  return [...all.values()]
}

const stepSchema = z.object({ code: z.string().refine(goodCode), step: z.enum(steps), on: z.boolean() })
const noteSchema = z.object({ code: z.string().refine(goodCode), note: z.string() })

// Nothing comes before "Message received", and it cannot be taken back while a later step is on.
const updates = {
  received: ['received_at = coalesce(received_at, ?1), received_by = coalesce(received_by, ?2)', 'received_at = NULL, received_by = NULL', 'called_at IS NULL AND outcome IS NULL'],
  called: ['called_at = coalesce(called_at, ?1), called_by = coalesce(called_by, ?2)', 'called_at = NULL, called_by = NULL', 'received_at IS NOT NULL'],
  bought: ["outcome = 'bought', outcome_at = ?1, outcome_by = ?2", 'outcome = NULL, outcome_at = NULL, outcome_by = NULL', "outcome = 'bought'"],
  not_interested: ["outcome = 'not_interested', outcome_at = ?1, outcome_by = ?2", 'outcome = NULL, outcome_at = NULL, outcome_by = NULL', "outcome = 'not_interested'"],
} as const

/** The changed quote, or the status to answer with. */
export async function setStep(env: Env, who: string, body: unknown, now = Date.now()): Promise<SavedQuote | number> {
  const asked = stepSchema.safeParse(body)
  if (!asked.success) return 400
  const { code, step, on } = asked.data
  const [set, clear, mayClear] = updates[step]
  const may = on ? (step === 'received' ? '1' : 'received_at IS NOT NULL') : mayClear
  const row = await env.DB.prepare(`UPDATE quotes SET ${on ? set : clear} WHERE code = ?3 AND at >= ?4 AND ${may} AND ?1 > 0 AND ?2 <> '' RETURNING *`).bind(now, who, code, oldest(now)).first<Row>()
  return row ? toSaved(row) : 409
}

export async function setNote(env: Env, body: unknown, now = Date.now()): Promise<SavedQuote | number> {
  const asked = noteSchema.safeParse(body)
  if (!asked.success) return 400
  const note = asked.data.note.trim()
  if (noteProblem(note)) return 422
  const row = await env.DB.prepare('UPDATE quotes SET note = ? WHERE code = ? AND at >= ? AND received_at IS NOT NULL RETURNING *').bind(note, asked.data.code, oldest(now)).first<Row>()
  return row ? toSaved(row) : 409
}
