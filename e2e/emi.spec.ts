import { readdirSync, readFileSync } from 'node:fs'
import { type Page, type Route, expect, test } from './test.ts'

const samples = 'http://127.0.0.1:5182'
const shop = async (page: Page) => ((await (await page.request.get('/api/catalog')).json()) as { shop: { whatsapp: string | null; sample: boolean } }).shop
const statement = (page: Page) => page.locator('[data-statement]')
const line = (page: Page, name: string) => statement(page).locator('dl > div').filter({ has: page.getByText(name, { exact: true }) }).locator('dd')
const bar = (page: Page) => page.locator('[data-bar] [data-amount]')

test.beforeEach(({ page }) => { page.on('pageerror', (error) => { throw error }) })

test('a real offer fills the bar, the statement and the chart', async ({ page }) => {
  await page.goto('/p/iphone-17')
  await expect(bar(page)).toHaveAttribute('data-amount', '₹11,100')
  await page.getByRole('radio', { name: '12 months 20% down' }).click()
  await expect(bar(page)).toHaveAttribute('data-amount', '₹6,660')
  for (const [name, value] of Object.entries({ 'Product price': '₹99,900', 'Down payment': '₹19,980', 'Loan amount': '₹79,920', 'Monthly EMI': '₹6,660 approx.', Months: '12', Interest: '₹0', "Lender's fee": 'Ask the shop', 'Total EMI': '₹79,920', 'Total amount': '₹99,900plus fee' }))
    await expect(line(page, name)).toHaveText(value)
  await expect(page.locator('[data-chart=bar]')).toContainText('₹0 interest')
  await expect(page.locator('[data-chart=bar]')).toContainText('12 months x ₹6,660')
  await expect(statement(page)).toContainText('This is an estimate. The lender decides the loan.')
  await expect(statement(page)).not.toContainText('last month')
})

test('moving away from an offer says so, names the nearest one, and leads back', async ({ page }) => {
  await page.goto('/p/iphone-17')
  const down = page.getByRole('textbox', { name: 'Down payment' })
  await down.fill('20000')
  await expect(page.locator('[data-custom]')).toContainText('Custom estimate')
  await expect(page.locator('[data-custom]')).toContainText('9 months, 0% down payment')
  await expect(page.getByRole('radiogroup', { name: 'Offer' }).getByRole('radio', { checked: true })).toHaveCount(0)
  await expect(line(page, 'Loan amount')).toHaveText('₹79,900')
  // Typing a real offer's own numbers is that offer again.
  for (let i = 0; i < 3; i++) await page.getByRole('slider', { name: 'Months' }).press('ArrowRight')
  await down.fill('19980')
  await expect(page.locator('[data-custom]')).toHaveCount(0)
  await expect(page.getByRole('radio', { name: '12 months 20% down' })).toBeChecked()
  await down.fill('30000')
  await page.getByRole('button', { name: 'Use this offer' }).click()
  await expect(page.locator('[data-custom]')).toHaveCount(0)
})

test('the sliders: 500 up to 80%, 6 to 24 months, and 0 to 30% interest', async ({ page }) => {
  await page.goto('/p/iphone-17')
  const down = page.getByRole('slider', { name: 'Down payment' })
  await down.press('ArrowRight')
  await expect(page.getByRole('textbox', { name: 'Down payment' })).toHaveValue('500')
  await down.press('End')
  await expect(page.getByRole('textbox', { name: 'Down payment' })).toHaveValue('79500')
  const months = page.getByRole('slider', { name: 'Months' })
  await months.press('Home')
  await expect(months).toHaveAttribute('aria-valuetext', '6 months')
  await months.press('ArrowRight')
  await expect(months).toHaveAttribute('aria-valuetext', '7 months')
  await months.press('End')
  await expect(months).toHaveAttribute('aria-valuetext', '24 months')
  const interest = page.getByRole('slider', { name: 'Interest a year' })
  await expect(interest).toHaveAttribute('aria-valuetext', '0%')
  await interest.press('ArrowRight')
  await expect(interest).toHaveAttribute('aria-valuetext', '0.5%')
  await interest.press('End')
  await expect(interest).toHaveAttribute('aria-valuetext', '30%')
})

