import { todayInIndia } from '../lib/offers.ts'
import { publicCatalog } from '../lib/public.ts'
import { kinds, type Change, type Changed } from '../lib/records.ts'
import { MOST_PICTURE } from '../lib/slides.ts'
import { checkChanges } from '../lib/staff-rules.ts'
import { chat, cleanUpChats, listChats, markWrong } from './chat.ts'
import { logIn, logOut, whoIs } from './login.ts'
import { cleanUp, countQuotes, listQuotes, saveQuote, setNote, setStep } from './quotes.ts'
import { load, store, version } from './store.ts'

const reply = (data: unknown, status = 200, headers: Record<string, string> = {}) =>
  Response.json(data, { status, headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...headers } })
const MOST_BODY = 1_900_000

/** What customers get. The answer is "nothing new" until the data or the day changes. */
async function customers(env: Env, request: Request) {
  const today = todayInIndia()
  const tag = (v: number) => `"${v}-${today}"`
  const cache = { 'Cache-Control': 'no-cache' }
  if (request.headers.get('If-None-Match') === tag(await version(env.DB))) return new Response(null, { status: 304, headers: { ...cache, ETag: request.headers.get('If-None-Match')! } })
  const data = await load(env.DB)
  // The shop's database holds no samples. Only the tests' own database does.
  return reply(publicCatalog(data.catalog, today, true), 200, { ...cache, ETag: tag(data.version) })
}

const pictures = { webp: 'image/webp', jpg: 'image/jpeg', png: 'image/png' } as const
function pictureKind(b: Uint8Array): keyof typeof pictures | null {
  const text = (from: number, to: number) => String.fromCharCode(...b.slice(from, to))
  if (text(0, 4) === 'RIFF' && text(8, 12) === 'WEBP') return 'webp'
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'jpg'
  return text(1, 4) === 'PNG' && b[0] === 0x89 ? 'png' : null
}

async function save(env: Env, who: string, body: Record<string, unknown>) {
  const { version: from, changes, upload } = body
  const good = Array.isArray(changes) && changes.length > 0 && changes.every((c) => c && kinds.includes(c.kind) && typeof c.id === 'string' && (c.after === null || typeof c.after === 'object') && !(c.kind === 'shop' && c.id !== 'shop'))
  if (typeof from !== 'number' || !good) return reply({ error: 'bad' }, 400)
  const now = await load(env.DB)
  if (now.version !== from) return reply({ error: 'changed' }, 409)
  const checked = checkChanges(now.catalog, changes as Change[])
  if (!checked.ok) return reply({ error: 'refused', problems: checked.problems, details: checked.details }, 422)
  if (checked.changed.length === 0) return reply({ version: from, changed: [] })
  // History keeps the old and the new rows in one place, which D1 limits to 2 MB.
  if (new TextEncoder().encode(JSON.stringify(checked.changed)).length > MOST_BODY) return reply({ error: 'tooBig' }, 413)
  if (!(await store(env.DB, from, checked.changed, { who, what: upload ? 'upload' : 'save' }))) return reply({ error: 'changed' }, 409)
  return reply({ version: from + 1, changed: checked.changed })
}

async function undo(env: Env, who: string, body: Record<string, unknown>) {
  const last = await env.DB.prepare('SELECT id, what, changes FROM history ORDER BY id DESC LIMIT 1').first<{ id: number; what: string; changes: string }>()
  if (!last || last.id !== body.id) return reply({ error: 'changed' }, 409)
  if (last.what === 'undo' || last.what === 'start') return reply({ error: 'noUndo' }, 400)
  const back = (JSON.parse(last.changes) as Changed[]).map((c) => ({ ...c, before: c.after, after: c.before }))
  if (!(await store(env.DB, last.id, back, { who, what: 'undo', undoes: last.id }))) return reply({ error: 'changed' }, 409)
  return reply({ version: last.id + 1, changed: back })
}

async function history(env: Env, url: URL) {
  const before = Number(url.searchParams.get('before')) || Number.MAX_SAFE_INTEGER
  const { results } = await env.DB.prepare('SELECT id, at, who, what, undoes, changes FROM history WHERE id < ? ORDER BY id DESC LIMIT 30').bind(before).all<{ changes: string }>()
  return reply(results.map((r) => {
    const changes = JSON.parse(r.changes) as Changed[]
    return { ...r, changes: url.searchParams.has('all') ? changes : changes.slice(0, 10), count: changes.length }
  }))
}

