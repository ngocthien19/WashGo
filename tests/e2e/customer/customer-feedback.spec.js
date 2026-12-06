import { expect, test } from '@playwright/test'
import { setupNotifications } from '../helpers/notificationSession'
import { readFileSync } from 'node:fs'

const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMC/wCfyO0AAAAASUVORK5CYII=', 'base64')
async function setup(page, { empty = false, longText = false, videos = false } = {}) {
  await setupNotifications(page, { dark: true })
  const state = { fail: false, queries: [], summaryReads: 0, imageAuth: [], videoReads: [], videoFail: false }
  const rows = Array.from({ length: 20 }, (_, index) => {
    const id = `11111111-1111-4111-8111-${String(index).padStart(12, '0')}`
    return { id, overallStars: index % 2 ? 4 : 5, comment: `Careful laundry ${index + 1}${longText && index === 0 ? ' Clean clothes and helpful service.'.repeat(40) : ''}`, publishedAt: '2026-11-14T01:00:00Z', imageUrls: index === 0 ? [`/customer/reviews/${id}/images/0`] : [], ...(videos && index < 2 ? { videoUrls: [`/customer/reviews/${id}/videos/1`] } : {}), customerName: 'Never expose this name', orderCode: 'Never expose this order' }
  })
  await page.route('**/api/customer/services/filter', route => route.fulfill({ json: { succeeded: true, list: [], total: 0, currentPage: 1, totalPages: 0 } }))
  await page.route('**/api/customer/reviews**', route => {
    const url = new URL(route.request().url())
    const ok = data => route.fulfill({ json: { succeeded: true, data } })
    if (url.pathname.endsWith('/summary')) {
      state.summaryReads++
      return ok({ total: empty ? 0 : 20, averageStars: empty ? null : 4.5, distribution: [1, 2, 3, 4, 5].map(stars => ({ stars, count: !empty && stars >= 4 ? 10 : 0, rate: !empty && stars >= 4 ? 50 : 0 })) })
    }
    if (url.pathname.includes('/images/')) {
      state.imageAuth.push(route.request().headers().authorization)
      return route.fulfill({ contentType: 'image/png', body: png })
    }
    if (url.pathname.includes('/videos/')) {
      state.videoReads.push({ path: url.pathname, authorization: route.request().headers().authorization })
      return state.videoFail ? route.fulfill({ status: 404, json: { succeeded: false } }) : route.fulfill({ contentType: 'video/webm', body: readFileSync(new URL('../fixtures/review-video.webm', import.meta.url)) })
    }
    const pageNumber = Number(url.searchParams.get('page')), take = Number(url.searchParams.get('take')), stars = Number(url.searchParams.get('stars'))
    state.queries.push({ page: pageNumber, take, stars })
    if (state.fail) {
      return route.fulfill({ status: 503, json: { succeeded: false } })
    }
    const filtered = empty ? [] : rows.filter(row => !stars || row.overallStars === stars)
    return ok({ items: filtered.slice((pageNumber - 1) * take, pageNumber * take), total: filtered.length, page: pageNumber, take, hasMore: pageNumber * take < filtered.length })
  })
  return state
}

test('guests see released reviews, summary and photos without signing in', async ({ page }) => {
  const state = await setup(page)
  await page.addInitScript(() => {
    const persisted = JSON.parse(localStorage.getItem('persist:root'))
    persisted.auth = JSON.stringify({ user: null, accessToken: null, refreshToken: null })
    localStorage.setItem('persist:root', JSON.stringify(persisted))
  })
  await page.goto('/')
  await expect(page.getByRole('button', { name: 'Sign in', exact: true }).or(page.getByRole('link', { name: 'Sign in', exact: true })).first()).toBeVisible()
  const section = page.getByRole('region', { name: 'What customers say about WashGo', exact: true })
  await section.scrollIntoViewIfNeeded()
  await expect(section.getByText('20 published reviews', { exact: true })).toBeVisible()
  await expect(section.getByText('Careful laundry 1', { exact: true })).toBeVisible()
  await expect.poll(() => state.imageAuth.length).toBeGreaterThan(0)
  expect(state.imageAuth.every(value => value === undefined)).toBe(true)
  await section.getByRole('button', { name: 'View all', exact: true }).click()
  await expect(page.getByRole('dialog')).toContainText('Careful laundry 1')
})

