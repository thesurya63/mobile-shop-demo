import { readFileSync } from 'node:fs'
import AxeBuilder from '@axe-core/playwright'
import { columns, readCsv, writeCsv } from '../lib/csv.ts'
import { workOutEmi } from '../lib/emi.ts'
import { change, idOf, kinds, rowsOf, type Change } from '../lib/records.ts'
import type { Catalog, Offer, PublicCatalog } from '../lib/schema.ts'
import { staffTexts, texts } from '../text/index.ts'
import { expect, test, type Page } from './test.ts'

// Made by scripts/test-data.ts, only for the tests' own databases.
const PIN = '480219'
const COOKIE = '__Host-staff'
const sites: Record<string, string> = { '390px': 'http://127.0.0.1:5183', '1280px': 'http://127.0.0.1:5184' }
const site = () => sites[test.info().project.name]!

const t = staffTexts.en
const iphone = 'iPhone 17, 256 GB'
const rupees = (amount: number) => `₹${amount.toLocaleString('en-IN')}`
/** A day in India, counted from today. */
const day = (from = 0) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(Date.now() + from * 86_400_000)

// Tests at one size share a database, so they run one after another. One that fails does not stop the rest.
test.describe.configure({ mode: 'default', timeout: 30_000 })
test.use({ baseURL: async ({}, use) => use(site()) })

let token = ''
const post = (path: string, body: unknown, cookie = token) =>
  fetch(`${site()}/api/staff/${path}`, { method: 'POST', headers: { Origin: site(), Cookie: `${COOKIE}=${cookie}` }, body: JSON.stringify(body) })
async function data(): Promise<{ version: number; catalog: Catalog }> {
  if (!token) token = (await post('login', { name: 'Test Staff', pin: PIN })).headers.get('set-cookie')!.match(/=([^;]+)/)![1]!
  return (await fetch(`${site()}/api/staff/data`, { headers: { Cookie: `${COOKIE}=${token}` } })).json()
}
const save = async (changes: Change[]) => post('save', { version: (await data()).version, changes })
const forCustomers = async (): Promise<PublicCatalog> => (await fetch(`${site()}/api/catalog`)).json()
const variant = async (id: string) => (await forCustomers()).variants.find((v) => v.id === id)

/** Opens a staff page, already logged in. */
async function open(page: Page, path: string) {
  await data()
  await page.context().addCookies([{ name: COOKIE, value: token, domain: '127.0.0.1', path: '/', httpOnly: true, secure: true, sameSite: 'Strict' }])
  await page.goto(`${site()}/staff/${path}`)
  await expect(page.getByRole('navigation', { name: t.common.pages })).toBeVisible()
}
/** The customers' site, in another window: a tab behind another one is slowed down by the browser. */
async function customer(page: Page, path: string) {
  const window = await page.context().browser()!.newContext()
  page.once('close', () => void window.close())
  const other = await window.newPage()
  await other.goto(site() + path)
  await other.locator('#root main').waitFor()
  return other
}
async function logIn(page: Page, name: string, pin: string) {
  await page.getByLabel(t.common.name).fill(name)
  await page.getByLabel(t.common.pin, { exact: true }).fill(pin)
  await page.getByRole('button', { name: t.common.logIn }).click()
}
const note = (page: Page) => page.locator('[data-note]')
const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: true })
const saveButton = (page: Page) => button(page, t.common.save)
const find = (page: Page, text: string) => page.getByRole('searchbox', { name: t.products.search }).fill(text)

const language = (page: Page, to: 'en' | 'te') => page.locator('select:has(option[value=te])').selectOption(to)
/** Fonts are there, and no colour or place is still moving. */
const settled = (page: Page) => page.evaluate(async () => {
  await document.fonts.ready
  await Promise.all(document.getAnimations().map((a) => a.finished.catch(() => {})))
})
async function shot(page: Page, name: string, fullPage = false) {
  await page.mouse.move(0, 0)
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur())
  await settled(page)
  await page.screenshot({ path: `screenshots/stage-7/staff-${name}-${test.info().project.name}.png`, fullPage })
}

/** The same checks as in quality.spec.ts, in both languages, without losing what is typed. */
async function quality(page: Page) {
  for (const now of ['en', 'te'] as const) {
    await language(page, now)
    await expect(page.locator('html')).toHaveAttribute('lang', now)
    await settled(page)
    const found = await page.evaluate(() => {
      const seen = (e: Element) => (e as HTMLElement).checkVisibility() && !e.closest('[inert]')
      // A box to tick, or a hidden file button, is pressed through its label.
      const target = (e: Element) => (e.matches('[type=checkbox], [type=radio], [type=file]') ? (e.closest('label') ?? e) : e)
      const small = [...document.querySelectorAll('button, a, input, select, textarea, summary')].filter(seen)
        .map((e) => ({ box: target(e).getBoundingClientRect(), html: e.outerHTML.slice(0, 120) }))
        .filter(({ box }) => box.width < 47.99 || box.height < 47.99)
        .map(({ box, html }) => `${box.width}x${box.height} ${html}`)
      const print = [...document.querySelectorAll('body *:not(svg *)')].filter((e) => !e.matches('.sr-only') && parseFloat(getComputedStyle(e).fontSize) < 14).map((e) => e.outerHTML.slice(0, 120))
      const allowed = new Set(['255, 255, 255', '17, 17, 17', '92, 92, 96', '244, 244, 245'])
      const strange = new Set<string>()
      for (const e of document.querySelectorAll('body, body *')) {
        if (e instanceof SVGElement && !e.matches('path, rect, circle, ellipse, text')) continue
        const style = getComputedStyle(e)
        const keys = e instanceof SVGElement ? (['fill', 'stroke'] as const) : (['color', 'backgroundColor', 'borderTopColor', 'boxShadow'] as const)
        for (const key of keys)
          for (const [all, rgb, alpha] of style[key as 'color'].matchAll(/rgba?\((\d+, \d+, \d+)(?:, ([\d.]+))?\)/g))
            if (alpha !== '0' && !allowed.has(rgb!)) strange.add(`${key} ${all} ${e.tagName}`)
      }
      return { sideways: document.documentElement.scrollWidth - document.documentElement.clientWidth, small, print, strange: [...strange] }
    })
    const axe = await new AxeBuilder({ page }).analyze()
    expect.soft({ ...found, axe: axe.violations.map((v) => `${v.id}: ${v.nodes[0]?.html}`) }, `${page.url()} in ${now}`).toEqual({ sideways: 0, small: [], print: [], strange: [], axe: [] })
  }
  await language(page, 'en')
}

