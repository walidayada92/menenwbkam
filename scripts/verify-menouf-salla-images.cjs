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
    const { rows: [prices] } = await client.query(`SELECT count(*)::int AS active, count(*) FILTER (WHERE "priceUpdatedAt" IS NOT NULL AND price IS NOT NULL)::int AS estimated,
      count(*) FILTER (WHERE "priceUpdatedAt" IS NOT NULL AND source->>'source'='salla-public-menu')::int AS menus,
      count(*) FILTER (WHERE "priceUpdatedAt" IS NOT NULL AND source->>'source' IS DISTINCT FROM 'salla-public-menu')::int AS grocery,
      count(*) FILTER (WHERE "priceUpdatedAt" IS NOT NULL AND "priceFrom")::int AS starting_from
      FROM "EgyptProduct" WHERE "deletedAt" IS NULL AND enabled AND jsonb_typeof(source->'menouf')='array' AND jsonb_array_length(source->'menouf')>0`);
    console.log("Estimated price verification:", JSON.stringify(prices));
    const {rows:[launch]}=await client.query(`SELECT (SELECT count(*)::int FROM "Dispatch" WHERE "orderMode"='DIRECT' AND "completedAt" IS NULL) AS open_direct_orders,
      (SELECT count(*)::int FROM "Dispatch" WHERE "orderMode"='LEGACY' AND "completedAt" IS NULL) AS open_legacy_orders,
      (SELECT "acceptingOrders" FROM "EgyptServiceSettings" WHERE id=1) AS accepting_orders,
      (SELECT count(*)::int FROM "EgyptReceipt") AS receipts,
      (SELECT count(*)::int FROM "EgyptOrderUpdate") AS updates,
      (SELECT count(*)::int FROM "EgyptPhoneChallenge") AS phone_challenges`);
    if (launch.open_legacy_orders || launch.accepting_orders==null) throw new Error("Direct order migration incomplete");
    console.log("Direct order migration verification:",JSON.stringify(launch));
  } finally {
    await client.end();
  }
}
main().catch((error) => { console.error("Menouf image verification failed:", error.code || error.name); process.exitCode = 1; });