async function staff(env: Env, request: Request, url: URL): Promise<Response> {
  const path = `${request.method} ${url.pathname.slice('/api/staff'.length)}`
  if (request.method !== 'GET') {
    // Another website can never make a staff member's browser send a change.
    if (request.headers.get('Origin') !== url.origin) return reply({ error: 'bad' }, 403)
    if (Number(request.headers.get('Content-Length') ?? 0) > MOST_BODY) return reply({ error: 'tooBig' }, 413)
  }
  const body = async () => {
    const text = await request.text()
    if (text.length > MOST_BODY) return {}
    try {
      const data: unknown = JSON.parse(text)
      return data && typeof data === 'object' ? (data as Record<string, unknown>) : {}
    } catch {
      return {}
    }
  }

  if (path === 'POST /login') {
    const { name, pin } = await body()
    if (typeof name !== 'string' || typeof pin !== 'string' || name.length > 80 || pin.length > 20) return reply({ error: 'wrong' }, 401)
    const result = await logIn(env, name, pin)
    if ('staff' in result) return reply({ name: result.staff.name }, 200, { 'Set-Cookie': result.cookie })
    return result.locked ? reply({ error: 'locked', minutes: result.minutes }, 429) : reply({ error: 'wrong' }, 401)
  }

  const me = await whoIs(env, request)
  if (!me) return reply({ error: 'login' }, 401)
  switch (path) {
    case 'POST /logout':
      return reply({}, 200, { 'Set-Cookie': await logOut(env, request) })
    case 'GET /data':
      return reply({ name: me.name, ...(await load(env.DB)) })
    case 'GET /history':
      return history(env, url)
    case 'POST /save':
      return save(env, me.name, await body())
    case 'POST /undo':
      return undo(env, me.name, await body())
    case 'GET /chats':
      await cleanUpChats(env.DB)
      return reply(await listChats(env, url.searchParams))
    case 'POST /chats/wrong': {
      const result = await markWrong(env, me.name, await body())
      return typeof result === 'number' ? reply({ error: 'refused' }, result) : reply(result)
    }
    case 'GET /quotes':
      await cleanUp(env.DB)
      return reply(await listQuotes(env, url.searchParams))
    case 'GET /quotes/count':
      return reply(await countQuotes(env))
    case 'POST /quotes/step':
    case 'POST /quotes/note': {
      const result = path.endsWith('step') ? await setStep(env, me.name, await body()) : await setNote(env, await body())
      return typeof result === 'number' ? reply({ error: 'refused' }, result) : reply(result)
    }
    case 'POST /picture': {
      const data = new Uint8Array(await request.arrayBuffer())
      const kind = pictureKind(data)
      if (!kind || data.length >= MOST_PICTURE) return reply({ error: 'picture' }, 400)
      const name = `${crypto.randomUUID().replaceAll('-', '')}.${kind}`
      await env.PICTURES.put(name, data, { httpMetadata: { contentType: pictures[kind] } })
      return reply({ picture: `/pictures/${name}` })
    }
  }
  return reply({ error: 'notFound' }, 404)
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url)
    try {
      if (url.pathname === '/api/catalog' && request.method === 'GET') return await customers(env, request)
      if (url.pathname === '/api/quotes' && request.method === 'POST') return reply({}, request.headers.get('Origin') === url.origin ? await saveQuote(env, request) : 403)
      if (url.pathname === '/api/chat' && request.method === 'POST') {
        const result = request.headers.get('Origin') === url.origin ? await chat(env, request) : 403
        return typeof result === 'number' ? reply({}, result) : reply(result)
      }
      if (url.pathname.startsWith('/api/staff/')) return await staff(env, request, url)
      if (url.pathname.startsWith('/pictures/') && request.method === 'GET') {
        const picture = await env.PICTURES.get(url.pathname.slice('/pictures/'.length))
        if (picture) return new Response(picture.body, { headers: { 'Content-Type': picture.httpMetadata?.contentType ?? 'application/octet-stream', 'Cache-Control': 'public, max-age=31536000, immutable', 'X-Content-Type-Options': 'nosniff' } })
      }
      return reply({ error: 'notFound' }, 404)
    } catch (error) {
      console.error(error)
      return reply({ error: 'server' }, 500)
    }
  },
  // Once a day. See "triggers" in wrangler.jsonc.
  async scheduled(_, env) {
    await Promise.all([cleanUp(env.DB), cleanUpChats(env.DB)])
  },
} satisfies ExportedHandler<Env>
