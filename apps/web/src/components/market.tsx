"use client";
import { useEffect, useMemo, useState } from "react";
import { Quantity, formatWeight, type Controls } from "./cart";
import { lineEstimate, estimateText, priceDate, type EstimateProduct } from "./pricing";
import { sectionName } from "./sections";
import { departments, groupOf, illustration, normalize } from "./departments";
import { groupMerchantMenus, merchantName, type MerchantMenu } from "./merchant-catalog";
export type OrderLine = { productId?: string; title: string; alternate?: string; quantity: number; weightGrams?: number; estimatedPiasters?: number; estimateFrom?: boolean; availabilityStatus?: "REQUESTED" | "OMITTED" | "SUBSTITUTED"; substituteTitle?: string };
export type Item = EstimateProduct & {
  orderMode?: "DIRECT" | "LEGACY";
  substitutionPolicy?: "REMOVE" | "SIMILAR" | "CALL";
  cancelledAt?: string | null;
  shoppingAt?: string | null;
  actualProductsPiasters?: number | null;
  actualDeliveryPiasters?: number | null;
  actualPriceAt?: string | null;
  receiptIds?: string[];
  pricingStatus?: "LEGACY" | "PENDING" | "QUOTED" | "APPROVED" | "REJECTED";
  quoteVersion?: number;
  quotedProductPiasters?: number | null;
  deliveryFeePiasters?: number | null;
  quotedAt?: string | null;
  priceApprovedAt?: string | null;
  trip?: string;
  assigned?: boolean;
  acceptedAt?: string;
  estimatedArrival?: string;
  departedAt?: string;
  completedAt?: string;
  done?: boolean;
  gps?: string;
  driverName?: string;
  seenAt?: string;
  id: string;
  title: string;
  section?: string;
  customerPhone?: string;
  location?: string;
  mapPin?: string;
  image?: string;
  createdAt?: string;
  soldByWeight?: boolean;
  weightStepGrams?: number;
  lines?: OrderLine[];
  alternate?: string;
  barcode?: string;
};
export function Welcome({
  ar,
  login = false,
}: {
  ar: boolean;
  login?: boolean;
}) {
  return (
    <div className="welcome">
      <div>
        <span>{ar ? "طلبات وتوصيل في منوف" : "Local delivery in Menouf"}</span>
        <h1>
          {ar ? "طلباتك من المطاعم والبقالة في مكان واحد" : "Food and groceries in one place"}
        </h1>
        <p>
          {login
            ? ar
              ? "تصفح المطاعم والمخابز والحلويات والبقالة وسجّل الدخول لطلب التوصيل."
              : "Browse local restaurants, bakeries, desserts and groceries. Sign in to order delivery."
            : ar
              ? "اختار من المطاعم والمخابز والحلويات والبقالة، أو ابحث عن منتج واطلب التوصيل."
              : "Browse restaurants, bakeries, desserts and groceries, or search for a product and request delivery."}
        </p>
      </div>
      <div className="bag" aria-hidden="true" />
    </div>
  );
}
type IndexedItem = { item: Item; group: ReturnType<typeof groupOf>; text: string };
type StoreMenu = MerchantMenu<IndexedItem>;

function MerchantArtwork({ menu }: { menu: StoreMenu }) {
  const group = groupOf(menu.section);
  return (
    <div className="merchant-artwork" style={{ backgroundColor: group.color }}>
      <span aria-hidden="true">{group.icon}</span>
      {menu.media?.cover && (
        <img className="merchant-cover" src={menu.media.cover} alt="" loading="lazy"
          onError={(e) => { e.currentTarget.hidden = true; }} />
      )}
      {menu.media?.logo && (
        <img className="merchant-logo" src={menu.media.logo} alt="" loading="lazy"
          onError={(e) => { e.currentTarget.hidden = true; }} />
      )}
    </div>
  );
}

