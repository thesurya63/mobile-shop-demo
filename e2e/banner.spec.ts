import { expect, test, type Page } from './test.ts'

// The copy with the samples has accessories, so it shows all four, then two samples.
const samples = 'http://127.0.0.1:5182'
const banner = (page: Page) => page.locator('[data-banner]')
const dot = (page: Page, n: number) => page.getByRole('button', { name: `Show slide ${n}` })
const at = (page: Page) => page.locator('[data-banner] [aria-current=true]').getAttribute('aria-label').then((s) => Number(s!.at(-1)))
const running = (page: Page) => banner(page).getAttribute('data-running')
/** Jumps to just before the end of this slide's time, instead of waiting for it. */
const nearlyEnd = (page: Page) => page.locator('[data-fill]').evaluate((e) => {
  const [move] = e.getAnimations()
  move!.currentTime = Number(move!.effect!.getComputedTiming().endTime) - 60
})
const finger = async (page: Page) => {
  const session = await page.context().newCDPSession(page)
  const box = (await banner(page).boundingBox())!
  const [x, y] = [box.x + box.width / 2, box.y + 60]
  const send = (type: string, px?: number) => session.send('Input.dispatchTouchEvent', { type: type as 'touchStart', touchPoints: px === undefined ? [] : [{ x: px, y }] })
  return {
    down: () => send('touchStart', x),
    up: () => send('touchEnd'),
    swipe: async (dx: number) => {
      await send('touchStart', x)
      for (let i = 1; i <= 6; i++) await send('touchMove', x + (dx * i) / 6)
      await send('touchEnd')
    },
  }
}
test.beforeEach(({ page }) => { page.on('pageerror', (error) => { throw error }) })

test('the four slides, in order, with their words, buttons and labels', async ({ page }) => {
  await page.goto(samples)
  expect(await page.locator('[data-slide]').evaluateAll((all) => all.map((e) => e.getAttribute('data-slide')).slice(0, 4))).toEqual(['iphone-17-no-interest', 'iphone-17-ways-to-pay', 'what-fits', 'galaxy-s26'])
  const words = [['iPhone 17 on EMI, with no interest.', 'See the EMI'], ['iPhone 17. Choose how you want to pay.', 'Work out your EMI'], ['Cases, chargers and more for your phone.', 'See what fits'], ['Galaxy S26. Work out your EMI.', 'Open']]
  for (const [i, [line, button]] of words.entries()) {
    await dot(page, i + 1).click()
    const slide = page.getByRole('group', { name: `${i + 1} of 6` })
    await expect(slide.getByText(line!, { exact: true })).toBeInViewport()
    await expect(slide.getByRole('link')).toHaveText(button!)
  }
})

test('slide 1 has every fact and a SAMPLE mark, and opens its offer', async ({ page }) => {
  await page.goto('/')
  const slide = page.getByRole('group', { name: '1 of 3' })
  for (const part of ['SAMPLE', '₹4,163', '24 months', '₹0 paid today', 'Ask the shop for the fee', 'Bajaj Finserv', 'Apple India price', 'Ask the shop for the last date', 'The lender decides the loan.']) await expect(slide).toContainText(part)
  await slide.getByRole('link').click()
  await expect(page.getByRole('radio', { name: '24 months 0% down' })).toBeChecked()
  await expect(page.locator('[data-bar] [data-amount]')).toHaveAttribute('data-amount', '₹4,163')
})

test('the other buttons open the right place', async ({ page }) => {
  await page.goto(samples)
  await dot(page, 3).click()
  await page.getByRole('link', { name: 'See what fits' }).click()
  await expect(page).toHaveURL(`${samples}/?type=accessory`)
  await expect(page.locator('#products-title')).toBeInViewport()
  await page.goto('/')
  await expect(page.locator('[data-slide]')).toHaveCount(3)
  await dot(page, 3).click()
  await page.getByRole('link', { name: 'Open' }).click()
  await expect(page.getByRole('heading', { name: 'Galaxy S26', exact: true })).toBeVisible()
})