test('Home previews up to fifteen reviews and View all opens server filters and pagination', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const state = await setup(page, { longText: true })
  const summaryResponse = page.waitForResponse(response => new URL(response.url()).pathname.endsWith('/customer/reviews/summary') && response.status() === 200)
  await page.goto('/')
  await summaryResponse
  const section = page.getByRole('region', { name: 'What customers say about WashGo', exact: true })
  await expect(section.getByText('20 published reviews', { exact: true })).toBeVisible()
  await expect(section.getByText('WashGo customer', { exact: true })).toHaveCount(15)
  await expect(section.getByText('4.5 / 5', { exact: true })).toBeVisible()
  const carousel = section.getByRole('region', { name: 'Customer review slideshow' })
  const active = carousel.locator('[data-active="true"]')
  await expect(active.getByText('WashGo customer', { exact: true })).toHaveCSS('font-size', '16px')
  await expect(active.getByText('(5/5)', { exact: true })).toBeVisible()
  const comment = active.locator('p').filter({ hasText: 'Careful laundry 1' })
  await expect(comment).toHaveCSS('-webkit-line-clamp', '4')
  await comment.hover()
  await expect(page.getByRole('tooltip')).toContainText('Clean clothes and helpful service.')
  await page.mouse.move(0, 0)
  await expect(page.getByRole('tooltip')).toHaveCount(0)
  await carousel.getByRole('button', { name: 'Show review 2', exact: true }).click()
  await active.getByText('Careful laundry 2', { exact: true }).hover()
  await expect(page.getByRole('tooltip')).toHaveCount(0)
  await carousel.getByRole('button', { name: 'Show review 1', exact: true }).click()
  await expect(section.getByRole('combobox')).toHaveCount(0)
  await expect(section.getByRole('button', { name: 'Next page', exact: true })).toHaveCount(0)
  await expect(section).not.toContainText('Never expose')
  await expect(section.locator('img[src^="blob:"]')).toBeVisible()
  if (process.env.CUSTOMER_FEEDBACK_QA) {
    await section.screenshot({ path: 'test-results/customer-feedback-desktop.png' })
  }
  expect(state.imageAuth).toEqual(['Bearer test'])
  await section.getByRole('button', { name: 'Photo 1', exact: true }).click()
  await expect(page.getByRole('dialog').locator('img[src^="blob:"]')).toBeVisible()
  await page.getByRole('dialog').getByRole('button', { name: 'Close', exact: true }).click()
  await section.getByRole('button', { name: 'View all', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: 'All reviews', exact: true })
  await expect(dialog.getByText('20 reviews found', { exact: true })).toBeVisible()
  await expect(dialog.locator('li')).toHaveCount(10)
  const body = dialog.locator('[data-dialog-body]')
  await dialog.locator('[data-pagination-header]').evaluate(header => {
    const original = header.scrollIntoView
    header.scrollIntoView = function (options) {
      window.reviewScrollBehavior = options.behavior
      return original.call(this, options)
    }
  })
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await dialog.getByRole('button', { name: 'Next page', exact: true }).click()
  await expect(dialog.locator('li').first()).toContainText('Careful laundry 11')
  await expect.poll(() => page.evaluate(() => window.reviewScrollBehavior)).toBe('smooth')
  await expect.poll(() => body.evaluate(node => node.scrollTop)).toBeLessThan(10)
  await expect(dialog.locator('li')).toHaveCount(10)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await dialog.getByRole('combobox', { name: 'Filter by rating', exact: true }).click()
  await page.getByRole('option', { name: '4 stars', exact: true }).click()
  await expect(dialog.getByText('10 reviews found', { exact: true })).toBeVisible()
  expect(state.queries.at(-1)).toEqual({ page: 1, take: 10, stars: 4 })
  expect(state.summaryReads).toBe(1)
  await page.setViewportSize({ width: 375, height: 812 })
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  if (process.env.CUSTOMER_FEEDBACK_QA) {
    await dialog.screenshot({ path: 'test-results/customer-feedback-mobile.png' })
  }
  await page.keyboard.press('Escape')
  await expect(dialog).not.toBeVisible()
  await expect(section.getByText('20 published reviews', { exact: true })).toBeVisible()
  await expect(section.getByRole('button', { name: 'View all', exact: true })).toBeFocused()
})

