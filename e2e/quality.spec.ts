import { readdirSync, readFileSync } from 'node:fs'
import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from './test.ts'

const samples = 'http://127.0.0.1:5182'
const screens = {
  home: '/',
  'home-telugu': '/?lang=te',
  product: `${samples}/p/sample-phone-a`,
  'product-telugu': `${samples}/p/sample-phone-a?lang=te`,
  'product-iphone': '/p/iphone-17',
  'product-iphone-telugu': '/p/iphone-17?lang=te',
  'product-interest': `${samples}/p/sample-phone-d`,
  'product-interest-telugu': `${samples}/p/sample-phone-d?lang=te`,
  all: '/?all=1',
  'empty-type': '/?type=watch',
  'own-interest': '/p/iphone-17?down=10000&months=15&rate=14',
  'own-interest-telugu': '/p/iphone-17?down=10000&months=15&rate=14&lang=te',
  'no-results': '/?q=galaxy+a55',
  'no-price': '/p/iphone-15',
  photo: '/p/iphone-air',
  'photo-telugu': '/p/galaxy-s26-ultra?lang=te',
  'photo-credits': '/photos',
  'photo-credits-telugu': '/photos?lang=te',
  'no-offers': '/p/galaxy-s25',
  'out-of-stock': `${samples}/p/sample-phone-e`,
  'not-found': '/p/nothing',
}

const sideways = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)

for (const [name, url] of Object.entries(screens)) {
  test(`${name}: contrast, touch sizes, colours and width`, async ({ page }, info) => {
    await page.goto(url)
    await expect(page.locator('h1, main h2').first()).toBeVisible()
    await page.evaluate(() => document.fonts.ready)
    expect(await sideways(page)).toBe(0)

    const axe = await new AxeBuilder({ page }).analyze()
    expect(axe.violations.map((v) => `${v.id}: ${v.nodes[0]?.html}`)).toEqual([])

    const small = await page.evaluate(() =>
      [...document.querySelectorAll('button, a, input, select, [role=radio], [role=checkbox]')]
        .filter((e) => (e as HTMLElement).checkVisibility())
        .map((e) => ({ box: e.getBoundingClientRect(), html: e.outerHTML.slice(0, 90) }))
        .filter(({ box }) => box.width < 48 || box.height < 48)
        .map(({ box, html }) => `${box.width}x${box.height} ${html}`))
    expect(small).toEqual([])

    const strange = await page.evaluate(() => {
      const allowed = new Set(['255, 255, 255', '17, 17, 17', '92, 92, 96', '244, 244, 245'])
      const found = new Set<string>()
      for (const e of document.querySelectorAll('body, body *')) {
        // Groups and shading definitions draw nothing themselves.
        if (e instanceof SVGElement && !e.matches('path, rect, circle, ellipse, text')) continue
        const style = getComputedStyle(e)
        const keys = e instanceof SVGElement ? (['fill', 'stroke'] as const) : (['color', 'backgroundColor', 'borderTopColor', 'boxShadow'] as const)
        for (const key of keys)
          for (const [all, rgb, alpha] of style[key as 'color'].matchAll(/rgba?\((\d+, \d+, \d+)(?:, ([\d.]+))?\)/g))
            if (alpha !== '0' && !allowed.has(rgb!)) found.add(`${key} ${all} ${e.tagName}`)
      }
      return [...found]
    })
    expect(strange).toEqual([])
    await page.screenshot({ path: `screenshots/stage-7/${name}-${info.project.name}.png` })
  })
}

test('the whole product page, for the record', async ({ page }, info) => {
  await page.goto('/p/iphone-17')
  await page.evaluate(() => document.fonts.ready)
  await page.screenshot({ path: `screenshots/stage-7/product-whole-${info.project.name}.png`, fullPage: true })
})

