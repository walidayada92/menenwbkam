"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api";
import { Market, type Item } from "./market";

type Basket = { id: string; counts: Record<string, number> };
export type Controls = {
  ar: boolean;
  counts: Basket["counts"];
  change: (id: string, n: number) => void;
  busy: boolean;
};

export function Quantity({ item, cart }: { item: Item; cart: Controls }) {
  const { ar, counts, change, busy } = cart;
  const n = counts[item.id] || 0;
  const title = (!ar && item.alternate) || item.title;
  return n ? (
    <div className="stepper" dir="ltr">
      <button
        disabled={busy}
        aria-label={(ar ? "تقليل " : "Decrease ") + title}
        onClick={() => change(item.id, n - 1)}
      >
        −
      </button>
      <output>{n}</output>
      <button
        disabled={busy}
        aria-label={(ar ? "زيادة " : "Increase ") + title}
        onClick={() => change(item.id, n + 1)}
      >
        +
      </button>
    </div>
  ) : (
    <button
      className="order"
      disabled={busy}
      onClick={() => change(item.id, 1)}
      aria-label={(ar ? "أضف للسلة " : "Add to cart ") + title}
    >
      {ar ? "أضف للسلة" : "Add to cart"}
      <span aria-hidden="true">+</span>
    </button>
  );
}

export function Shopping({
  items,
  ar,
  seller,
}: {
  items: Item[];
  ar: boolean;
  seller: string;
}) {
  const t = (a: string, e: string) => (ar ? a : e);
  const router = useRouter();
  const key = "egypt-basket:" + seller;
  const [basket, setBasket] = useState<Basket>(() => {
    try {
      const saved = JSON.parse(
        sessionStorage.getItem(key) || "null",
      ) as Basket | null;
      if (saved?.id && saved.counts) return saved;
    } catch {}
    return { id: "", counts: {} };
  });
  const [busy, setBusy] = useState(false);
  const [phone, setPhone] = useState("");
  const [location, setLocation] = useState("");
  const [error, setError] = useState("");
  const locked = useRef(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const { counts } = basket;
  const lines = items.filter((item) => counts[item.id] > 0);
  const total = lines.reduce((sum, i) => sum + counts[i.id], 0);
  useEffect(() => {
    try {
      if (Object.keys(counts).length)
        sessionStorage.setItem(key, JSON.stringify(basket));
      else sessionStorage.removeItem(key);
    } catch {}
  }, [key, basket, counts]);
  function change(id: string, n: number) {
    if (locked.current) return;
    const next = { ...counts };
    if (n > 0) next[id] = n;
    else delete next[id];
    setBasket({ id: crypto.randomUUID(), counts: next });
    setError("");
  }
  const cart = { ar, busy, counts, change };
  async function proceed() {
    if (locked.current || !total) return;
    const customerPhone = phone
      .replace(/[٠-٩]/g, (c) => String(c.charCodeAt(0) - 1632))
      .replace(/[\s()-]/g, "")
      .replace(/^(?:\+20|0020|20|0)?(1[0125]\d{8})$/, "0$1");
    if (!/^01[0125]\d{8}$/.test(customerPhone))
      return setError(
        t(
          "أدخل رقم موبايل مصري صحيح.",
          "Enter a valid Egyptian mobile number.",
        ),
      );
    if (location.trim().length < 3)
      return setError(
        t(
          "أدخل عنوان التوصيل أو رابط الخريطة.",
          "Enter a delivery address or map link.",
        ),
      );
    locked.current = true;
    setBusy(true);
    setError("");
    try {
      await api("egypt/checkout", {
        method: "POST",
        body: JSON.stringify({
          id: basket.id,
          customerPhone,
          location: location.trim(),
          items: lines.map((item) => ({
            productId: item.id,
            quantity: counts[item.id],
          })),
        }),
      });
    } catch {
      setError(
        t(
          "تعذر تأكيد الطلب. سلتك محفوظة، حاول مرة أخرى.",
          "Could not confirm the order. Your cart is saved. Please retry.",
        ),
      );
      locked.current = false;
      setBusy(false);
      return;
    }
    try {
      sessionStorage.removeItem(key);
    } catch {}
    setBasket({ id: "", counts: {} });
    dialog.current?.close();
    router.push(ar ? "/ar/delivery-orders" : "/en/delivery-orders");
  }
  return (
    <div className="shopping">
      <Market items={items} ar={ar} cart={cart} />
      <button
        className="cart-launch"
        onClick={() => dialog.current?.showModal()}
        aria-haspopup="dialog"
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M2 3h3l3 13h11l3-10H6" />
          <circle cx="9" cy="20" r="1" />
          <circle cx="18" cy="20" r="1" />
        </svg>
        {t("عرض السلة", "View cart")}
        <b aria-live="polite">{total}</b>
      </button>
      <dialog
        ref={dialog}
        aria-labelledby="cart-heading"
        onCancel={(e) => {
          if (busy) e.preventDefault();
        }}
      >
        <div className="cart-head">
          <h2 id="cart-heading">
            {t("سلة الطلبات", "Your cart")} ({total})
          </h2>
          <button
            className="close-cart"
            disabled={busy}
            onClick={() => dialog.current?.close()}
            aria-label={t("إغلاق", "Close")}
          >
            ×
          </button>
        </div>
        <div className="cart-lines">
          {!total && (
            <p>
              {t(
                "السلة فاضية. أضف منتجات من الأقسام.",
                "Your cart is empty. Add products from the catalog.",
              )}
            </p>
          )}
          {lines.map((item) => (
            <div key={item.id} className="cart-line">
              <div>
                <strong dir="auto">
                  {(!ar && item.alternate) || item.title}
                </strong>
                <button
                  disabled={busy}
                  className="remove-item"
                  onClick={() => change(item.id, 0)}
                >
                  {t("إزالة", "Remove")}
                </button>
              </div>
              <Quantity item={item} cart={cart} />
            </div>
          ))}
          {total > 0 && (
            <fieldset className="destination" disabled={busy}>
              <legend>{t("بيانات التوصيل", "Delivery details")}</legend>
              <label>
                {t("رقم موبايل العميل", "Customer mobile number")}
                <input
                  dir="ltr"
                  required
                  type="tel"
                  autoComplete="off"
                  placeholder="01XXXXXXXXX"
                  value={phone}
                  maxLength={24}
                  onChange={(e) => setPhone(e.target.value)}
                />
              </label>
              <label>
                {t(
                  "عنوان العميل أو رابط الخريطة",
                  "Customer address or map link",
                )}
                <textarea
                  dir="auto"
                  required
                  rows={2}
                  maxLength={500}
                  placeholder={t(
                    "المنطقة، الشارع، رقم المبنى والشقة",
                    "Area, street, building and apartment",
                  )}
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                />
              </label>
            </fieldset>
          )}
        </div>
        <div className="cart-foot">
          {error && <p role="alert">{error}</p>}
          {total > 0 && (
            <button disabled={busy} className="proceed" onClick={proceed}>
              {busy
                ? t("جارٍ الإرسال…", "Submitting…")
                : t("متابعة وإرسال الطلب", "Proceed & place order")}
            </button>
          )}
          <button disabled={busy} onClick={() => dialog.current?.close()}>
            {t("متابعة التسوق", "Continue shopping")}
          </button>
        </div>
      </dialog>
    </div>
  );
}
