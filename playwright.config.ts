import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: 'e2e',
  timeout: 30_000,
  fullyParallel: true,
  workers: 4,
  reporter: 'list',
  use: {
    baseURL: 'http://localhost:4274',
    channel: 'chrome',
    serviceWorkers: 'block',
    locale: 'de-DE',
    timezoneId: 'Europe/Berlin',
  },
  webServer: {
    // Fertiger Build mit erfundenen Beispieldaten, inklusive Content-Security-Policy
    command: 'npx vite build --mode e2e --outDir dist-e2e && npx vite preview --outDir dist-e2e --port 4274 --strictPort --bypass-lock',
    url: 'http://localhost:4274',
    reuseExistingServer: false,
  },
});
