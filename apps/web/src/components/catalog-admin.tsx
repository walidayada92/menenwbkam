"use client";
import { merchants } from "./menouf";

import { Drivers } from "./drivers";
import { useState, useEffect, useRef } from "react";
import { api, ApiError } from "@/lib/api";
import { groupOf, illustration, normalize } from "./departments";
import { sectionName, sections } from "./sections";
import type { Item } from "./market";
import { formatWeight, weightSteps } from "./cart";
import { estimateText, priceDate, parseEgp } from "./pricing";

export type Product = Item & { enabled: boolean; section: string; menouf?: string[] };
const path = "egypt/admin/products";
const productArt: [RegExp, string][] = [
  [/شيبس|تايجر|بطاطس|potato chips/i, "🥔"],
  [/جبن|cheese/i, "🧀"],
  [/فراول|strawberr/i, "🍓"],
  [/مانج[او]|mango/i, "🥭"],
  [/موز|banana/i, "🍌"],
  [/شيكو|شوكو|chocolate/i, "🍫"],
  [/بسكويت|كوكيز|biscuit|cookie/i, "🍪"],
  [/حليب|لبن|milk/i, "🥛"],
  [/(?:^|\s)بيض(?:\s|$)|\beggs?\b/i, "🥚"],
  [/ليمون|lemon/i, "🍋"],
  [/برتقال|orange/i, "🍊"],
  [/تفاح|apple/i, "🍎"],
  [/زيتون|olive/i, "🫒"],
  [/عسل|honey/i, "🍯"],
  [/طماطم|tomato/i, "🍅"],
  [/دجاج|فراخ|chicken/i, "🍗"],
  [/تونة|سمك|tuna|fish/i, "🐟"],
  [/خبز|عيش|bread/i, "🍞"],
  [/قهوة|coffee/i, "☕"],
];
function productIcon(product: Product) {
  const label = [product.title, product.alternate].join(" ");
  return (
    productArt.find(([pattern]) => pattern.test(label))?.[1] ??
    illustration(product.section)
  );
}
export function CatalogAdmin({
  ar,
  initial,
}: {
  ar: boolean;
  initial: Product[];
}) {
  const t = (a: string, e: string) => (ar ? a : e);
  const [rows, setRows] = useState(initial);
  const [saved] = useState(() =>
    JSON.parse(sessionStorage.getItem("admin-switch") || "{}"),
  );
  const [search, setSearch] = useState<string>(saved.search || "");
  const [section, setSection] = useState<string>(saved.section || "");
  const [filter, setFilter] = useState<string>(saved.filter || "all");
  const [limit, setLimit] = useState<number>(saved.limit || 40);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [revision, bump] = useState(0);
  const [mode, setMode] = useState<"add" | "driver" | "remove" | "price">("add");
  const [selected, select] = useState<Product>();
  const panel = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    sessionStorage.removeItem("admin-switch");
    if (saved.y) window.scrollTo(0, saved.y);
  }, [saved]);
  useEffect(() => {
    const remember = () =>
      sessionStorage.setItem(
        "admin-switch",
        JSON.stringify({ search, section, filter, limit, y: window.scrollY }),
      );
    window.addEventListener("language-switch", remember);
    return () => window.removeEventListener("language-switch", remember);
  }, [search, section, filter, limit]);
  const term = normalize(search);
  const visible = rows.filter(
    (r) =>
      (!section || r.section === section) &&
      (filter === "all" || r.enabled === (filter === "enabled")) &&
      (!term ||
        normalize([r.title, r.alternate, r.barcode].join(" ")).includes(term)),
  );
  const options = sections.map((s) => (
    <option key={s} value={s}>
      {sectionName(s, ar)}
    </option>
  ));
  const groups = new Map<string, Product[]>();
  for (const row of visible) {
    const group = groups.get(row.section);
    if (group) group.push(row);
    else groups.set(row.section, [row]);
  }
  const preview = !section && groups.size > 1;
  const shown = Array.from(groups).slice(0, preview ? limit / 4 : 1);
  const count = (value: number) => value.toLocaleString(ar ? "ar-EG" : "en-EG");
  function focusSection(value: string) {
    setSection(value);
    setLimit(40);
    document.querySelector(".admin .tools")?.scrollIntoView({ block: "start" });
  }
  function open(action: typeof mode, item?: Product) {
    setError("");
    setMessage("");
    setMode(action);
    select(item);
    panel.current?.showModal();
  }
  async function run(task: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setMessage("");
    setError("");
    try {
      await task();
      panel.current?.close();
    } catch (e) {
      setError(
        e instanceof ApiError && e.status === 409
          ? t(
              "البريد الإلكتروني مسجل بالفعل.",
              "That email is already registered.",
            )
          : t(
              "تعذر حفظ التغييرات. حاول مرة أخرى.",
              "Could not save changes. Please retry.",
            ),
      );
    } finally {
      setBusy(false);
    }
  }
  const name = (item: Product) => (!ar && item.alternate) || item.title;
  return (
    <div className="admin">
      <div className="line">
        <h1>{t("إدارة المنتجات", "Catalog management")}</h1>
        <strong>{rows.length.toLocaleString(ar ? "ar-EG" : "en-EG")}</strong>
      </div>
      <div className="actions">
        <button onClick={() => open("add")}>
          {t("＋ إضافة منتج", "+ Add product")}
        </button>
        <button onClick={() => open("driver")}>
          {t("إنشاء حساب توصيل", "Create delivery account")}
        </button>
      </div>
      <Drivers ar={ar} revision={revision} />
      <div className="tools">
        <input
          type="search"
          placeholder={t("اسم المنتج أو الباركود", "Product name or barcode")}
          aria-label={t("بحث", "Search")}
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setLimit(40);
          }}
        />
        <select
          aria-label={t("القسم", "Section")}
          value={section}
          onChange={(e) => {
            setSection(e.target.value);
            setLimit(40);
          }}
        >
          <option value="">{t("كل الأقسام", "All sections")}</option>
          {options}
        </select>
        <select
          aria-label={t("الحالة", "Visibility")}
          value={filter}
          onChange={(e) => {
            setFilter(e.target.value);
            setLimit(40);
          }}
        >
          <option value="all">{t("كل المنتجات", "All products")}</option>
          <option value="enabled">{t("ظاهر", "Visible")}</option>
          <option value="hidden">{t("مخفي", "Hidden")}</option>
        </select>
      </div>
      <p role="status">{message}</p>
      {error && !panel.current?.open && <p role="alert">{error}</p>}
      {!visible.length && <p>{t("لا توجد نتائج", "No matching products")}</p>}
      {section && (
        <button className="back" onClick={() => focusSection("")}>
          {t("→ كل الأقسام", "← All sections")}
        </button>
      )}
      {shown.map(([kind, products]) => (
        <section className="admin-section" key={kind}>
          <div className="line">
            <h2>
              {sectionName(kind, ar)} <small>({count(products.length)})</small>
            </h2>
            {preview && products.length > 4 && (
              <button onClick={() => focusSection(kind)}>
                {t("عرض الكل ←", "View all →")}
              </button>
            )}
          </div>
          <div className="admin-grid">
            {products.slice(0, preview ? 4 : limit).map((r) => (
              <article
                className={"admin-card" + (r.enabled ? "" : " dimmed")}
                key={r.id}
              >
                <div
                  className="admin-image"
                  style={{ backgroundColor: groupOf(kind).color }}
                >
                  <span aria-hidden="true">{productIcon(r)}</span>
                  {r.image && (
                    <img
                      src={r.image}
                      loading="lazy"
                      alt=""
                      onError={(e) => {
                        e.currentTarget.hidden = true;
                      }}
                    />
                  )}
                  <span className="availability">
                    {r.enabled && r.menouf?.length
                      ? t("ظاهر", "Visible")
                      : t("مخفي", "Hidden")}
                  </span>
                </div>
                <strong dir="auto">{name(r)}</strong>
                {r.barcode && (
                  <small>
                    <bdi dir="ltr">{r.barcode}</bdi>
                  </small>
                )}
                <div className="product-estimate">
                  <span className="estimate-price">{estimateText(r.pricePiasters, r.priceFrom, ar)}{r.pricePiasters != null ? (r.soldByWeight ? t(" / كجم", " / kg") : t(" / قطعة", " / item")) : ""}</span>
                  {r.priceUpdatedAt && <small>{priceDate(r.priceUpdatedAt, ar)}</small>}
                  <button type="button" disabled={busy} onClick={() => open("price", r)}>{t("تعديل السعر", "Edit price")}</button>
                </div>
                <label className="toggle" style={{ display: "flex", gap: 6, alignItems: "center" }}>
                  <input type="checkbox" disabled={busy} checked={r.soldByWeight ?? false}
                    onChange={(e) => {
                      const soldByWeight = e.target.checked;
                      run(async () => {
                        const updated = await api<Pick<Product, "soldByWeight" | "weightStepGrams" | "pricePiasters" | "priceUpdatedAt" | "priceFrom">>(path + "/" + encodeURIComponent(r.id) + "/sale-mode", {
                          method: "POST", body: JSON.stringify({ soldByWeight }),
                        });
                        setRows(old => old.map(p => p.id === r.id ? { ...p, ...updated } : p));
                        setMessage(t("تم تحديث وحدة البيع. راجع السعر وفق الوحدة الجديدة.", "Sale unit updated. Recheck the price for the new unit."));
                      });
                    }} />
                  {t("يباع بالوزن", "Sold by weight")}
                </label>
                {r.soldByWeight && <label style={{ display: "grid", gap: 4 }}>
                  {t("وزن الوحدة", "Unit weight")}
                  <select value={r.weightStepGrams ?? 1000} disabled={busy}
                    onChange={e => {
                      const weightStepGrams = Number(e.target.value);
                      run(async () => {
                        const updated = await api<Pick<Product, "soldByWeight" | "weightStepGrams" | "pricePiasters" | "priceUpdatedAt" | "priceFrom">>(path + "/" + encodeURIComponent(r.id) + "/sale-mode", {
                          method: "POST", body: JSON.stringify({ soldByWeight: true, weightStepGrams }),
                        });
                        setRows(old => old.map(p => p.id === r.id ? { ...p, ...updated } : p));
                        setMessage(t("تم تحديث وزن الوحدة.", "Unit weight updated."));
                      });
                    }}>
                    {weightSteps.map(g => <option key={g} value={g}>{formatWeight(g, ar)}</option>)}
                  </select>
                </label>}
                <details>
                  <summary>
                    {t("منوف", "Menouf")} ·{" "}
                    {r.menouf?.join(", ") || t("غير محدد", "Unassigned")}
                  </summary>
                  {merchants.map((m) => (
                    <label key={m} style={{ display: "block" }}>
                      <input
                        type="checkbox"
                        disabled={busy}
                        checked={r.menouf?.includes(m) ?? false}
                        onChange={(e) => {
                          const current = r.menouf ?? [];
                          const menouf = e.target.checked
                            ? [...current, m]
                            : current.filter((x) => x !== m);
                          run(async () => {
                            await api(
                              path + "/" + encodeURIComponent(r.id) + "/menouf",
                              {
                                method: "POST",
                                body: JSON.stringify({ menouf }),
                              },
                            );
                            setRows(
                              rows.map((p) =>
                                p.id === r.id ? { ...p, menouf } : p,
                              ),
                            );
                          });
                        }}
                      />
                      {m}
                    </label>
                  ))}
                </details>
                <div className="card-actions">
                  <button
                    aria-label={
                      (r.enabled
                        ? t("إخفاء ", "Hide ")
                        : t("إظهار ", "Enable ")) + name(r)
                    }
                    disabled={busy}
                    onClick={() =>
                      run(async () => {
                        await api(
                          path + "/" + encodeURIComponent(r.id) + "/visibility",
                          {
                            method: "POST",
                            body: JSON.stringify({ enabled: !r.enabled }),
                          },
                        );
                        setRows(
                          rows.map((p) =>
                            p.id === r.id ? { ...p, enabled: !p.enabled } : p,
                          ),
                        );
                      })
                    }
                  >
                    {r.enabled ? t("إخفاء", "Hide") : t("إظهار", "Enable")}
                  </button>
                  <button
                    disabled={busy}
                    className="danger"
                    aria-label={t("حذف ", "Delete ") + name(r)}
                    onClick={() => open("remove", r)}
                  >
                    <svg aria-hidden="true" viewBox="0 0 24 24">
                      <path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7" />
                    </svg>
                    {t("حذف", "Delete")}
                  </button>
                </div>
              </article>
            ))}
          </div>
        </section>
      ))}
      {(preview ? groups.size > shown.length : visible.length > limit) && (
        <button className="more" onClick={() => setLimit(limit + 40)}>
          {preview
            ? t("عرض أقسام أخرى", "More sections")
            : t("عرض المزيد", "Show more")}
        </button>
      )}
      <dialog
        ref={panel}
        onCancel={(e) => {
          if (busy) e.preventDefault();
        }}
      >
        <form
          key={mode + (selected?.id || "") + String(rows.length)}
          onSubmit={(e) => {
            e.preventDefault();
            const form = e.currentTarget;
            const data = Object.fromEntries(new FormData(form));
            run(async () => {
              if (mode === "driver") {
                await api("auth/delivery-account", {
                  method: "POST",
                  body: JSON.stringify(data),
                });
                bump((n) => n + 1);
                setMessage(
                  t("تم إنشاء حساب التوصيل.", "Delivery account created."),
                );
              } else if (mode === "remove" && selected) {
                await api(path + "/" + encodeURIComponent(selected.id), {
                  method: "DELETE",
                });
                setRows(rows.filter((x) => x.id !== selected.id));
                setMessage(t("تم حذف المنتج.", "Product deleted."));
              } else if (mode === "price" && selected) {
                const pricePiasters = parseEgp(data.estimate);
                if (pricePiasters === 0) throw new Error("Invalid price");
                const updated = await api<Pick<Product, "pricePiasters" | "priceUpdatedAt" | "priceFrom">>(path + "/" + encodeURIComponent(selected.id) + "/price", {
                  method: "POST", body: JSON.stringify({ pricePiasters, priceFrom: data.priceFrom === "on" }),
                });
                setRows(old => old.map(p => p.id === selected.id ? { ...p, ...updated } : p));
                setMessage(t("تم تحديث السعر التقريبي.", "Estimated price updated."));
              } else {
                const pricePiasters = parseEgp(data.estimate);
                if (pricePiasters === 0) throw new Error("Invalid price");
                const product = await api<Product>(path, {
                  method: "POST",
                  body: JSON.stringify({
                    title: data.title, alternate: data.alternate, section: data.section, barcode: data.barcode,
                    pricePiasters, priceFrom: data.priceFrom === "on",
                    enabled: data.enabled === "on",
                    soldByWeight: data.soldByWeight === "on",
                    weightStepGrams: data.weightStepGrams ? Number(data.weightStepGrams) : undefined,
                  }),
                });
                setRows([product, ...rows]);
                setSearch("");
                setFilter("all");
                setSection("");
                setMessage(t("تمت إضافة المنتج.", "Product added."));
              }
              form.reset();
            });
          }}
        >
          {mode === "remove" ? (
            <>
              <h2>
                {t(
                  "حذف المنتج من الكتالوج؟",
                  "Delete this product from the catalog?",
                )}
              </h2>
              <strong>{selected && name(selected)}</strong>
              <p>
                {t(
                  "ستبقى الطلبات السابقة محفوظة.",
                  "Existing orders will be preserved.",
                )}
              </p>
            </>
          ) : mode === "price" && selected ? (
            <>
              <h2>{t("تعديل السعر التقريبي", "Edit estimated price")}</h2>
              <strong>{name(selected)}</strong>
              <label>{selected.soldByWeight ? t("السعر لكل كيلو (ج.م)", "Price per kg (EGP)") : t("سعر القطعة (ج.م)", "Price per item (EGP)")}
                <input type="number" name="estimate" min="0.01" max="1000000" step="0.01" defaultValue={selected.pricePiasters != null ? (selected.pricePiasters / 100).toFixed(2) : ""} />
              </label>
              <small>{t("اترك السعر فارغًا إذا لم يكن معروفًا.", "Leave blank if the price is unknown.")}</small>
              <label className="toggle"><input name="priceFrom" type="checkbox" defaultChecked={selected.priceFrom} />{t("سعر يبدأ من", "Starting-from price")}</label>
            </>
          ) : mode === "driver" ? (
            <>
              <h2>{t("حساب توصيل جديد", "New delivery account")}</h2>
              <label>
                {t("الاسم", "Name")}
                <input name="name" required minLength={2} maxLength={100} />
              </label>
              <label>
                {t("البريد الإلكتروني", "Email")}
                <input type="email" name="email" required autoComplete="off" />
              </label>
              <label>
                {t(
                  "كلمة المرور (١٠ أحرف على الأقل)",
                  "Password (at least 10 characters)",
                )}
                <input
                  type="password"
                  name="password"
                  minLength={10}
                  required
                  autoComplete="new-password"
                />
              </label>
            </>
          ) : (
            <>
              <h2>{t("منتج جديد", "New product")}</h2>
              <label>
                {t("الاسم بالعربية", "Arabic name")}
                <input
                  dir="rtl"
                  required
                  name="title"
                  pattern=".*[ء-ي].*"
                  maxLength={200}
                />
              </label>
              <label>
                {t("الاسم بالإنجليزية", "English name")}
                <input
                  dir="ltr"
                  required
                  name="alternate"
                  pattern=".*[a-zA-Z].*"
                  maxLength={200}
                />
              </label>
              <label>
                {t("القسم", "Section")}
                <select required name="section" defaultValue={section}>
                  <option value="">{t("اختر القسم", "Select section")}</option>
                  {options}
                </select>
              </label>
              <label>
                {t("الباركود (اختياري)", "Barcode (optional)")}
                <input name="barcode" maxLength={50} />
              </label>
              <label className="toggle">
                <input type="checkbox" name="soldByWeight" />
                {t("يباع بالوزن (كيلو/جرام)", "Sold by weight (kg/g)")}
              </label>
              <label>
                {t("وزن الوحدة (للمنتجات بالوزن)", "Unit weight (for weighted products)")}
                <select name="weightStepGrams" defaultValue="">
                  <option value="">{t("تلقائي حسب المنتج", "Automatic by product")}</option>
                  {weightSteps.map(g => <option key={g} value={g}>{formatWeight(g, ar)}</option>)}
                </select>
              </label>
              <label>{t("السعر التقريبي (ج.م للقطعة أو للكيلو إذا كان بالوزن)", "Estimated EGP per piece or kg if sold by weight")}
                <input type="number" name="estimate" min="0.01" max="1000000" step="0.01" />
              </label>
              <label className="toggle"><input name="priceFrom" type="checkbox" />{t("سعر يبدأ من", "Starting-from price")}</label>
              <label className="toggle">
                <input type="checkbox" name="enabled" defaultChecked />
                {t("إظهار للمشترين", "Visible to buyers")}
              </label>
            </>
          )}
          {error && <p role="alert">{error}</p>}
          <button disabled={busy} className={mode === "remove" ? "danger" : ""}>
            {mode === "remove"
              ? t("تأكيد الحذف", "Confirm deletion")
              : t("حفظ", "Save")}
          </button>
          <button
            type="button"
            className="cancel"
            disabled={busy}
            onClick={() => {
              panel.current?.close();
              setError("");
            }}
          >
            {t("إلغاء", "Cancel")}
          </button>
        </form>
      </dialog>
    </div>
  );
}
