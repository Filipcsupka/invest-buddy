import { defineConfig, devices } from "@playwright/test";
import { randomBytes } from "node:crypto";

const port = Number(process.env.E2E_PORT ?? 3100);
const ownerPort = port + 1;
const ownerAvailable = Boolean(process.env.E2E_DATABASE_URL);
if (ownerAvailable) {
  process.env.E2E_OWNER_EMAIL ??= `visual-owner+${randomBytes(8).toString("hex")}@example.test`;
  process.env.E2E_OWNER_PASSWORD ??= randomBytes(36).toString("base64url");
}

// Fixture project: the standalone build with DATA_MODE=fixture, no database. Run `npm run build` first.
export default defineConfig({
  testDir: "e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: `http://127.0.0.1:${port}`,
    trace: "retain-on-failure",
    colorScheme: "light",
  },
  projects: [
    { name: "fixture", testIgnore: /visual-owner\.spec\.ts/, use: { ...devices["Desktop Chrome"] } },
    ...(ownerAvailable ? [
      { name: "owner-setup", testMatch: /owner\.setup\.ts/, use: { ...devices["Desktop Chrome"], baseURL: `http://localhost:${ownerPort}` } },
      { name: "owner-visual", testMatch: /visual-owner\.spec\.ts/, dependencies: ["owner-setup"], use: { ...devices["Desktop Chrome"], baseURL: `http://localhost:${ownerPort}`, storageState: "test-results/owner.json" } },
    ] : []),
  ],
  webServer: [
    {
      command: `sh -c "mkdir -p .next/standalone/.next && rm -rf .next/standalone/.next/static && cp -R .next/static .next/standalone/.next/static && (test ! -d public || cp -R public .next/standalone/public) && HOSTNAME=127.0.0.1 PORT=${port} node .next/standalone/server.js"`,
      url: `http://127.0.0.1:${port}/en`,
      reuseExistingServer: !process.env.CI,
      timeout: 60_000,
      env: { DATA_MODE: "fixture", NODE_ENV: "production", RATE_LIMIT: "off", ADVICE_OUTPUT: "on" },
    },
    ...(ownerAvailable ? [{
      command: `sh -c 'set -eu; export AUTH=on AUTH_URL=http://localhost:${ownerPort} AUTH_SECRET="$(openssl rand -base64 48)"; owner_id="$(npx tsx e2e/owner-seed.ts)"; export OWNER_USER_IDS="$owner_id"; HOSTNAME=127.0.0.1 PORT=${ownerPort} node .next/standalone/server.js'`,
      url: `http://localhost:${ownerPort}/en`,
      reuseExistingServer: false,
      timeout: 60_000,
      env: { DATA_MODE: "fixture", NODE_ENV: "production", RATE_LIMIT: "off", ADVICE_OUTPUT: "on", MARKETS_VIEWS: "on", OWNER_VIEW: "on", DATABASE_URL: process.env.E2E_DATABASE_URL ?? "", E2E_OWNER_EMAIL: process.env.E2E_OWNER_EMAIL ?? "", E2E_OWNER_PASSWORD: process.env.E2E_OWNER_PASSWORD ?? "" },
    }] : []),
  ],
});
