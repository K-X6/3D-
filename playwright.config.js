import { defineConfig, devices } from '@playwright/test';

const e2ePort = process.env.E2E_PORT ?? '5173';

export default defineConfig({
  testDir: './tests/e2e',
  timeout: 30000,
  fullyParallel: false,
  use: {
    baseURL: `http://127.0.0.1:${e2ePort}`,
    trace: 'on-first-retry'
  },
  projects: [
    {
      name: 'desktop',
      use: { viewport: { width: 1440, height: 920 } }
    },
    {
      name: 'mobile',
      use: { ...devices['Pixel 5'] }
    },
    {
      name: 'tablet',
      use: { viewport: { width: 768, height: 1024 } }
    },
    {
      name: 'narrow-mobile',
      use: { viewport: { width: 375, height: 812 } }
    }
  ]
});
