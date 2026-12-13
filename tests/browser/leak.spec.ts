import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'

test('@smoke the research lab loads without page or console errors', async ({ page }) => {
  await page.addInitScript(() => {
    const originalGetContext = HTMLCanvasElement.prototype.getContext
    Object.defineProperty(HTMLCanvasElement.prototype, 'getContext', {
      configurable: true,
      value(contextId: string, ...args: unknown[]) {
        if (contextId === 'webgl2') return null
        return Reflect.apply(originalGetContext, this, [contextId, ...args])
      },
    })
  })

  const errors: string[] = []
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text())
  })
  page.on('pageerror', (error) => errors.push(error.message))

  const response = await page.goto('/')

  expect(response?.ok()).toBe(true)
  await expect(page.getByRole('heading', { name: /Stop 3D websites filling up graphics memory/i })).toBeVisible({ timeout: 20_000 })
  await expect(page.getByText('This demo needs WebGL 2, which is not available here.')).toBeVisible()
  // Without a measurement there is no number to show.
  await expect(page.locator('.demo-table td').first()).toHaveText('-')
  await expect(page.getByRole('button', { name: 'Run this test' })).toBeEnabled({ timeout: 20_000 })
  expect(errors).toEqual([])
})
test('the research lab has no serious WCAG 2 A or AA violations', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'The full accessibility scan runs in Chromium.')

  await page.goto('/')
  const scan = async () => {
    const results = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa'])
      .analyze()
    return results.violations.filter(
      (violation) => violation.impact === 'serious' || violation.impact === 'critical',
    )
  }

  await page.getByRole('button', { name: 'Remove object 1' }).click()
  expect(await scan()).toEqual([])

  // Again with a result and its evidence open, which is most of the page's text.
  await page.getByRole('button', { name: /Is a shared image deleted too early/ }).click()
  await page.getByRole('button', { name: 'Run this test' }).click()
  await page.getByText('Show the evidence').click({ timeout: 30_000 })
  await expect(page.getByRole('table', { name: 'All four approaches in this test' })).toBeVisible()
  expect(await scan()).toEqual([])
})


test('the scenario selector is a labelled keyboard-operable single-choice group', async ({ page }) => {
  await page.goto('/')

  const picker = page.getByRole('group', { name: 'Choose a test' })
  const choices = picker.getByRole('button')
  await expect(choices).toHaveCount(4)
  await expect(choices.nth(0)).toHaveAttribute('aria-pressed', 'true')

  await choices.nth(1).focus()
  await page.keyboard.press('Enter')
  await expect(choices.nth(1)).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByRole('heading', { name: 'Is a shared image deleted too early?' })).toBeVisible()

  await page.keyboard.press('Tab')
  await expect(choices.nth(2)).toBeFocused()
  const focusStyle = await choices.nth(2).evaluate((element) => {
    const style = getComputedStyle(element)
    return { style: style.outlineStyle, width: style.outlineWidth }
  })
  expect(focusStyle).toEqual({ style: 'solid', width: '2px' })
})

test('mobile controls keep visible labels and 44-pixel targets', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 })
  await page.goto('/')

  const source = page.getByRole('link', { name: 'Source', exact: true })
  await expect(source).toBeVisible()

  const controls = [
    source,
    page.getByRole('button', { name: /Copy/i }).first(),
    page.getByRole('button', { name: 'Start again' }),
    page.getByRole('button', { name: 'Remove object 1' }),
    page.getByRole('button', { name: 'Open 20 products' }),
    page.getByRole('button', { name: /Does memory fill up/i }),
    page.getByRole('button', { name: 'Run this test' }),
    page.getByRole('link', { name: 'LinkedIn' }),
  ]
  for (const control of controls) {
    const box = await control.boundingBox()
    expect(box?.width).toBeGreaterThanOrEqual(44)
    expect(box?.height).toBeGreaterThanOrEqual(44)
  }
})

test('reduced-motion preferences disable smooth scrolling and transitions', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/')

  const motion = await page.getByRole('button', { name: /Does memory fill up/i }).evaluate((element) => ({
    transitionDuration: Number.parseFloat(getComputedStyle(element).transitionDuration),
    scrollBehaviour: getComputedStyle(document.documentElement).scrollBehavior,
  }))

  expect(motion.transitionDuration).toBeLessThanOrEqual(0.001)
  expect(motion.scrollBehaviour).toBe('auto')
})

