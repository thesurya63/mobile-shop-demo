import { expect, test } from './test.ts'

// The copy with the samples, which cover every type of product.
test.use({ baseURL: 'http://127.0.0.1:5182' })

test.beforeEach(({ page }) => { page.on('pageerror', (error) => { throw error }) })

test('one screen: name, options, what fits, way to pay, offer, statement', async ({ page }) => {
  await page.goto('/p/sample-phone-a')
  await expect(page.getByRole('heading')).toHaveText(['Sample Phone A', 'Storage', 'Memory', 'Colour', 'What fits it', 'Way to pay', 'Offer', 'Change it', 'Statement'])
  await expect(page.locator('[data-statement]')).toBeVisible()
})

test('a watch asks for its own options', async ({ page }) => {
  await page.goto('/p/sample-watch-a')
  for (const name of ['Size', 'Strap', 'Connection', 'Colour']) await expect(page.getByRole('radiogroup', { name })).toBeVisible()
  await expect(page.getByRole('radiogroup', { name: 'Storage' })).toHaveCount(0)
})

test('choosing options changes the price and the link, by mouse and keyboard', async ({ page }) => {
  await page.goto('/p/sample-phone-a')
  await expect(page.locator('[data-price]')).toContainText('₹80,000')
  await page.getByRole('radio', { name: '512 GB' }).click()
  await expect(page.locator('[data-price]')).toContainText('₹1,00,000')
  await expect(page.getByRole('radio', { name: 'White' })).toBeChecked()
  await expect(page).toHaveURL(/storage=512-gb&memory=8-gb&colour=white/)
  await page.getByRole('radio', { name: '512 GB' }).press('ArrowUp', { delay: 60 })
  await expect(page.locator('[data-price]')).toContainText('₹80,000')
})

test('a shared link opens the same options and add-ons', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await page.addInitScript(() => Object.defineProperty(navigator, 'share', { value: undefined }))
  await page.goto('/p/sample-phone-a')
  await page.getByRole('radio', { name: '512 GB' }).click()
  await page.getByRole('checkbox', { name: 'Sample Case A' }).click()
  await page.getByRole('button', { name: 'Share' }).click()
  await expect(page.getByText('Link copied')).toBeVisible()
  const link = await page.evaluate(() => navigator.clipboard.readText())
  const other = await context.newPage()
  await other.goto(link)
  await expect(other.getByRole('radio', { name: '512 GB' })).toBeChecked()
  await expect(other.getByRole('checkbox', { name: 'Sample Case A' })).toBeChecked()
})

test('sharing uses the phone\'s menu when there is one, with the language', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'share', { value: async (data: ShareData) => { (window as unknown as { shared: ShareData }).shared = data } })
  })
  await page.goto('/p/iphone-17?lang=te')
  await page.getByRole('button', { name: 'షేర్' }).click()
  const shared = await page.evaluate(() => (window as unknown as { shared: ShareData }).shared)
  expect(shared.title).toBe('iPhone 17')
  expect(shared.url).toMatch(/\/p\/iphone-17\?storage=256-gb&lang=te$/)
})

test('sharing shows the link when it cannot be copied', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'share', { value: undefined })
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: () => Promise.reject(new Error('blocked')) } })
  })
  await page.goto('/p/iphone-17')
  await page.getByRole('button', { name: 'Share' }).click()
  await expect(page.getByRole('textbox', { name: 'Copy this link' })).toHaveValue(/\/p\/iphone-17\?storage=256-gb$/)
})

test('real iPhone offers follow the owner\'s rules', async ({ page }) => {
  await page.goto('/p/iphone-17')
  const details = page.locator('[data-offer-details]')
  await expect(page.getByRole('radiogroup', { name: 'Offer' }).getByRole('radio')).toHaveCount(11)
  await expect(details).toContainText('A fee may apply, ask the shop')
  await expect(details).toContainText('Ask the shop for the last date')

  await page.getByRole('radio', { name: 'Monthly, on a credit card' }).click()
  await expect(details).toContainText('Cashback ₹5,000, paid separately. It does not lower the price or the EMI.')
  await expect(details).toContainText('not both')
  await page.getByRole('radio', { name: 'iPhone for Life' }).click()
  await expect(page.getByRole('radio', { name: 'iPhone for Life' })).toContainText('Pay 75% over 24 months and 25% at the end')
  await expect(details).toContainText('Ask the shop about interest and fees')
  await expect(details).not.toContainText(/interest free|cashback/i)

  await page.getByRole('radio', { name: 'In full, by card' }).click()
  await expect(details).toContainText('Cashback ₹4,000')
  await page.getByRole('checkbox', { name: 'old phone' }).click()
  await expect(page.locator('[data-exchange]')).toContainText('₹25,000 or more: ₹8,000 extra')
  await expect(page.locator('[data-exchange]')).toContainText('Only one bonus applies')
  await expect(page.getByText('This is an estimate. The lender decides the loan.')).toBeVisible()
})

test('no price: asks the shop and shows no amount', async ({ page }) => {
  await page.goto('/p/iphone-15')
  await expect(page.locator('[data-price]')).toHaveText('Ask the shop for the price')
})
test('no offers: names the seller and shows no offer', async ({ page }) => {
  await page.goto('/p/galaxy-s25?storage=128-gb')
  await expect(page.locator('[data-price]')).toContainText('Flipkart price, 25 Dec 2026')
  await expect(page.getByText("Ask the shop if it's available")).toBeVisible()
  await expect(page.getByRole('radiogroup', { name: 'Offer' })).toHaveCount(0)
})
test('out of stock: says so, with what to do', async ({ page }) => {
  await page.goto('/p/sample-phone-e')
  await expect(page.getByText('Ask the shop when it will be back')).toBeVisible()
})
test('a link to something not in the list leads back to it', async ({ page }) => {
  await page.goto('/p/nothing')
  await page.getByRole('link', { name: 'See all products' }).click()
  await expect(page).toHaveURL('/')
})

test('plans and accessories say what they work with', async ({ page }) => {
  await page.goto('/p/sample-plan-a')
  await expect(page.getByText('Pay every month')).toBeVisible()
  await page.goto('/p/sample-case-a')
  await page.getByRole('link', { name: 'Sample Phone B' }).click()
  await expect(page).toHaveURL('/p/sample-phone-b')
  await expect(page.locator('main')).toBeFocused()
})
