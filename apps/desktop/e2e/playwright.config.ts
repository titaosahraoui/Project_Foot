import { defineConfig } from "@playwright/test";

/**
 * The desktop smoke suite. Started by the runner (`pnpm --filter @footconnect/desktop test:e2e`),
 * which opens the app and provides the API and the database. Every test shares that one window and
 * one Credential Manager entry, so tests run one at a time.
 */
export default defineConfig({
  testDir: ".",
  testMatch: "**/*.e2e.ts",
  outputDir: ".output/test-results",
  workers: 1,
  fullyParallel: false,
  retries: 0,
  // Several failures in one window usually share a cause, such as the window being closed.
  maxFailures: 3,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: [["list"]],
  // Grouped by account, so the window signs in as few times as possible. Confirming the seed's Booking
  // request changes what Today, the sidebar badge and the Schedule show, so that test runs after every
  // test that reads them. The new request arrives after that.
  projects: [
    { name: "accounts", testMatch: ["**/admin.e2e.ts", "**/session.e2e.ts"] },
    {
      name: "read",
      testIgnore: ["**/admin.e2e.ts", "**/session.e2e.ts", "**/requests.e2e.ts", "**/new-request.e2e.ts", "**/window-close.e2e.ts"],
    },
    { name: "answer-seed", testMatch: "**/requests.e2e.ts", dependencies: ["read"] },
    { name: "new-request", testMatch: "**/new-request.e2e.ts", dependencies: ["answer-seed"] },
    // Ends the app, so nothing can run after it.
    { name: "close", testMatch: "**/window-close.e2e.ts", dependencies: ["accounts", "new-request"] },
  ],
  use: { trace: "retain-on-failure" },
});