test('the browser harness shows growth without disposal and a flat guarded run', async ({ page }) => {
  await page.goto('/')
  const report = await page.evaluate(() => window.__disposeGuard.runBenchmark(12))
  const unmanaged = report.unmanaged.final.geometries + report.unmanaged.final.textures
  const guarded = report.guarded.final.geometries + report.guarded.final.textures
  const naive = report.naive.final.geometries + report.naive.final.textures
  const native = report.native.final.geometries + report.native.final.textures

  expect(unmanaged).toBeGreaterThan(40)
  expect(guarded).toBeLessThanOrEqual(2)
  expect(naive).toBeLessThanOrEqual(2)
  expect(native).toBeLessThanOrEqual(2)
})
test('a test leads with a verdict, then a short comparison, then folded evidence', async ({ page }) => {
  await page.goto('/')

  // Before a run: what will be compared, and no numbers.
  const rows = page.locator('.result-rows')
  await expect(rows.locator('dd')).toHaveText(Array(4).fill('Not run yet'))
  await expect(page.getByText('Show the evidence')).toHaveCount(0)

  await page.getByRole('button', { name: 'Run this test' }).click()
  await expect(page.locator('.verdict')).toContainText(
    /Without clean-up, \d+ items were still in graphics memory\. With Dispose Guard, \d+ w/,
    { timeout: 30_000 },
  )
  await expect(rows.locator('dd')).toHaveText(Array(4).fill(/^\d+ left$/))

  const table = page.getByRole('table', { name: 'All four approaches in this test' })
  await expect(table).toBeHidden()
  await page.getByText('Show the evidence').click()
  await expect(table.getByRole('row')).toHaveCount(5)
  await expect(page.locator('.assertion-list li')).toHaveCount(2)
})

for (const question of [
  'Does memory fill up if nobody cleans up?',
  'Is a shared image deleted too early?',
  'Can a model be put away and used again?',
  'What if a model arrives after it was cancelled?',
]) {
  test(`the page reports the expected result for: ${question}`, async ({ page }) => {
    await page.goto('/')
    await page.getByRole('group', { name: 'Choose a test' }).getByRole('button', { name: question }).click()
    await page.getByRole('button', { name: 'Run this test' }).click()
    await expect(page.locator('.verdict')).toHaveClass(/is-pass/, { timeout: 25_000 })
    await expect(page.locator('.result-rows')).not.toContainText('Did not go as expected')
  })
}

for (const [width, height] of [[390, 844], [768, 1024], [1440, 900]] as const) {
  test(`the Run button stays put and the result fits one screen at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height })
    await page.goto('/')
    const run = page.locator('.experiment-run')
    const top = () => run.evaluate((element) => element.getBoundingClientRect().top + window.scrollY)

    // The first test has the tallest result: a chart and four rows.
    const before = await top()
    await run.click()
    await expect(page.locator('.verdict')).toHaveClass(/is-pass/, { timeout: 25_000 })
    // The button lifts two pixels on hover.
    expect(Math.abs(await top() - before)).toBeLessThanOrEqual(3)
    const result = await page.locator('.experiment-results').boundingBox()
    expect(result!.height).toBeLessThanOrEqual(height)

    // Opening the evidence makes the result taller and must not push the button
    // away from its question.
    const offset = async () =>
      (await run.boundingBox())!.y - (await page.locator('.experiment-brief').boundingBox())!.y
    const beside = await offset()
    await page.getByText('Show the evidence').click()
    expect(Math.abs(await offset() - beside)).toBeLessThanOrEqual(3)
  })
}

/** The live numbers in the hero demo, read the way a visitor reads them. */
async function demoCounts(page: Page) {
  const read = async (id: string) => {
    const cells = page.locator(`[data-approach="${id}"] td strong`)
    return { inMemory: Number(await cells.nth(0).innerText()), uploads: Number(await cells.nth(1).innerText()) }
  }
  return { never: await read('never'), immediate: await read('immediate'), guard: await read('guard') }
}

test('the hero demo shows live counts for all three approaches', async ({ page }) => {
  await page.goto('/')
  const press = (name: string) => page.getByRole('button', { name }).click()
  const status = (id: string) => page.locator(`[data-approach="${id}"] .demo-status`)
  await expect(page.getByRole('button', { name: 'Remove object 1' })).toBeEnabled()

  const loaded = { inMemory: 1, uploads: 1 }
  expect(await demoCounts(page)).toEqual({ never: loaded, immediate: loaded, guard: loaded })

  // One of three leaves: only the immediate approach touches the shared model.
  await press('Remove object 1')
  await expect(status('immediate')).toHaveText('Deleted while in use, then uploaded again.')
  await expect(status('guard')).toHaveText('Kept, because 2 objects still need it.')
  expect(await demoCounts(page)).toEqual({
    never: loaded,
    immediate: { inMemory: 1, uploads: 2 },
    guard: loaded,
  })

  await press('Remove object 2')
  await press('Remove object 3')
  await expect(status('guard')).toHaveText('Deleted after the last object left.')
  expect(await demoCounts(page)).toEqual({
    never: loaded,
    immediate: { inMemory: 0, uploads: 3 },
    guard: { inMemory: 0, uploads: 1 },
  })

  // A new visit loads the model again, and the leak keeps the old one.
  await press('Add object 2')
  expect(await demoCounts(page)).toEqual({
    never: { inMemory: 2, uploads: 2 },
    immediate: { inMemory: 1, uploads: 4 },
    guard: { inMemory: 1, uploads: 2 },
  })

  await press('Start again')
  expect(await demoCounts(page)).toEqual({ never: loaded, immediate: loaded, guard: loaded })
})

/* Window sizes with the browser's own bars taken off: two laptops, then a phone. */
for (const [width, height, last] of [
  [1366, 650, '.demo-note'],
  [1536, 730, '.demo-note'],
  [390, 664, '.demo-objects button'],
] as const) {
  test(`the hero demo is not cut off at ${width} by ${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height })
    await page.goto('/')
    await expect(page.getByRole('button', { name: 'Remove object 1' })).toBeEnabled()
    await page.evaluate(() => document.fonts.ready)
    const box = await page.locator(last).first().boundingBox()
    expect(box!.y + box!.height).toBeLessThanOrEqual(height)
  })
}