test('interest changes the amounts, says it is not an offer, and goes back', async ({ page }) => {
  await page.goto('/p/iphone-17?down=0&months=12&rate=12')
  await expect(page.getByRole('slider', { name: 'Interest a year' })).toHaveAttribute('aria-valuetext', '12%')
  await expect(line(page, 'Monthly EMI')).toHaveText('₹8,876 approx.')
  await expect(line(page, 'Interest')).toHaveText('₹6,612')
  await expect(page.locator('[data-custom]')).toContainText('not an offer')
  await expect(page.locator('[data-chart=donut]')).toContainText('₹6,612')
  await page.getByRole('button', { name: 'Use this offer' }).click()
  await expect(line(page, 'Interest')).toHaveText('₹0')
  await expect(page.locator('[data-custom]')).toHaveCount(0)
  // Card offers only: the customer's own numbers stand alone, and one press leads back.
  await page.goto('/p/iphone-duo')
  await page.getByRole('slider', { name: 'Interest a year' }).press('End')
  await expect(page.locator('[data-custom]')).toContainText('not an offer')
  await page.getByRole('button', { name: 'Use this offer' }).click()
  await expect(line(page, 'Interest')).toHaveText('Ask the shop')
})

test('paying the whole price down leaves no EMI, and more than the price is refused', async ({ page }) => {
  await page.goto('/p/iphone-17')
  const down = page.getByRole('textbox', { name: 'Down payment' })
  await down.fill('99900')
  await expect(statement(page)).toContainText('Paid in full today, no EMI')
  await expect(page.locator('[data-bar]')).toContainText('Paid in full today, no EMI')
  await expect(page.locator('[data-chart]')).toHaveCount(0)
  await down.fill('99901')
  await expect(page.getByText('At most ₹99,900, the price')).toBeVisible()
  await down.fill('abc')
  await expect(down).toHaveValue('')
  await down.blur()
  await expect(down).toHaveValue('99900')
})

test('card offers never claim ₹0 interest, and cashback stays separate', async ({ page }) => {
  await page.goto('/p/iphone-17')
  await page.getByRole('radio', { name: 'Monthly, on a credit card' }).click()
  await expect(line(page, 'Monthly EMI')).toHaveText('₹16,650 approx.')
  await expect(line(page, 'Interest')).toHaveText('Ask the shop')
  await expect(line(page, 'Total amount')).toHaveText('₹99,900plus any interest and fee')
  await expect(page.locator('[data-cashback]')).toContainText('Card cashback ₹5,000')
  await expect(page.locator('[data-cashback]')).toContainText('Ask the shop when it is paid')
  await expect(page.locator('main')).not.toContainText('₹0 interest')
  await expect(page.locator('[data-calculator]')).toHaveCount(0)
  await page.getByRole('radio', { name: 'iPhone for Life' }).click()
  await expect(line(page, 'Pay at the end')).toHaveText('₹24,975')
  await expect(line(page, 'Monthly EMI')).toHaveText('₹3,122 approx.')
  await expect(page.locator('main')).not.toContainText('₹0 interest')
  await page.getByRole('radio', { name: 'In full, by card' }).click()
  await expect(line(page, 'Total amount')).toHaveText('₹99,900')
  await expect(line(page, 'Monthly EMI')).toHaveCount(0)
})

test('no cleared offer: a plain estimate that says it is not an offer', async ({ page }) => {
  await page.goto('/p/galaxy-s25?storage=128-gb')
  await expect(page.getByText('Estimate with no interest. Not an offer. Ask the shop which EMI you can get.').first()).toBeVisible()
  await expect(line(page, 'Interest')).toHaveText('Ask the shop')
  await page.getByRole('slider', { name: 'Months' }).press('Home')
  await expect(bar(page)).toHaveAttribute('data-amount', '₹9,667')
  await expect(statement(page)).not.toContainText('₹0 interest')
  await page.getByRole('slider', { name: 'Interest a year' }).press('PageUp')
  await expect(line(page, 'Interest')).toHaveText(/^₹[\d,]+$/)
  await expect(page.locator('main')).toContainText('not an offer')
})

test('interest and a known fee show in the donut and the total', async ({ page }) => {
  await page.goto(`${samples}/p/sample-phone-d`)
  await expect(page.locator('[data-chart=donut]')).toContainText('₹4,628')
  for (const [name, value] of Object.entries({ 'Monthly EMI': '₹6,219 approx.', Interest: '₹4,628', "Lender's fee": '₹500', 'Total EMI': '₹74,628', 'Total amount': '₹75,128' }))
    await expect(line(page, name)).toHaveText(value)
})