test('reviews change only through dots and chevrons, with clickable controls over the cards', async ({ page }) => {
  await page.clock.install()
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await setup(page, { longText: true })
  await page.goto('/')
  const carousel = page.getByRole('region', { name: 'Customer review slideshow', exact: true })
  await carousel.scrollIntoViewIfNeeded()
  const first = carousel.getByRole('button', { name: 'Show review 1', exact: true })
  const second = carousel.getByRole('button', { name: 'Show review 2', exact: true })
  await expect(first).toHaveAttribute('aria-current', 'true')
  await page.clock.fastForward(14000)
  await expect(first).toHaveAttribute('aria-current', 'true')
  await expect(carousel.getByRole('button', { name: /Pause reviews|Resume reviews/ })).toHaveCount(0)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await second.click()
  await expect(second).toHaveAttribute('aria-current', 'true')
  await carousel.evaluate(node => node.scrollIntoView({ block: 'center', behavior: 'instant' }))
  await carousel.getByRole('button', { name: 'Next review', exact: true }).click()
  await expect(carousel.locator('li[data-active="true"]')).toContainText('Careful laundry 3')
  await carousel.getByRole('button', { name: 'Previous review', exact: true }).click()
  await expect(second).toHaveAttribute('aria-current', 'true')
  await first.click()
  await carousel.getByRole('button', { name: 'Previous review', exact: true }).click()
  await expect(carousel.locator('li[data-active="true"]')).toContainText('Careful laundry 15')
  await carousel.getByRole('button', { name: 'Next review', exact: true }).click()
  await expect(first).toHaveAttribute('aria-current', 'true')
  for (const width of [320, 390, 1280]) {
    await page.setViewportSize({ width, height: 900 })
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    const active = carousel.locator('li[data-active="true"]')
    expect(await active.evaluate(node => node.scrollHeight <= node.clientHeight)).toBe(true)
    await carousel.evaluate(node => node.scrollIntoView({ block: 'center', behavior: 'instant' }))
    for (const name of ['Previous review', 'Next review']) {
      expect(await carousel.getByRole('button', { name, exact: true }).evaluate(node => {
        const box = node.getBoundingClientRect()
        const hit = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2)
        return node === hit || node.contains(hit)
      })).toBe(true)
    }
  }
  if (process.env.CUSTOMER_FEEDBACK_QA) {
    await carousel.screenshot({ path: 'test-results/review-controls-dark.png' })
    await carousel.getByRole('button', { name: 'Next review', exact: true }).hover()
    await carousel.screenshot({ path: 'test-results/review-controls-dark-hover.png' })
  }
})

test('review carousel keeps its height and controls stable between long and short cards', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await setup(page, { longText: true })
  await page.goto('/')
  const carousel = page.getByRole('region', { name: 'Customer review slideshow', exact: true })
  const active = carousel.locator('li[data-active="true"]')
  const geometry = () => carousel.evaluate(node => {
    const root = node.getBoundingClientRect()
    const track = node.querySelector('ul').getBoundingClientRect()
    const card = node.querySelector('[data-active="true"]').getBoundingClientRect()
    const next = node.querySelector('button[aria-label="Next review"]').getBoundingClientRect()
    const dot = node.querySelector('button[aria-current="true"]').getBoundingClientRect()
    return { height: root.height, trackHeight: track.height, nextY: next.y - root.y, dotY: dot.y - root.y, cardHeight: card.height, cardFits: card.top >= track.top && card.bottom <= track.bottom }
  })
  for (const width of [320, 390, 1280]) {
    await page.setViewportSize({ width, height: 900 })
    await carousel.getByRole('button', { name: 'Show review 1', exact: true }).click()
    await expect(active.getByRole('button', { name: 'Photo 1', exact: true })).toBeEnabled()
    const before = await geometry()
    expect(before.cardFits).toBe(true)
    await carousel.getByRole('button', { name: 'Next review', exact: true }).click()
    await expect(active).toContainText('Careful laundry 2')
    const after = await geometry()
    expect(after.cardHeight).toBeLessThan(before.cardHeight)
    expect(after.cardFits).toBe(true)
    for (const key of ['height', 'trackHeight', 'nextY', 'dotY']) {
      expect(after[key]).toBeCloseTo(before[key], 0)
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  }
})

