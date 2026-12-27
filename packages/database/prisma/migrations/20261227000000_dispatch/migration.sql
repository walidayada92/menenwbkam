ALTER TABLE "User" ADD COLUMN "sessionVersion" integer NOT NULL DEFAULT 0;
CREATE TABLE "Dispatch" (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 "buyerId" text NOT NULL REFERENCES "User"(id) ON DELETE CASCADE,
 "orderId" uuid NOT NULL,
 "driverId" text REFERENCES "User"(id),
 "completedAt" timestamptz,
 pin text,
 "seenAt" timestamptz,
 UNIQUE ("buyerId","orderId")
);
CREATE INDEX "Dispatch_driverId_idx" ON "Dispatch"("driverId");
