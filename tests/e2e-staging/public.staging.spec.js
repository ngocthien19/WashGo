import { expect, test } from '@playwright/test'
import { STAGING_API, STAGING_FE, recordApi, waitForApi, waitForBackend } from './helpers/staging'

// Guest flows on the deployed system: real Vercel FE, real Render BE, real PostgreSQL data.
test.beforeAll(async ({ request }) => {
  await waitForBackend(request)
})

test.describe('Staging backend health and security', () => {
  test('liveness and readiness endpoints report healthy', async ({ request }) => {
    const live = await request.get(`${STAGING_API}/health/live`)
    const ready = await request.get(`${STAGING_API}/health/ready`)
    expect(live.status()).toBe(200)
    expect(await live.json()).toEqual({ status: 'alive' })
    expect(ready.status()).toBe(200)
    expect(await ready.json()).toEqual({ status: 'ready' })
  })

  test('protected endpoints reject anonymous calls with 401', async ({ request }) => {
    const me = await request.get(`${STAGING_API}/auth/me`)
    expect(me.status()).toBe(401)
    expect((await me.json()).meta.code).toBe('Unauthenticated')
    const mine = await request.post(`${STAGING_API}/wash-order/mine`, { data: { page: 1, take: 5 } })
    expect(mine.status()).toBe(401)
  })

  test('CORS allows only the deployed frontend origin', async ({ request }) => {
    const preflight = origin => request.fetch(`${STAGING_API}/auth/login`, {
      method: 'OPTIONS',
      headers: { Origin: origin, 'Access-Control-Request-Method': 'POST' }
    })
    const allowed = await preflight(STAGING_FE)
    expect(allowed.headers()['access-control-allow-origin']).toBe(STAGING_FE)
    const foreign = await preflight('https://evil.example')
    expect(foreign.headers()['access-control-allow-origin']).toBeUndefined()
  })
})

test.describe('Guest browsing against real data', () => {
  test('home page shows services loaded from the real backend', async ({ page }) => {
    const calls = recordApi(page)
    const servicesRes = waitForApi(page, 'POST', '/customer/services/filter')
    await page.goto('/')
    const body = await (await servicesRes).json()
    expect(body.succeeded).toBe(true)
    expect(body.list.length).toBeGreaterThan(0)
    await expect(page.getByText(body.list[0].name, { exact: true }).first()).toBeVisible()
    expect(calls.every(call => call.status < 500)).toBe(true)
  })

  test('services page count and cards match the backend total', async ({ page }) => {
    const servicesRes = waitForApi(page, 'POST', '/customer/services/filter')
    await page.goto('/services')
    const body = await (await servicesRes).json()
    await expect(page.getByText(`${body.total} dịch vụ tìm thấy`)).toBeVisible()
    for (const service of body.list.slice(0, 3)) {
      await expect(page.getByText(service.name, { exact: true }).first()).toBeVisible()
    }
  })

  test('category filter sends the category to the backend and shows only its services', async ({ page, request }) => {
    const categories = await (await request.get(`${STAGING_API}/customer/service-categories`)).json()
    const all = await (await request.post(`${STAGING_API}/customer/services/filter`, { data: { page: 1, take: 50 } })).json()
    const category = categories.list.find(item => all.list.some(service => service.categoryId === item.id))
    test.skip(!category, 'No category with services on staging')
    const expected = all.list.filter(service => service.categoryId === category.id)

    await page.goto('/services')
    await expect(page.getByText(`${all.total} dịch vụ tìm thấy`)).toBeVisible()
    const filtered = page.waitForResponse(res => res.url().startsWith(STAGING_API)
      && new URL(res.url()).pathname === '/customer/services/filter'
      && (res.request().postData() || '').includes(category.id))
    await page.getByText(category.name, { exact: true }).first().click()
    const body = await (await filtered).json()
    expect(body.list.every(service => service.categoryId === category.id)).toBe(true)
    expect(body.total).toBe(expected.length)
    await expect(page.getByText(`${expected.length} dịch vụ tìm thấy`)).toBeVisible()
  })

  test('lockers page lists real lockers with their free slot counts', async ({ page }) => {
    const lockersRes = waitForApi(page, 'GET', '/customer/lockers')
    await page.goto('/lockers')
    const body = await (await lockersRes).json()
    expect(body.list.length).toBeGreaterThan(0)
    await expect(page.getByText(`${body.total} locker khả dụng`)).toBeVisible()
    const first = body.list[0]
    await expect(page.getByText(first.name, { exact: true }).first()).toBeVisible()
    await expect(page.getByText(`Còn ${first.availableSlotCount} ô trống`).first()).toBeVisible()
  })

  test('guest opening a protected page is redirected to login', async ({ page }) => {
    await page.goto('/orders')
    await expect(page).toHaveURL(/\/login$/)
    await expect(page.getByText('Vui lòng đăng nhập để sử dụng chức năng này.')).toBeVisible()
  })

  test('login with an unknown account shows the real backend error', async ({ page }) => {
    await page.goto('/login')
    await page.getByRole('textbox', { name: 'Email' }).fill(`e2e-unknown-${Date.now()}@example.test`)
    await page.getByRole('textbox', { name: 'Mật khẩu' }).fill('NotARealPassword1!')
    const loginRes = waitForApi(page, 'POST', '/auth/login')
    await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click()
    const res = await loginRes
    expect(res.status()).toBe(400)
    expect((await res.json()).meta.code).toBe('InvalidCredentials')
    await expect(page.getByText('Email hoặc mật khẩu không đúng.').first()).toBeVisible()
    await expect(page).toHaveURL(/\/login$/)
  })
})
