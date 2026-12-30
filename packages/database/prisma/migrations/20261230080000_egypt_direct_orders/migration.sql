BEGIN;
ALTER TABLE "Dispatch" ADD COLUMN "orderMode" text NOT NULL DEFAULT 'DIRECT',
 ADD COLUMN "substitutionPolicy" text NOT NULL DEFAULT 'REMOVE',
 ADD COLUMN "cancelledAt" timestamptz,
 ADD COLUMN "shoppingAt" timestamptz,
 ADD COLUMN "actualProductsPiasters" integer,
 ADD COLUMN "actualDeliveryPiasters" integer,
 ADD COLUMN "actualPriceAt" timestamptz;
-- Preserve completed historical orders and all previously recorded quotes.
-- Every open order and every new checkout proceeds without buyer price approval.
UPDATE "Dispatch" SET "orderMode"='LEGACY' WHERE "completedAt" IS NOT NULL;
ALTER TABLE "Dispatch" ADD CONSTRAINT "Dispatch_order_mode_check" CHECK ("orderMode" IN ('LEGACY','DIRECT')),
 ADD CONSTRAINT "Dispatch_substitutions_check" CHECK ("substitutionPolicy" IN ('REMOVE','SIMILAR','CALL')),
 ADD CONSTRAINT "Dispatch_actual_price_check" CHECK (
  ("actualProductsPiasters" IS NULL AND "actualDeliveryPiasters" IS NULL AND "actualPriceAt" IS NULL)
  OR ("actualProductsPiasters" IS NOT NULL AND "actualDeliveryPiasters" IS NOT NULL AND "actualPriceAt" IS NOT NULL
      AND "actualProductsPiasters" BETWEEN 0 AND 100000000 AND "actualDeliveryPiasters" BETWEEN 0 AND 100000000)),
 ADD CONSTRAINT "Dispatch_cancellation_check" CHECK ("cancelledAt" IS NULL OR "completedAt" IS NULL);
ALTER TABLE "EgyptDelivery" ADD COLUMN "availabilityStatus" text NOT NULL DEFAULT 'REQUESTED',
 ADD COLUMN "substituteTitle" text,
 ADD COLUMN "availabilityUpdatedAt" timestamptz,
 ADD CONSTRAINT "EgyptDelivery_availability_check" CHECK (
  ("availabilityStatus"='REQUESTED' AND "substituteTitle" IS NULL)
  OR ("availabilityStatus"='OMITTED' AND "substituteTitle" IS NULL AND "availabilityUpdatedAt" IS NOT NULL)
  OR ("availabilityStatus"='SUBSTITUTED' AND length(btrim(coalesce("substituteTitle",''))) BETWEEN 2 AND 200 AND "availabilityUpdatedAt" IS NOT NULL)
 );
CREATE TABLE "EgyptReceipt" (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), "dispatchId" uuid NOT NULL REFERENCES "Dispatch"(id) ON DELETE CASCADE,
 image bytea NOT NULL CHECK (octet_length(image) BETWEEN 4 AND 450000),
 "createdAt" timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX "EgyptReceipt_dispatchId_idx" ON "EgyptReceipt"("dispatchId");
CREATE TABLE "EgyptOrderUpdate" (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), "dispatchId" uuid NOT NULL REFERENCES "Dispatch"(id) ON DELETE CASCADE,
 kind text NOT NULL, "createdAt" timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX "EgyptOrderUpdate_dispatchId_createdAt_idx" ON "EgyptOrderUpdate"("dispatchId","createdAt");
CREATE TABLE "EgyptServiceSettings" (
 id integer PRIMARY KEY CHECK(id=1),
 "acceptingOrders" boolean NOT NULL DEFAULT true,
 "areaAr" text NOT NULL DEFAULT 'مدينة منوف', "areaEn" text NOT NULL DEFAULT 'Menouf city',
 "hoursAr" text, "hoursEn" text, "supportPhone" text
);
INSERT INTO "EgyptServiceSettings"(id) VALUES (1);
CREATE TABLE "EgyptPhoneChallenge" (
 phone text PRIMARY KEY, digest text NOT NULL, "expiresAt" timestamptz NOT NULL, attempts integer NOT NULL DEFAULT 0
);
CREATE TABLE "EgyptOtpSend" (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), phone text NOT NULL, "clientKey" text NOT NULL, "createdAt" timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX "EgyptOtpSend_phone_createdAt_idx" ON "EgyptOtpSend"(phone,"createdAt");
CREATE INDEX "EgyptOtpSend_clientKey_createdAt_idx" ON "EgyptOtpSend"("clientKey","createdAt");
CREATE INDEX "EgyptOtpSend_createdAt_idx" ON "EgyptOtpSend"("createdAt");
COMMIT;