test('stays 4 seconds, changes in 0.7, grows 4%, loops, and moves only transform and opacity', async ({ page }) => {
  await page.goto('/')
  // Measured inside the page, with the animations' own clock, so a busy computer cannot change the answer.
  const stayed = await banner(page).evaluate((e) => new Promise<number>((done) => {
    const now = () => e.querySelector('[aria-current=true]')!.getAttribute('aria-label')
    const time = () => Number(document.timeline.currentTime)
    const [first, begin] = [now(), time() - Number(e.querySelector('[data-fill]')!.getAnimations()[0]!.currentTime)]
    new MutationObserver(() => { if (now() !== first) done(time() - begin) }).observe(e, { subtree: true, attributes: true, childList: true })
  }))
  expect(stayed).toBeGreaterThan(3900)
  expect(await at(page)).toBe(2)
  const moves = await banner(page).evaluate((e) => e.getAnimations({ subtree: true }).map((a) => {
    const frames = (a.effect as KeyframeEffect).getKeyframes()
    return { name: (a as CSSAnimation).animationName ?? (a as CSSTransition).transitionProperty, length: a.effect!.getTiming().duration, keys: [...new Set(frames.flatMap((f) => Object.keys(f)))].filter((k) => !['offset', 'computedOffset', 'easing', 'composite'].includes(k)), end: frames.at(-1)!.transform }
  }))
  expect(new Set(moves.flatMap((m) => m.keys))).toEqual(new Set(['transform', 'opacity']))
  expect(moves.find((m) => m.name === 'opacity')).toMatchObject({ length: 700 })
  expect(moves.find((m) => m.name === 'banner-fill')).toMatchObject({ length: 4000 })
  expect(moves.find((m) => m.name === 'banner-grow')).toMatchObject({ length: 4000, end: 'scale(1.04)' })
  for (const name of ['banner-rise', 'show-name', 'show-phone']) expect(moves.some((m) => m.name === name), name).toBe(true)
  for (const next of [3, 1]) {
    await nearlyEnd(page)
    await expect.poll(() => at(page)).toBe(next)
  }
})

test('waits while hovered, touched, focused, off screen, in a hidden tab, or paused', async ({ page }) => {
  await page.goto('/')
  await expect.poll(() => running(page)).toBe('true')
  const waits = async (why: string, begin: () => Promise<unknown>, end: () => Promise<unknown>) => {
    await begin()
    await expect.poll(() => running(page), why).toBe('false')
    // A pause takes hold with the next drawn frame, and "ready" waits for it.
    const fill = () => page.locator('[data-fill]').evaluate(async (e) => { const [move] = e.getAnimations(); await move!.ready; return [move!.playState, move!.currentTime] })
    const before = await fill()
    await page.waitForTimeout(150)
    expect(before[0], why).toBe('paused')
    expect(await fill(), why).toEqual(before)
    expect(await running(page), why).toBe('false')
    await end()
    await expect.poll(() => running(page), `after ${why}`).toBe('true')
  }
  const touch = await finger(page)
  await waits('touched', touch.down, touch.up)
  await waits('hovered', () => banner(page).hover({ position: { x: 150, y: 40 } }), () => page.mouse.move(200, 5))
  await waits('focused', async () => { await page.getByRole('navigation').getByRole('link').last().focus(); await page.keyboard.press('Tab') }, () => page.evaluate(() => (document.activeElement as HTMLElement).blur()))
  await waits('off screen', () => page.evaluate(() => scrollTo(0, 1500)), () => page.evaluate(() => scrollTo(0, 0)))
  const tab = (hidden: boolean) => () => page.evaluate((h) => { Object.defineProperty(document, 'hidden', { value: h, configurable: true }); document.dispatchEvent(new Event('visibilitychange')) }, hidden)
  await waits('hidden tab', tab(true), tab(false))
  const button = (name: string) => async () => { await page.getByRole('button', { name }).click(); await page.mouse.move(200, 5) }
  await waits('paused', button('The banner is moving. Pause it'), button('The banner is paused. Play it'))
})