test('accessories and plans: today, on the loan, or each month', async ({ page }) => {
  await page.goto(`${samples}/p/sample-phone-a`)
  for (const name of ['Sample Case A', 'Sample Charger B', 'Sample Plan A']) await page.getByRole('checkbox', { name }).click()
  await expect(line(page, 'Sample Case A, paid today')).toHaveText('₹2,000')
  await expect(line(page, 'Total amount')).toHaveText('₹84,500plus fee')
  await expect(page.locator('[data-each-month]')).toContainText('Sample Plan A₹900')
  await page.getByRole('checkbox', { name: 'Put Sample Charger B on the loan' }).click()
  await expect(line(page, 'Loan amount')).toHaveText('₹82,500')
  await expect(line(page, 'Monthly EMI')).toHaveText('₹8,250 approx.')
  await expect(line(page, 'Total amount')).toHaveText('₹84,500plus fee')
})

test('the WhatsApp quote holds everything, in the customer\'s language', async ({ page }) => {
  await page.goto(`${samples}/p/iphone-17`)
  await page.getByRole('radio', { name: '12 months 20% down' }).click()
  const link = page.getByRole('link', { name: 'Send this quote on WhatsApp' })
  const message = async (l = link) => new URL((await l.getAttribute('href'))!)
  const url = await message()
  expect(url.origin + url.pathname).toBe('https://wa.me/447700900123')
  const words = url.searchParams.get('text')!
  for (const part of ['iPhone 17, 256 GB', 'Price: ₹99,900 (Apple India price, December 2026)', 'Down payment: ₹19,980', 'Monthly EMI: ₹6,660', 'Months: 12', "Lender's fee: Ask the shop", 'Offer ends: Ask the shop', 'This is an estimate. The lender decides the loan.'])
    expect(words).toContain(part)
  expect(words).toMatch(/Quote code: [2-9A-HJKMNP-Z]{3} [2-9A-HJKMNP-Z]{3}$/)
  await expect(page.getByText('Sending this shares your WhatsApp number with the shop, so they can call you back.')).toBeVisible()

  await page.getByRole('textbox', { name: 'Down payment' }).fill('25000')
  const changed = (await message()).searchParams.get('text')!
  expect(changed).toContain('Custom estimate')
  expect(changed.slice(-7)).not.toBe(words.slice(-7))

  await page.goto(`${samples}/p/iphone-17?lang=te`)
  const telugu = (await message(page.getByRole('link', { name: 'WhatsApp' }))).searchParams.get('text')!
  expect(telugu).toContain('నెలవారీ EMI: ₹11,100')
  expect(telugu).toContain('ఇది ఒక అంచనా మాత్రమే. లోన్‌పై నిర్ణయం లెండర్‌దే.')
  expect(telugu).not.toContain('Ask the shop')
})

test('with no WhatsApp number the call button takes its place, and a sample number is never called', async ({ page }) => {
  const { whatsapp, sample } = (await shop(page))
  test.skip(whatsapp !== null, 'a WhatsApp number is filled in')
  await page.goto('/p/iphone-17')
  await expect(page.getByText('WhatsApp')).toHaveCount(0)
  if (sample) await expect(page.getByRole('main').getByRole('button', { name: 'Call the shop' })).toBeDisabled()
  else await expect(page.getByRole('main').getByRole('link', { name: 'Call the shop' })).toHaveAttribute('href', /^tel:/)
  await expect(page.getByRole('button', { name: 'Listen' })).toBeDisabled()
})

test('no price: no amount anywhere', async ({ page }) => {
  await page.goto('/p/iphone-15')
  await expect(statement(page)).toContainText('Ask the shop for the price')
  await expect(page.locator('[data-bar]')).toContainText('Ask the shop for the price')
  await expect(bar(page)).toHaveCount(0)
})

test('the testing number is not in the real site', async ({ request }) => {
  expect(await (await request.get('/api/catalog')).text()).not.toContain('7700 900123')
  const sent = readdirSync('dist/assets').filter((f) => f.endsWith('.js')).map((f) => readFileSync(`dist/assets/${f}`, 'utf8')).join('')
  expect(sent).not.toContain('7700 900123')
})