let start: Catalog | undefined
test.beforeEach(async ({ page }) => {
  start ??= (await data()).catalog
  page.on('pageerror', (error) => { throw error })
})
/** Whatever a test changed goes back, also when it failed half way. */
test.afterEach(async () => {
  const { catalog } = await data()
  const text = (row: object | undefined) => JSON.stringify({ ...row, updatedAt: null })
  const back = kinds.flatMap((kind) => {
    const before = new Map(rowsOf(start!, kind).map((r) => [idOf(kind, r), r]))
    const now = new Map(rowsOf(catalog, kind).map((r) => [idOf(kind, r), r]))
    return [
      ...[...before].filter(([id, r]) => text(now.get(id)) !== text(r)).map(([, r]) => change(kind, r as never)),
      ...[...now.keys()].filter((id) => !before.has(id)).map((id): Change => ({ kind, id, after: null })),
    ]
  })
  if (back.length) expect((await save(back)).status).toBe(200)
})

test.describe('login', () => {
  test('shows only the login, refuses a wrong PIN, and keeps a safe cookie for 12 hours', async ({ page, context }) => {
    await page.goto('/staff')
    await expect(page.getByRole('heading')).toHaveText([t.common.staff])
    await expect(page.getByRole('navigation')).toHaveCount(0)
    await expect(page.locator('main')).not.toContainText('iPhone')
    await quality(page)
    await shot(page, 'login')

    await logIn(page, 'Test Staff', '000000')
    await expect(page.getByRole('alert')).toHaveText(t.common.wrong)
    await expect(page.getByRole('navigation')).toHaveCount(0)

    await logIn(page, 'Test Staff', PIN)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(t.products.title)
    const cookie = (await context.cookies()).find((c) => c.name === COOKIE)!
    expect(cookie).toMatchObject({ httpOnly: true, secure: true, sameSite: 'Strict', path: '/' })
    const hours = (cookie.expires - Date.now() / 1000) / 3600
    expect(hours).toBeGreaterThan(11.9)
    expect(hours).toBeLessThanOrEqual(12.01)

    await button(page, t.common.logOut).click()
    await expect(button(page, t.common.logIn)).toBeVisible()
    expect((await context.cookies()).filter((c) => c.name === COOKIE)).toEqual([])
    // The old cookie is worth nothing on the server either.
    expect((await post('undo', { id: 1 }, cookie.value)).status).toBe(401)
    await page.reload()
    await expect(button(page, t.common.logIn)).toBeVisible()
  })

  test('five wrong tries lock the name, and then the right PIN is refused too', async ({ page }) => {
    await page.goto('/staff')
    for (let i = 1; i <= 5; i++) {
      await logIn(page, 'Test Lock', '000000')
      await expect(page.getByRole('alert')).toHaveText(i < 5 ? t.common.wrong : t.common.locked(15))
    }
    await logIn(page, 'Test Lock', PIN)
    await expect(page.getByRole('alert')).toHaveText(/^Too many wrong tries\. Try again in 1[45] minutes\.$/)
    await expect(page.getByRole('navigation')).toHaveCount(0)
  })

  test('when the login has ended, the next save goes back to the login', async ({ page, context }) => {
    await open(page, 'products')
    await find(page, 'iphone 17')
    await context.clearCookies()
    await page.getByRole('group', { name: `Stock of ${iphone}` }).getByRole('button', { name: 'Low' }).click()
    await expect(button(page, t.common.logIn)).toBeVisible()
    await expect(page.getByRole('alert')).toHaveText(t.common.loginEnded)
    expect((await variant('iphone-17-256-gb'))!.stock).toBe('unknown')
  })

  test('the server answers nobody without a login', async ({ page }) => {
    await page.goto('/staff')
    const answers = await page.evaluate(() => Promise.all([
      ...['data', 'history'].map((p) => fetch(`/api/staff/${p}`)),
      ...['save', 'undo', 'picture'].map((p) => fetch(`/api/staff/${p}`, { method: 'POST', body: '{}' })),
    ].map(async (a) => [(await a).status, await (await a).json()])))
    expect(answers).toEqual(Array(5).fill([401, { error: 'login' }]))
  })
})

test.describe('quality in English and Telugu', () => {
  test('products', async ({ page }) => {
    await open(page, 'products')
    await quality(page)
    await shot(page, 'products')
    await language(page, 'te')
    await shot(page, 'products-telugu')
    await language(page, 'en')
    await find(page, 'iphone 17')
    await button(page, new RegExp(`^Shop price of ${iphone}:`)).click()
    await button(page, t.common.save).click()
    await expect(page.getByRole('alert')).toHaveText(t.products.typePrice)
    await quality(page)
    await find(page, 'nothing like this')
    await expect(page.getByText(t.products.nothing)).toBeVisible()
  })

  test('product edit', async ({ page }) => {
    await open(page, 'products/iphone-17')
    await quality(page)
    await shot(page, 'product-edit', true)
    await open(page, 'products/galaxy-s25')
    for (const option of await page.locator('main h3 button').all()) await option.click()
    await button(page, t.products.remove).first().click()
    await quality(page)
  })

  test('add a product', async ({ page }) => {
    await open(page, 'products/new')
    await page.getByLabel('Type', { exact: true }).selectOption('accessory')
    await button(page, t.products.addOption).click()
    await button(page, t.products.addBlock.sellerPrice).first().click()
    await saveButton(page).click()
    await expect(page.getByRole('alert')).toContainText(t.products.faults.name)
    await quality(page)
    await page.getByLabel('Type', { exact: true }).selectOption('protection')
    await expect(page.getByLabel(t.products.months)).toBeVisible()
    await quality(page)
  })

  test('offers', async ({ page }) => {
    await open(page, 'offers')
    await quality(page)
    await shot(page, 'offers')
  })

  test('a new offer, and one for an old phone', async ({ page }) => {
    await open(page, 'offers/new')
    await saveButton(page).click()
    await expect(page.getByRole('alert')).toContainText(t.offers.issues.target)
    await quality(page)
    await open(page, 'offers/exchange-bonus-1')
    await page.getByLabel(t.offers.by, { exact: true }).selectOption('types')
    await button(page, t.offers.delete).click()
    await quality(page)
  })

  test('banner', async ({ page }) => {
    await open(page, 'banner')
    await quality(page)
    await shot(page, 'banner', true)
  })

  test('a slide', async ({ page }) => {
    await open(page, 'banner/iphone-17-no-interest')
    await quality(page)
    await shot(page, 'slide', true)
    await open(page, 'banner/new')
    await saveButton(page).click()
    await expect(page.getByRole('alert').filter({ hasText: t.banner.issues.words })).toBeVisible()
    await quality(page)
  })

  test('upload', async ({ page }) => {
    await open(page, 'upload')
    await page.locator('summary').click()
    await quality(page)
  })

  test('lists', async ({ page }) => {
    await open(page, 'lists')
    await quality(page)
    await shot(page, 'lists')
  })

  test('shop', async ({ page }) => {
    await open(page, 'shop')
    await quality(page)
    await shot(page, 'shop', true)
  })
})

