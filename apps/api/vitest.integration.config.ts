import { randomUUID } from "node:crypto";
import { defineConfig } from "vitest/config";
import { INTEGRATION_WORKERS } from "./src/test/integration-global-setup";

// Integration tests run against local, RAM-backed Postgres + Redis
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
      // Fresh counters every run; the IP limit is lifted so the many sign-ins across test
      // files (one client, 127.0.0.1) never trip it. The email limit stays at its default.
      RATE_LIMIT_KEY_PREFIX: `rl-test:${randomUUID()}`,
      AUTH_RATE_LIMIT_PER_IP: "1000000",
      OPEN_CITIES: "ALGIERS",
      GOOGLE_SIGN_IN_PLATFORMS: "",
      APPLE_SIGN_IN_PLATFORMS: "",
      PUSH_PLATFORMS: "",
      PUSH_LOG_ONLY: "false",
      EXPO_ACCESS_TOKEN: "",
      REDIS_URL: "redis://localhost:63799",
    },
  },
});
