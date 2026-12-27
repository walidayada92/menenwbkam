ALTER TABLE "Dispatch"
  ADD COLUMN "acceptedAt" timestamptz,
  ADD COLUMN "estimatedArrival" timestamptz,
  ADD COLUMN "departedAt" timestamptz;