test('a swipe moves one slide, loops, then waits 7 seconds', async ({ page }) => {
  await page.goto('/')
  const touch = await finger(page)
  const place = () => page.locator('[data-slide]:not([inert])').evaluate((e) => ({ left: Math.round(e.getBoundingClientRect().left), opacity: getComputedStyle(e).opacity }))
  for (const [dx, n] of [[-120, 2], [-120, 3], [-120, 1], [120, 3], [20, 3], [120, 2]] as const) {
    await touch.swipe(dx)
    await expect.poll(() => at(page), `swipe ${dx}`).toBe(n)
    await expect.poll(place, `swipe ${dx}`).toEqual({ left: 0, opacity: '1' })
  }
  await expect(page.locator('[data-fill]')).toHaveCSS('animation-duration', '7s')
  await nearlyEnd(page)
  await expect.poll(() => at(page)).toBe(3)
  await expect(page.locator('[data-fill]')).toHaveCSS('animation-duration', '4s')
  await expect(page).toHaveURL('/')
})

test('a mouse drag moves the slide and never presses the button under it', async ({ page }) => {
  await page.goto('/')
  const link = (await page.getByRole('link', { name: 'See the EMI' }).boundingBox())!
  await page.mouse.move(link.x + 100, link.y + 20)
  await page.mouse.down()
  await page.mouse.move(link.x - 40, link.y + 20, { steps: 6 })
  await page.mouse.up()
  await expect.poll(() => at(page)).toBe(2)
  await expect(page).toHaveURL('/')
})

test('arrow keys and arrow buttons work, and the keyboard is never lost', async ({ page }, info) => {
  await page.goto('/')
  await page.getByRole('link', { name: 'See the EMI' }).focus()
  for (const [key, n] of [['ArrowRight', 2], ['ArrowRight', 3], ['ArrowRight', 1], ['ArrowLeft', 3], ['Home', 1], ['End', 3]] as const) {
    await page.keyboard.press(key)
    await expect.poll(() => at(page), key).toBe(n)
    expect(await banner(page).evaluate((e) => e.contains(document.activeElement))).toBe(true)
  }
  const next = page.getByRole('button', { name: 'Next slide' })
  if (info.project.name === '390px') return expect(next).toBeHidden()
  await next.click()
  await expect.poll(() => at(page)).toBe(1)
  await page.getByRole('button', { name: 'Slide before' }).click()
  await expect.poll(() => at(page)).toBe(3)
})

test('less movement: the first slide stays still, and the dots and keys still work', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/')
  await page.waitForTimeout(500)
  expect(await banner(page).evaluate((e) => e.getAnimations({ subtree: true }).length)).toBe(0)
  expect([await at(page), await running(page)]).toEqual([1, 'false'])
  await expect(page.getByRole('button', { name: 'The banner stays still' })).toBeVisible()
  await dot(page, 2).click()
  expect(await at(page)).toBe(2)
  await page.keyboard.press('ArrowRight')
  await expect.poll(() => at(page)).toBe(3)
})

test('the words of two slides never show at the same time', async ({ page }) => {
  await page.goto('/')
  await dot(page, 3).click()
  const seen = await page.locator('[data-slide]').evaluateAll((all) => all.filter((s) => getComputedStyle(s.querySelector('[data-words]')!).opacity !== '0').map((s) => s.getAttribute('data-slide')))
  expect(seen).toEqual(['galaxy-s26'])
})

test('changes by itself are not read out', async ({ page }) => {
  await page.goto('/')
  await expect(page.locator('[data-banner] [aria-live]')).toHaveAttribute('aria-live', 'off')
})

