-- CreateEnum
CREATE TYPE "ClientSurface" AS ENUM ('web', 'mobile');

-- AlterTable
ALTER TABLE "refresh_sessions" ADD COLUMN     "surface" "ClientSurface";