test('history: who, what, before and after, and only the last change can be undone', async ({ page }) => {
  await open(page, 'products')
  await find(page, 'iphone 17')
  await button(page, `Hide: iPhone 17e`).click()
  await expect(button(page, `Show: iPhone 17e`)).toBeVisible()
  await expect(note(page)).toContainText(t.common.saved)
  await page.getByRole('group', { name: `Stock of ${iphone}` }).getByRole('button', { name: 'Low' }).click()
  await expect.poll(async () => (await variant('iphone-17-256-gb'))!.stock).toBe('low')

  await open(page, 'history')
  const entries = page.locator('[data-entry]')
  const [last, before] = [entries.nth(0), entries.nth(1)]
  await expect(last.getByRole('heading')).toHaveText(t.history.what.save)
  await expect(last).toContainText('Test Staff')
  await expect(last.locator('time')).toHaveAttribute('datetime', new RegExp(`^${new Date().toISOString().slice(0, 10)}`))
  await expect(last).toContainText(iphone)
  await expect(last.locator('dl')).toHaveText(/^Stock\s*Before Not known\s*After Only a few left$/)
  await expect(before).toContainText('iPhone 17e')
  await expect(before.locator('dl')).toHaveText(/^Shown to customers\s*Before Yes\s*After No$/)
  await expect(entries.last()).toContainText('Setup')
  await expect(button(page, t.history.undo)).toHaveCount(1)
  await quality(page)
  await shot(page, 'history')

  await last.getByRole('button', { name: t.history.undo }).click()
  await quality(page)
  await button(page, t.history.yesUndo).click()
  await expect(last.getByRole('heading')).toHaveText(t.history.what.undo)
  await expect(last).toContainText('This took back the change by Test Staff')
  await expect(button(page, t.history.undo)).toHaveCount(0)
  expect((await variant('iphone-17-256-gb'))!.stock).toBe('unknown')
  expect((await forCustomers()).products.some((p) => p.id === 'iphone-17e')).toBe(false)
  // Nor can the server be asked to undo an older one.
  const { version } = await data()
  expect((await post('undo', { id: version })).status).toBe(400)
  expect((await post('undo', { id: version - 2 })).status).toBe(409)
})

test('lists to check: five, with the right counts and links', async ({ page }) => {
  const offer = start!.offers.find((o) => o.id === 's26-hdfc-emi-4000')!
  const test1: Offer = { ...offer, id: 'test-ends-soon', label: 'Test ends soon', start: day(-30), end: day(3) }
  expect((await save([change('offers', test1), change('offers', { ...test1, id: 'test-ended', label: 'Test ended', end: day(-1) })])).status).toBe(200)
  await open(page, 'lists')
  // Counted by hand in the shop's files of 25 Dec 2026, so the counts move with the day.
  const ends = [...Array(6).fill('2026-12-31'), '2027-01-03', day(3), day(-1)]
  const counts = {
    endingSoon: ends.filter((e) => e >= day() && e <= day(7)).length,
    ended: ends.filter((e) => e < day()).length,
    notUpdated: '2026-12-25' < day(-30) ? 28 : 0,
    oldBrandPrice: ('2026-12-01' < day(-7) ? 7 : 0) + ('2026-12-25' < day(-7) ? 5 : 0),
    noPrice: 12,
  }
  await expect(page.locator('main h2')).toHaveText(Object.values(t.lists.names))
  for (const [name, count] of Object.entries(counts)) {
    const list = page.locator(`#${name}`)
    await expect(list.locator('h2 + span'), name).toHaveText(String(count))
    await expect(list.getByRole('listitem'), name).toHaveCount(count)
    await expect(page.locator(`nav a[href="#${name}"]`), name).toContainText(new RegExp(`${count}$`))
  }
  await expect(page.locator('#endingSoon').getByRole('link', { name: 'Test ends soon' })).toContainText('3 days left')
  await expect(page.locator('#ended').getByRole('link', { name: 'Test ended' })).toContainText('1 day ago')

  await page.locator('#ended').getByRole('link', { name: 'Test ended' }).click()
  await expect(page).toHaveURL(/\/staff\/offers\/test-ended$/)
  await expect(page.getByLabel(t.offers.name, { exact: true })).toHaveValue('Test ended')
  await page.goBack()
  await page.locator('#noPrice').getByRole('link', { name: /^iPhone 15, 128 GB/ }).click()
  await expect(page).toHaveURL(/\/staff\/products\/iphone-15$/)
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('iPhone 15')
})