for (const [width, height] of [[1024, 768], [1366, 650], [1920, 945]] as const) {
  test(`the hero words and the panel start and end together at ${width} by ${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height })
    await page.goto('/')
    await expect(page.getByRole('button', { name: 'Remove object 1' })).toBeEnabled()
    await page.evaluate(() => document.fonts.ready)
    const at = await page.evaluate(() => {
      const box = (selector: string) => document.querySelector(selector)!.getBoundingClientRect()
      return {
        ends: box('.hero-next').bottom - box('.shared-demo').bottom,
        starts: box('h1').top - box('.shared-demo').top,
        hole: box('.hero-next').top - box('.hero-lede').bottom,
      }
    })
    expect(Math.abs(at.ends)).toBeLessThanOrEqual(1)
    expect(Math.abs(at.starts)).toBeLessThanOrEqual(10)
    expect(at.hole, 'the gap above the install line').toBeLessThanOrEqual(96)
  })
}

test('the shop comparison shows what stays behind with and without the library', async ({ page }) => {
  await page.goto('/')
  const section = page.getByRole('region', { name: 'What difference does it make?' })
  const values = section.locator('.shops dd')
  await expect(values).toHaveText(Array(6).fill('-'))

  await section.getByRole('button', { name: 'Open 20 products' }).click()
  await expect(section.getByRole('button', { name: 'Open them again' })).toBeEnabled({ timeout: 30_000 })
  await expect(values).toHaveText([
    '20 images, 80 MB', '20 times',
    '0 images, 0 MB', '40 times',
    '0 images, 0 MB', '20 times',
  ])
  await expect(section.locator('.is-held')).toHaveCount(20)
  await expect(section.getByRole('status')).toContainText('Dispose Guard held none.')
})

test('the hero demo works from the keyboard and announces each change', async ({ page }) => {
  await page.goto('/')
  const first = page.getByRole('button', { name: 'Remove object 1' })
  await expect(first).toBeEnabled()
  await first.focus()
  await page.keyboard.press('Enter')

  // Focus stays on the same control, which now offers the opposite action.
  await expect(page.getByRole('button', { name: 'Add object 1' })).toBeFocused()
  await expect(page.locator('.shared-demo [role="status"]')).toContainText('2 objects using the model')
  await page.keyboard.press('Space')
  await expect(page.getByRole('button', { name: 'Remove object 1' })).toBeFocused()
})

test('the hero demo never moves by itself, and does not animate with reduced motion', async ({ page }) => {
  await page.addInitScript(() => {
    const counter = window as unknown as { __frames: number }
    counter.__frames = 0
    const original = window.requestAnimationFrame.bind(window)
    window.requestAnimationFrame = (callback) => {
      counter.__frames += 1
      return original(callback)
    }
  })
  const frames = () => page.evaluate(() => (window as unknown as { __frames: number }).__frames)

  await page.goto('/')
  await expect(page.getByRole('button', { name: 'Remove object 1' })).toBeEnabled()
  await page.waitForTimeout(800)
  const settled = await frames()
  await page.waitForTimeout(800)
  expect(await frames()).toBe(settled)

  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.reload()
  await page.getByRole('button', { name: 'Remove object 1' }).click()
  await expect(page.getByRole('button', { name: 'Add object 1' })).toBeVisible()
  expect(await frames()).toBe(0)
})

test('a shared asset deleted early is uploaded again, or fails if its source data is gone', async ({ page }) => {
  await page.goto('/')
  const proof = await page.evaluate(() => window.__disposeGuard.runEarlyDeleteProof())

  expect(proof).toEqual({
    countAfterDelete: 0,
    countNextFrame: 2,
    uploadedAgain: true,
    failsWithoutSourceData: true,
  })
})

test('the page links to the guides and names its author', async ({ page }) => {
  await page.goto('/')

  await expect(page.getByRole('link', { name: /React Three Fiber guide/i })).toHaveAttribute('href', /docs\/r3f-guide\.md$/)
  await expect(page.getByRole('link', { name: /API reference/i })).toHaveAttribute('href', /docs\/api\.md$/)

  const author = page.getByRole('region', { name: 'Built by Oskaras Margevicius' })
  await expect(author.getByRole('link', { name: 'LinkedIn' })).toHaveAttribute(
    'href',
    'https://www.linkedin.com/in/oskaras-margevicius/',
  )
  await expect(author.getByRole('link', { name: 'GitHub' })).toHaveAttribute('href', 'https://github.com/OskarasM')
})

test('no text on the page is smaller than 14px', async ({ page }) => {
  await page.goto('/')
  const small = await page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>('body *')]
      .filter((element) => [...element.childNodes].some((node) => node.nodeType === 3 && node.textContent?.trim()))
      .filter((element) => Number.parseFloat(getComputedStyle(element).fontSize) < 14)
      .map((element) => element.outerHTML.slice(0, 80)),
  )
  expect(small).toEqual([])
})

test('one shared WebGL texture survives until the final owner releases it', async ({ page }) => {
  await page.goto('/')
  const proof = await page.evaluate(() => window.__disposeGuard.runSharedProof())

  expect(proof.actualWebGLTextureCreated).toBe(true)
  expect(proof.survivedFirstRelease).toBe(true)
  expect(proof.disposeEventsAfterFirstRelease).toBe(0)
  expect(proof.disposedAfterLastRelease).toBe(true)
  expect(proof.disposeEventsAfterLastRelease).toBe(3)
})

test('all specialised lifecycle proofs pass in a real browser', async ({ page }) => {
  await page.goto('/')
  const reports = await page.evaluate(async () => {
    const ids = ['shared', 'cache', 'canvas', 'churn', 'in-flight'] as const
    const results = []
    for (const id of ids) results.push(await window.__disposeGuard.runScenario(id, 8))
    return results
  })

  for (const report of reports) {
    expect(report.assertions, report.scenario).not.toHaveLength(0)
    expect(report.assertions.every((assertion) => assertion.passed), report.scenario).toBe(true)
  }
})

test('the compact research suite exposes raw runs, variance and proofs', async ({ page }) => {
  await page.goto('/')
  const suite = await page.evaluate(() => window.__disposeGuard.runResearchSuite(2, 6))

  expect(suite.runs).toBe(2)
  expect(suite.cyclesPerRun).toBe(6)
  expect(suite.summary.guarded.finalTotals).toHaveLength(2)
  expect(suite.proofs).toHaveLength(5)
  expect(suite.proofs.every((proof) => proof.assertions.every((item) => item.passed))).toBe(true)
})

test('mounted R3F stories hold ownership against a real WebGL driver', async ({ page }) => {
  const failures: string[] = []
  page.on('pageerror', (error) => failures.push(error.message))

  await page.goto('/')
  const report = await page.evaluate(() => window.__disposeGuard.runR3FStories())

  expect(report.assertions.map((assertion) => assertion.label)).toEqual([
    'One mounted asset serves two consumers',
    'The driver allocated a real WebGL texture',
    'The surviving consumer keeps the same WebGL handle',
    'Zero consumers does not imply eviction',
    'A later mount reuses the cached allocation',
    'A same-tick unmount and remount disposes nothing',
    'Eviction under a live consumer is deferred',
    'The final release disposes each resource exactly once',
    'The native WebGL texture is released',
    'A mount after eviction loads a new asset',
    'A Canvas remount rebuilds a working renderer',
  ])

  for (const assertion of report.assertions) {
    expect(assertion.passed, `${assertion.label}: ${assertion.detail}`).toBe(true)
  }

  expect(failures).toEqual([])
})

for (const width of [375, 390, 768, 1024, 1440]) {
  test(`the page has no horizontal overflow at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 })
    await page.goto('/')
    const dimensions = await page.evaluate(() => ({
      viewport: document.documentElement.clientWidth,
      content: document.documentElement.scrollWidth,
    }))

    expect(dimensions.content).toBeLessThanOrEqual(dimensions.viewport)
    await expect(page.getByRole('heading', { name: /Stop 3D websites filling up graphics memory/i })).toBeVisible()
  })
}

