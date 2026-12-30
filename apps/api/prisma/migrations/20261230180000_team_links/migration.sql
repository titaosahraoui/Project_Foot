-- Team links (Spec 24, #330). Only adds: the released API keeps working against this schema.

-- AlterTable
ALTER TABLE "users" ADD COLUMN     "pushTeams" BOOLEAN NOT NULL DEFAULT true;

-- CreateTable
CREATE TABLE "team_links" (
    "teamId" TEXT NOT NULL,
    "code" VARCHAR(8) NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "team_links_pkey" PRIMARY KEY ("teamId")
);

-- CreateIndex
CREATE UNIQUE INDEX "team_links_code_key" ON "team_links"("code");

-- AddForeignKey
ALTER TABLE "team_links" ADD CONSTRAINT "team_links_teamId_fkey" FOREIGN KEY ("teamId") REFERENCES "teams"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Whoever has a code can join: only the API, the table's owner, reads them.
ALTER TABLE "team_links" ENABLE ROW LEVEL SECURITY;