test('nothing jumps while loading, and the other pictures wait until the page is ready', async ({ page }) => {
  await page.addInitScript(() => {
    const w = window as unknown as { jumps: number; early: number }
    w.jumps = 0
    new PerformanceObserver((list) => { for (const e of list.getEntries()) w.jumps += (e as unknown as { value: number }).value }).observe({ type: 'layout-shift', buffered: true })
    // Counts the pictures the moment the banner first appears.
    const seen = new MutationObserver(() => {
      if (!document.querySelector('[data-banner]')) return
      w.early = document.querySelectorAll('[data-art] :is(svg, [data-scene])').length
      seen.disconnect()
    })
    seen.observe(document, { childList: true, subtree: true })
  })
  for (const url of ['/', '/?lang=te']) {
    await page.goto(url)
    await expect(page.locator('[data-art] :is(svg, [data-scene])')).toHaveCount(3)
    await page.waitForTimeout(500)
    const { jumps, early } = await page.evaluate(() => { const { jumps, early } = window as unknown as { jumps: number; early: number }; return { jumps, early } })
    expect(early, url).toBe(1)
    expect(jumps, url).toBeLessThan(0.002)
  }
})

for (const [name, connection, loads] of [['fast', { effectiveType: '4g', saveData: false }, true], ['data saver', { effectiveType: '4g', saveData: true }, false], ['slow', { effectiveType: '3g', saveData: false }, false]] as const)
  test(`clip on a ${name} connection: ${loads ? 'asked for' : 'never asked for'}, and the still picture is there`, async ({ page }) => {
    let asked = 0
    await page.route('**/sample-clip.mp4', (route) => { asked++; return route.abort() })
    await page.addInitScript((c) => Object.defineProperty(Navigator.prototype, 'connection', { get: () => c, configurable: true }), connection)
    await page.goto(samples)
    await expect(page.locator('[data-art] :is(svg, [data-scene])')).toHaveCount(6)
    expect(asked).toBe(0)
    await dot(page, 5).click()
    if (loads) await expect.poll(() => asked).toBeGreaterThan(0)
    else await page.waitForTimeout(500)
    expect(asked > 0).toBe(loads)
    await expect(page.locator('[data-slide=sample-slide-1] [data-art] :is(svg, [data-scene])')).toBeVisible()
  })

// The worst picture for white words is a white one, and for a light slide's dark words a black one.
test('words are easy to read over the worst picture', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  for (const url of ['/', '/?lang=te', samples, `${samples}/?lang=te`]) {
    await page.goto(url)
    await page.evaluate(() => document.fonts.ready)
    await page.addStyleTag({ content: '[data-art] { background: #fff } [data-art] > :not([data-scene]) { display: none } [data-scene] img, [data-slide] [data-photo] { filter: brightness(0) } .huge-name { visibility: hidden } [data-words] *, [data-banner] button * { visibility: hidden }' })
    for (let i = 0; i < (await page.locator('[data-slide]').count()); i++) {
      await page.locator('[data-banner] button').nth(i + 1).click()
      const picture = (await banner(page).screenshot()).toString('base64')
      const least = await page.evaluate(async (data) => {
        const image = new Image()
        image.src = `data:image/png;base64,${data}`
        await image.decode()
        const canvas = document.createElement('canvas')
        canvas.width = image.width
        canvas.height = image.height
        const paint = canvas.getContext('2d')!
        paint.drawImage(image, 0, 0)
        const top = document.querySelector('[data-banner]')!.getBoundingClientRect()
        const light = (v: number) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4)
        let least = 21
        const dark = document.querySelector('[data-slide]:not([inert]) [data-scene]') !== null
        for (const p of document.querySelectorAll('[data-slide]:not([inert]) [data-words] p')) {
          const range = document.createRange()
          range.selectNodeContents(p)
          for (const r of range.getClientRects()) {
            const { data: px } = paint.getImageData(r.left - top.left, r.top - top.top, Math.max(1, r.width), Math.max(1, r.height))
            for (let i = 0; i < px.length; i += 4) {
              const under = light(px[i]!) + 0.05
              // White words are white at 80% at the faintest. Dark words are #111111.
              least = Math.min(least, dark ? under / (light(17) + 0.05) : (light(0.8 * 255 + 0.2 * px[i]!) + 0.05) / under)
            }
          }
        }
        return least
      }, picture)
      expect(least, `${url} slide ${i + 1}`).toBeGreaterThan(4.5)
    }
  }
})

