import { parseArgs } from "node:util";
import { divisionName } from "@footconnect/shared";
import { LOCAL_WORLD_ENV } from "../src/dev/local-world";

/**
 * Gives a Player of the local world a Promotion to look at, by verifying real matches.
 *
 *   pnpm test-promotion --player player.a2 --case up
 *
 * It uses the local world's database, never the one in `.env`. DATABASE_URL or REDIS_URL set in the
 * shell replace it, and are refused unless they are on this computer.
 */
async function main(): Promise<void> {
  // Before anything reads `.env`, as the local world does.
  for (const [name, value] of Object.entries(LOCAL_WORLD_ENV)) process.env[name] ??= value;
  const { env } = await import("../src/config/env");
  const { assertLocalServices } = await import("../src/dev/local-only");
  assertLocalServices(env);

  const { PROMOTION_CASES, playTestPromotion } = await import("../src/dev/test-promotion");
  const { values } = parseArgs({ options: { player: { type: "string" }, case: { type: "string" } } });
  const name = values.case as keyof typeof PROMOTION_CASES;
  if (!values.player || !Object.hasOwn(PROMOTION_CASES, name)) {
    const cases = Object.entries(PROMOTION_CASES).map(([key, c]) => `  ${key.padEnd(12)} ${c.description}`);
    throw new Error(
      `Usage: pnpm test-promotion --player player.a2 --case <case>\n\nCases:\n${cases.join("\n")}`,
    );
  }

  const { seedEmail } = await import("../src/dev/seed-world");
  const email = values.player.includes("@") ? values.player : seedEmail(values.player);
  const { logger } = await import("../src/lib/logger");
  logger.level = "warn";
  const { prisma } = await import("../src/lib/prisma");
  try {
    const { matchIds, waiting } = await playTestPromotion(email, name);
    const { promotion } = waiting;
    console.info(`${email}: ${PROMOTION_CASES[name].description}. Verified ${matchIds.length} match(es).`);
    console.info(
      promotion
        ? `Waiting for the Player: ${promotion.kind} to ${divisionName(promotion.divisionTo)}, Elo ${promotion.eloFrom ?? "hidden"} to ${promotion.eloTo}.`
        : "Nothing is waiting for the Player.",
    );
    console.info("The local world's worker sends the notifications.");
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  console.error(`Test Promotion failed: ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
});
