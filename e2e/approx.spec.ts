import { expect, test } from './test.ts'

// Every monthly amount has a small "approx." beside it, on every phone.
for (const [language, word] of [['en', 'approx.'], ['te', 'సుమారు']] as const) {
  test(`approx. is beside every monthly amount (${language})`, async ({ page }) => {
    await page.goto(`/?lang=${language}`)
    for (const place of ['[data-slide-emi]', '[data-home-emi]', '[data-card-emi]']) {
      const all = page.locator(place)
      expect(await all.count(), place).toBeGreaterThan(0)
      for (const one of await all.all()) await expect(one.locator('[data-approx]'), place).toHaveText(word)
    }
    await expect(page.locator('[data-home-emi] [data-approx]')).toHaveCSS('font-size', '14px')
    await page.goto('/?all=1')
    const cards = page.locator('[data-card-emi]')
    await expect(cards.locator('[data-approx]')).toHaveCount(await cards.count())
  })

  test(`approx. is on every phone's page (${language})`, async ({ page }) => {
    test.slow()
    await page.goto(`/?lang=${language}`)
    const { products } = await (await page.request.get('/api/catalog')).json() as { products: { id: string }[] }
    let amounts = 0
    for (const { id } of products) {
      await page.goto(`/p/${id}`)
      await expect(page.locator('[data-statement]'), id).toBeVisible()
      const shown = await page.locator('[data-bar] .text-emi').count()
      amounts += shown
      await expect(page.locator('[data-bar] [data-approx]'), id).toHaveCount(shown)
      await expect(page.locator('[data-statement] dl [data-approx]'), id).toHaveCount(shown)
    }
    expect(amounts).toBe(19)
  })
}