export function Market({
  items,
  ar,
  cart,
}: {
  items: Item[];
  ar: boolean;
  cart: Controls;
}) {
  const [saved] = useState(() => {
    try {
      return JSON.parse(sessionStorage.getItem("market-switch") || "{}");
    } catch {
      return {};
    }
  });
  const [dept, setDept] = useState<string>(saved.dept || "");
  const [category, setCategory] = useState<string>(saved.category || "");
  const [query, setQuery] = useState<string>(saved.query || "");
  const [limit, setLimit] = useState<number>(saved.limit || 36);
  useEffect(() => {
    sessionStorage.removeItem("market-switch");
    if (saved.y) window.scrollTo(0, saved.y);
  }, [saved]);
  useEffect(() => {
    const remember = () =>
      sessionStorage.setItem(
        "market-switch",
        JSON.stringify({ dept, category, query, limit, y: window.scrollY }),
      );
    window.addEventListener("language-switch", remember);
    return () => window.removeEventListener("language-switch", remember);
  }, [dept, category, query, limit]);
  const t = (a: string, e: string) => (ar ? a : e);
  const index = useMemo(
    () =>
      items.map((item) => ({
        item,
        group: groupOf(item.section || ""),
        text: normalize(
          [
            item.title,
            item.alternate,
            item.section,
            sectionName(item.section || "", false),
            item.barcode,
          ].join(" "),
        ),
      })),
    [items],
  );
  const groups = useMemo(
    () =>
      departments
        .map((d) => {
          const rows = index.filter((x) => x.group === d);
          return { ...d, rows, menus: groupMerchantMenus(rows, (x) => x.item.section) };
        })
        .filter((g) => g.rows.length),
    [index],
  );
  const active = groups.find((g) => g.en === dept);
  const source = active?.rows ?? index;
  const words = normalize(query).split(/\s+/);
  const results = source.filter(
    (x) =>
      (!category || x.item.section === category) &&
      words.every((w) => x.text.includes(w)),
  );
  const selectedMenu = active?.menus.find((menu) => menu.section === category);
  const merchantDirectory = Boolean(active?.menus.length && !category);
  const directoryMenus = merchantDirectory
    ? (active?.menus ?? []).filter((menu) =>
        menu.rows.some((row) => words.every((word) => row.text.includes(word))),
      )
    : [];
  const searchMenus = !active && query.trim()
    ? groups.flatMap((group) => group.menus).filter((menu) =>
        words.every((word) => normalize(menu.name).includes(word)),
      )
    : [];
  const nf = new Intl.NumberFormat(ar ? "ar-EG" : "en-EG");

  function choose(name: string) {
    setDept(name);
    setCategory("");
    setLimit(36);
    setQuery("");
    window.scrollTo(0, 0);
  }
  function openMenu(menu: StoreMenu) {
    setDept(groupOf(menu.section).en);
    setCategory(menu.section);
    setQuery("");
    setLimit(36);
    window.scrollTo(0, 0);
  }
  useEffect(() => {
    const home = () => choose("");
    window.addEventListener("market-home", home);
    return () => window.removeEventListener("market-home", home);
  }, []);

  function merchantCard(menu: StoreMenu) {
    return (
      <button key={menu.section} className="merchant-card" type="button"
        aria-label={t("عرض قائمة ", "View menu for ") + menu.name}
        onClick={() => openMenu(menu)}>
        <MerchantArtwork menu={menu} />
        <div className="merchant-card-info">
          <strong dir="auto">{menu.name}</strong>
          <span>{nf.format(menu.rows.length)} {t("صنف بالقائمة", "menu items")}</span>
        </div>
      </button>
    );
  }
  function card({ item, group }: (typeof index)[number]) {
    return (
      <article key={item.id} className="product">
        <div
          className="photo"
          style={{ backgroundColor: item.image ? "white" : group.color + "88" }}
        >
          <span aria-hidden="true">{illustration(item.section || "")}</span>
          {item.image && (
            <img
              src={item.image}
              alt=""
              loading="lazy"
              onError={(e) => {
                e.currentTarget.hidden = true;
              }}
            />
          )}
        </div>
        {!selectedMenu && (
          <small dir="auto">{merchantName(item.section) ?? sectionName(item.section || "", ar)}</small>
        )}
        <strong dir="auto">{(!ar && item.alternate) || item.title}</strong>
        <div className="product-estimate">
          <span className="estimate-price">{estimateText(lineEstimate(item, 1, item.weightStepGrams ?? 1000), item.priceFrom, ar)}</span>
          {item.pricePiasters != null && item.soldByWeight && <small>{t("لكل ", "Per ")}{formatWeight(item.weightStepGrams ?? 1000, ar)}</small>}
          {item.priceUpdatedAt && <small className="estimate-date">{t("تحديث ", "Updated ")}{priceDate(item.priceUpdatedAt, ar)}</small>}
        </div>
        <Quantity item={item} cart={cart} />
      </article>
    );
  }
  const browsing = !active && !query.trim();
  return (
    <>
      <div className="search">
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <circle cx="10" cy="10" r="7" />
          <path d="m15 15 6 6" />
        </svg>
        <input
          type="search"
          aria-label={t("بحث", "Search")}
          placeholder={selectedMenu
            ? t("دور على أكلة في القائمة", "Search this menu")
            : t("دور على منتج أو مطعم أو باركود", "Search products, restaurants or barcodes")}
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setLimit(36);
          }}
        />
      </div>
      {browsing ? (
        <>
          <Welcome ar={ar} />
          <div className="line">
            <h2>{t("تسوّق حسب القسم", "Shop by department")}</h2>
            <small>
              {nf.format(items.length)} {t("منتج", "products")}
            </small>
          </div>
          <div className="departments">
            {groups.map((d) => (
              <button key={d.en} onClick={() => choose(d.en)}>
                <span aria-hidden="true" style={{ backgroundColor: d.color }}>
                  {d.icon}
                </span>
                {ar ? d.ar : d.en}
              </button>
            ))}
          </div>
          {groups.map((d) => {
            if (d.menus.length) {
              return (
                <section key={d.en}>
                  <div className="line">
                    <h2>{ar ? d.ar : d.en}</h2>
                    <button onClick={() => choose(d.en)}>
                      {t("عرض الكل", "See all")} {ar ? "←" : "→"}
                    </button>
                  </div>
                  <div className="shelf merchant-shelf">{d.menus.map(merchantCard)}</div>
                </section>
              );
            }
            const sections = Array.from(
              new Set(d.rows.map((x) => x.item.section)),
            );
            const picks = sections
              .flatMap((s) =>
                d.rows
                  .filter((x) => x.item.section === s)
                  .slice(0, 8)
                  .map((x, i) => ({ x, i })),
              )
              .sort((a, b) => a.i - b.i)
              .slice(0, 8);
            return (
              <section key={d.en}>
                <div className="line">
                  <h2>{ar ? d.ar : d.en}</h2>
                  <button onClick={() => choose(d.en)}>
                    {t("عرض الكل", "See all")} {ar ? "←" : "→"}
                  </button>
                </div>
                <div className="shelf">{picks.map(({ x }) => card(x))}</div>
              </section>
            );
          })}
        </>
      ) : (
        <>
          <button className="back" onClick={() => choose(selectedMenu && active ? active.en : "")}>
            {selectedMenu && active
              ? (ar ? "→ " + active.ar : "← " + active.en)
              : t("→ كل الأقسام", "← All departments")}
          </button>
          {selectedMenu && (
            <div className="merchant-menu-header">
              <MerchantArtwork menu={selectedMenu} />
              <div className="line">
                <h1 dir="auto">{selectedMenu.name}</h1>
                <small>{nf.format(results.length)} {t("صنف بالقائمة", "menu items")}</small>
              </div>
            </div>
          )}
          {!selectedMenu && (
            <div className="line">
              <h1>{active ? (ar ? active.ar : active.en) : t("نتائج البحث", "Search results")}</h1>
              <small>{nf.format(merchantDirectory ? directoryMenus.length : results.length)} {merchantDirectory ? t("محل", "stores") : t("منتج", "products")}</small>
            </div>
          )}
          {active && !active.menus.length && (
            <div className="chips">
              {[
                "",
                ...new Set(
                  source.map((x) => x.item.section || "").filter(Boolean),
                ),
              ].map((s) => (
                <button
                  key={s}
                  aria-pressed={category === s}
                  onClick={() => {
                    setCategory(s);
                    setLimit(36);
                  }}
                >
                  {sectionName(s, ar) || t("الكل", "All")}
                </button>
              ))}
            </div>
          )}
          {merchantDirectory ? (
            <>
              <div className="merchant-grid">{directoryMenus.map(merchantCard)}</div>
              {!directoryMenus.length && <p role="status">{t("مفيش مطاعم أو محلات مطابقة للبحث.", "No matching stores.")}</p>}
            </>
          ) : (
            <>
              {searchMenus.length > 0 && (
                <section className="merchant-search-results">
                  <div className="line"><h2>{t("مطاعم ومحلات مطابقة", "Matching restaurants & stores")}</h2></div>
                  <div className="shelf merchant-shelf">{searchMenus.map(merchantCard)}</div>
                </section>
              )}
              <div className="grid">{results.slice(0, limit).map(card)}</div>
              {!results.length && !searchMenus.length && (
                <p role="status">
                  {t(
                    "مفيش نتائج. جرّب اسم تاني أو اختار قسم مختلف.",
                    "No matches. Try another name or department.",
                  )}
                </p>
              )}
              {results.length > limit && (
                <button className="more" onClick={() => setLimit(limit + 36)}>
                  {t("عرض المزيد", "Show more")}
                </button>
              )}
            </>
          )}
        </>
      )}
    </>
  );
}
