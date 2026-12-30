import { expect, test, type Page } from './test.ts'

// The copy with the samples, which cover every type of product.
test.use({ baseURL: 'http://127.0.0.1:5182' })

test.beforeEach(async ({ page }) => {
  page.on('pageerror', (error) => { throw error })
  await page.goto('/')
})
const search = '[role="combobox"][aria-autocomplete]'

const row = (page: Page) => page.getByRole('navigation', { name: 'Categories' })

test('the parts of the page, in order', async ({ page }) => {
  const titles = ['Shop by category', 'Hot deals', 'How EMI works', 'Work out your EMI', 'Phones', 'Why Sample Shop', 'Google reviews']
  await expect(page.locator('main h2')).toHaveText(titles)
  const tops = await page.evaluate((s) => ['header', s, 'nav', '[data-banner]', 'main h2', '[data-deal]', '#emi', '[data-product]', 'footer'].map((q) => document.querySelector(q)!.getBoundingClientRect().top), search)
  expect(tops).toEqual([...tops].sort((a, b) => a - b))
  await expect(page.locator('[data-product]')).toHaveCount(10)
  await page.getByRole('button', { name: 'Show all 59' }).click()
  await expect(page.locator('[data-product]')).toHaveCount(59)
  expect(await page.evaluate(() => scrollY)).toBe(0)
})

test('categories and brand narrow the list, stay in the address and can be cleared', async ({ page }) => {
  await expect(row(page).getByRole('link')).toHaveText(['All', 'iPhones', 'Samsung phones', 'Watches', 'Tablets', 'Computers', 'Audio', 'Accessories', 'Protection plans', 'EMI calculator'])
  await row(page).getByRole('link', { name: 'Watches' }).click()
  await page.getByRole('button', { name: 'Samsung' }).click()
  await expect(page.locator('[data-product]')).toHaveCount(2)
  await expect(page).toHaveURL('/?type=watch&brand=Samsung')
  await expect(page.getByRole('button', { name: 'Samsung' })).toHaveCSS('border', '2px solid rgb(17, 17, 17)')
  await page.reload()
  await expect(row(page).getByRole('link', { name: 'Watches' })).toHaveAttribute('aria-current', 'page')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Watches')
  await row(page).getByRole('link', { name: 'All', exact: true }).click()
  await expect(page.getByText('59 products')).toBeVisible()
})

test('search understands spelling mistakes and opens a suggestion by keyboard', async ({ page }) => {
  const box = page.locator(search)
  await box.fill('ifone 17')
  await expect(page.getByRole('listbox', { name: 'Suggestions' }).getByRole('option')).toHaveText(['iPhone 17', 'iPhone 17e'])
  await expect(page.locator('[data-product]')).toHaveCount(2)
  await box.press('Escape')
  await expect(page.getByRole('listbox', { name: 'Suggestions' }).getByRole('option')).toHaveCount(0)
  await box.press('ArrowDown')
  await box.press('ArrowDown')
  await box.press('Enter')
  await expect(page).toHaveURL('/p/iphone-17e?storage=256-gb')
  await page.goBack()
  await expect(box).toHaveValue('ifone 17')
})

test('no results: says so and offers a way back', async ({ page }) => {
  await page.locator(search).fill('galaxy a55')
  await expect(page.getByText('Check the spelling')).toBeVisible()
  await expect(page.locator('[data-product]')).toHaveCount(0)
  await page.getByRole('button', { name: 'Clear all choices' }).click()
  await expect(page.getByText('59 products')).toBeVisible()
  await expect(page.locator(search)).toHaveValue('')
})

test('cards name the source of a price, mark samples and show no stars, reviews or cart', async ({ page }) => {
  await page.getByRole('button', { name: 'Show all' }).click()
  await expect(page.locator('[data-product="iphone-17"]')).toContainText('Apple India price, December 2026. Ask the shop for its price.')
  await expect(page.locator('[data-product="iphone-15"]')).toContainText('Ask the shop for the price')
  await expect(page.locator('[data-product^="sample-"] [data-sample]')).toHaveCount(32)
  await expect(page.locator('[data-product="sample-phone-e"]')).toContainText('Out of stock')
  await expect(page.locator('body')).not.toContainText(/rating|review|add to cart|★/i)
})

test('going back returns to the same place in the list', async ({ page }) => {
  await page.getByRole('button', { name: 'Show all' }).click()
  const card = page.locator('[data-product="sample-watch-a"] a')
  await card.scrollIntoViewIfNeeded()
  const before = await page.evaluate(() => scrollY)
  await card.click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Sample Watch A')
  expect(await page.evaluate(() => scrollY)).toBe(0)
  await page.goBack()
  await expect(page.locator('[data-product]')).toHaveCount(59)
  await expect.poll(async () => Math.abs((await page.evaluate(() => scrollY)) - before)).toBeLessThan(150)
})
