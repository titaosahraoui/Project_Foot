import { config } from "dotenv";
import { resolve } from "node:path";
import { parseArgs } from "node:util";

config({ path: resolve(__dirname, "../../../.env") });

const USAGE =
  "Usage: pnpm --filter @footconnect/api create-admin --email <email> --name <display name> --password <password>";

async function main() {
  const { values } = parseArgs({
    options: {
      email: { type: "string" },
      name: { type: "string" },
      password: { type: "string" },
    },
  });
  if (!values.email || !values.name || !values.password) {
    console.error(USAGE);
    process.exitCode = 1;
    return;
  }

  // Loaded after dotenv so the Prisma client sees DATABASE_URL.
  const { prisma } = await import("../src/lib/prisma");
  const { bootstrapAdmin } = await import("../src/dev/create-admin");
  try {
    const result = await bootstrapAdmin(prisma, {
      email: values.email,
      displayName: values.name,
      password: values.password,
    });
    console.info(
      result === "created"
        ? `Created Admin ${values.email}.`
        : `Admin ${values.email} already exists; nothing changed.`,
    );
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  console.error(`create-admin failed: ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
});
