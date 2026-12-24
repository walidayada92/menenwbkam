"use client";
import { useEffect, useState } from "react";
import { Shopping } from "./cart";
import { api, ApiError } from "@/lib/api";

import { Welcome, type Item } from "./market";
export function Store({ locale, orders }: { locale: string; orders: boolean }) {
  const ar = locale === "ar";
  const t = (arabic: string, english: string) => (ar ? arabic : english);
  const [seller, setSeller] = useState("");
  const [items, setItems] = useState<Item[]>([]);
  const [phase, setPhase] = useState("loading");
  const [attempt, retry] = useState(0);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let active = true;
    setPhase("loading");
    Promise.all([
      api<Item[]>("egypt/" + (orders ? "deliveries" : "products")),
      orders ? null : api<{ id: string }>("auth/me"),
    ])
      .then(([data, user]) => {
        if (active) {
          if (user) setSeller(user.id);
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
  if (phase === "login")
    return (
      <div className="signin">
        <Welcome ar={ar} login />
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
      </div>
    );
  return (
    <>
      {(orders || phase !== "ready" || !items.length) && (
        <h1>
          {orders
            ? t("طلبات التوصيل", "Delivery orders")
            : t("منتجات البقالة", "Grocery products")}
        </h1>
      )}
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
      {error && (
        <p className="notice" role="alert">
          {error}
        </p>
      )}
      {!orders && items.length > 0 && (
        <Shopping key={seller} seller={seller} items={items} ar={ar} />
      )}
      {orders && (
        <section className="orders">
          {items.map((item) => (
            <article key={item.id}>
              {(item.lines ?? [{ title: item.title, quantity: 1 }]).map(
                (line, i) => (
                  <div className="history-line" key={i}>
                    <strong dir="auto">
                      {(!ar && line.alternate) || line.title}
                    </strong>
                    <bdi dir="ltr">× {line.quantity}</bdi>
                  </div>
                ),
              )}
              {item.createdAt && (
                <time dateTime={item.createdAt}>
                  {new Intl.DateTimeFormat(locale + "-EG", {
                    timeZone: "Africa/Cairo",
                    dateStyle: "medium",
                    timeStyle: "short",
                  }).format(new Date(item.createdAt))}
                </time>
              )}
            </article>
          ))}
        </section>
      )}
    </>
  );
}
