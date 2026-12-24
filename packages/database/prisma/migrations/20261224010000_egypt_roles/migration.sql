ALTER TYPE "UserRole" ADD VALUE IF NOT EXISTS 'DELIVERY';
ALTER TABLE "EgyptProduct"
  ADD COLUMN enabled boolean NOT NULL DEFAULT true,
  ADD COLUMN "deletedAt" timestamptz;
ALTER TABLE "EgyptDelivery"
  ADD COLUMN "customerPhone" text,
  ADD COLUMN location text;