for (const guest of [false, true]) {
  test(`public review videos show paused previews and play in Home and all reviews (guest=${guest})`, async ({ page }) => {
    const state = await setup(page, { videos: true, longText: true })
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.setViewportSize({ width: guest ? 390 : 1280, height: 900 })
    if (guest) {
      await page.addInitScript(() => {
        const persisted = JSON.parse(localStorage.getItem('persist:root'))
        persisted.auth = JSON.stringify({ user: null, accessToken: null, refreshToken: null })
        localStorage.setItem('persist:root', JSON.stringify(persisted))
      })
    }
    await page.goto('/')
    const section = page.getByRole('region', { name: 'What customers say about WashGo', exact: true })
    const active = section.locator('[data-active="true"]')
    const play = active.getByRole('button', { name: 'Review video 1', exact: true })
    state.videoFail = true
    await play.scrollIntoViewIfNeeded()
    await expect.poll(() => state.videoReads.length).toBeGreaterThan(0)
    const photoBox = await active.getByRole('button', { name: 'Photo 1', exact: true }).boundingBox()
    const playBox = await play.boundingBox()
    expect(playBox.width).toBe(photoBox.width)
    expect(playBox.height).toBe(photoBox.height)
    await play.click()
    const player = page.getByRole('dialog', { name: 'Review video 1', exact: true })
    await expect(player.getByRole('alert')).toBeVisible()
    state.videoFail = false
    await player.getByRole('button', { name: 'Try again', exact: true }).click()
    await expect(player.locator('video')).toHaveAttribute('controls', '')
    await expect.poll(() => player.locator('video').evaluate(video => video.readyState >= 2 && video.videoWidth > 0)).toBe(true)
    await expect.poll(() => player.locator('video').evaluate(video => video.currentTime)).toBeGreaterThan(0)
    const reads = state.videoReads.length
    await page.keyboard.press('Escape')
    await expect(player).toHaveCount(0)
    await expect.poll(() => play.locator('video').evaluate(video => video.readyState >= 2 && video.videoWidth > 0 && video.paused)).toBe(true)
    await expect(play.locator('video')).not.toHaveAttribute('autoplay')
    await play.click()
    await expect.poll(() => player.locator('video').evaluate(video => video.currentTime)).toBeGreaterThan(0)
    expect(state.videoReads).toHaveLength(reads)
    await player.getByRole('button', { name: 'Close', exact: true }).click()
    await expect(player).toHaveCount(0)
    await section.getByRole('button', { name: 'View all', exact: true }).click()
    const all = page.getByRole('dialog', { name: 'All reviews', exact: true })
    const videoOnly = all.locator('li').nth(1)
    await expect(videoOnly.getByRole('button', { name: 'Photo 1' })).toHaveCount(0)
    await videoOnly.getByRole('button', { name: 'Review video 1', exact: true }).click()
    await expect.poll(() => player.locator('video').evaluate(video => video.readyState >= 2)).toBe(true)
    expect(state.videoReads.every(row => guest ? row.authorization === undefined : row.authorization === 'Bearer test')).toBe(true)
    expect(state.videoReads.every(row => row.path.endsWith('/videos/1'))).toBe(true)
    await page.keyboard.press('Escape')
    await expect(all).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  })
}

test('empty feedback keeps its average unknown and a failed list can retry', async ({ page }) => {
  const state = await setup(page, { empty: true }); state.fail = true
  const failedList = page.waitForResponse(response => new URL(response.url()).pathname.endsWith('/customer/reviews') && response.status() === 503)
  await page.goto('/')
  await failedList
  const section = page.locator('section[aria-labelledby="customer-feedback-heading"]')
  await expect(section.getByRole('alert')).toBeVisible()
  await expect(section.getByText('0 published reviews', { exact: true })).toBeVisible()
  await expect(section).toContainText('—')
  state.fail = false
  await section.getByRole('button', { name: 'Try again', exact: true }).click()
  await expect(section.getByRole('alert')).toHaveCount(0)
  await expect(section.getByText('WashGo customer', { exact: true })).toHaveCount(0)
})


test('Home steps and feedback keep full background photos on mobile in both themes', async ({ page }) => {
  await setup(page)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/')
  for (const dark of [false, true]) {
    await page.evaluate(value => document.documentElement.classList.toggle('dark', value), dark)
    for (const width of [320, 390]) {
      await page.setViewportSize({ width, height: 844 })
      for (const id of ['how-it-works', 'customer-feedback']) {
        const section = page.locator(`#${id}`), photo = section.locator('img').first()
        await section.scrollIntoViewIfNeeded()
        await photo.evaluate(image => image.decode())
        const geometry = await photo.evaluate(image => {
          const box = image.getBoundingClientRect(), section = image.closest('section').getBoundingClientRect()
          return { width: box.width, height: box.height, ratio: image.naturalHeight / image.naturalWidth, sectionWidth: section.width, left: box.left, right: box.right, sectionLeft: section.left, sectionRight: section.right }
        })
        await expect(photo).toHaveCSS('object-fit', 'contain')
        expect(geometry.height / geometry.width).toBeCloseTo(geometry.ratio, 3)
        expect(geometry.width).toBeGreaterThanOrEqual(geometry.sectionWidth - 3)
        expect(geometry.left).toBeGreaterThanOrEqual(geometry.sectionLeft - 1)
        expect(geometry.right).toBeLessThanOrEqual(geometry.sectionRight + 1)
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
        if (process.env.CUSTOMER_BACKGROUND_QA && width === 390) {
          await section.screenshot({ path: `test-results/${id}-${dark ? 'dark' : 'light'}-mobile.png` })
        }
      }
    }
    await page.setViewportSize({ width: 1280, height: 900 })
    for (const id of ['how-it-works', 'customer-feedback']) {
      const section = page.locator(`#${id}`)
      await section.scrollIntoViewIfNeeded()
      await expect(section.locator('img').first()).toHaveCSS('object-fit', 'cover')
      if (process.env.CUSTOMER_BACKGROUND_QA) {
        await section.screenshot({ path: `test-results/${id}-${dark ? 'dark' : 'light'}-desktop.png` })
      }
    }
  }
})
