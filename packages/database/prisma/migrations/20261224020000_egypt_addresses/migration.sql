ALTER TABLE "EgyptDelivery" ADD COLUMN "mapPin" text;
CREATE TABLE "EgyptAddress" (
  id uuid PRIMARY KEY,
  "sellerId" text NOT NULL REFERENCES "User"(id) ON DELETE CASCADE,
  "customerPhone" text NOT NULL,
  location text NOT NULL,
  "mapPin" text NOT NULL DEFAULT '',
  "createdAt" timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX "EgyptAddress_sellerId_customerPhone_location_mapPin_key"
  ON "EgyptAddress" ("sellerId","customerPhone",location,"mapPin");
