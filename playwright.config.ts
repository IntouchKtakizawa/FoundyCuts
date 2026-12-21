import { defineConfig } from '@playwright/test';
export default defineConfig({
  testDir: './tests',
  testMatch: '*.e2e.ts',
  workers:1,
  timeout: 90_000,
  use: {
    baseURL: 'http://127.0.0.1:4173/FoundyCuts/',
    viewport: {width:1440,height:900},
    browserName: 'chromium', actionTimeout: 10000,
    launchOptions: process.env.CHROMIUM_PATH ? {executablePath:process.env.CHROMIUM_PATH} : {}
  },
  webServer: {
    command:'npm run dev -- --host 127.0.0.1 --port 4173 --strictPort',
    url:'http://127.0.0.1:4173/FoundyCuts/',
    reuseExistingServer:!process.env.CI,
    timeout:30000
  }
});
