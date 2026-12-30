"use client";
import { useState } from "react";
import { api } from "@/lib/api";
import type { Item } from "./market";
import { egp, estimateText, parseEgp, summarizeEstimates } from "./pricing";

export function PriceQuote({ item, ar, driver, refresh }: { item: Item; ar: boolean; driver: boolean; refresh: () => void }) {
  const t = (a: string, e: string) => ar ? a : e;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const status = item.pricingStatus;
  if (!status || status === "LEGACY" || !item.trip) return null;
  const summary = summarizeEstimates(item.lines ?? []);
  const hasQuote = item.quotedProductPiasters != null && item.deliveryFeePiasters != null;
  const waiting = status === "PENDING" || status === "REJECTED";
  async function submit(action: string, body: object) {
    setBusy(true); setError("");
    try {
      await api("egypt/trips/" + item.trip + "/" + action, { method: "POST", body: JSON.stringify(body) });
      refresh();
    } catch { setError(t("تعذر حفظ السعر. حدّث الطلب وحاول مرة أخرى.", "Could not update the quote. Refresh and retry.")); }
    finally { setBusy(false); }
  }
  return <section className="quote-panel">
    <h3>{t("السعر وتأكيد الطلب", "Order pricing")}</h3>
    <div className="quote-row"><span>{summary.unknownCount ? t("تقدير المنتجات المسعّرة فقط", "Estimated priced items only") : t("السعر التقريبي للمنتجات", "Estimated products subtotal")}</span>
      <strong>{summary.knownCount ? estimateText(summary.knownSubtotal, !!summary.fromCount, ar) : t("غير محدد", "Unknown")}</strong></div>
    {!!summary.unknownCount && <small>{summary.unknownCount} {t("منتج بدون سعر تقديري", "item(s) without an estimate")}</small>}
    {hasQuote && !waiting ? <>
      <div className="quote-row"><span>{t("سعر المنتجات النهائي", "Final products price")}</span><strong>{egp(item.quotedProductPiasters!, ar)}</strong></div>
      <div className="quote-row"><span>{t("رسوم التوصيل", "Delivery fee")}</span><strong>{egp(item.deliveryFeePiasters!, ar)}</strong></div>
      <div className="quote-row quote-total"><span>{t("الإجمالي النهائي", "Final total")}</span><strong>{egp(item.quotedProductPiasters! + item.deliveryFeePiasters!, ar)}</strong></div>
    </> : <div className="quote-row"><span>{t("التوصيل", "Delivery")}</span><strong>{t("يُحدد عند تأكيد الطلب", "Set on confirmation")}</strong></div>}
    <p role="status">{status === "APPROVED" ? t("تمت موافقة العميل على السعر النهائي.", "Customer approved the final total.") : status === "QUOTED" ? t("بانتظار موافقة العميل على السعر النهائي.", "Waiting for customer approval.") : status === "REJECTED" ? t("لم يوافق العميل على العرض. بانتظار سعر جديد.", "Quote declined. Waiting for a revised price.") : t("بانتظار تحديد السعر النهائي.", "Waiting for the final price.")}</p>
    {!driver && status === "QUOTED" && hasQuote && !item.done && <div className="quote-actions">
      <button disabled={busy} onClick={() => void submit("quote-response", { version: item.quoteVersion, approved: true })}>{t("أوافق على الإجمالي", "Approve total")}</button>
      <button disabled={busy} onClick={() => void submit("quote-response", { version: item.quoteVersion, approved: false })}>{t("لا أوافق", "Decline")}</button>
    </div>}
    {driver && item.assigned && !item.done && !item.departedAt && <>
      <small>{status === "APPROVED" ? t("يمكنك بدء الشراء. أي تعديل للسعر يحتاج موافقة جديدة.", "Shopping may begin. Price changes require fresh approval.") : t("لا تبدأ الشراء قبل موافقة العميل.", "Do not begin shopping until the customer approves.")}</small>
      <details open={waiting} key={status + String(item.quoteVersion)}>
        <summary>{waiting ? t("إرسال السعر النهائي", "Send final price") : t("تعديل السعر النهائي", "Revise final price")}</summary>
        <form className="quote-form" onSubmit={e => {
          e.preventDefault();
          try {
            const data = new FormData(e.currentTarget);
            const productTotalPiasters = parseEgp(data.get("products"));
            const deliveryFeePiasters = parseEgp(data.get("delivery"));
            if (productTotalPiasters == null || deliveryFeePiasters == null) throw new Error("Missing price");
            void submit("quote", { productTotalPiasters, deliveryFeePiasters });
          } catch { setError(t("أدخل سعر المنتجات ورسوم التوصيل بالجنيه.", "Enter product and delivery amounts in EGP.")); }
        }}>
          <label>{t("إجمالي المنتجات (ج.م)", "Products total (EGP)")}
            <input required type="number" name="products" min="0" max="1000000" step="0.01" defaultValue={hasQuote ? (item.quotedProductPiasters! / 100).toFixed(2) : ""} /></label>
          <label>{t("رسوم التوصيل (ج.م)", "Delivery fee (EGP)")}
            <input required type="number" name="delivery" min="0" max="1000000" step="0.01" defaultValue={hasQuote ? (item.deliveryFeePiasters! / 100).toFixed(2) : ""} /></label>
          <button disabled={busy}>{t("إرسال للموافقة", "Send for approval")}</button>
        </form>
      </details>
    </>}
    {error && <small role="alert">{error}</small>}
  </section>;
}
