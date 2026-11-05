import { workerDatabaseUrl } from "./integration-global-setup";

// Runs before each test file's imports, so src/config/env.ts sees this worker's own database.
const url = workerDatabaseUrl(process.env.VITEST_POOL_ID ?? "1");
process.env.DATABASE_URL = url;
process.env.DIRECT_URL = url;