test('the words never touch the phone, and the phone is large', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  for (const url of ['/', '/?lang=te']) {
    await page.goto(url)
    await page.evaluate(() => document.fonts.ready)
    // The other slides' photos come a moment later.
    await expect.poll(() => page.locator('[data-slide]').evaluateAll((all) => all.every((s) => { const photos = [...s.querySelectorAll<HTMLImageElement>('[data-photo]')]; return photos.length > 0 && photos.every((p) => p.naturalWidth > 0) }))).toBe(true)
    const all = await page.locator('[data-slide]').evaluateAll((slides) => slides.map((s) => {
      const front = [...s.querySelectorAll('[data-photo]')].at(-1)!.getBoundingClientRect()
      const words = [...s.querySelectorAll('[data-words] p, [data-words] a')].map((p) => { const range = document.createRange(); range.selectNodeContents(p); return range.getBoundingClientRect() })
      return { tall: front.height, touch: words.filter((w) => w.left < front.right && w.right > front.left && w.top < front.bottom - 24 && w.bottom > front.top).length }
    }))
    expect(all).toHaveLength(3)
    for (const { tall, touch } of all) {
      expect(touch, url).toBe(0)
      expect(tall, url).toBeGreaterThan(200)
    }
  }
})

test('full width, the right height, the search box in sight, and no words cut off', async ({ page }, info) => {
  const sizes = info.project.name === '390px' ? [[390, 844], [412, 915], [360, 740], [375, 667], [320, 640]] : [[1280, 800], [768, 1024], [1920, 1080]]
  for (const [width, height] of sizes as [number, number][]) {
    await page.setViewportSize({ width, height })
    for (const url of ['/', '/?lang=te']) {
      await page.goto(url)
      await page.evaluate(() => document.fonts.ready)
      const now = await page.evaluate(() => {
        const box = (q: string) => document.querySelector(q)!.getBoundingClientRect()
        const b = box('[data-banner]')
        return {
          sides: [b.left, innerWidth - b.right],
          end: b.bottom,
          gap: box('[data-bar]').top - b.bottom,
          clear: b.top - box('[aria-autocomplete]').bottom,
          cut: [...document.querySelectorAll('[data-slide]')].filter((s) => s.querySelector('[data-words] p')!.getBoundingClientRect().top < b.top + 150 || s.querySelector('a')!.getBoundingClientRect().bottom > box('[data-fill]').top - 12).map((s) => s.getAttribute('data-slide')),
        }
      })
      const where = `${width}x${height} ${url}`
      expect(now.sides, where).toEqual([0, 0])
      expect(now.cut, where).toEqual([])
      if (height >= 660) expect(now.clear, where).toBeGreaterThan(0)
      // Wide: it fills the first screen. On a tall phone it ends just above the bottom bar.
      if (width >= 1280) expect(Math.abs(now.end - Math.min(height, 1026)), where).toBeLessThan(3)
      if (height === 844) expect(now.gap, where).toBeGreaterThanOrEqual(0)
    }
  }
})

test('the banner, for the record', async ({ page }, info) => {
  for (const [url, name] of [['/', 'en'], ['/?lang=te', 'te'], [samples, 'accessories']]) {
    await page.goto(url!)
    await page.evaluate(() => document.fonts.ready)
    for (const i of name === 'accessories' ? [2] : [0, 1, 2]) {
      await page.locator('[data-banner] button').nth(i + 1).click()
      await page.waitForTimeout(900)
      await page.screenshot({ path: `screenshots/redesign/slide-${i + 1}-${name}-${info.project.name}.png` })
    }
  }
})

test('the page still opens when the fonts never come', async ({ page }) => {
  await page.route('**/*.woff2', () => {})
  await page.goto('/', { waitUntil: 'commit' })
  await expect(page.getByText('iPhone 17 on EMI, with no interest.')).toBeVisible({ timeout: 4000 })
})
