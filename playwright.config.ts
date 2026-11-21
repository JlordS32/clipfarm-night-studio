import { defineConfig } from '@playwright/test'

const baseURL = 'http://127.0.0.1:4183'

export default defineConfig({
  testDir: './tests/browser',
  outputDir: './node_modules/.cache/clipfarm-playwright',
  timeout: 60_000,
  use: { baseURL, channel: process.env.CLIPFARM_TEST_BROWSER },
  webServer: { command: 'node tests/fixture-server.ts', url: baseURL, reuseExistingServer: false },
})