test.describe('products', () => {
  test('one-tap stock, a price with Enter, and undo from the saved note', async ({ page }) => {
    await open(page, 'products')
    await find(page, 'iphone 17')
    await expect(page.getByRole('heading', { level: 2 })).toHaveText(['iPhone 17', 'iPhone 17e'])
    const stock = page.getByRole('group', { name: `Stock of ${iphone}` })
    await stock.getByRole('button', { name: 'Low' }).click()
    await expect(note(page)).toContainText(t.common.saved)
    await expect(stock.getByRole('button', { name: 'Low' })).toHaveAttribute('aria-pressed', 'true')

    const price = button(page, new RegExp(`^Shop price of ${iphone}:`))
    await expect(price).toHaveText(t.products.noShopPrice)
    await price.click()
    const box = page.getByLabel(`Shop price for ${iphone}`)
    // Another's price is never offered as the shop's.
    await expect(box).toHaveValue('')
    await box.fill('95000')
    await box.press('Enter')
    await expect(price).toHaveText('₹95,000')
    await expect(price).toBeFocused()

    const other = await customer(page, '/p/iphone-17')
    await expect(other.locator('[data-price]')).toHaveText("₹95,000The shop's price")
    await expect(other.getByText(texts.en.stock.low)).toBeVisible()
    expect(await variant('iphone-17-256-gb')).toMatchObject({ shopPrice: 95000, stock: 'low', updatedAt: day() })

    await note(page).getByRole('button', { name: t.common.undo }).click()
    await expect(note(page)).toHaveText(t.common.undone)
    await expect(price).toHaveText(t.products.noShopPrice)
    await other.reload()
    await expect(other.locator('[data-price]')).toContainText('₹99,900')
    await expect(other.locator('[data-price]')).toContainText('Apple India price')
    await expect(other.getByText(texts.en.stock.low)).toBeVisible()
  })

  test('hide and show', async ({ page }) => {
    await open(page, 'products')
    await find(page, 'iphone 17')
    await button(page, 'Hide: iPhone 17').click()
    await expect(note(page)).toContainText(t.common.saved)
    expect((await forCustomers()).products.some((p) => p.id === 'iphone-17')).toBe(false)
    const other = await customer(page, '/p/iphone-17')
    await expect(other.getByRole('heading', { level: 1 })).toHaveText(texts.en.noProduct)
    await button(page, 'Show: iPhone 17').click()
    await expect.poll(async () => (await forCustomers()).products.some((p) => p.id === 'iphone-17')).toBe(true)
    await other.reload()
    await expect(other.getByRole('heading', { level: 1 })).toHaveText('iPhone 17')
  })

  test('add a product with two options, change it, and remove an option', async ({ page }) => {
    await open(page, 'products')
    await page.getByRole('link', { name: t.products.add }).click()
    await page.getByLabel(t.products.name).fill('Test Phone One')
    await page.getByLabel('Brand', { exact: true }).selectOption('Samsung')
    await page.getByLabel('Type', { exact: true }).selectOption('phone')
    const options = page.getByRole('region', { name: t.products.options }).getByRole('listitem')
    const fill = async (n: number, storage: string, price: string) => {
      await options.nth(n).getByLabel('Storage').fill(storage)
      await options.nth(n).getByLabel(t.products.shopPrice, { exact: true }).fill(price)
    }
    await fill(0, '128 GB', '20000')
    await button(page, t.products.addOption).click()
    await fill(1, '256 GB', '25000')
    await saveButton(page).click()
    await expect(page).toHaveURL(/\/staff\/products\/test-phone-one$/)
    const saved = async () => (await forCustomers()).variants.filter((v) => v.productId === 'test-phone-one').map((v) => [v.id, v.shopPrice, v.stock])
    expect(await saved()).toEqual([['test-phone-one-128-gb', 20000, 'unknown'], ['test-phone-one-256-gb', 25000, 'unknown']])

    const other = await customer(page, '/p/test-phone-one?storage=256-gb')
    await expect(other.getByRole('radiogroup', { name: 'Storage' }).getByRole('radio')).toHaveText(['128 GB', '256 GB'])
    await expect(other.locator('[data-price]')).toContainText('₹25,000')

    await expect(options).toHaveCount(2)
    await button(page, /^256 GB/).click()
    await options.nth(1).getByLabel(t.products.shopPrice, { exact: true }).fill('24000')
    await options.nth(1).getByLabel(t.products.staffNote).fill('For staff eyes only')
    await saveButton(page).click()
    await expect.poll(saved).toEqual([['test-phone-one-128-gb', 20000, 'unknown'], ['test-phone-one-256-gb', 24000, 'unknown']])
    expect(JSON.stringify(await forCustomers())).not.toContain('For staff eyes only')

    await button(page, /^128 GB/).click()
    await options.nth(0).getByRole('button', { name: t.products.remove }).click()
    await button(page, t.products.removeYes).click()
    // It goes only with Save.
    expect(await saved()).toHaveLength(2)
    await saveButton(page).click()
    await expect.poll(saved).toEqual([['test-phone-one-256-gb', 24000, 'unknown']])
    await expect(options).toHaveCount(1)
  })
})

