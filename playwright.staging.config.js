import { defineConfig } from '@playwright/test'

// Runs against the deployed staging stack (real FE + real BE + real DB), never mocks.
export const STAGING_FE = process.env.STAGING_FE_URL || 'https://washgo-tth.vercel.app'
export const STAGING_API = process.env.STAGING_API_URL || 'https://washgo-tth.onrender.com'

export default defineConfig({
  testDir: './tests/e2e-staging',
  testMatch: /.*\.staging\.spec\.js/,
  // Render free tier may cold-start for up to a minute.
  timeout: 120000,
  expect: { timeout: 30000 },
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI
    ? [['line'], ['html', { open: 'never', outputFolder: 'playwright-report-staging' }], ['junit', { outputFile: 'tests/ci/results/e2e-staging.xml' }]]
    : [['list'], ['html', { open: 'never', outputFolder: 'playwright-report-staging' }]],
  use: {
    baseURL: STAGING_FE,
    browserName: 'chromium',
    channel: process.env.PLAYWRIGHT_BROWSER_CHANNEL || (process.platform === 'win32' ? 'msedge' : undefined),
    locale: 'vi-VN',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure'
  }
})
