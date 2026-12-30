"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AddressPicker, type Destination } from "./address-picker";
import { api } from "@/lib/api";
import { Market, type Item } from "./market";
import { lineEstimate, estimateText, summarizeEstimates } from "./pricing";
import { useServiceSettings, ServiceNotice } from "./service-settings";

type Basket = { substitutionPolicy?: "REMOVE"|"SIMILAR"|"CALL"; id: string; counts: Record<string, number>; weights: Record<string, number> };
const validWeight = (g: number) => Number.isInteger(g) && g >= 1 && g <= 50000;
export const weightSteps = [50, 100, 125, 250, 500, 750, 1000, 2000, 2500];
const stepOf = (item: Item) => item.weightStepGrams ?? 1000;
const validPortion = (item: Item, grams: number) => validWeight(grams) && grams % stepOf(item) === 0;
export function formatWeight(grams: number, ar: boolean) {
  const kg = grams >= 1000;
  return new Intl.NumberFormat(ar ? "ar-EG" : "en-EG", { maximumFractionDigits: 3 }).format(kg ? grams / 1000 : grams) + (kg ? (ar ? " كجم" : " kg") : (ar ? " جم" : " g"));
}
export type Controls = {
  ar: boolean;
  counts: Basket["counts"];
  change: (id: string, n: number) => void;
  weights: Basket["weights"];
  changeWeight: (id: string, grams: number) => void;
  busy: boolean;
};

function WeightQuantity({ item, cart }: { item: Item; cart: Controls }) {
  const { ar, busy, weights, changeWeight } = cart;
  const step = stepOf(item);
  const grams = validPortion(item, weights[item.id]) ? weights[item.id] : 0;
  const n = grams / step;
  const title = (!ar && item.alternate) || item.title;
  const unit = formatWeight(step, ar);
  const averagePiece = (step === 2500 || step === 750) &&
    /متوسط\s+(?:وزن\s+)?القطع[هة]|average\s+(?:piece\s+weight|weight\s+per\s+piece)/iu
      .test([item.title, item.alternate].filter(Boolean).join(" "));
  const nf = new Intl.NumberFormat(ar ? "ar-EG" : "en-EG");
  return (
    <div className="weight-control">
      <small className="weight-unit">{averagePiece ? (ar ? "حوالي " : "About ") : ""}{unit} {averagePiece ? (ar ? "/ قطعة" : "/ piece") : (ar ? "/ وحدة" : "/ unit")}</small>
      {n ? (
        <>
          <div className="stepper" dir="ltr">
            <button type="button" disabled={busy}
              aria-label={(ar ? "تقليل " : "Decrease ") + title + " · " + unit}
              onClick={() => changeWeight(item.id, grams - step)}>−</button>
            <output aria-label={ar ? "الكمية" : "Quantity"}>{nf.format(n)}</output>
            <button type="button" disabled={busy || grams + step > 50000}
              aria-label={(ar ? "زيادة " : "Increase ") + title + " · " + unit}
              onClick={() => changeWeight(item.id, grams + step)}>+</button>
          </div>
          <strong className="weight-total" aria-live="polite">{averagePiece ? (ar ? "الإجمالي التقريبي: " : "Approx. total: ") : (ar ? "الإجمالي: " : "Total: ")}{formatWeight(grams, ar)}</strong>
        </>
      ) : (
        <button type="button" className="order" disabled={busy}
          aria-label={(ar ? "أضف " : "Add ") + unit + " · " + title}
          onClick={() => changeWeight(item.id, step)}>
          {ar ? "أضف للسلة" : "Add to cart"}<span aria-hidden="true">+</span>
        </button>
      )}
    </div>
  );
}

