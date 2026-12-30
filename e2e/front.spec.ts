import { expect, test } from './test.ts'

test.beforeEach(({ page }) => { page.on('pageerror', (error) => { throw error }) })

test('the header stays while scrolling, and the sample shop is marked and never called', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('banner').getByRole('link', { name: 'Mobile Shop SAMPLE' })).toBeVisible()
  await expect(page.getByRole('banner').getByRole('button', { name: 'Call us' })).toBeDisabled()
  await page.evaluate(() => scrollTo(0, 2500))
  await expect(page.locator('[aria-autocomplete]')).toBeInViewport()
})

test('search works from a product page', async ({ page }) => {
  await page.goto('/p/iphone-17')
  await page.locator('[aria-autocomplete]').fill('galaxy s26')
  await page.keyboard.press('Escape')
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL('/?q=galaxy+s26')
  await expect(page.locator('[data-product=galaxy-s26]')).toBeVisible()
  await page.getByRole('banner').getByRole('link', { name: 'Mobile Shop SAMPLE' }).click()
  await expect(page.locator('[data-banner]')).toBeVisible()
  await expect(page.locator('[aria-autocomplete]')).toHaveValue('')
})

test('hot deals are live offers, say what is not known, and open the offer', async ({ page }) => {
  await page.goto('/')
  await expect(page.locator('[data-deal]')).toHaveCount(3)
  for (const deal of await page.locator('[data-deal]').all()) await expect(deal).toContainText('Ask the shop for the last date')
  await expect(page.locator('[data-deal=noInterest]')).toContainText('Ask the shop for the fee')
  await expect(page.locator('[data-deal=cashback]')).toContainText('does not lower the price or the EMI')
  const { offers } = await (await page.request.get('/api/catalog')).json() as { offers: { id: string }[] }
  for (const link of await page.locator('[data-deal] a').all()) expect(offers.map((o) => o.id)).toContain(new URL((await link.getAttribute('href'))!, 'http://x').searchParams.get('offer'))
  await page.locator('[data-deal=noInterest] a').click()
  await expect(page.locator('[data-bar] [data-amount]')).toHaveAttribute('data-amount', '₹4,163')
})

test('the calculator changes with the phone and the down payment, and the full statement agrees', async ({ page }) => {
  await page.goto('/')
  const card = page.locator('[data-home-emi]')
  await expect(card).toContainText('₹4,163')
  await expect(card).toContainText('This is an estimate. The lender decides the loan.')
  await page.getByLabel('Choose a phone').selectOption('galaxy-s26')
  await expect(card).toContainText('Not an offer.')
  await page.getByLabel('Choose a phone').selectOption('iphone-17')
  const down = page.locator('#emi').getByRole('textbox')
  await down.fill('10000')
  await down.press('Enter')
  await expect(card.locator('dl')).toContainText('₹10,000')
  const monthly = (await card.locator('.text-emi').textContent())!
  await card.getByRole('link').click()
  await expect(page.locator('[data-bar] [data-amount]')).toHaveAttribute('data-amount', monthly)
})

test('the interest and months work for every kind of phone on the home page, and the statement agrees', async ({ page }) => {
  for (const id of ['iphone-17', 'iphone-duo', 'galaxy-s26']) {
    await page.goto('/')
    await page.getByLabel('Choose a phone').selectOption(id)
    const card = page.locator('[data-home-emi]')
    await page.locator('#emi').getByRole('slider', { name: 'Months' }).press('Home')
    await page.locator('#emi').getByRole('slider', { name: 'Interest a year' }).press('End')
    await expect(card, id).toContainText('a month, 6 months')
    await expect(card, id).toContainText('not an offer')
    const monthly = (await card.locator('.text-emi').textContent())!
    await card.getByRole('link').click()
    await expect(page.locator('[data-bar] [data-amount]'), id).toHaveAttribute('data-amount', monthly)
    await expect(page.getByRole('slider', { name: 'Interest a year' }), id).toHaveAttribute('aria-valuetext', '30%')
  }
})