test('the choices and suggestions, for the record', async ({ page }, info) => {
  await page.goto(`${samples}/?brand=Samsung&type=watch`)
  await page.evaluate(() => document.fonts.ready)
  await expect(page.getByRole('button', { name: 'Samsung' })).toHaveCSS('border', '2px solid rgb(17, 17, 17)')
  await page.waitForTimeout(400)
  await page.screenshot({ path: `screenshots/stage-7/chosen-${info.project.name}.png` })
  await page.goto('/')
  await page.locator('[aria-autocomplete]').fill('ifone 1')
  await page.locator('[aria-autocomplete]').fill('ifone 18')
  await page.screenshot({ path: `screenshots/stage-7/suggestions-${info.project.name}.png` })
})

test('further down the pages, for the record', async ({ page }, info) => {
  await page.goto('/')
  await page.locator('#products-title').evaluate((e) => scrollTo(0, e.getBoundingClientRect().top - 100))
  await page.screenshot({ path: `screenshots/stage-7/home-products-${info.project.name}.png` })
  await page.goto('/p/iphone-17')
  await page.getByRole('heading', { name: 'Way to pay' }).evaluate((e) => scrollTo(0, e.getBoundingClientRect().top - 16))
  await page.screenshot({ path: `screenshots/stage-7/product-offers-${info.project.name}.png` })
})

test('fits a narrow 320px phone in both languages', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 })
  for (const url of ['/', '/?lang=te', '/p/iphone-17', '/p/iphone-17?lang=te', `${samples}/p/sample-phone-d?lang=te`]) {
    await page.goto(url)
    await expect(page.locator('h1')).toBeVisible()
    expect(await sideways(page), url).toBe(0)
  }
})

test('text sizes follow the rules', async ({ page }) => {
  await page.goto('/p/iphone-17')
  const size = (selector: string) => page.locator(selector).first().evaluate((e) => getComputedStyle(e).fontSize)
  expect([await size('[data-bar] .text-emi'), await size('h1'), await size('[data-price] span span'), await size('h2'), await size('body'), await size('.text-small')]).toEqual(['40px', '32px', '32px', '24px', '17px', '14px'])
  const least = await page.evaluate(() => Math.min(...[...document.querySelectorAll('body *:not(svg *)')].filter((e) => !e.matches('.sr-only')).map((e) => parseFloat(getComputedStyle(e).fontSize))))
  expect(least).toBeGreaterThanOrEqual(14)
  await page.goto('/p/iphone-17?lang=te')
  const loaded = () => page.evaluate(() => [...document.fonts].filter((f) => f.status === 'loaded').map((f) => f.family.replaceAll('"', '')))
  await expect.poll(loaded).toEqual(expect.arrayContaining(['Anek Latin Variable', 'Anek Telugu Variable']))
})

test('the bar stays at the bottom', async ({ page }) => {
  await page.goto('/p/iphone-17')
  const place = () => page.locator('[data-bar]').evaluate((e) => Math.round(innerHeight - e.getBoundingClientRect().bottom))
  const before = await place()
  await page.evaluate(() => scrollTo(0, document.body.scrollHeight))
  expect(await place()).toBe(before)
  expect(before).toBeGreaterThanOrEqual(0)
  // The end of the page can be scrolled clear of the bar.
  const gap = await page.evaluate(() => document.querySelector('[data-bar]')!.getBoundingClientRect().top - document.querySelector('main > *')!.getBoundingClientRect().bottom)
  expect(gap).toBeGreaterThan(0)
})

test('glass is only on the selected cards and the bar', async ({ page }) => {
  await page.goto(`${samples}/p/sample-phone-a`)
  const blurred = await page.evaluate(() => [...document.querySelectorAll('*')].filter((e) => getComputedStyle(e).backdropFilter !== 'none' && (e as HTMLElement).checkVisibility()).map((e) => e.closest('[data-glass]')!.parentElement!).map((e) => e.getAttribute('data-state') ?? (e.hasAttribute('data-bar') ? 'bar' : e.outerHTML.slice(0, 80))))
  expect(new Set(blurred)).toEqual(new Set(['checked', 'bar']))
})

