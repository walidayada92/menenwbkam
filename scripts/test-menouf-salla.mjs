import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { merchants, restaurants, bakeries } from "../apps/web/src/components/menouf.ts";
import { groupOf, normalize } from "../apps/web/src/components/departments.ts";
import { sectionName, sections } from "../apps/web/src/components/sections.ts";

const sql = readFileSync(
  new URL("../packages/database/prisma/migrations/20261229000000_menouf_salla_catalog/migration.sql", import.meta.url),
  "utf8",
);
const match = sql.match(/\$menouf_salla\$([\s\S]*?)\$menouf_salla\$/);
assert.ok(match, "Migration embeds catalog JSON");
const rows = JSON.parse(match[1]);
assert.equal(rows.length, 1075);
assert.equal(new Set(rows.map((r) => r.id)).size, rows.length);
assert.equal(new Set(rows.map((r) => r.section + "\u0000" + r.title)).size, rows.length);
assert.equal(new Set(rows.map((r) => r.source.storeName)).size, 18);
assert.equal(restaurants.length, 14);
assert.equal(bakeries.length, 4);
assert.equal(new Set(merchants).size, merchants.length);
const api = readFileSync(new URL("../apps/api/src/menouf.ts", import.meta.url), "utf8");
const apiList = api.match(/export const merchants = \[([\s\S]*?)\];/)[1];
assert.deepEqual(Array.from(apiList.matchAll(/'([^']+)'/g), (m) => m[1]), merchants);
const sectionsSeen = new Set();
let restaurantCount = 0;
for (const row of rows) {
  const { source } = row;
  assert.ok(row.id.startsWith("salla-menouf:"));
  assert.ok(row.title.endsWith(" — " + source.storeName));
  assert.ok(sections.includes(row.section));
  assert.ok(source.menuCategory);
  assert.ok(source.sourceUrl.startsWith("https://talabsalla.com/store/"));
  assert.ok(Number.isFinite(source.sourcePriceEGP) && source.sourcePriceEGP >= 0);
  assert.ok(["fixed", "starting_from"].includes(source.sourcePriceType));
  assert.equal(source.menouf.length, 1);
  assert.ok(merchants.includes(source.menouf[0]));
  const restaurant = source.storeSection === "restaurant";
  if (restaurant) restaurantCount++;
  assert.equal(groupOf(row.section).en, restaurant ? "Menouf restaurants" : "Menouf bakeries & desserts");
  assert.ok(sectionName(row.section, false).endsWith(source.storeName));
  assert.ok(normalize(row.title).includes(normalize(source.storeName)));
  sectionsSeen.add(row.section);
}
assert.equal(restaurantCount, 968);
assert.equal(rows.length - restaurantCount, 107);
assert.equal(sectionsSeen.size, 18);
assert.match(sql, /item\.title, NULL, NULL, item\.source, true/);
assert.match(sql, /ON CONFLICT \(id\) DO NOTHING;/);
assert.equal(groupOf("مخبوزات وعيش").en, "Bakery");
console.log("Menouf catalog: 1,075 products, 18 merchants, correct departments and private sale prices");