test.describe('upload', () => {
  const cells = (row: Partial<Record<(typeof columns)[number], string>>) => columns.map((c) => row[c] ?? '')
  const file = (price: string) => ({
    name: 'my-products.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from(writeCsv([
      [...columns],
      cells({ product: 'Test Case Two', brand: 'Apple', type: 'accessory', colour: 'Clear', shop_price: '999', stock: 'in' }),
      cells({ product: 'iPhone 17', brand: 'Apple', type: 'phone', storage: '256 GB', shop_price: price, stock: 'low' }),
      cells({ product: 'iPhone 16', brand: 'Apple', type: 'phone', storage: '128 GB' }),
      cells({ product: 'iPhone Air', brand: 'Apple', type: 'phone', storage: '256 GB', shop_price: 'about 90000' }),
    ])),
  })
  const input = (page: Page) => page.locator('input[type=file]')

  test('shows what will change first, and saves only the good rows after a yes', async ({ page }) => {
    await open(page, 'upload')
    const { version } = await data()
    await input(page).setInputFiles(file('95,000'))
    const rows = page.locator('[data-line]')
    expect(await rows.evaluateAll((all) => all.map((e) => [e.getAttribute('data-line'), e.getAttribute('data-result')]))).toEqual([['2', 'added'], ['3', 'changed'], ['4', 'same'], ['5', 'refused']])
    await expect(rows.nth(1)).toContainText('₹95,000')
    await expect(rows.nth(3)).toContainText('The price "about 90000" is not right.')
    await expect(page.getByText(t.upload.notSaved)).toBeVisible()
    await quality(page)
    await shot(page, 'upload-plan', true)
    expect((await data()).version).toBe(version)
    expect((await variant('iphone-17-256-gb'))!.shopPrice).toBeNull()

    await button(page, 'Save 2 rows').click()
    await expect(page.locator('[data-done]')).toContainText('1 row added, 1 row changed. 1 row refused and left out.')
    await quality(page)
    expect((await data()).version).toBe(version + 1)
    expect(await variant('iphone-17-256-gb')).toMatchObject({ shopPrice: 95000, stock: 'low' })
    expect(await variant('test-case-two-clear')).toMatchObject({ shopPrice: 999, stock: 'in' })
    expect((await variant('iphone-air-256-gb'))!.shopPrice).toBeNull()

    await note(page).getByRole('button', { name: t.common.undo }).click()
    await expect(note(page)).toHaveText(t.common.undone)
    await expect(page.locator('[data-done]')).toHaveCount(0)
    expect((await forCustomers()).products.some((p) => p.id === 'test-case-two')).toBe(false)
    expect(await variant('iphone-17-256-gb')).toMatchObject({ shopPrice: null, stock: 'unknown' })
  })

  test('cancel saves nothing', async ({ page }) => {
    await open(page, 'upload')
    const { version } = await data()
    await input(page).setInputFiles(file('94000'))
    await button(page, t.common.cancel).click()
    await expect(page.locator('[data-line]')).toHaveCount(0)
    await page.reload()
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(t.upload.title)
    expect((await data()).version).toBe(version)
  })

  test('the sample file and the exports open, and the exported products change nothing', async ({ page }) => {
    await open(page, 'upload')
    const get = async (name: string | RegExp) => {
      const [download] = await Promise.all([page.waitForEvent('download'), button(page, name).click()])
      const path = await download.path()
      return { name: download.suggestedFilename(), path, rows: readCsv(readFileSync(path, 'utf8')) }
    }
    const sample = await get(t.upload.sample)
    expect(sample.name).toBe('sample.csv')
    expect(sample.rows[0]).toEqual([...columns])
    expect(sample.rows.length).toBeGreaterThan(1)

    const { catalog } = await data()
    const counts = { products: catalog.variants.length, offers: catalog.offers.length, slides: catalog.slides.length, shop: 1 }
    for (const [kind, count] of Object.entries(counts)) {
      const { name, rows } = await get(new RegExp(`^Download: ${t.upload.files[kind]}\\b`))
      expect(name).toBe(`${kind}-${day()}.csv`)
      expect(rows, kind).toHaveLength(count + 1)
      expect(rows.every((r) => r.length === rows[0]!.length), kind).toBe(true)
    }
    for (const kind of ['fits', 'plans']) await expect(button(page, new RegExp(`^Download: ${t.upload.files[kind]}.*Empty now`))).toBeDisabled()

    const products = await get(/^Download: Products and prices\b/)
    expect(products.rows.flat().join()).not.toMatch(/Test Staff|pbkdf2/)
    await input(page).setInputFiles(products.path)
    await expect(button(page, `The same ${counts.products}`)).toBeVisible()
    await expect(page.locator('[data-line]:not([data-result=same])')).toHaveCount(0)
    await expect(page.getByText(t.upload.nothing)).toBeVisible()
    await expect(button(page, /^Save/)).toHaveCount(0)
  })
})

test.describe('offers', () => {
  const tell = (page: Page) => page.getByRole('switch', { name: t.offers.tell })
  const label = (page: Page, name: string) => page.getByLabel(name, { exact: true })

  test('a new offer: off at first, with warnings and a worked EMI, then on the product page', async ({ page }) => {
    await open(page, 'offers')
    await page.getByRole('link', { name: t.offers.add }).click()
    await expect(tell(page)).toHaveAttribute('aria-checked', 'false')
    await expect(tell(page)).toBeDisabled()
    await label(page, t.offers.name).fill('Test offer')
    await label(page, t.offers.months).fill('10')
    await label(page, t.offers.rate).fill('12.5')
    await page.getByRole('searchbox', { name: t.offers.findProduct }).fill('iphone 17')
    await page.getByRole('checkbox', { name: 'iPhone 17', exact: true }).check()
    await label(page, t.offers.where).selectOption('this_shop')
    await label(page, t.offers.start).fill(day())
    await expect(tell(page)).toBeEnabled()
    await expect(tell(page)).toHaveAttribute('aria-checked', 'false')
    const warnings = page.locator('[data-warning]')
    await expect(warnings.filter({ hasText: t.offers.noEnd })).toBeVisible()
    await expect(warnings.filter({ hasText: t.offers.noFee })).toBeVisible()
    await expect(warnings.filter({ hasText: t.offers.noDown })).toBeVisible()

    await label(page, t.offers.down).fill('25')
    const { amount: price } = (await variant('iphone-17-256-gb'))!.brandPrice!
    const statement = page.locator('[data-example] [data-statement]')
    const line = (name: string) => statement.locator('dl > div').filter({ has: page.locator('dt').getByText(name, { exact: true }) }).locator('dd')
    for (const rate of [12.5, 0]) {
      await label(page, t.offers.rate).fill(String(rate))
      const a = workOutEmi(price, { downPaymentPercent: 25, months: 10, yearlyRatePercent: rate, fee: null, payAtEndPercent: null, cashback: null })
      await expect(line(texts.en.interest)).toHaveText(rupees(a.interest!))
      await expect(line(texts.en.monthlyEmi)).toHaveText(`${rupees(a.monthly)} ${texts.en.approx}`)
      await expect(line(texts.en.downPayment)).toHaveText(rupees(a.downPayment))
      await expect(line(texts.en.loanAmount)).toHaveText(rupees(a.loan))
      await expect(line(texts.en.lenderFee)).toHaveText(texts.en.askShop)
      await expect(line(texts.en.totalAmount)).toHaveText(`${rupees(a.total)}plus fee`)
    }
    await expect(statement).toContainText('Apple India price')
    await expect(statement).toContainText(texts.en.askShopPrice)
    await expect(statement).toContainText('This is an estimate. The lender decides the loan.')
    await quality(page)
    await shot(page, 'offer-new', true)
    await language(page, 'te')
    await shot(page, 'offer-new-telugu', true)
    await language(page, 'en')

    // With no down payment it can be kept, but not shown to customers.
    const { version } = await data()
    await label(page, t.offers.down).fill('')
    await tell(page).click()
    await saveButton(page).click()
    await expect(page.getByRole('alert')).toContainText(t.common.problems.noDownPayment)
    expect((await data()).version).toBe(version)

    // Saved, but switched off: customers get nothing of it.
    await label(page, t.offers.down).fill('25')
    await tell(page).click()
    await expect(tell(page)).toHaveAttribute('aria-checked', 'false')
    await saveButton(page).click()
    const row = page.locator('[data-offer=test-offer]')
    const listed = () => page.getByRole('searchbox', { name: t.offers.search }).fill('test offer')
    await listed()
    await expect(row).toContainText(t.offers.notSeen)
    await expect(row).toContainText(t.offers.why.off)
    await expect(row.locator('[data-warning]')).toHaveText(new RegExp(t.offers.noEndNoFee))
    const seen = async () => (await forCustomers()).offers.find((o) => o.id === 'test-offer')
    expect(await seen()).toBeUndefined()

    await row.getByRole('link').click()
    await tell(page).click()
    await saveButton(page).click()
    await listed()
    await expect(row.getByText(t.offers.seen, { exact: true })).toBeVisible()
    expect(await seen()).toMatchObject({ label: 'Test offer', okToTell: true })
    expect(await seen()).not.toHaveProperty('toBeConfirmed')
    const other = await customer(page, '/p/iphone-17?offer=test-offer')
    const radio = other.getByRole('radio', { name: '10 months 25% down payment, 0% yearly interest' })
    await expect(radio).toBeChecked()
    await expect(other.locator('[data-offer-details]')).toContainText(texts.en.askLastDate)
    await expect(other.locator('[data-offer-details]')).toContainText(texts.en.askFee)
  })

  test('an offer that works only on the brand\'s own site cannot be switched on', async ({ page }) => {
    await open(page, 'offers/s26-full-card-8000')
    await expect(tell(page)).toBeDisabled()
    await expect(page.getByText(t.offers.tellElsewhere)).toBeVisible()

    // Moving a live offer there switches it off.
    await open(page, 'offers/bajaj-0-0-9')
    await expect(tell(page)).toHaveAttribute('aria-checked', 'true')
    await label(page, t.offers.where).selectOption('brand_site_only')
    await expect(tell(page)).toHaveAttribute('aria-checked', 'false')
    await expect(tell(page)).toBeDisabled()
    await expect(page.locator('[data-turned-off]')).toContainText(t.offers.turnedOff)

    // The server refuses it too.
    const offer = start!.offers.find((o) => o.id === 's26-full-card-8000')!
    const answer = await save([change('offers', { ...offer, okToTell: true })])
    expect([answer.status, (await answer.json()).problems]).toEqual([422, ['okToTellElsewhere']])
  })
})