test('without blur support the glass is solid white', () => {
  const css = readdirSync('dist/assets').filter((f) => f.endsWith('.css')).map((f) => readFileSync(`dist/assets/${f}`, 'utf8')).join('')
  // Take away everything that needs blur support, then look at what is left.
  const strip = (text: string): string => {
    const start = text.indexOf('@supports')
    if (start < 0) return text
    let end = text.indexOf('{', start) + 1
    for (let depth = 1; depth > 0; end++) depth += text[end] === '{' ? 1 : text[end] === '}' ? -1 : 0
    return strip(text.slice(0, start) + text.slice(end))
  }
  const plain = strip(css)
  expect(css).toContain('backdrop-filter:blur(6px)')
  expect(plain).not.toMatch(/backdrop-filter:blur/)
  const rules = (name: string) => [...plain.matchAll(new RegExp(`${name}[^{}]*\\{([^{}]*)`, 'g'))].map((m) => m[1]).join()
  for (const name of ['glass-bar', 'glass-chosen']) {
    expect(rules(name), name).toContain('background-color:#fff')
    expect(rules(name), name).not.toContain('background-color:#0000')
  }
  expect(rules('\\.glass-effect')).toBe('display:none')
})

test('words on the glass are easy to read over the darkest things on the page', async ({ page }) => {
  // Hides the words, takes a picture of the glass and finds its darkest part.
  const darkest = async (selector: string, inset: number) => {
    const picture = await page.locator(selector).first().screenshot()
    return page.evaluate(async ({ data, inset }) => {
      const image = new Image()
      image.src = `data:image/png;base64,${data}`
      await image.decode()
      const canvas = document.createElement('canvas')
      const [w, h] = [(canvas.width = image.width - 2 * inset), (canvas.height = image.height - 2 * inset)]
      const paint = canvas.getContext('2d')!
      paint.drawImage(image, -inset, -inset)
      const { data: p } = paint.getImageData(0, 0, w, h)
      let least = 255
      for (let i = 0; i < p.length; i += 4) least = Math.min(least, p[i]!, p[i + 1]!, p[i + 2]!)
      return least
    }, { data: picture.toString('base64'), inset })
  }
  const light = (v: number) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4)
  const contrast = (text: number, back: number) => (light(back) + 0.05) / (light(text) + 0.05)
  const hideWords = () => page.addStyleTag({ content: '[data-bar] > :not([data-glass]), [role=radio] > :not([data-glass]) { visibility: hidden !important }' })

  await page.goto('/')
  await hideWords()
  const end = await page.evaluate(() => document.body.scrollHeight - innerHeight)
  for (let y = 0; y <= end; y += 150) {
    await page.evaluate((to) => scrollTo(0, to), y)
    expect(contrast(17, await darkest('[data-bar]', 14)), `bar at ${y}`).toBeGreaterThan(4.5)
  }
  await page.goto('/p/iphone-17')
  await hideWords()
  expect(contrast(94, await darkest('[role=radio][data-state=checked]', 10)), 'chosen card').toBeGreaterThan(4.5)
})

test('the chosen card stands out: dark edge, bright inner line, shadow and lift', async ({ page }) => {
  await page.goto('/p/iphone-17')
  const look = (name: string) => page.getByRole('radio', { name }).evaluate((e) => {
    const s = getComputedStyle(e)
    return { edge: `${s.borderTopWidth} ${s.borderTopColor}`, shadow: s.boxShadow, lift: s.transform, soft: getComputedStyle(e.parentElement!, '::before').content }
  })
  await page.getByRole('radio', { name: '24 months' }).first().click()
  await expect.poll(async () => (await look('24 months')).lift).toBe('matrix(1, 0, 0, 1, 0, -2)')
  const [on, off] = [await look('24 months'), await look('9 months')]
  expect(on.edge).toBe('2px rgb(17, 17, 17)')
  expect(on.shadow).toContain('rgb(255, 255, 255) 0px 0px 0px 2px inset')
  expect(on.soft).toBe('""')
  expect(off).toEqual({ edge: '2px rgba(0, 0, 0, 0)', shadow: 'none', lift: 'none', soft: 'none' })
})

test('shows only the real products, and says when a type has none yet', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByText('27 products')).toBeVisible()
  await page.getByRole('button', { name: 'Show all 27' }).click()
  await expect(page.locator('[data-product] h2')).toHaveCount(27)
  expect(await page.locator('[data-product] h2').allTextContents()).not.toContainEqual(expect.stringContaining('Sample'))
  await page.getByRole('link', { name: 'Watches' }).first().click()
  await expect(page.getByText('Watch: nothing listed yet')).toBeVisible()
})

