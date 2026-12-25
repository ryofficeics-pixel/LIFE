import { existsSync } from 'node:fs';
import { defineConfig } from '@playwright/test';

// The cloud container ships its own Chromium instead of the one Playwright downloads.
const bundled = '/opt/pw-browsers/chromium';
const launchOptions = existsSync(bundled) ? { executablePath: bundled } : {};

export default defineConfig({
  testDir: 'e2e',
  forbidOnly: !!process.env.CI,
  use: { baseURL: 'http://localhost:4173/LIFE/', trace: 'retain-on-failure', launchOptions },
  projects: [
    { name: 'phone', use: { viewport: { width: 360, height: 800 }, hasTouch: true, isMobile: true } },
    { name: 'desktop', use: { viewport: { width: 1280, height: 800 } } },
  ],
  webServer: {
    command: 'npm run build && npm run preview',
    url: 'http://localhost:4173/LIFE/',
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
