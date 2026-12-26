-- Cities (Spec 19, #283). Only adds columns: the released API keeps working against this schema.
-- Existing Teams become Algiers. Existing Players have no cities, so the app asks them once.
-- The last statement rounds the positions Players already saved.

-- CreateEnum
CREATE TYPE "City" AS ENUM ('ALGIERS', 'BLIDA', 'ORAN');

-- AlterTable
ALTER TABLE "users" ADD COLUMN     "cities" "City"[] DEFAULT ARRAY[]::"City"[];

-- AlterTable
ALTER TABLE "teams" ADD COLUMN     "city" "City" NOT NULL DEFAULT 'ALGIERS';

-- AlterTable
ALTER TABLE "team_availabilities" ADD COLUMN     "city" "City";

-- The same rounding as `toApproximateArea` in packages/shared, which rounds halves up. ROUND() would
-- round them to even.
UPDATE "users"
SET "lat" = FLOOR("lat" * 100 + 0.5) / 100,
    "lng" = FLOOR("lng" * 100 + 0.5) / 100
WHERE "lat" IS NOT NULL OR "lng" IS NOT NULL;
