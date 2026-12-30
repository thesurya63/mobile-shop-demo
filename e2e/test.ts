// A page counts as open once it is drawn: the product list comes from the server first.
import { test as base } from '@playwright/test'
export { expect, type Page, type Route } from '@playwright/test'

export const test = base.extend({
  page: async ({ page }, use) => {
    const goto = page.goto.bind(page)
    page.goto = async (...args) => {
      const answer = await goto(...args)
      await page.locator('#root main').waitFor()
      return answer
    }
    await use(page)
  },
})
