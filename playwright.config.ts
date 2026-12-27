import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  retries: process.env.CI ? 1 : 0,
  workers: process.env.CI ? 2 : 3,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  timeout: process.env.BROWSERS ? 120_000 : 45_000,
  use: { baseURL: 'http://localhost:4173', trace: 'retain-on-failure' },
  webServer: {
    command: 'npm run preview',
    url: 'http://localhost:4173',
    reuseExistingServer: !process.env.CI,
  },
  projects: [
    {
      name: 'desktop',
      use: { ...devices['Desktop Chrome'], viewport: { width: 1366, height: 820 } },
      testIgnore: /mobile/,
    },
    // Slower, so only the tests of the desktop itself and of saved data: npm run test:browsers
    ...(process.env.BROWSERS
      ? (['Firefox', 'Safari'] as const).map((b) => ({
          name: b.toLowerCase(),
          use: { ...devices[`Desktop ${b}`], viewport: { width: 1366, height: 820 } },
          testMatch: /(alarms|calendar|desktop|data|life|productivity|utilities|creative|education)\.spec/,
        }))
      : []),
    { name: 'mobile', use: { ...devices['Pixel 7'] }, testMatch: /mobile/ },
  ],
});