test('every phone in the calculator shows an amount and no error', async ({ page }) => {
  await page.goto('/')
  const pick = page.getByLabel('Choose a phone')
  const all = await pick.locator('option').evaluateAll((l) => l.map((o) => (o as HTMLOptionElement).value))
  expect(all.length).toBe(19)
  for (const id of all) {
    await pick.selectOption(id)
    await expect(page.locator('[data-home-emi] .text-emi'), id).toHaveText(/^₹[\d,]+$/)
  }
})

test('EMI calculator in the categories goes to the calculator, also from another page', async ({ page }) => {
  for (const url of ['/', '/p/iphone-17', '/#emi']) {
    await page.goto(url)
    if (!url.includes('#')) await page.getByRole('navigation').getByRole('link', { name: 'EMI calculator' }).click()
    await expect(page.locator('#emi h2'), url).toBeInViewport()
    await expect(page.getByLabel('Choose a phone'), url).toBeInViewport()
  }
})

test('nothing made up: no rating or reviews until the real ones come, and unknown details say so', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('button', { name: 'Read them on Google' })).toBeDisabled()
  await expect(page.locator('main')).not.toContainText(/out of 5|1,171|★/)
  await expect(page.locator('footer')).toContainText('AddressAsk the shop')
  await expect(page.locator('footer')).toContainText('Opening timesAsk the shop')
})

test('the phone list has one large phone for each brand with four small ones beside it', async ({ page }, info) => {
  await page.goto('/')
  const all = await page.locator('[data-product]').evaluateAll((l) => l.map((e) => { const b = e.getBoundingClientRect(); return { x: b.x, y: b.y, w: b.width, h: b.height } }))
  expect(all).toHaveLength(10)
  for (const first of [0, 5]) {
    const [large, ...small] = all.slice(first, first + 5) as [typeof all[0], ...typeof all]
    for (const s of small) {
      expect(large.w).toBeGreaterThan(s.w * 1.9)
      // On a computer the four small ones stand beside the large one.
      if (info.project.name === '1280px') expect(s.y >= large.y - 1 && s.y + s.h <= large.y + large.h + 1).toBe(true)
    }
  }
})

test('How EMI works has three steps, each with its picture, and fits one phone screen', async ({ page }, info) => {
  await page.goto('/')
  const steps = page.locator('section:has(> div > h2:text-is("How EMI works")) li')
  await expect(steps).toHaveCount(3)
  await expect(steps.first().locator('[data-photo], svg, img').first()).toBeVisible()
  await expect(steps.nth(2).locator('svg')).toHaveCount(7)
  if (info.project.name !== '390px') return
  for (const [width, url] of [[320, '/'], [360, '/?lang=te'], [390, '/'], [390, '/?lang=te'], [430, '/'], [700, '/']] as const) {
    await page.setViewportSize({ width, height: 844 })
    await page.goto(url)
    await page.evaluate(() => document.fonts.ready)
    const seen = await page.locator('ol:has(h3)').first().evaluate((list) => ({
      tall: list.getBoundingClientRect().height,
      // The bars and the tick boxes are whole. The phone runs out of its card on purpose.
      cut: [...list.querySelectorAll('li')].slice(1).flatMap((li) => { const card = li.getBoundingClientRect(); return [...li.querySelectorAll('[aria-hidden] > span, [aria-hidden] > span span')].map((s) => s.getBoundingClientRect()).filter((s) => s.width > 0 && (s.top < card.top + 8 || s.bottom > card.bottom - 8 || s.left < card.left + 8)) }).length,
    }))
    expect(seen.cut, `${width} ${url}`).toBe(0)
    // Between the top bar and the bottom bar of a phone.
    if (width >= 390) expect(seen.tall, `${width} ${url}`).toBeLessThan(620)
  }
})
