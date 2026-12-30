import { expect, test } from './test.ts'

/** Phones with no free photo good enough yet. */
const stillDrawn = ['galaxy-s23', 'galaxy-s23-fe', 'galaxy-s23-plus', 'galaxy-s25-fe']

test('most phones have a real photo and the others keep their drawing', async ({ page }) => {
  await page.goto('/?all=1')
  await expect(page.locator('[data-product]')).toHaveCount(27)
  const drawn = page.locator('[data-product]:not(:has([data-photo]))')
  expect((await drawn.evaluateAll((l) => l.map((e) => e.getAttribute('data-product')))).sort()).toEqual(stillDrawn)
  const withPhoto = page.locator('[data-product]:has([data-photo])')
  await expect(withPhoto).toHaveCount(27 - stillDrawn.length)
  for (const card of await withPhoto.all()) {
    await card.scrollIntoViewIfNeeded()
    await expect.poll(() => card.locator('img').evaluate((i: HTMLImageElement) => i.naturalWidth)).toBeGreaterThan(300)
  }
  await expect(page.locator('[data-product=galaxy-s25-fe] svg').first()).toBeVisible()
})

test('a photo names its photographer and leads to the credits', async ({ page }) => {
  await page.goto('/p/iphone-air')
  await expect(page.locator('[data-photo]').first()).toBeVisible()
  await expect(page.getByText('This is a drawing')).toHaveCount(0)
  await page.getByRole('link', { name: 'Photo: Kyu3a, CC BY-SA 4.0' }).click()
  await expect(page).toHaveURL('/photos')
  await expect(page.getByRole('heading', { name: 'Photo credits' })).toBeVisible()
  await expect(page.getByRole('link', { name: /^See the original/ })).toHaveCount(27 - stillDrawn.length)
  await expect(page.getByRole('link', { name: /^CC BY-SA 4.0/ }).first()).toHaveAttribute('href', 'https://creativecommons.org/licenses/by-sa/4.0/')
})

test('a phone without a photo says it is a drawing', async ({ page }) => {
  await page.goto('/p/galaxy-s25-fe')
  await expect(page.getByText('This is a drawing')).toBeVisible()
  await expect(page.getByRole('link', { name: /^Photo:/ })).toHaveCount(0)
})

test('the banner shows the real photo of its phone', async ({ page }) => {
  await page.goto('/')
  const photo = page.locator('[data-slide=iphone-17-no-interest] [data-photo]').first()
  await expect(photo).toBeVisible()
  const src = (await photo.getAttribute('src'))!
  expect(src).toContain('iphone-17')
  expect((await page.request.get(src)).headers()['content-type']).toBe('image/webp')
})
