CREATE TABLE "MarketplaceUpload" (
    "filename" TEXT NOT NULL,
    "publicImage" BOOLEAN NOT NULL,
    "content" BYTEA NOT NULL,
    CONSTRAINT "MarketplaceUpload_pkey" PRIMARY KEY ("filename")
);