test('a press moves a card gently, but not with reduced motion', async ({ page }) => {
  const pressed = async () => {
    await page.goto('/?all=1')
    await page.getByRole('button', { name: 'Apple' }).hover()
    await page.mouse.down()
    await page.waitForTimeout(350)
    const transform = await page.getByRole('button', { name: 'Apple' }).evaluate((e) => getComputedStyle(e).transform)
    await page.mouse.up()
    return transform
  }
  expect(await pressed()).toContain('0.97')
  await page.emulateMedia({ reducedMotion: 'reduce' })
  expect(await pressed()).toBe('none')
})

test('reduced motion stops all movement', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/')
  await expect(page.locator('h1')).toBeVisible()
  const moving = await page.evaluate(() => [...document.querySelectorAll('*')].filter((e) => getComputedStyle(e).transitionDuration.split(', ').some((d) => d !== '0s') && getComputedStyle(e).transitionProperty !== 'none').length)
  expect(moving).toBe(0)
})

test('every control on a product page can be reached by keyboard and is never hidden by the bar', async ({ page }) => {
  await page.goto(`${samples}/p/sample-phone-a`)
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  const seen: string[] = []
  for (let i = 0; i < 40; i++) {
    await page.keyboard.press('Tab')
    const now = await page.evaluate(() => {
      const e = document.activeElement as HTMLElement
      if (e === document.body) return null
      const box = e.getBoundingClientRect()
      const hit = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2)
      return { name: e.getAttribute('aria-label') ?? e.textContent, visible: e.contains(hit) || e.tagName === 'SELECT', outline: getComputedStyle(e).outlineStyle }
    })
    if (!now) break
    expect(now.visible, `${now.name} is covered`).toBe(true)
    expect(now.outline, `${now.name} has no focus mark`).not.toBe('none')
    seen.push(now.name ?? '')
  }
  // Header 3 (a sample number cannot be called), categories 10, share 1, one stop per option group 3, what fits 3, way to pay 1, offer 1, down payment 2, months 1, interest 1, WhatsApp 1, photo credits 1, assistant 1.
  expect(seen).toHaveLength(29)
})

test('the language switch changes everything and is remembered', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('combobox', { name: 'Language' }).selectOption('te')
  await expect(page.locator('html')).toHaveAttribute('lang', 'te')
  await page.locator('[aria-autocomplete]').fill('వాచ్')
  await expect(page.getByText('స్పెల్లింగ్ చూడండి')).toBeVisible()
  await page.locator('[aria-autocomplete]').fill('ఐఫోన్ 17')
  await expect(page.getByText('2 ఉత్పత్తులు')).toBeVisible()
  await page.goto('/p/iphone-17')
  await expect(page.getByRole('heading', { name: 'చెల్లించే విధానం' })).toBeVisible()
})

test('customers are sent nothing for staff only', async ({ page }) => {
  const scripts: string[] = []
  page.on('response', async (r) => { if (r.url().endsWith('.js')) scripts.push(r.url()) })
  await page.goto('/p/iphone-17')
  expect(scripts.length).toBeGreaterThan(1)
  expect(scripts.filter((s) => s.includes('Staff'))).toEqual([])

  const answer = await (await page.request.get('/api/catalog')).text()
  expect(answer).toContain('bajaj-0-0-9')
  const files = readdirSync('dist', { recursive: true, encoding: 'utf8' }).filter((f) => /\.(js|html|css|json|map)$/.test(f))
  const built = files.map((f) => readFileSync(`dist/${f}`, 'utf8')).join('\n')
  for (const secret of ['bajajfinserv.in', 's26-full-card', 'Samsung Finance+', 'sample-loan', 'sample-phone', 'said 7000'])
    expect((answer + built).includes(secret), secret).toBe(false)
  for (const field of ['staffNote', 'toBeChecked', 'toBeConfirmed']) expect(answer.includes(field), field).toBe(false)
  expect((await page.request.get('/api/staff/data')).status()).toBe(401)
})