test('stage 3 screens, for the record', async ({ page }, info) => {
  const shot = async (name: string, url: string, before?: () => Promise<unknown>) => {
    await page.goto(url)
    await page.evaluate(() => document.fonts.ready)
    await before?.()
    await page.waitForTimeout(400)
    await page.screenshot({ path: `screenshots/stage-3/${name}-${info.project.name}.png` })
  }
  const to = (selector: string) => page.locator(selector).first().evaluate((e) => scrollTo(0, scrollY + e.getBoundingClientRect().top - 70))
  await shot('calculator', '/p/iphone-17', async () => { await page.getByRole('textbox', { name: 'Down payment' }).fill('25000'); await to('[data-calculator]') })
  await shot('statement', '/p/iphone-17', async () => { await page.getByRole('radio', { name: '12 months 20% down' }).click(); await to('[data-statement]') })
  await shot('statement-end', `${samples}/p/iphone-17`, async () => { await page.getByRole('radio', { name: 'Monthly, on a credit card' }).click(); await page.evaluate(() => scrollTo(0, document.body.scrollHeight)) })
  await shot('donut', `${samples}/p/sample-phone-d`, () => to('[data-statement]'))
  await shot('estimate', '/p/galaxy-s25', () => to('[data-calculator]'))
  await shot('statement-telugu', `${samples}/p/iphone-17?lang=te`, () => to('[data-statement]'))
})

test.describe('saving the quote', () => {
  // Nothing may really open WhatsApp from a test.
  const press = async (page: Page) => {
    const [other] = await Promise.all([page.waitForEvent('popup'), page.getByRole('link', { name: 'Send this quote on WhatsApp' }).click()])
    await other.waitForURL('https://wa.me/**')
    const words = new URL(other.url()).searchParams.get('text')!
    await other.close()
    return words
  }
  test.beforeEach(async ({ context }) => {
    await context.route('https://wa.me/**', (route) => route.fulfill({ body: 'WhatsApp' }))
  })

  test('sends the code and the choices only, once for each quote', async ({ page }) => {
    const sent: { code: string }[] = []
    page.on('request', (r) => { if (r.url().endsWith('/api/quotes')) sent.push(r.postDataJSON() as { code: string }) })
    await page.goto(`${samples}/p/iphone-17`)
    const answer = page.waitForResponse('**/api/quotes')
    const words = await press(page)
    expect((await answer).status()).toBe(201)
    expect(words.slice(-7).replace(' ', '')).toBe(sent[0]!.code)
    expect(Object.keys(sent[0]!).sort()).toEqual(['choice', 'code', 'seen'])
    expect((await press(page)).slice(-7)).toBe(words.slice(-7))
    // Also after opening the page again.
    await page.reload()
    expect((await press(page)).slice(-7)).toBe(words.slice(-7))
    expect(sent).toHaveLength(1)
    await expect(page.getByText('The site saves the quote for 90 days, without your name or number.')).toBeVisible()
  })

  test('the server agrees with every kind of quote the page makes', async ({ page }) => {
    const answers: { status: number; way: string }[] = []
    page.on('response', (r) => { if (r.url().endsWith('/api/quotes')) answers.push({ status: r.status(), way: r.request().postData()! }) })
    const next = async () => {
      const answer = page.waitForResponse('**/api/quotes')
      await press(page)
      expect((await answer).status()).toBe(201)
    }
    await page.goto(`${samples}/p/iphone-17`)
    await page.getByRole('textbox', { name: 'Down payment' }).fill('25000')
    await next()
    await page.goto(`${samples}/p/sample-phone-a`)
    for (const name of ['Sample Case A', 'Sample Charger B', 'Sample Plan A']) await page.getByRole('checkbox', { name }).click()
    await page.getByRole('checkbox', { name: 'Put Sample Charger B on the loan' }).click()
    await next()
    await page.goto(`${samples}/p/sample-case-a`)
    await next()
    expect(answers).toHaveLength(3)
  })

  for (const [name, fail] of [
    ['the server is down', (route: Route) => route.abort()],
    ['the server refuses', (route: Route) => route.fulfill({ status: 500, body: '{}' })],
    ['the server never answers', () => {}],
  ] as const) {
    test(`WhatsApp still opens when ${name}`, async ({ page }) => {
      await page.route('**/api/quotes', fail)
      await page.goto(`${samples}/p/iphone-17`)
      expect(await press(page)).toContain('Monthly EMI: ₹11,100')
    })
  }

  test('a failed quote is tried again, and one browser saves at most 10 in an hour', async ({ page }) => {
    let tries = 0
    let status = 500
    await page.route('**/api/quotes', (route) => { tries++; return route.fulfill({ status, body: '{}' }) })
    await page.goto(`${samples}/p/iphone-17`)
    await press(page)
    await expect.poll(() => page.evaluate(() => localStorage.getItem('quotes'))).toBe('[]')
    status = 201
    await press(page)
    await expect.poll(() => tries).toBe(2)
    const down = page.getByRole('textbox', { name: 'Down payment' })
    for (let i = 1; i <= 12; i++) {
      await down.fill(String(20000 + i * 500))
      expect(await press(page)).toContain('Custom estimate')
    }
    expect(tries).toBe(11)
  })
})
