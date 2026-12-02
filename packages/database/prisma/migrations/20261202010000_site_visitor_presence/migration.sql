ALTER TABLE "SiteVisitor" ADD COLUMN "lastSeenAt" TIMESTAMPTZ(3);

CREATE INDEX "SiteVisitor_lastSeenAt_idx" ON "SiteVisitor"("lastSeenAt");
