import { config } from "dotenv";
import { resolve } from "node:path";
import { parseArgs } from "node:util";

config({ path: resolve(__dirname, "../../../.env") });

/**
 *   pnpm --filter @footconnect/api rebuild-player-ratings            # report only
 *   pnpm --filter @footconnect/api rebuild-player-ratings --confirm  # replace every Player rating
 */
async function main() {
  const { values } = parseArgs({ options: { confirm: { type: "boolean", default: false } } });

  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set.");
  const target = new URL(url);
  console.info(`Target database: ${target.hostname}${target.pathname}`);

  // Loaded after dotenv so the Prisma client sees DATABASE_URL.
  const { prisma } = await import("../src/lib/prisma");
  const { rebuildPlayerRatings } = await import("../src/dev/rebuild-player-ratings");
  try {
    const { matches, players, written } = await rebuildPlayerRatings({ confirm: values.confirm });
    const counts = `${players} Players from ${matches} Verified Results`;
    console.info(
      written
        ? `Rebuilt the ratings of ${counts}.`
        : `Would rebuild the ratings of ${counts}. Nothing was changed; run it again with --confirm to write.`,
    );
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  console.error(`rebuild-player-ratings failed: ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
});
