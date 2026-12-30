import AxeBuilder from '@axe-core/playwright'
import type { ChatAnswer } from '../lib/assistant.ts'
import { texts } from '../text/index.ts'
import { expect, test, type Page } from './test.ts'

const samples = 'http://127.0.0.1:5182'
const t = texts.en.chat
const panel = (page: Page) => page.getByRole('dialog')
const field = (page: Page) => panel(page).getByRole('textbox')
const card = (page: Page) => page.locator('[data-answer-card]')
const opener = (page: Page, name: string = texts.en.assistant) => page.getByRole('button', { name })
async function openPanel(page: Page, url = '/', name?: string) {
  await page.goto(url)
  await opener(page, name).click()
  await expect(field(page)).toBeFocused()
}
const emi = { variant: 'iphone-17-256-gb', choice: { variant: 'iphone-17-256-gb', offer: 'bajaj-0-0-24', custom: null, estimateMonths: null, exchange: false, items: [] } }
/** Gives ready answers in place of the server, and keeps what was sent. */
async function ready(page: Page, make: (text: string, n: number) => Partial<ChatAnswer> | number) {
  const sent: { chat: string | null; text: string; language: string }[] = []
  await page.route('**/api/chat', async (route) => {
    const body = route.request().postDataJSON()
    sent.push(body)
    const answer = make(body.text, sent.length)
    if (typeof answer === 'number') return route.fulfill({ status: answer, json: {} })
    return route.fulfill({ json: { chat: '11111111-1111-4111-8111-111111111111', question: body.text, hidden: false, answer: 'Hello.', kind: 'answer', call: false, cards: [], ...answer } })
  })
  return sent
}
async function quality(page: Page) {
  await panel(page).evaluate(async (e) => { await document.fonts.ready; await Promise.all(e.getAnimations({ subtree: true }).filter((a) => a.effect?.getTiming().iterations !== Infinity).map((a) => a.finished.catch(() => {}))) })
  const found = await panel(page).evaluate((root) => {
    const all = [...root.querySelectorAll('*')].filter((e) => (e as HTMLElement).checkVisibility?.() && !e.closest('svg'))
    const box = root.getBoundingClientRect()
    return {
      small: all.filter((e) => e.matches('button, a, textarea')).map((e) => ({ b: e.getBoundingClientRect(), html: e.outerHTML.slice(0, 90) })).filter(({ b }) => b.width < 47.99 || b.height < 47.99).map((x) => x.html),
      print: all.filter((e) => !e.closest('.sr-only') && parseFloat(getComputedStyle(e).fontSize) < 14).map((e) => e.outerHTML.slice(0, 90)),
      strange: [...new Set(all.flatMap((e) => [getComputedStyle(e).color, getComputedStyle(e).backgroundColor, getComputedStyle(e).borderTopColor]).flatMap((c) => [...c.matchAll(/rgba?\((\d+, \d+, \d+)(?:, ([\d.]+))?\)/g)]).filter((m) => m[2] !== '0').map((m) => m[1]!))].filter((c) => !['255, 255, 255', '17, 17, 17', '92, 92, 96', '244, 244, 245'].includes(c)),
      sideways: [...root.querySelectorAll('[role=log]')].map((e) => e.scrollWidth - e.clientWidth),
      inside: box.left >= 0 && box.top >= 0 && box.right <= innerWidth && box.bottom <= innerHeight,
    }
  })
  const axe = await new AxeBuilder({ page }).include('[data-assistant]').analyze()
  expect({ ...found, axe: axe.violations.map((v) => `${v.id}: ${v.nodes[0]?.html}`) }).toEqual({ small: [], print: [], strange: [], sideways: [0], inside: true, axe: [] })
}
const shot = (page: Page, name: string) => page.screenshot({ path: `screenshots/stage-7/assistant-${name}-${test.info().project.name}.png` })

