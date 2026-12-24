"use client";
import { useState, useEffect, useRef } from "react";
import { api, ApiError } from "@/lib/api";
import { normalize } from "./departments";
import { sectionName, sections } from "./sections";
import type { Item } from "./market";

export type Product = Item & { enabled: boolean; section: string };
const path = "egypt/admin/products";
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
  const [mode, setMode] = useState<"add" | "driver" | "remove">("add");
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
      {visible.slice(0, limit).map((r) => (
        <article
          className={"admin-row" + (r.enabled ? "" : " dimmed")}
          key={r.id}
        >
          <div>
            <strong dir="auto">{name(r)}</strong>
            <small>
              {sectionName(r.section, ar)}{" "}
              {r.barcode && <bdi> · {r.barcode}</bdi>}
            </small>
          </div>
          <div className="actions">
            <span>
              {r.enabled ? t("ظاهر", "Visible") : t("مخفي", "Hidden")}
            </span>
            <button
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
              onClick={() => open("remove", r)}
            >
              {t("حذف", "Delete")}
            </button>
          </div>
        </article>
      ))}
      {visible.length > limit && (
        <button className="more" onClick={() => setLimit(limit + 40)}>
          {t("عرض المزيد", "Show more")}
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
                setMessage(
                  t("تم إنشاء حساب التوصيل.", "Delivery account created."),
                );
              } else if (mode === "remove" && selected) {
                await api(path + "/" + encodeURIComponent(selected.id), {
                  method: "DELETE",
                });
                setRows(rows.filter((x) => x.id !== selected.id));
                setMessage(t("تم حذف المنتج.", "Product deleted."));
              } else {
                const product = await api<Product>(path, {
                  method: "POST",
                  body: JSON.stringify({
                    ...data,
                    enabled: data.enabled === "on",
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
                <input type="checkbox" name="enabled" defaultChecked />
                {t("إظهار للتجار", "Visible to sellers")}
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
