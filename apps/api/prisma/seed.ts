import { config } from "dotenv";
import { resolve } from "node:path";
import { prisma } from "../src/lib/prisma";
import { runPilotSeed } from "../src/dev/pilot-seed";

// Ensure environment is loaded from the repository root
config({ path: resolve(__dirname, "../../../.env") });
config({ path: resolve(process.cwd(), ".env") });
config({ path: resolve(process.cwd(), "../../.env") });

async function main() {
  try {
    await runPilotSeed(prisma);
  } finally {
    await prisma.$disconnect();
  }
}

if (require.main === module) {
  main().catch((error: unknown) => {
    console.error("Fatal error during pilot seed execution:", error);
    process.exitCode = 1;
  });
}
