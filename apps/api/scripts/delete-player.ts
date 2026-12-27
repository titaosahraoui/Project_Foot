import { config } from "dotenv";
import { resolve } from "node:path";
import { parseArgs } from "node:util";

config({ path: resolve(__dirname, "../../../.env") });

const USAGE =
  "Usage: pnpm --filter @footconnect/api delete-player --email <email> [--captain <team id>=<player id>]... [--confirm]";

/** Deletes a Player's account for someone who can't do it in the app (docs/operations/pilot-api.md). */
async function main() {
  const { values } = parseArgs({
    options: {
      email: { type: "string" },
      captain: { type: "string", multiple: true, default: [] },
      confirm: { type: "boolean", default: false },
    },
  });
  if (!values.email) {
    console.error(USAGE);
    process.exitCode = 1;
    return;
  }

  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set.");
  const target = new URL(url);
  console.info(`Target database: ${target.hostname}${target.pathname}`);

  // Loaded after dotenv so the Prisma client sees DATABASE_URL.
  const { prisma } = await import("../src/lib/prisma");
  const { deletePlayer } = await import("../src/dev/delete-player");
  try {
    const { lines, blocked, deleted } = await deletePlayer({
      email: values.email,
      captains: values.captain,
      confirm: values.confirm,
    });
    console.info(lines.join("\n"));
    if (deleted) {
      console.info("Deleted the account.");
    } else if (blocked) {
      console.info("Nothing was changed. Choose the new Captain first.");
      if (values.confirm) process.exitCode = 1;
    } else {
      console.info(
        "Nothing was changed. Deleting can't be undone; run it again with --confirm to delete the account.",
      );
    }
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  console.error(`delete-player failed: ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
});
