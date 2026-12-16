CREATE TABLE "EgyptProduct" (
  id text PRIMARY KEY,
  section text NOT NULL,
  title text NOT NULL,
  image text,
  price numeric(14,2) NOT NULL CHECK (price >= 0),
  source jsonb NOT NULL
);
CREATE INDEX ON "EgyptProduct" (section, title);
CREATE TABLE "EgyptDelivery" (
  id uuid PRIMARY KEY,
  "sellerId" text NOT NULL REFERENCES "User"(id),
  "productId" text NOT NULL REFERENCES "EgyptProduct"(id),
  title text NOT NULL,
  price numeric(14,2) NOT NULL,
  "createdAt" timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON "EgyptDelivery" ("sellerId", "createdAt");
