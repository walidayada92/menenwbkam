export type EstimateProduct = {
  pricePiasters?: number | null;
  priceFrom?: boolean;
  priceUpdatedAt?: string | null;
  soldByWeight?: boolean;
  weightStepGrams?: number;
};
export function egp(piasters: number, ar: boolean) {
  return new Intl.NumberFormat(ar ? "ar-EG" : "en-EG", { maximumFractionDigits: 2 }).format(piasters / 100) + (ar ? " ج.م" : " EGP");
}
export function lineEstimate(p: EstimateProduct, quantity: number, grams?: number) {
  const price = p.pricePiasters;
  if (price == null || !Number.isSafeInteger(price) || price <= 0) return null;
  const total = p.soldByWeight ? Math.round(price * (grams ?? 0) / 1000) : price * quantity;
  return Number.isSafeInteger(total) && total >= 0 ? total : null;
}
export function estimateText(value: number | null | undefined, from: boolean | undefined, ar: boolean) {
  return value == null ? (ar ? "السعر عند تأكيد الطلب" : "Price on confirmation") :
    (from ? (ar ? "ابتداءً من " : "From ") : (ar ? "حوالي " : "About ")) + egp(value, ar);
}
export function priceDate(value: string, ar: boolean) {
  return new Intl.DateTimeFormat(ar ? "ar-EG" : "en-EG", { dateStyle: "medium", timeZone: "Africa/Cairo" }).format(new Date(value));
}
export function parseEgp(value: unknown): number | null {
  const s = String(value ?? "").trim();
  if (!s) return null;
  if (!/^\d+(\.\d{1,2})?$/.test(s)) throw new Error("Invalid price");
  const cents = Math.round(Number(s) * 100);
  if (!Number.isSafeInteger(cents) || cents > 100000000) throw new Error("Invalid price");
  return cents;
}
export function summarizeEstimates(lines: { estimatedPiasters?: number | null; estimateFrom?: boolean }[]) {
  return lines.reduce((out, line) => {
    if (line.estimatedPiasters == null) out.unknownCount++;
    else { out.knownSubtotal += line.estimatedPiasters; out.knownCount++; if (line.estimateFrom) out.fromCount++; }
    return out;
  }, { knownSubtotal: 0, unknownCount: 0, knownCount: 0, fromCount: 0 });
}
