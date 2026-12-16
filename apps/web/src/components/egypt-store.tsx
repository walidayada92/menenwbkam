"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { api, ApiError } from "@/lib/api";

type Item = {
  id: string;
  title: string;
  price: string;
  section?: string;
  image?: string;
  createdAt?: string;
};
export function Store({ locale, orders }: { locale: string; orders: boolean }) {
  const ar = locale === "ar";
  const t = (arabic: string, english: string) => (ar ? arabic : english);
  const router = useRouter();
  const [items, setItems] = useState<Item[]>([]);
  const [section, setSection] = useState("");
  const [phase, setPhase] = useState("loading");
  const [attempt, retry] = useState(0);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const pending = useRef(new Map<string, string>());
  const locked = useRef(false);
  useEffect(() => {
    let active = true;
    setPhase("loading");
    api<Item[]>("egypt/" + (orders ? "deliveries" : "products"))
      .then((data) => {
        if (active) {
          setItems(data);
          setPhase("ready");
        }
      })
      .catch((err) => {
        if (active)
          setPhase(
            err instanceof ApiError && [401, 403].includes(err.status)
              ? "login"
              : "failed",
          );
      });
    return () => {
      active = false;
    };
  }, [orders, attempt]);
  const money = new Intl.NumberFormat(ar ? "ar-EG" : "en-EG", {
    style: "currency",
    currency: "EGP",
  });
  async function order(id: string) {
    if (locked.current) return;
    locked.current = true;
    setBusy(true);
    setError("");
    try {
      const key = pending.current.get(id) || crypto.randomUUID();
      pending.current.set(id, key);
      await api("egypt/deliveries", {
        method: "POST",
        body: JSON.stringify({ id: key, productId: id }),
      });
      router.push("/" + locale + "/delivery-orders");
    } catch {
      setError(
        t(
          "تعذر تأكيد الطلب. حاول مرة أخرى.",
          "Could not confirm the order. Please retry.",
        ),
      );
      locked.current = false;
      setBusy(false);
    }
  }
  if (phase === "login")
    return (
      <form
        onSubmit={async (event) => {
          event.preventDefault();
          const data = new FormData(event.currentTarget);
          setBusy(true);
          setError("");
          try {
            const { user } = await api<{ user: { role: string } }>(
              "auth/login",
              {
                method: "POST",
                body: JSON.stringify(Object.fromEntries(data)),
              },
            );
            if (user.role === "SELLER") retry((n) => n + 1);
            else setError(t("استخدم حساب تاجر.", "Use a seller account."));
          } catch {
            setError(t("تعذر تسجيل الدخول.", "Sign-in failed."));
          } finally {
            setBusy(false);
          }
        }}
      >
        <h1>{t("دخول التاجر", "Seller sign-in")}</h1>
        <label>
          {t("البريد الإلكتروني", "Email")}
          <input name="email" type="email" autoComplete="username" required />
        </label>
        <label>
          {t("كلمة المرور", "Password")}
          <input
            name="password"
            type="password"
            autoComplete="current-password"
            required
          />
        </label>
        <button disabled={busy}>{t("دخول", "Sign in")}</button>
        <span role="alert">{error}</span>
      </form>
    );
  return (
    <>
      <h1>
        {orders
          ? t("طلبات التوصيل", "Delivery orders")
          : t("منتجات البقالة", "Grocery products")}
      </h1>
      {phase === "loading" && (
        <p role="status">{t("جارٍ التحميل…", "Loading…")}</p>
      )}
      {phase === "failed" && (
        <p role="alert">
          {t("تعذر تحميل البيانات.", "Could not load data.")}{" "}
          <button onClick={() => retry((n) => n + 1)}>
            {t("إعادة المحاولة", "Retry")}
          </button>
        </p>
      )}
      {phase === "ready" && !items.length && (
        <p>
          {orders
            ? t("لا توجد طلبات توصيل بعد.", "No delivery orders yet.")
            : t(
                "لا توجد منتجات في الكتالوج بعد.",
                "The catalog has no products yet.",
              )}
        </p>
      )}
      {!orders && items.length > 0 && (
        <label>
          {t("القسم", "Section")}
          <select value={section} onChange={(e) => setSection(e.target.value)}>
            <option value="">{t("كل الأقسام", "All sections")}</option>
            {Array.from(new Set(items.map((i) => i.section))).map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </label>
      )}
      <p role="alert">{error}</p>
      <section className="grid">
        {items
          .filter((i) => orders || !section || i.section === section)
          .map((item) => (
            <article key={item.id}>
              {item.image && <img src={item.image} alt="" loading="lazy" />}
              <small>{item.section}</small>
              <strong>{item.title}</strong>
              <span>{money.format(Number(item.price))}</span>
              {item.createdAt && (
                <time dateTime={item.createdAt}>
                  {new Intl.DateTimeFormat(locale + "-EG", {
                    timeZone: "Africa/Cairo",
                    dateStyle: "medium",
                    timeStyle: "short",
                  }).format(new Date(item.createdAt))}
                </time>
              )}
              {!orders && (
                <button disabled={busy} onClick={() => order(item.id)}>
                  {t("اطلب", "Order")}
                </button>
              )}
            </article>
          ))}
      </section>
    </>
  );
}
