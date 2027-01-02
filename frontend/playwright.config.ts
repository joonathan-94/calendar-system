import { defineConfig, devices } from '@playwright/test'

const url = 'http://127.0.0.1:4173'
const browsers = {
  chromium: devices['Desktop Chrome'],
  firefox: devices['Desktop Firefox'],
  webkit: devices['Desktop Safari'],
}
const sizes = { desktop: { width: 1280, height: 800 }, phone: { width: 360, height: 740 } }

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  forbidOnly: true,
  use: { baseURL: url },
  projects: Object.entries(browsers).flatMap(([browser, device]) =>
    Object.entries(sizes).map(([size, viewport]) => ({
      name: `${browser}-${size}`,
      use: { ...device, viewport },
    })),
  ),
  webServer: {
    command: 'npm run build && npm run preview -- --host 127.0.0.1 --port 4173 --strictPort',
    url,
    reuseExistingServer: false,
  },
})
