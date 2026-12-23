import { defineConfig, devices } from '@playwright/test';

/** A port of its own, so that a server already up for looking at the site is left alone. */
const PORT = 3100;

/** The tests run on the built site: `bun run build` comes first. */
export default defineConfig({
  testDir: './tests',
  // One page at a time: a browser runs out of WebGL when many draw at once.
  workers: 1,
  timeout: 60_000,
  forbidOnly: Boolean(process.env.CI),
  reporter: process.env.CI ? [['github'], ['list']] : 'list',
  use: { baseURL: `http://localhost:${PORT}`, trace: 'retain-on-failure' },
  projects: [{ name: 'desktop', use: { ...devices['Desktop Chrome'] } }],
  webServer: { command: `bun run start -p ${PORT}`, port: PORT, reuseExistingServer: false },
});