/* The presentation regressions this suite could not previously catch.
   Both of these were real defects: no web font was ever fetched, so the site
   rendered in whatever the visitor had installed, and there was no social card
   at all, so every link to this page unfurled blank. Neither shows up in a
   typecheck, a unit test or a build, and both are silent to look at. */

test('@smoke the self-hosted typefaces actually load', async ({ page }) => {
  const fontRequests: { url: string; status: number }[] = []
  page.on('response', (response) => {
    if (/\.woff2?($|\?)/.test(response.url())) {
      fontRequests.push({ url: response.url(), status: response.status() })
    }
  })

  await page.goto('/')
  // With no text drawn yet there is nothing to load, and `ready` resolves at once.
  await expect(page.locator('h1')).toBeVisible({ timeout: 20_000 })
  await page.evaluate(() => document.fonts.ready)

  // document.fonts.check() is not enough on its own: for a family with no
  // @font-face rule at all it reports true, because the text can still be
  // rendered with a fallback. Ask the FontFaceSet what it actually holds.
  const faces = await page.evaluate(() =>
    [...document.fonts].map((face) => ({ family: face.family, status: face.status })),
  )
  // Firefox reports the family with the quotes from the @font-face descriptor
  // still attached, so it answers "Archivo" where Chromium and WebKit answer
  // Archivo. Strip them before comparing or this passes in two browsers and
  // fails in the third for no reason to do with fonts.
  const loaded = (family: string) =>
    faces.some(
      (face) => face.family.replace(/^["']|["']$/g, '') === family && face.status === 'loaded',
    )

  expect(loaded('Archivo'), `display face missing. Present: ${JSON.stringify(faces)}`).toBe(true)
  expect(loaded('Atkinson Next'), 'body face missing').toBe(true)
  expect(loaded('Commit Mono'), 'chrome face missing').toBe(true)

  const headingFamily = await page.evaluate(
    () => getComputedStyle(document.querySelector('h1')!).fontFamily,
  )
  expect(headingFamily).toContain('Archivo')

  // The files have to arrive, and they have to arrive from this origin. A font
  // CDN would put visitor IP addresses on a third party and make the page
  // depend on files that can change underneath it.
  expect(fontRequests.length, 'no font file was requested at all').toBeGreaterThan(0)
  for (const request of fontRequests) {
    expect(request.status, `font request failed: ${request.url}`).toBe(200)
    expect(new URL(request.url).origin, `font served cross-origin: ${request.url}`).toBe(
      new URL(page.url()).origin,
    )
  }
})

test('@smoke the page carries the metadata a shared link needs', async ({ page }) => {
  const response = await page.goto('/')
  expect(response?.status()).toBe(200)

  const meta = await page.evaluate(() => {
    const content = (selector: string) =>
      document.querySelector<HTMLMetaElement>(selector)?.content ?? null
    return {
      title: document.title,
      description: content('meta[name="description"]'),
      ogTitle: content('meta[property="og:title"]'),
      ogDescription: content('meta[property="og:description"]'),
      ogImage: content('meta[property="og:image"]'),
      twitterCard: content('meta[name="twitter:card"]'),
      canonical: document.querySelector<HTMLLinkElement>('link[rel="canonical"]')?.href ?? null,
    }
  })

  expect(meta.title.length).toBeGreaterThan(20)
  expect(meta.description?.length ?? 0).toBeGreaterThan(60)
  expect(meta.ogTitle).toBeTruthy()
  expect(meta.ogDescription).toBeTruthy()
  expect(meta.twitterCard).toBe('summary_large_image')
  expect(meta.canonical).toBeTruthy()

  // The card image has to exist, not merely be referenced.
  expect(meta.ogImage).toBeTruthy()
  const image = await page.request.get(new URL(meta.ogImage!).pathname)
  expect(image.status(), 'og:image is referenced but not served').toBe(200)
  expect(Number(image.headers()['content-length'] ?? 0)).toBeGreaterThan(1000)
})

test('the footer links to both sibling projects', async ({ page }) => {
  await page.goto('/')
  const footer = page.locator('.site-footer')
  await expect(footer.getByRole('link', { name: 'scene-narrator' })).toBeVisible()
  await expect(footer.getByRole('link', { name: 'realtime-3d-room' })).toBeVisible()
})

/** The three tests below are the same in all three repositories, like the parts
 *  they cover. */
test('a narrow screen keeps the section links behind a Menu button', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/')
  const button = page.getByRole('button', { name: 'Menu' })
  const menu = page.locator('#site-menu')
  const first = menu.getByRole('link').first()
  const top = () => page.locator('h1').evaluate((node) => node.getBoundingClientRect().top)

  await expect(button).toHaveAttribute('aria-expanded', 'false')
  await expect(menu).toBeHidden()

  // It opens over the page, so nothing underneath moves.
  const before = await top()
  await button.focus()
  await page.keyboard.press('Enter')
  await expect(button).toHaveAttribute('aria-expanded', 'true')
  await expect(first).toBeVisible()
  expect(await top()).toBe(before)
  expect((await first.boundingBox())!.height).toBeGreaterThanOrEqual(44)

  // Nothing on the page is drawn over it.
  const covered = await menu.evaluate((nav) =>
    [...nav.querySelectorAll('a')].filter((link) => {
      const box = link.getBoundingClientRect()
      const hit = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2)
      return hit !== link
    }).length,
  )
  expect(covered).toBe(0)

  await page.keyboard.press('Escape')
  await expect(menu).toBeHidden()
  await expect(button).toBeFocused()

  // A press elsewhere, and the keyboard moving on, both close it.
  await button.click()
  await expect(menu).toBeVisible()
  await page.mouse.click(5, 800)
  await expect(menu).toBeHidden()
  await button.click()
  await page.locator('.header-link').focus()
  await expect(menu).toBeVisible()
  await page.locator('.skip-link').focus()
  await expect(menu).toBeHidden()

  // Choosing a section goes there.
  await button.click()
  const target = await first.getAttribute('href')
  await first.click()
  await expect(menu).toBeHidden()
  await expect(page.locator(target!)).toBeInViewport()

  // And on a wide screen the links are simply there.
  await page.setViewportSize({ width: 1024, height: 768 })
  await expect(button).toBeHidden()
  await expect(first).toBeVisible()
})

