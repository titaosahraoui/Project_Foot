import { defineConfig } from "@playwright/test";

/**
 * The desktop smoke suite. Started by the runner (`pnpm --filter @footconnect/desktop test:e2e`),
 * which provides the app, the API and the database. One app window, one debug port and one
 * Credential Manager entry, so tests run one at a time.
 */
export default defineConfig({
  testDir: ".",
  testMatch: "**/*.e2e.ts",
  outputDir: ".output/test-results",
  workers: 1,
  fullyParallel: false,
  retries: 0,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: [["list"]],
  use: { trace: "retain-on-failure" },
});
