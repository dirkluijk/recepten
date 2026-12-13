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
    { name: "chromium", use: { ...devices["Desktop Chrome"] } },
    // WebAuthn tests share the two test editors, so they run on one project only.
    { name: "mobile", use: { ...devices["Pixel 7"] }, testIgnore: /auth\.spec\.ts/ },
    // Scroll position on navigation differs in Safari, so that check also runs in WebKit.
    { name: "iphone", use: { ...devices["iPhone 13"] }, testMatch: /scroll\.spec\.ts/ },
  ],
  webServer: {
    command: `npm run db:seed && npm run build && npm run db:migrate && vite preview --host 127.0.0.1 --port ${port} --strictPort`,
    env: { RECEPTEN_STATE: ".wrangler/e2e" },
    url: `http://127.0.0.1:${port}/api/health`,
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
