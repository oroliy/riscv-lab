import { defineConfig } from '@playwright/test'
import { existsSync } from 'node:fs'
const baseURL = process.env.BASE_URL || 'http://127.0.0.1:3000/'
export default defineConfig({
  testDir: 'tests',
  testMatch: '**/*.spec.ts',
  timeout: 30000,
  webServer: process.env.BASE_URL
    ? undefined
    : { command: 'npm run dev', url: baseURL, reuseExistingServer: true },
  use: {
    baseURL,
    launchOptions: { executablePath: existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined },
  },
})
