-- The Pitch Owner marks the Price of a Player's tournament as paid, and a cancellation keeps who made
-- it, so that deleting their account erases what they wrote (Spec 27, #380). Only adds: the released
-- API keeps working against this schema.

-- AlterTable
ALTER TABLE "tournaments" ADD COLUMN "pricePaymentStatus" "OfflinePaymentStatus" NOT NULL DEFAULT 'UNPAID',
ADD COLUMN "cancelledByUserId" TEXT;

-- AddForeignKey
ALTER TABLE "tournaments" ADD CONSTRAINT "tournaments_cancelledByUserId_fkey" FOREIGN KEY ("cancelledByUserId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