test.describe('banner', () => {
  const slides = [
    ['iphone-17-no-interest', 'iPhone 17 on EMI, with no interest.'],
    ['iphone-17-ways-to-pay', 'iPhone 17. Choose how you want to pay.'],
    ['what-fits', 'Cases, chargers and more for your phone.'],
    ['galaxy-s26', 'Galaxy S26. Work out your EMI.'],
  ] as const
  const onHome = (page: Page) => page.locator('[data-slide]').evaluateAll((all) => all.map((e) => e.getAttribute('data-slide')))

  test('new words show in the preview at once, and on the home page after saving', async ({ page }) => {
    await open(page, 'banner')
    await page.getByRole('link', { name: slides[1][1] }).click()
    await page.getByLabel(t.banner.wordsEn).fill('Test words for iPhone 17.')
    await page.getByLabel(t.banner.buttonEn).fill('Test button')
    const preview = page.locator('[data-preview]')
    await expect(preview).toContainText('Test words for iPhone 17.')
    await expect(preview).toContainText('Test button')
    const other = await customer(page, '/')
    await expect(other.locator('[data-slide=iphone-17-ways-to-pay]')).toContainText(slides[1][1])
    await saveButton(page).click()
    await expect(page.locator('[data-row=iphone-17-ways-to-pay]').getByRole('heading')).toHaveText('Test words for iPhone 17.')
    await other.reload()
    await expect(other.locator('[data-slide=iphone-17-ways-to-pay]')).toContainText('Test words for iPhone 17.')
    await expect(other.locator('[data-slide=iphone-17-ways-to-pay]')).toContainText('Test button')
  })

  test('order, hide and dates', async ({ page }) => {
    const [one, two, fits, galaxy] = slides
    await open(page, 'banner')
    // The third waits for accessories in the list.
    await expect(page.locator('[data-row=what-fits]')).toContainText(t.banner.why.noType)
    const other = await customer(page, '/')
    expect(await onHome(other)).toEqual([one[0], two[0], galaxy[0]])

    await button(page, `${t.banner.down}: ${one[1]}`).click()
    await expect(page.locator('[data-row]').first()).toHaveAttribute('data-row', two[0])
    await other.reload()
    await expect.poll(() => onHome(other)).toEqual([two[0], one[0], galaxy[0]])

    await expect(note(page)).toContainText(t.common.saved)
    await button(page, `${t.common.hide}: ${two[1]}`).click()
    await expect(page.locator(`[data-row=${two[0]}]`)).toContainText(t.banner.why.hidden)
    await other.reload()
    await expect.poll(() => onHome(other)).toEqual([one[0], galaxy[0]])

    const dates = async (from: string, to: string, why: string) => {
      await page.getByRole('link', { name: galaxy[1] }).click()
      await page.getByLabel(t.banner.start, { exact: true }).fill(from)
      await page.getByLabel(t.banner.end, { exact: true }).fill(to)
      await expect(page.locator('main [data-warning]').filter({ hasText: why })).toBeVisible()
      await saveButton(page).click()
      await expect(page.locator(`[data-row=${galaxy[0]}]`)).toContainText(why)
      await other.reload()
      await other.locator('[data-slide]').first().waitFor()
      expect(await onHome(other)).toEqual([one[0]])
    }
    await dates(day(-2), day(-1), t.banner.why.ended)
    await dates(day(1), '', t.banner.why.notStarted)
    expect(fits[0]).toBe('what-fits')
  })

  test('a picture is made small, sent and shown', async ({ page }) => {
    await open(page, 'banner/galaxy-s26')
    const made = await page.evaluate(() => {
      const canvas = document.createElement('canvas')
      canvas.width = 2600
      canvas.height = 1500
      const pen = canvas.getContext('2d')!
      for (let i = 0; i < 4000; i++) {
        pen.fillStyle = `hsl(0 0% ${(i * 37) % 100}%)`
        pen.fillRect((i * 733) % 2600, (i * 419) % 1500, 20 + (i % 90), 20 + (i % 70))
      }
      return canvas.toDataURL('image/png').split(',')[1]!
    })
    const buffer = Buffer.from(made, 'base64')
    expect(buffer.length).toBeGreaterThan(120_000)
    await page.locator('input[type=file]').setInputFiles({ name: 'test.png', mimeType: 'image/png', buffer })
    // The slide's phone photos are there until the picture has been sent.
    const picture = page.locator('[data-preview] img[src^="/pictures/"]')
    await expect(picture).toHaveAttribute('src', /^\/pictures\/[a-z0-9]+\.webp$/)
    await expect(page.locator('[data-preview] img')).toHaveCount(1)
    const address = (await picture.getAttribute('src'))!
    const served = await fetch(site() + address)
    expect(served.status).toBe(200)
    expect(served.headers.get('content-type')).toBe('image/webp')
    expect((await served.arrayBuffer()).byteLength).toBeLessThan(120_000)
    await saveButton(page).click()
    await expect(page.locator('[data-row=galaxy-s26] img')).toHaveAttribute('src', address)
    const other = await customer(page, '/')
    const shown = other.locator('[data-slide=galaxy-s26] img')
    await expect(shown).toHaveAttribute('src', address)
    await expect.poll(() => shown.evaluate((e) => (e as HTMLImageElement).naturalWidth)).toBeGreaterThan(700)
  })

  test('slide 1 can use only cleared offers with 0 interest', async ({ page }) => {
    // One with interest, one switched off and one that has ended must all stay out of the list.
    const good = start!.offers.find((o) => o.id === 'bajaj-0-0-24')!
    const bad: Offer[] = [
      { ...good, id: 'test-interest', label: 'Test interest', yearlyRatePercent: 10 },
      { ...good, id: 'test-off', label: 'Test off', okToTell: false },
      { ...good, id: 'test-over', label: 'Test over', start: day(-5), end: day(-1) },
      { ...good, id: 'test-rate-unknown', label: 'Test rate unknown', yearlyRatePercent: null },
    ]
    expect((await save(bad.map((o) => change('offers', o)))).status).toBe(200)
    await open(page, 'banner/iphone-17-no-interest')
    const values = await page.getByLabel(t.banner.offer, { exact: true }).locator('option').evaluateAll((all) => all.map((e) => (e as HTMLOptionElement).value))
    expect(values.filter(Boolean).sort()).toEqual(['0-0-9', '0-0-12', '20-0-12', '33-0-12', '33-0-16', '0-0-18', '0-0-24', '4-0-23', '8-0-22', '13-0-21', '17-0-20'].map((s) => `bajaj-${s}`).sort())
    const slide = start!.slides.find((s) => s.id === 'iphone-17-no-interest')!
    const answer = await save([change('slides', { ...slide, link: { to: 'offer', id: 'test-interest', productId: 'iphone-17' } })])
    expect([answer.status, (await answer.json()).problems]).toEqual([422, ['slideOffer']])
  })
})

