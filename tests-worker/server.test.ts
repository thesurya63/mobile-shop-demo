import { applyD1Migrations } from 'cloudflare:test'
import { env, exports } from 'cloudflare:workers'
import { beforeAll, describe, expect, it } from 'vitest'
import { catalog } from '../catalog/index.ts'
import { hashPin } from '../lib/pin.ts'
import { change, toRecords, type Changed } from '../lib/records.ts'
import type { Catalog, PublicCatalog } from '../lib/schema.ts'
import { logIn, whoIs } from '../worker/login.ts'
import { load, store } from '../worker/store.ts'

const SITE = 'https://shop.test'
const PIN = '480219'
const call = (path: string, init: RequestInit = {}) => (exports as unknown as { default: { fetch: typeof fetch } }).default.fetch(`${SITE}${path}`, init)
const post = (path: string, body: unknown, cookie = '', headers: Record<string, string> = {}) =>
  call(path, { method: 'POST', body: body instanceof Uint8Array ? body : JSON.stringify(body), headers: { Origin: SITE, Cookie: cookie, ...headers } })
const login = async (name: string, pin = PIN) => post('/api/staff/login', { name, pin })
const cookieOf = (r: Response) => r.headers.get('Set-Cookie')!.split(';')[0]!
type Data = { version: number; catalog: Catalog }
const data = async (cookie: string) => (await (await call('/api/staff/data', { headers: { Cookie: cookie } })).json()) as Data
const publicNow = async () => (await (await call('/api/catalog')).json()) as PublicCatalog
const offer = (c: Catalog, id: string) => c.offers.find((o) => o.id === id)!
let cookie = ''

beforeAll(async () => {
  await applyD1Migrations(env.DB, (env as unknown as { MIGRATIONS: Parameters<typeof applyD1Migrations>[1] }).MIGRATIONS)
  await store(env.DB, 0, toRecords(catalog).map((r) => ({ ...r, before: null })), { who: 'Setup', what: 'start' })
  const hash = await hashPin(PIN, env.STAFF_KEY)
  await env.DB.batch(['Asha Rao', 'Locked One', 'Quick One', 'Late One'].map((n) => env.DB.prepare('INSERT INTO staff VALUES (?, ?, ?)').bind(n.toLowerCase(), n, hash)))
  cookie = cookieOf(await login('  asha   RAO '))
})

describe('the data in D1', () => {
  it('comes back exactly as it went in', async () => expect((await load(env.DB)).catalog).toEqual(catalog))
  it('customers get it without anything for staff only, and "nothing new" the second time', async () => {
    const first = await call('/api/catalog')
    const text = await first.text()
    for (const secret of ['staffNote', 'toBeConfirmed', 'toBeChecked', 'pin_hash', 's26-full-card']) expect(text.includes(secret), secret).toBe(false)
    expect(text).toContain('bajaj-0-0-24')
    expect((await call('/api/catalog', { headers: { 'If-None-Match': first.headers.get('ETag')! } })).status).toBe(304)
  })
})

describe('login', () => {
  it('keeps the PIN only as a salted hash', async () => {
    const [a, b] = await Promise.all([hashPin(PIN, env.STAFF_KEY), hashPin(PIN, env.STAFF_KEY)])
    expect(a).not.toBe(b)
    expect(a).not.toContain(PIN)
  })
  it('gives a safe cookie that ends after 12 hours', async () => {
    const r = await login('Asha Rao')
    expect(r.headers.get('Set-Cookie')).toMatch(/^__Host-staff=[0-9a-f]{64}; Path=\/; Max-Age=43200; HttpOnly; Secure; SameSite=Strict$/)
    const token = cookieOf(r)
    expect(JSON.stringify((await env.DB.prepare('SELECT * FROM sessions').all()).results)).not.toContain(token.split('=')[1])
    const ask = new Request(SITE, { headers: { Cookie: token } })
    expect(await whoIs(env, ask, Date.now() + 11.9 * 3_600_000)).toMatchObject({ name: 'Asha Rao' })
    expect(await whoIs(env, ask, Date.now() + 12.1 * 3_600_000)).toBeNull()
  })
  it('refuses every staff request without a login', async () => {
    for (const path of ['data', 'history']) expect((await call(`/api/staff/${path}`)).status, path).toBe(401)
    for (const path of ['save', 'undo', 'picture', 'logout', 'nothing']) expect((await post(`/api/staff/${path}`, {}, '__Host-staff=0000')).status, path).toBe(401)
  })
  it('refuses a change sent from another website', async () => expect((await post('/api/staff/undo', {}, cookie, { Origin: 'https://other.test' })).status).toBe(403))
  it('locks for 15 minutes after 5 wrong tries, even for the right PIN', async () => {
    for (let i = 1; i <= 4; i++) expect((await login('Locked One', '111222')).status, `try ${i}`).toBe(401)
    const fifth = await login('Locked One', '111222')
    expect([fifth.status, await fifth.json()]).toEqual([429, { error: 'locked', minutes: 15 }])
    expect((await login('Locked One')).status).toBe(429)
    expect(await logIn(env, 'Locked One', PIN, Date.now() + 14 * 60_000)).toMatchObject({ locked: true })
    expect(await logIn(env, 'Locked One', PIN, Date.now() + 15.1 * 60_000)).toMatchObject({ staff: { name: 'Locked One' } })
  })
  it('many guesses at once get no more than 5 tries', async () => {
    const codes = await Promise.all(Array.from({ length: 12 }, (_, i) => login('Quick One', String(300_100 + i)).then((r) => r.status)))
    expect(codes.filter((c) => c === 401)).toHaveLength(4)
    expect(codes.filter((c) => c === 429)).toHaveLength(8)
  })
  it('the right PIN on the fifth try still works', async () => {
    for (let i = 0; i < 4; i++) await login('Late One', '111222')
    expect((await login('Late One')).status).toBe(200)
  })
  it('a name nobody has gets the same answer', async () => expect(await (await login('Nobody')).json()).toEqual({ error: 'wrong' }))
  it('logging out ends the session', async () => {
    const mine = cookieOf(await login('Asha Rao'))
    await post('/api/staff/logout', {}, mine)
    expect((await call('/api/staff/data', { headers: { Cookie: mine } })).status).toBe(401)
  })
})

