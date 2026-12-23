import fs from 'node:fs'
import path from 'node:path'
import { expect } from '@playwright/test'

export const STAGING_FE = process.env.STAGING_FE_URL || 'https://washgo-tth.vercel.app'
export const STAGING_API = process.env.STAGING_API_URL || 'https://washgo-tth.onrender.com'
export const AUTH_DIR = path.resolve('tests/e2e-staging/.auth')
export const ROLES = ['customer', 'merchant', 'shipper', 'admin']

export const sessionFile = role => path.join(AUTH_DIR, `${role}.json`)
export const hasSession = role => fs.existsSync(sessionFile(role))

// Render free tier sleeps when idle; wait until the real backend answers before testing.
export async function waitForBackend(request) {
  await expect.poll(async () => {
    const res = await request.get(`${STAGING_API}/health/ready`, { timeout: 60000 }).catch(() => null)
    return res?.status() ?? 0
  }, { timeout: 180000, intervals: [2000, 5000, 10000] }).toBe(200)
}

// Records every response from the real staging API so tests can prove no mock was involved.
export function recordApi(page) {
  const calls = []
  page.on('response', res => {
    const url = new URL(res.url())
    if (url.origin === new URL(STAGING_API).origin) {
      calls.push({ method: res.request().method(), path: url.pathname, status: res.status() })
    }
  })
  return calls
}

export const waitForApi = (page, method, pathname) => page.waitForResponse(res => {
  const url = new URL(res.url())
  return url.origin === new URL(STAGING_API).origin && url.pathname === pathname && res.request().method() === method
}, { timeout: 90000 })

// Reads the persisted Redux auth slice that the app itself writes after login.
export async function readAuth(page) {
  return page.evaluate(() => {
    const root = JSON.parse(localStorage.getItem('persist:root') || '{}')
    return root.auth ? JSON.parse(root.auth) : null
  })
}

export async function apiAs(page, request, method, pathname, data) {
  const auth = await readAuth(page)
  return request.fetch(`${STAGING_API}${pathname}`, {
    method,
    data,
    headers: { Authorization: `Bearer ${auth?.accessToken}` }
  })
}

// Count labels render "<strong>N</strong> label" with an animated duplicate digit, so match the accessible text.
export async function expectCountLabel(page, total, label) {
  const holder = page.locator('*:has(> strong)').filter({ hasText: label }).first()
  await expect(holder).toBeVisible()
  await expect(holder.locator('strong').first()).toMatchAriaSnapshot(`- strong: "${total}"`)
}

// KPI cards render "<h2>title</h2><p>N</p>" with an animated duplicate; compare the first accessible number.
export async function expectKpi(page, title, value) {
  const card = page.getByRole('heading', { name: title, exact: true }).locator('..')
  await expect(card.getByRole('paragraph').first()).toContainText(String(value))
}
