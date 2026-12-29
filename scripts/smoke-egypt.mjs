import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const routes = JSON.parse(
  readFileSync("apps/web/.next/server/app-paths-manifest.json", "utf8"),
);
assert.deepEqual(
  Object.keys(routes)
    .filter((s) => s.endsWith("/page") && !s.startsWith("/_"))
    .sort(),
  ["/[locale]/delivery-orders/page", "/[locale]/page"],
);
const { departments, groupOf, normalize } =
  await import("../apps/web/src/components/departments.ts");
assert.equal(new Set(departments.map((d) => d.en)).size, departments.length);
assert.equal(groupOf("ألبان وزبادي").en, "Dairy & eggs");
assert.equal(groupOf("مياه").en, "Drinks");
assert.equal(groupOf("General").en, "More essentials");
assert.equal(normalize("أرز ١٢٣"), "ارز 123");
console.log("Egypt routes, sections and search checks passed");

await import("./test-menouf-salla.mjs");