describe('saving', () => {
  const save = async (make: (c: Catalog) => ReturnType<typeof change>[], extra = {}) => {
    const now = await data(cookie)
    const r = await post('/api/staff/save', { version: now.version, changes: make(structuredClone(now.catalog)), ...extra }, cookie)
    return { status: r.status, body: (await r.json()) as { version: number; changed: Changed[]; problems: string[]; details: string[] } }
  }
  const priceOf = async (id: string) => (await publicNow()).variants.find((v) => v.id === id)!.shopPrice

  it('a new price reaches customers, is in history with who and when, and can be undone once', async () => {
    const r = await save((c) => [change('variants', { ...c.variants.find((v) => v.id === 'iphone-17-256-gb')!, shopPrice: 98500 })])
    expect(r.status).toBe(200)
    expect(await priceOf('iphone-17-256-gb')).toBe(98500)
    const [last] = (await (await call('/api/staff/history', { headers: { Cookie: cookie } })).json()) as { id: number; who: string; at: number; changes: Changed[] }[]
    expect(last).toMatchObject({ id: r.body.version, who: 'Asha Rao', changes: [{ id: 'iphone-17-256-gb', before: { shopPrice: null }, after: { shopPrice: 98500 } }] })
    expect(Math.abs(Date.now() - last!.at)).toBeLessThan(10_000)
    expect((await post('/api/staff/undo', { id: last!.id }, cookie)).status).toBe(200)
    expect(await priceOf('iphone-17-256-gb')).toBeNull()
    expect((await post('/api/staff/undo', { id: last!.id }, cookie)).status).toBe(409)
    expect((await post('/api/staff/undo', { id: last!.id + 1 }, cookie)).status).toBe(400)
  })
  it('an added product can be undone, and goes away completely', async () => {
    const before = (await data(cookie)).catalog
    await save((c) => [
      change('products', { ...c.products[0]!, id: 'new-phone', name: 'New Phone' }),
      change('variants', { ...c.variants[0]!, id: 'new-phone-1', productId: 'new-phone' }),
    ])
    const now = await data(cookie)
    expect(now.catalog.products.at(-1)!.id).toBe('new-phone')
    await post('/api/staff/undo', { id: now.version }, cookie)
    expect((await data(cookie)).catalog).toEqual(before)
  })
  it('refuses a save made from old data, and one of two at the same moment', async () => {
    const now = await data(cookie)
    const body = (price: number) => ({ version: now.version, changes: [change('variants', { ...now.catalog.variants[0]!, shopPrice: price })] })
    const codes = (await Promise.all([1001, 1002, 1003].map((p) => post('/api/staff/save', body(p), cookie)))).map((r) => r.status).sort()
    expect(codes).toEqual([200, 409, 409])
    expect((await post('/api/staff/save', body(1004), cookie)).status).toBe(409)
  })
  it('saves all or nothing', async () => {
    const r = await save((c) => [change('variants', { ...c.variants[0]!, shopPrice: 777 }), change('variants', { ...c.variants[1]!, shopPrice: -5 })])
    expect(r.status).toBe(422)
    expect((await data(cookie)).catalog.variants[0]!.shopPrice).not.toBe(777)
  })
  it("never switches on an offer that works only on a brand's own site, or nobody knows where", async () => {
    for (const where of ['brand_site_only', 'not_known'] as const) {
      const r = await save((c) => [change('offers', { ...offer(c, 'bajaj-0-0-9'), where, okToTell: true })])
      expect([r.status, r.body.problems], where).toEqual([422, ['okToTellElsewhere']])
    }
  })
  it('never switches on a monthly offer with no down payment typed', async () => {
    const off = await save((c) => [change('offers', { ...offer(c, 'bajaj-0-0-9'), downPaymentPercent: null, okToTell: true })])
    expect([off.status, off.body.problems]).toEqual([422, ['noDownPayment']])
  })
  it('links a slide only to an offer that is cleared, live and at 0 interest', async () => {
    const tries: [string, Partial<Catalog['offers'][number]>][] = [['off', { okToTell: false }], ['interest', { yearlyRatePercent: 10 }], ['not known', { yearlyRatePercent: null }], ['ended', { end: '2026-12-01', start: '2026-11-01' }]]
    const relink = (c: Catalog) => change('slides', { ...c.slides[0]!, link: { to: 'offer', id: 'bajaj-0-0-9', productId: 'iphone-17' } })
    for (const [why, part] of tries) {
      const r = await save((c) => [change('offers', { ...offer(c, 'bajaj-0-0-9'), ...part }), relink(c)])
      expect(r.body.problems, why).toEqual(['slideOffer'])
    }
    expect((await save((c) => [relink(c)])).status).toBe(200)
  })
  it('switching the offer off takes its slide away from customers', async () => {
    const slides = async () => (await publicNow()).slides.map((s) => s.id)
    expect(await slides()).toContain('iphone-17-no-interest')
    expect((await save((c) => [change('offers', { ...offer(c, 'bajaj-0-0-9'), okToTell: false })])).status).toBe(200)
    expect(await slides()).not.toContain('iphone-17-no-interest')
  })
  it('refuses "no interest" on a slide with no offer, a picture from elsewhere, and a made-up sample', async () => {
    const s26 = (c: Catalog) => c.slides.find((s) => s.id === 'galaxy-s26')!
    expect((await save((c) => [change('slides', { ...s26(c), words: { en: 'Galaxy S26 with no interest', te: 'x' } })])).body.problems).toEqual(['slideInterest'])
    expect((await save((c) => [change('slides', { ...s26(c), picture: 'https://other.test/a.jpg' })])).body.problems).toEqual(['slidePicture'])
    expect((await save((c) => [change('products', { ...c.products[0]!, sample: !c.products[0]!.sample })])).status).toBe(422)
  })
  it('the date of a price moves with the price, not with the stock', async () => {
    const old = '2026-01-01'
    await env.DB.prepare("UPDATE records SET data = json_set(data, '$.updatedAt', ?) WHERE kind = 'variants' AND id LIKE 'galaxy-s25-%'").bind(old).run()
    const pick = (c: Catalog) => c.variants.find((v) => v.productId === 'galaxy-s25')!
    expect((await save((c) => [change('variants', { ...pick(c), stock: 'low' })])).body.changed[0]!.after).toMatchObject({ stock: 'low', updatedAt: old })
    expect((await save((c) => [change('variants', { ...pick(c), shopPrice: 55555 })])).body.changed[0]!.after).not.toMatchObject({ updatedAt: old })
  })
  it('says so when the old and new rows together are too big for one save', async () => {
    const long = (c: Catalog, letter: string) => c.variants.slice(0, 40).map((v) => change('variants', { ...v, staffNote: letter.repeat(30_000) }))
    expect((await save((c) => long(c, 'a'))).status).toBe(200)
    expect((await save((c) => long(c, 'b'))).status).toBe(413)
  })
  it('takes a real picture under 120 KB and nothing else', async () => {
    const png = (size: number) => { const b = new Uint8Array(size); b.set([0x89, 0x50, 0x4e, 0x47]); return b }
    const r = await post('/api/staff/picture', png(500), cookie)
    const { picture } = (await r.json()) as { picture: string }
    const back = await call(picture)
    expect([back.status, back.headers.get('Content-Type'), (await back.arrayBuffer()).byteLength]).toEqual([200, 'image/png', 500])
    expect((await post('/api/staff/picture', png(120_000), cookie)).status).toBe(400)
    expect((await post('/api/staff/picture', new TextEncoder().encode('<svg onload=alert(1)>'), cookie)).status).toBe(400)
  })
})