for (const [lang, words] of [['en', texts.en], ['te', texts.te]] as const) {
  test(`${lang}: opens, says it is automated, answers through the server, and the card opens the statement`, async ({ page }) => {
    await openPanel(page, `/?lang=${lang}`, words.assistant)
    await expect(panel(page)).toContainText(words.chat.hello)
    await quality(page)
    await shot(page, lang === 'te' ? 'open-telugu' : 'open')

    await field(page).fill(lang === 'te' ? 'iPhone 17 EMI 24 నెలలకు ఎంత?' : 'iPhone 17 EMI for 24 months?')
    await field(page).press('Enter')
    await expect(field(page)).toHaveValue('')
    await expect(card(page)).toContainText('₹4,163')
    await expect(card(page)).toContainText(words.estimate)
    await expect(panel(page)).toContainText(lang === 'te' ? 'నెలకు ₹4,163 approx., 24 నెలలు' : '₹4,163 approx. each month for 24 months')
    await quality(page)
    await shot(page, lang === 'te' ? 'answer-telugu' : 'answer')

    await card(page).getByRole('button').click()
    await expect(panel(page)).toHaveCount(0)
    await expect(page).toHaveURL(/\/p\/iphone-17\?.*offer=bajaj-0-0-24/)
    await expect(page.locator('#statement')).toBeFocused()
    await expect(page.locator('[data-statement]')).toBeInViewport()
    await expect(page.locator('[data-statement]')).toContainText('₹4,163')
    await expect(page.locator('[data-bar]')).toContainText('₹4,163')

    // The chat is still there.
    await opener(page, words.assistant).click()
    await expect(card(page)).toContainText('₹4,163')
  })
}

test('cards open custom amounts and simple estimates on the page, also when that page is already open', async ({ page }) => {
  const cards = [
    { ...emi, choice: { ...emi.choice, offer: 'bajaj-0-0-9', custom: { down: 20000, months: 10 } } },
    { variant: 'galaxy-s26-ultra-512-gb', choice: { variant: 'galaxy-s26-ultra-512-gb', offer: null, custom: null, estimateMonths: 18, exchange: false, items: [] } },
  ]
  await ready(page, (_, n) => ({ cards: [cards[n - 1] ?? emi] }))
  await openPanel(page, '/p/iphone-17')
  const ask = async (n: number) => {
    await field(page).fill('more')
    await field(page).press('Enter')
    await expect(card(page)).toHaveCount(n)
    const amount = (await card(page).nth(n - 1).locator('.text-emi').textContent())!
    await card(page).nth(n - 1).getByRole('button').click()
    await expect(page.locator('[data-statement]')).toContainText(amount)
    await expect(page.locator('[data-bar]')).toContainText(amount)
    return amount
  }
  expect(await ask(1)).toBe('₹7,990')
  await opener(page).click()
  expect(await ask(2)).toBe('₹9,000')
  await expect(page.getByRole('radio', { name: '512 GB' })).toBeChecked()
  await opener(page).click()
  expect(await ask(3)).toBe('₹4,163')
})

test('sample products say so on their card', async ({ page }) => {
  await ready(page, () => ({ answer: 'Sample Watch C is ₹30,000.', cards: [{ variant: 'sample-watch-c-1', choice: null }] }))
  await openPanel(page, samples)
  await field(page).fill('watch?')
  await field(page).press('Enter')
  await expect(card(page)).toContainText('SAMPLE')
  await expect(card(page)).toContainText('₹30,000')
  await quality(page)
  await shot(page, 'sample')
})

test('hides a private number before it leaves the browser', async ({ page }) => {
  const sent = await ready(page, () => ({}))
  await openPanel(page)
  await field(page).fill('My Aadhaar is 2345 6789 0123, iPhone 17 EMI?')
  await field(page).press('Enter')
  await expect(panel(page)).toContainText(t.hidden)
  expect(sent).toEqual([{ chat: null, text: 'My Aadhaar is [•••], iPhone 17 EMI?', language: 'en' }])
  await expect(panel(page)).not.toContainText('2345')
  await shot(page, 'private')
})

