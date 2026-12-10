import { defineConfig, devices } from "@playwright/test";

// Runs against a running app: `make dev` (web on :5173, API on :8000), or set
// BASE_URL to the production server (:8080).
export default defineConfig({
  testDir: "e2e",
  timeout: 60_000,
  workers: 2,
  reporter: [["list"]],
  use: {
    baseURL: process.env.BASE_URL ?? "http://localhost:5173",
    // Use the installed Google Chrome (no browser download). Set PW_CHANNEL=""
    // to use Playwright's own Chromium, e.g. in CI after `playwright install`.
    channel: process.env.PW_CHANNEL ?? "chrome",
  },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } } },
    { name: "phone", use: { ...devices["Pixel 7"], channel: process.env.PW_CHANNEL ?? "chrome", viewport: { width: 390, height: 844 } } },
  ],
});
