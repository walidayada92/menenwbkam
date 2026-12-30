const assert = require("node:assert/strict");
const { groupMerchantMenus, merchantMedia, merchantName } = require("../apps/web/src/components/merchant-catalog.ts");
const restaurant = "مطاعم منوف — واحد شاورما";
const bakery = "مخابز وحلواني منوف — مخبز فجر الإسلام";
const future = "مطاعم منوف — مطعم جديد";
const rows = [
  { id: "r1", section: restaurant, title: "شاورما" },
  { id: "b1", section: bakery, title: "خبز" },
  { id: "r2", section: restaurant, title: "كريب" },
  { id: "g", section: "خضروات وفواكه", title: "بصل" },
  { id: "new", section: future, title: "وجبة" },
];
const menus = groupMerchantMenus(rows, (row) => row.section);
assert.deepEqual(menus.map((menu) => menu.name), ["واحد شاورما", "مخبز فجر الإسلام", "مطعم جديد"]);
assert.deepEqual(menus[0].rows.map((row) => row.id), ["r1", "r2"]);
assert.deepEqual(menus[1].rows.map((row) => row.id), ["b1"]);
assert.equal(menus[2].media, undefined, "New merchants have a safe named fallback");
assert.equal(merchantName("مخبوزات وعيش"), null);
const known = Object.entries(merchantMedia);
assert.equal(known.length, 18);
assert.equal(known.filter(([section]) => section.startsWith("مطاعم منوف — ")).length, 14);
assert.equal(known.filter(([section]) => section.startsWith("مخابز وحلواني منوف — ")).length, 4);
for (const [section, media] of known) {
  assert.ok(merchantName(section));
  assert.match(media.logo, /^https:\/\/kolshy\.co\/uploads\/Merchant\/.+\/logo\//);
  assert.match(media.cover, /^https:\/\/kolshy\.co\/uploads\/Merchant\/.+\/cover\//);
}
assert.equal(new Set(known.map(([, media]) => media.logo)).size, known.length);
console.log("Merchant directory: separate menus, exact product membership, 18 matching merchant logos and covers");
