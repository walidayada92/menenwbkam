BEGIN;

-- The existing nullable price is the estimated EGP rate per piece, or per kg.
ALTER TABLE "EgyptProduct" ADD COLUMN "priceUpdatedAt" timestamptz(6),
  ADD COLUMN "priceFrom" boolean NOT NULL DEFAULT false;
ALTER TABLE "EgyptProduct" ADD CONSTRAINT "EgyptProduct_estimated_price_check"
  CHECK ("priceUpdatedAt" IS NULL OR (price IS NOT NULL AND price > 0 AND price <= 1000000));
ALTER TABLE "EgyptDelivery" ADD COLUMN "priceFrom" boolean NOT NULL DEFAULT false;

-- Old orders retain their existing delivery flow. New requests need a final
-- quote and explicit buyer approval before the courier can mark travel/delivery.
ALTER TABLE "Dispatch"
  ADD COLUMN "pricingStatus" text NOT NULL DEFAULT 'LEGACY',
  ADD COLUMN "quoteVersion" integer NOT NULL DEFAULT 0,
  ADD COLUMN "quotedProductPiasters" integer,
  ADD COLUMN "deliveryFeePiasters" integer,
  ADD COLUMN "quotedAt" timestamptz,
  ADD COLUMN "priceApprovedAt" timestamptz;
ALTER TABLE "Dispatch" ADD CONSTRAINT "Dispatch_pricing_check" CHECK (
  (
    "pricingStatus" IN ('LEGACY','PENDING') AND "quoteVersion" = 0
    AND "quotedProductPiasters" IS NULL AND "deliveryFeePiasters" IS NULL
    AND "quotedAt" IS NULL AND "priceApprovedAt" IS NULL
  ) OR (
    "pricingStatus" IN ('QUOTED','APPROVED','REJECTED') AND "quoteVersion" > 0
    AND "quotedProductPiasters" IS NOT NULL AND "deliveryFeePiasters" IS NOT NULL
    AND "quotedProductPiasters" BETWEEN 0 AND 100000000
    AND "deliveryFeePiasters" BETWEEN 0 AND 100000000
    AND "quotedAt" IS NOT NULL
    AND ("priceApprovedAt" IS NOT NULL) = ("pricingStatus" = 'APPROVED')
  )
);
-- Existing public menu source observations, not guaranteed sale prices.
-- Starting-from menu prices retain that qualifier; no promotion is invented.
UPDATE "EgyptProduct"
SET price = (source->>'sourcePriceEGP')::numeric,
    "priceUpdatedAt" = '2026-12-29 00:00:00+02'::timestamptz,
    "priceFrom" = (source->>'sourcePriceType' = 'starting_from')
WHERE "deletedAt" IS NULL AND "priceUpdatedAt" IS NULL AND NOT "soldByWeight"
  AND source->>'source' = 'salla-public-menu'
  AND source->>'observedOn' = '2026-12-29'
  AND source->>'sourcePriceType' IN ('fixed','starting_from')
  AND CASE WHEN jsonb_typeof(source->'sourcePriceEGP') = 'number'
           THEN (source->>'sourcePriceEGP')::numeric BETWEEN 0.01 AND 1000000
           ELSE false END;

COMMIT;