test('shows the call button when it has no answer, and stops when the chat is full', async ({ page }) => {
  const sent = await ready(page, (_, n) => (n === 1 ? { kind: 'ask', answer: t.fixed.ask, call: true } : { kind: 'full', answer: t.fixed.full, call: true }))
  await openPanel(page)
  await field(page).fill('Colours?')
  await panel(page).getByRole('button', { name: t.send }).click()
  await expect(panel(page)).toContainText(t.fixed.ask)
  await expect(panel(page).getByRole('button', { name: texts.en.callShop })).toHaveCount(1)
  await quality(page)
  await shot(page, 'ask-shop')
  await field(page).fill('And now?')
  await field(page).press('Enter')
  await expect(panel(page)).toContainText(t.fixed.full)
  expect(sent[1]!.chat).toBe('11111111-1111-4111-8111-111111111111')
  await expect(field(page)).toBeDisabled()
  await panel(page).getByRole('button', { name: t.fresh }).click()
  await expect(field(page)).toBeEnabled()
  await expect(panel(page)).not.toContainText(t.fixed.full)
  await field(page).fill('Hi')
  await field(page).press('Enter')
  await expect.poll(() => sent.length).toBe(3)
  expect(sent[2]!.chat).toBeNull()
})

test('keeps the question when it could not be sent, or when there are too many', async ({ page }) => {
  await ready(page, (_, n) => (n === 1 ? 500 : n === 2 ? 429 : {}))
  await openPanel(page)
  await field(page).fill('iPhone 17?')
  for (const message of [t.failed, t.slow]) {
    await field(page).press('Enter')
    await expect(panel(page)).toContainText(message)
    await expect(field(page)).toHaveValue('iPhone 17?')
  }
  await field(page).press('Enter')
  await expect(panel(page)).toContainText('Hello.')
  await expect(panel(page)).not.toContainText(t.slow)
})

test('works by keyboard: Escape closes it, focus comes back, and Shift with Enter makes a new line', async ({ page }) => {
  await page.goto('/')
  await opener(page).focus()
  await page.keyboard.press('Enter')
  await expect(field(page)).toBeFocused()
  await page.keyboard.type('one')
  await page.keyboard.press('Shift+Enter')
  await page.keyboard.type('two')
  await expect(field(page)).toHaveValue('one\ntwo')
  // Tab stays inside the panel.
  for (let i = 0; i < 12; i++) {
    await page.keyboard.press('Tab')
    expect(await page.evaluate(() => !!document.activeElement?.closest('[data-assistant]'))).toBe(true)
  }
  await page.keyboard.press('Escape')
  await expect(panel(page)).toHaveCount(0)
  await expect(opener(page)).toBeFocused()
})

test('is glass, and fits a narrow phone and a low screen in both languages', async ({ page }) => {
  await ready(page, () => ({ answer: 'iPhone 17: ₹4,163 for 24 months.', cards: [emi], call: true }))
  for (const size of [{ width: 320, height: 640 }, { width: 740, height: 360 }]) for (const lang of ['en', 'te'] as const) {
    await page.setViewportSize(size)
    await openPanel(page, `/?lang=${lang}`, texts[lang].assistant)
    expect(await panel(page).evaluate((e) => [...e.querySelectorAll('[data-glass], [data-glass] *')].some((x) => getComputedStyle(x).backdropFilter !== 'none'))).toBe(true)
    await field(page).fill('EMI?')
    await field(page).press('Enter')
    await expect(card(page)).toBeVisible()
    await quality(page)
  }
})

test('customers are never sent the key or the rules', async ({ page }) => {
  const files: Promise<string>[] = []
  page.on('response', (r) => { if (/\.js|\/$/.test(r.url())) files.push(r.text()) })
  await openPanel(page)
  const all = (await Promise.all(files)).join('\n')
  expect(all).toContain(t.hello)
  for (const secret of ['You are the automated assistant of', 'x-api-key', 'OPENROUTER', 'openrouter.ai', 'not-a-real-key', 'claude-haiku']) expect(all.includes(secret), secret).toBe(false)
})
