// Verify the Menouf import without logging product data or connection credentials.
const { Client } = require(require.resolve("pg", { paths: [require("node:path").resolve(__dirname, "../packages/database")] }));
async function main() {
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL missing");
  const client = new Client({ connectionString: process.env.DATABASE_URL });
  try {
    await client.connect();
    const { rows: [counts] } = await client.query(
      "SELECT count(*)::int AS total, count(*) FILTER (WHERE image IS NOT NULL AND btrim(image) <> '')::int AS with_images, count(*) FILTER (WHERE image LIKE 'https://kolshy.co/uploads/Merchant/%/items/%')::int AS original_links FROM \"EgyptProduct\" WHERE id LIKE 'salla-menouf:%' AND \"deletedAt\" IS NULL AND source->>'source' = 'salla-public-menu'"
    );
    console.log("Menouf image migration verification:", JSON.stringify(counts));
    const { rows: portions } = await client.query(
      'SELECT "weightStepGrams" AS grams, count(*)::int AS products FROM "EgyptProduct" WHERE "soldByWeight" AND "deletedAt" IS NULL GROUP BY 1 ORDER BY 1'
    );
    console.log("Weight portion verification:", JSON.stringify(portions));
  } finally {
    await client.end();
  }
}
main().catch((error) => { console.error("Menouf image verification failed:", error.code || error.name); process.exitCode = 1; });