test('the author block has the same links, and the footer says what the other projects do', async ({
  page,
}) => {
  await page.goto('/')
  const links = page.locator('#author .author-links a')
  expect(await links.evaluateAll((all) => all.map((a) => a.getAttribute('href')))).toEqual([
    'https://www.linkedin.com/in/oskaras-margevicius/',
    'https://github.com/OskarasM',
    'https://github.com/OskarasM/three-dispose-guard',
    'https://www.npmjs.com/package/three-dispose-guard',
  ])

  const related = page.getByRole('navigation', { name: 'Related projects' }).getByRole('listitem')
  await expect(related).toHaveText([
    'scene-narratorDescribes moving 3D scenes in sentences a screen reader can read out.',
    'realtime-3d-roomA 3D room where visitors see each other move live.',
  ])
})

test('a code block can be reached and scrolled from the keyboard', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/')
  await page.evaluate(() => document.querySelectorAll('details').forEach((d) => (d.open = true)))
  const code = page.locator('.quickstart-code pre').first()
  await expect(code).toHaveAttribute('tabindex', '0')
  await expect(code).toHaveAttribute('aria-label', /scrollable$/)
  await code.focus()
  await expect(code).toBeFocused()
  await expect(code).toHaveCSS('outline-style', 'solid')
  await page.keyboard.press('ArrowRight')
  await expect.poll(() => code.evaluate((node) => node.scrollLeft)).toBeGreaterThan(0)
})
