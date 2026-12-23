// Opens a real browser on staging so a tester can sign in by hand; saves each role's session.
// Usage: node tests/e2e-staging/save-sessions.mjs [customer merchant shipper admin]
// Sessions go to tests/e2e-staging/.auth/<role>.json (git-ignored). No password is read or stored by this script.
import fs from 'node:fs'
import path from 'node:path'
import { chromium } from '@playwright/test'

const FE = process.env.STAGING_FE_URL || 'https://washgo-tth.vercel.app'
const AUTH_DIR = path.resolve('tests/e2e-staging/.auth')
const wanted = process.argv.slice(2).length ? process.argv.slice(2) : ['customer', 'merchant', 'shipper', 'admin']
const channel = process.env.PLAYWRIGHT_BROWSER_CHANNEL || (process.platform === 'win32' ? 'msedge' : undefined)

fs.mkdirSync(AUTH_DIR, { recursive: true })
const browser = await chromium.launch({ headless: false, channel })
for (const role of wanted) {
  const context = await browser.newContext({ locale: 'vi-VN', viewport: { width: 1280, height: 800 } })
  const page = await context.newPage()
  await page.goto(`${FE}/login`)
  console.log(`[${role}] Please sign in with the ${role} account in the opened window...`)
  const deadline = Date.now() + 10 * 60 * 1000
  let saved = false
  while (Date.now() < deadline && !saved) {
    await page.waitForTimeout(2000)
    const auth = await page.evaluate(() => {
      try {
        const root = JSON.parse(localStorage.getItem('persist:root') || '{}')
        return root.auth ? JSON.parse(root.auth) : null
      } catch { return null }
    }).catch(() => null)
    const actual = auth?.user?.role?.toLowerCase()
    if (auth?.accessToken && actual) {
      if (actual !== role) {
        console.log(`[${role}] Signed in as ${actual}, expected ${role}. Sign out and use the ${role} account.`)
        await page.waitForTimeout(5000)
        continue
      }
      await context.storageState({ path: path.join(AUTH_DIR, `${role}.json`) })
      console.log(`[${role}] Session saved.`)
      saved = true
    }
  }
  if (!saved) console.log(`[${role}] Timed out, skipped.`)
  await context.close()
}
await browser.close()