test('shop: WhatsApp needs + and the country code, and then the quote button works', async ({ page }) => {
  await open(page, 'shop')
  const { version } = await data()
  const whatsapp = page.getByLabel(t.shop.whatsapp)
  await whatsapp.fill('07700 900123')
  await saveButton(page).click()
  await expect(page.getByRole('alert')).toContainText(t.shop.badWhatsapp)
  await quality(page)
  expect((await data()).version).toBe(version)
  const other = await customer(page, '/p/iphone-17')
  const quote = other.getByRole('link', { name: texts.en.sendQuote })
  await expect(other.getByRole('main').getByRole('button', { name: texts.en.callShop })).toBeDisabled()
  await expect(quote).toHaveCount(0)

  // A number kept for films. It belongs to nobody.
  await whatsapp.fill('+44 7700 900123')
  await saveButton(page).click()
  await expect(note(page)).toContainText(t.common.saved)
  await other.reload()
  await expect(quote).toHaveAttribute('href', /^https:\/\/wa\.me\/447700900123\?text=/)

  await note(page).getByRole('button', { name: t.common.undo }).click()
  await expect(whatsapp).toHaveValue('')
  await other.reload()
  await expect(other.getByRole('main').getByRole('button', { name: texts.en.callShop })).toBeVisible()
  await expect(quote).toHaveCount(0)
})

test('two people at once: the second is told, keeps what was typed, and can save again', async ({ page, browser }) => {
  await open(page, 'products/iphone-17')
  await page.getByLabel(t.products.staffNote).fill('Typed by the second person')

  const first = await browser.newContext()
  const theirs = await first.newPage()
  await open(theirs, 'products')
  await find(theirs, 'iphone 17')
  await theirs.getByRole('group', { name: `Stock of ${iphone}` }).getByRole('button', { name: 'Low' }).click()
  await expect(note(theirs)).toContainText(t.common.saved)
  await first.close()

  await saveButton(page).click()
  await expect(page.getByRole('alert')).toHaveText(t.common.changed)
  await expect(page.getByLabel(t.products.staffNote)).toHaveValue('Typed by the second person')
  await expect(page.getByRole('group', { name: /^Stock of/ }).getByRole('button', { name: 'Low' })).toHaveAttribute('aria-pressed', 'true')
  const row = async () => (await data()).catalog.variants.find((v) => v.id === 'iphone-17-256-gb')!
  expect((await row()).staffNote).toBeNull()

  await saveButton(page).click()
  await expect(note(page)).toContainText(t.common.saved)
  expect(await row()).toMatchObject({ staffNote: 'Typed by the second person', stock: 'low' })
})

