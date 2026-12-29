import { defineConfig } from '@playwright/test'
const preview = process.env.AIVORA_BUILD === '1'
const baseURL = preview ? 'http://127.0.0.1:4173' : 'http://127.0.0.1:5173'
export default defineConfig({
  testDir: 'tests',
  workers: 1,
  timeout: 40000,
  expect: { timeout: 6000 },
  use: {
    baseURL,
    channel: process.env.AIVORA_CHROMIUM ? 'chromium' : 'chrome',
    viewport: { width: 1440, height: 900 },
  },
  webServer: {
    command: preview ? 'npm run preview -- --strictPort' : 'npm run dev -- --strictPort',
    url: baseURL,
    reuseExistingServer: !preview,
  },
})