export function Quantity({ item, cart }: { item: Item; cart: Controls }) {
  if (item.soldByWeight) return <WeightQuantity item={item} cart={cart} />;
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
  buyer,
}: {
  items: Item[];
  ar: boolean;
  buyer: string;
}) {
  const t = (a: string, e: string) => (ar ? a : e);
  const router = useRouter();
  const key = "egypt-basket:" + buyer;
  const [basket, setBasket] = useState<Basket>(() => {
    try {
      const saved = JSON.parse(
        sessionStorage.getItem(key) || "null",
      ) as Basket | null;
      if (saved?.id && saved.counts) return { ...saved, weights: saved.weights ?? {} };
    } catch {}
    return { id: "", counts: {}, weights: {} };
  });
  const [busy, setBusy] = useState(false);
  const [address, setAddress] = useState<Destination>();
  const [picking, setPicking] = useState(false);
  const [error, setError] = useState("");
  const substitutionPolicy=basket.substitutionPolicy??"REMOVE";
  const settings=useServiceSettings();
  const locked = useRef(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const { counts, weights } = basket;
  const mismatches = items.filter(i => i.soldByWeight
    ? counts[i.id] > 0 || (weights[i.id] > 0 && !validPortion(i, weights[i.id]))
    : weights[i.id] > 0);
  const mismatchIds = new Set(mismatches.map(i => i.id));
  const lines = items.filter(i => !mismatchIds.has(i.id) && (i.soldByWeight ? validPortion(i, weights[i.id]) : counts[i.id] > 0));
  const priceSummary = summarizeEstimates(lines.map(i => ({
    estimatedPiasters: lineEstimate(i, counts[i.id] ?? 1, weights[i.id]), estimateFrom: i.priceFrom
  })));
  const total = lines.reduce((sum, i) => sum + (i.soldByWeight ? weights[i.id] / stepOf(i) : counts[i.id]), 0);
  useEffect(() => {
    try {
      if (Object.keys(counts).length || Object.keys(weights).length)
        sessionStorage.setItem(key, JSON.stringify(basket));
      else sessionStorage.removeItem(key);
    } catch {}
  }, [key, basket, counts, weights]);
  function change(id: string, n: number) {
    if (locked.current) return;
    setBasket(old => {
      const counts = { ...old.counts }, weights = { ...old.weights };
      if (n > 0) counts[id] = n;
      else delete counts[id];
      delete weights[id];
      return { ...old, id: crypto.randomUUID(), counts, weights };
    });
    setError("");
  }
  function changeWeight(id: string, grams: number) {
    const item = items.find(i => i.id === id);
    if (locked.current || !item?.soldByWeight || (grams !== 0 && !validPortion(item, grams))) return;
    setBasket(old => {
      const counts = { ...old.counts }, weights = { ...old.weights };
      delete counts[id];
      if (grams) weights[id] = grams;
      else delete weights[id];
      return { ...old, id: crypto.randomUUID(), counts, weights };
    });
    setError("");
  }
  const cart = { ar, busy, counts, change, weights, changeWeight };
  async function proceed() {
    if (locked.current || !total || mismatches.length || settings?.acceptingOrders===false) return;
    if (!address) {
      setPicking(true);
      return;
    }
    locked.current = true;
    setBusy(true);
    setError("");
    try {
      await api("egypt/checkout", {
        method: "POST",
        body: JSON.stringify({
          id: basket.id,
          substitutionPolicy,
          ...address,
          items: lines.map((item) => ({
            productId: item.id,
            quantity: item.soldByWeight ? 1 : counts[item.id],
            ...(item.soldByWeight ? { weightGrams: weights[item.id] } : {}),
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
    setBasket({ id: "", counts: {}, weights: {} });
    dialog.current?.close();
    router.push(ar ? "/ar/delivery-orders" : "/en/delivery-orders");
  }
  return (
    <div className="shopping">
      {mismatches.length > 0 && <p className="notice" role="alert">{t("تغيرت وحدة بيع بعض المنتجات. اختر الوزن أو العدد من جديد في السلة.", "Some sale units changed. Select the weight or quantity again in your cart.")}</p>}
      <ServiceNotice settings={settings} ar={ar} />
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
          {mismatches.map(item => <div key={"unit-" + item.id} className="cart-line">
            <div><strong dir="auto">{(!ar && item.alternate) || item.title}</strong><small>{t("تغيرت وحدة البيع", "Sale unit changed")}{weights[item.id] > 0 ? " · " + formatWeight(weights[item.id], ar) : ""}</small><button disabled={busy} className="remove-item" onClick={() => change(item.id, 0)}>{t("إزالة", "Remove")}</button></div>
            <Quantity item={item} cart={cart} />
          </div>)}
          {!total && !mismatches.length && (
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
                <span className="estimate-price">{estimateText(lineEstimate(item, counts[item.id] ?? 1, weights[item.id]), item.priceFrom, ar)}</span>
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
          {total > 0 && <div className="cart-estimates">
            <div><span>{priceSummary.unknownCount ? t("إجمالي المنتجات ذات السعر المعروف", "Subtotal of priced products") : t("إجمالي المنتجات التقريبي", "Estimated products subtotal")}</span>
              <strong>{priceSummary.knownCount ? estimateText(priceSummary.knownSubtotal, !!priceSummary.fromCount, ar) : t("غير محدد", "Not yet known")}</strong></div>
            {!!priceSummary.unknownCount && <small>{priceSummary.unknownCount} {t("منتج بدون سعر مؤكد", "item(s) without an estimate")}</small>}
            <div><span>{t("التوصيل", "Delivery")}</span><strong>{t("يُحدد عند تأكيد الطلب", "Set on order confirmation")}</strong></div>
            <p>{t("الأسعار تقريبية. بإرسال الطلب أنت تطلب من المندوب الشراء مباشرة؛ الحساب حسب الفاتورة الفعلية ورسوم التوصيل، والدفع عند الاستلام. يمكن الإلغاء قبل قبول المندوب.", "Prices are estimates. By placing the order you request immediate shopping; pay the actual receipt total plus delivery at your door. Cancel before a driver accepts.")}</p>
          </div>}
          {total > 0 && <div className="substitution-choice">
            <label>{t("لو منتج مش متوفر؟", "If an item is unavailable?")}
              <select value={substitutionPolicy} disabled={busy} onChange={e => {
                const value=e.target.value as "REMOVE"|"SIMILAR"|"CALL";
                setBasket(old=>({...old,substitutionPolicy:value,id:crypto.randomUUID()}));
              }}>
                <option value="REMOVE">{t("احذف المنتج غير المتوفر", "Remove unavailable items")}</option>
                <option value="SIMILAR">{t("اختر بديلًا مشابهًا بسعر قريب", "Similar alternative at a comparable price")}</option>
                <option value="CALL">{t("اتصل بي قبل الاستبدال", "Call me before substituting")}</option>
              </select>
            </label>
          </div>}
          {total > 0 && (
            <button
              className="address-summary"
              aria-haspopup="dialog"
              disabled={busy}
              onClick={() => setPicking(true)}
            >
              <strong>{t("عنوان التوصيل", "Delivery address")}</strong>
              {address ? (
                <>
                  <bdi dir="ltr">{address.customerPhone}</bdi>
                  <span dir="auto">{address.location}</span>
                  <small>
                    {address.mapPin
                      ? t("تم تحديد الموقع · تغيير", "Pin selected · Change")
                      : t("تغيير العنوان", "Change address")}
                  </small>
                </>
              ) : (
                <span>
                  {t(
                    "＋ أضف عنوانًا أو اختر عنوانًا محفوظًا",
                    "+ Add or select a saved address",
                  )}
                </span>
              )}
            </button>
          )}
        </div>
        <div className="cart-foot">
          {error && <p role="alert">{error}</p>}
          {settings?.acceptingOrders===false && <p role="status">{t("الطلبات متوقفة مؤقتًا. سلتك محفوظة.", "Orders are temporarily paused. Your cart is saved.")}</p>}
          {total > 0 && (
            <button disabled={busy || !!mismatches.length || settings?.acceptingOrders===false} className="proceed" onClick={proceed}>
              {busy
                ? t("جارٍ الإرسال…", "Submitting…")
                : !address
                  ? t("متابعة إلى العنوان", "Continue to address")
                  : t("اطلب الآن · الدفع عند الاستلام", "Place order · Pay on delivery")}
            </button>
          )}
          <button disabled={busy} onClick={() => dialog.current?.close()}>
            {t("متابعة التسوق", "Continue shopping")}
          </button>
        </div>
      </dialog>
      {picking && (
        <AddressPicker
          ar={ar}
          current={address}
          close={() => setPicking(false)}
          choose={(value) => {
            setAddress(value);
            setPicking(false);
            setError("");
          }}
        />
      )}
    </div>
  );
}
