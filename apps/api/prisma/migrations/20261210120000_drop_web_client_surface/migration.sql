-- The browser dashboard is gone (ADR 0004, Spec 12): its sessions end, and `web` leaves ClientSurface.
-- A former web session keeps no app, so it can never be renewed as desktop or mobile.
UPDATE "refresh_sessions"
SET "revokedAt" = COALESCE("revokedAt", CURRENT_TIMESTAMP), "surface" = NULL
WHERE "surface" = 'web';

-- Postgres cannot drop an enum value, so the type is recreated without it.
ALTER TYPE "ClientSurface" RENAME TO "ClientSurface_old";
CREATE TYPE "ClientSurface" AS ENUM ('desktop', 'mobile');
ALTER TABLE "refresh_sessions" ALTER COLUMN "surface" TYPE "ClientSurface" USING ("surface"::text::"ClientSurface");
DROP TYPE "ClientSurface_old";