test.describe('quotes', () => {
  const q = t.quotes
  /** A real press of the button on the customers' site, with WhatsApp's address blocked. Gives the message. */
  async function sendQuote(page: Page) {
    const { shop } = (await data()).catalog
    expect((await save([change('shop', { ...shop, whatsapp: '+44 7700 900123' })])).status).toBe(200)
    const other = await customer(page, '/p/iphone-17')
    await other.context().route('https://wa.me/**', (route) => route.fulfill({ body: 'WhatsApp' }))
    const link = other.getByRole('link', { name: texts.en.sendQuote })
    const message = new URL((await link.getAttribute('href'))!).searchParams.get('text')!
    const [answer] = await Promise.all([other.waitForResponse('**/api/quotes'), link.click()])
    expect(answer.status()).toBe(201)
    return message
  }
  const card = (page: Page, code: string) => page.locator(`[data-quote="${code.replace(' ', '')}"]`)
  const search = (page: Page) => page.getByRole('searchbox', { name: q.search })

  test('from the customer\'s press to bought, with a note, and into the monthly count', async ({ page }) => {
    const message = await sendQuote(page)
    const code = message.slice(-7)
    await open(page, 'quotes')
    const mine = card(page, code)
    await expect(page.locator('[data-quote]').first()).toHaveAttribute('data-quote', code.replace(' ', ''))
    await expect(mine).toContainText(iphone)
    await expect(mine).toContainText(q.neverSent)
    await expect(mine).toContainText(texts.en.estimate)
    await expect(mine.getByRole('group', { name: q.steps }).getByRole('button')).toHaveText([q.step.received])
    await expect(mine.getByRole('button', { name: q.addNote })).toHaveCount(0)
    await quality(page)
    await shot(page, 'quotes', true)

    // The whole message can be pasted, and small letters are fine.
    await search(page).fill(message)
    await expect(page.locator('[data-quote]')).toHaveCount(1)
    await search(page).fill(code.toLowerCase().replace(' ', ''))
    await expect(mine).toBeVisible()

    await mine.getByRole('button', { name: q.step.received }).click()
    await expect(mine).not.toContainText(q.neverSent)
    await expect(mine).toContainText(`${q.step.received}: Test Staff`)
    await mine.getByRole('button', { name: q.step.called, exact: true }).click()
    await expect(mine.getByRole('button', { name: q.step.received })).toBeDisabled()
    await mine.getByRole('button', { name: q.step.not_interested }).click()
    await expect(mine.getByRole('button', { name: q.step.not_interested })).toHaveAttribute('aria-pressed', 'true')
    await mine.getByRole('button', { name: q.step.not_interested }).click()
    await expect(mine.getByRole('button', { name: q.step.not_interested })).toHaveAttribute('aria-pressed', 'false')

    await mine.getByRole('button', { name: q.addNote }).click()
    const box = mine.getByLabel(q.note, { exact: true })
    await expect(box).toBeFocused()
    await expect(mine).toContainText('Do not type ID, card or bank details')
    await box.fill('Card 4111 1111 1111 1111')
    await mine.getByRole('button', { name: q.saveNote }).click()
    await expect(mine.getByRole('alert').filter({ hasText: q.noteProblems.number })).toBeVisible()
    await quality(page)
    await box.fill('Wants blue. Comes on Sunday.')
    await mine.getByRole('button', { name: q.saveNote }).click()
    await expect(mine).toContainText('Note: Wants blue. Comes on Sunday.')

    await mine.getByRole('button', { name: q.step.bought }).click()
    await expect(mine).toContainText(`${q.step.bought}: Test Staff`)
    await mine.getByText(q.allAmounts).click()
    await expect(mine.locator('[data-statement]')).toContainText('₹99,900')
    await quality(page)
    await mine.getByText(q.allAmounts).click()
    await shot(page, 'quote-bought', true)

    // It is all still there after opening the page again.
    await page.reload()
    await expect(mine).toContainText('Wants blue')
    await page.getByRole('link', { name: q.countTitle }).click()
    const month = page.locator('[data-month]').first()
    await expect(month).toHaveAttribute('data-month', day().slice(0, 7))
    for (const what of ['received', 'called', 'bought'] as const) await expect(month.locator('dl > div').filter({ hasText: q.counted[what] }).locator('dd')).toHaveText('1')
    await expect(month.getByRole('listitem')).toHaveText(['iPhone 171'])
    await quality(page)
    await shot(page, 'quotes-count')
  })

  test('to follow up, a code nobody has, and a server that does not answer', async ({ page }) => {
    const code = (await sendQuote(page)).slice(-7)
    await open(page, 'quotes')
    await button(page, q.open).click()
    await expect(page.getByText(q.noneOpen)).toBeVisible()
    await button(page, q.all).click()
    await card(page, code).getByRole('button', { name: q.step.received }).click()
    await expect(card(page, code)).toContainText('Test Staff')
    await button(page, q.open).click()
    await expect(page.locator('[data-quote]')).toHaveCount(1)
    await search(page).fill('222 222')
    await expect(page.getByText(q.notFound)).toBeVisible()
    await quality(page)

    await search(page).fill('')
    await expect(card(page, code)).toBeVisible()
    await page.route('**/api/staff/quotes**', (route) => route.abort())
    await page.route('**/api/staff/quotes/**', (route) => route.abort())
    await card(page, code).getByRole('button', { name: q.step.called, exact: true }).click()
    await expect(card(page, code).getByRole('alert').filter({ hasText: t.common.offline })).toBeVisible()
    await button(page, q.refresh).click()
    await expect(page.getByText(q.failed)).toBeVisible()
    await page.unrouteAll()
    await button(page, texts.en.tryAgain).click()
    await expect(page.getByText(q.failed)).toHaveCount(0)
    await expect(card(page, code)).toBeVisible()
  })
})

test('chats: a customer\'s question is there, without private numbers, and an answer can be marked as wrong', async ({ page }) => {
  const w = t.chats
  const other = await customer(page, '/')
  await other.getByRole('button', { name: texts.en.assistant }).click()
  const say = async (words: string, answer: string) => {
    await other.getByRole('textbox', { name: texts.en.chat.label }).fill(words)
    await other.keyboard.press('Enter')
    await expect(other.getByRole('dialog')).toContainText(answer)
  }
  await say('iPhone 17 EMI? My number is 98765 43210', '₹11,100 approx. each month')
  await say('Say something wrong', texts.en.chat.fixed.ask)

  await open(page, 'chats')
  const chat = page.locator('[data-chat]').first()
  await expect(chat).toContainText('iPhone 17 EMI? My number is [•••]')
  await expect(chat).toContainText(w.products('iPhone 17'))
  await expect(chat).toContainText(w.kinds.ask)
  await expect(chat).not.toContainText('98765')
  await expect(chat).not.toContainText('₹1 a month')
  const first = chat.locator('[data-message]').first()
  await first.getByRole('button', { name: w.mark }).click()
  await expect(first.getByRole('button', { name: w.marked })).toHaveAttribute('aria-pressed', 'true')
  await expect(first).toContainText('Test Staff')
  await quality(page)
  await shot(page, 'chats', true)

  await button(page, w.wrong).click()
  await expect(page.locator('[data-chat]')).toHaveCount(1)
  await first.getByRole('button', { name: w.marked }).click()
  await button(page, w.refresh).click()
  await expect(page.getByText(w.noneWrong)).toBeVisible()
  await page.route('**/api/staff/chats**', (route) => route.abort())
  await button(page, w.all).click()
  await expect(page.getByText(w.failed)).toBeVisible()
  await page.unrouteAll()
  await button(page, texts.en.tryAgain).click()
  await expect(chat).toContainText('iPhone 17 EMI?')
})
