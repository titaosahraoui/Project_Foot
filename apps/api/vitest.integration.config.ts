import { defineConfig } from "vitest/config";
import { INTEGRATION_WORKERS } from "./src/test/integration-global-setup";

// Integration tests run against local, RAM-backed Postgres + Redis + an Upstash REST shim
// (docker-compose.test.yml), never the Supabase/Upstash test environments. Files run in
// parallel; each worker gets its own database cloned from a migrated template.
export default defineConfig({
  test: {
    include: ["**/*.integration.test.ts"],
    testTimeout: 30000,
    hookTimeout: 30000,
    globalSetup: ["./src/test/integration-global-setup.ts"],
    setupFiles: ["./src/test/integration-worker-env.ts"],
    pool: "forks",
    // isolate: false loads the app once per worker instead of once per file (the biggest cost
    // after the database). Files in a worker share module state, so spies are always restored.
    poolOptions: { forks: { maxForks: INTEGRATION_WORKERS, minForks: 1, isolate: false } },
    restoreMocks: true,
    env: {
      NODE_ENV: "test",
      REDIS_URL: "redis://localhost:63799",
      UPSTASH_REDIS_REST_URL: "http://localhost:8079",
      UPSTASH_REDIS_REST_TOKEN: "test-token",
    },
  },
});
