import { defineConfig } from "prisma/config";
import { loadEnvFile } from "node:process";
import { resolve } from "node:path";
try {
  loadEnvFile(resolve(__dirname, "../../.env"));
} catch {
  /* CI uses environment variables. */
}
export default defineConfig({
  // Preserve archived tables without generating application models for them.
  experimental: { externalTables: true },
  tables: {
    external: [
      "public.ExternalSource",
      "public.ExternalListing",
      "public.ExternalDiscovery",
      "public.ExternalJob",
      "public.ComparisonProduct",
      "public.ExternalSearchDocument",
      "public.ExternalHostThrottle",
      "public.ExternalListingChange",
      "public.ExternalSyncRun",
    ],
  },
  schema: "prisma/schema.prisma",
  migrations: { path: "prisma/migrations" },
  datasource: {
    url: process.env.DATABASE_URL || "postgresql://localhost:5432/menenwbkam",
  },
});
