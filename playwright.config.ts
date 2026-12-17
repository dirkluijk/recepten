import { defineConfig, devices } from "@playwright/test";

// Other checkouts on this machine may run their own preview, so pick a port with E2E_PORT and
// never reuse a server that happens to be listening: it could be serving another database.
const port = Number(process.env.E2E_PORT ?? 4173);

export default defineConfig({
  testDir: "./e2e",
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : "list",
  use: {
    // localhost, not 127.0.0.1: WebAuthn does not accept an IP address as relying party.
    baseURL: `http://localhost:${port}`,
    trace: "on-first-retry",
  },
  projects: [
    // The browsing tests only read the seeded book, so they run in parallel.
    { name: "chromium", use: { ...devices["Desktop Chrome"] }, testIgnore: /auth\.spec\.ts/ },
    { name: "mobile", use: { ...devices["Pixel 7"] }, testIgnore: /auth\.spec\.ts/ },
    // Scroll position on navigation differs in Safari, so that check also runs in WebKit.
    { name: "iphone", use: { ...devices["iPhone 13"] }, testMatch: /scroll\.spec\.ts/ },
    // The editor tests share the test editors and change recipes, users and the week menu in the
    // one e2e database. They run after the others, so no browsing test sees their changes (TASK-66).
    {
      name: "editors",
      use: { ...devices["Desktop Chrome"] },
      testMatch: /auth\.spec\.ts/,
      dependencies: ["chromium", "mobile", "iphone"],
    },
  ],
  webServer: {
    command: `npm run db:seed && npm run build && npm run db:migrate && vite preview --host 127.0.0.1 --port ${port} --strictPort`,
    env: { RECEPTEN_STATE: ".wrangler/e2e" },
    url: `http://127.0.0.1:${port}/api/health`,
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
