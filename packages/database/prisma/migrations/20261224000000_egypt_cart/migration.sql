ALTER TABLE "EgyptDelivery"
  ADD COLUMN "orderId" uuid,
  ADD COLUMN "quantity" integer NOT NULL DEFAULT 1 CHECK ("quantity" > 0);
CREATE UNIQUE INDEX "EgyptDelivery_sellerId_orderId_productId_key"
  ON "EgyptDelivery" ("sellerId", "orderId", "productId");
