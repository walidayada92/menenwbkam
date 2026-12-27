"use client";
import { CourierLoader } from "./courier-loader";
import { Trip } from "./trip";
import { useCallback, useRef, useEffect, useState } from "react";
import { CatalogAdmin, type Product } from "./catalog-admin";
import { Shopping } from "./cart";
import { api, ApiError } from "@/lib/api";

import { Welcome, type Item } from "./market";
export function Store({ locale, orders }: { locale: string; orders: boolean }) {
  const ar = locale === "ar";
  const t = (arabic: string, english: string) => (ar ? arabic : english);
  const [buyer, setBuyer] = useState("");
  const [role, setRole] = useState("");
  const [items, setItems] = useState<Item[]>([]);
  const [phase, setPhase] = useState("loading");
  const finishLoading = useCallback(() => setPhase("ready"), []);
  const [attempt, retry] = useState(0);
  const [sharing, setSharing] = useState("");
  const sequence = useRef(0);
  const refresh = useCallback(() => {
    const n = ++sequence.current;
    api<Item[]>("egypt/deliveries")
      .then((data) => {
        if (n === sequence.current) {
          setItems(data);
          setError("");
        }
      })
      .catch((err) => {
        if (n !== sequence.current) return;
        setItems((old) => old.map((item) => ({ ...item, gps: undefined })));
        setError(ar ? "تعذر تحديث الطلبات" : "Orders could not be refreshed");
        if (err instanceof ApiError && [401, 403].includes(err.status))
          window.location.reload();
      });
  }, [ar]);
  useEffect(() => {
    if (
      phase !== "ready" ||
      !(role === "DELIVERY" || (role === "BUYER" && orders))
    )
      return;
    const timer = setInterval(refresh, 20000);
    return () => {
      clearInterval(timer);
      sequence.current++;
    };
  }, [role, orders, phase, refresh]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let active = true;
    setPhase("loading");
    api<{ id: string; role: string }>("auth/me")
      .then(async (user) => {
        if (!active) return;
        if (!["BUYER", "ADMIN", "DELIVERY"].includes(user.role)) {
          setPhase("login");
          setError(ar ? "هذا الحساب غير مدعوم." : "Unsupported account.");
          return;
        }
        setRole(user.role);
        setBuyer(user.id);
        const route =
          user.role === "ADMIN"
            ? "admin/products"
            : user.role === "DELIVERY" || orders
              ? "deliveries"
              : "products";
        const data = await api<Item[]>("egypt/" + route);
        if (active) {
          setItems(data);
          setPhase(route === "deliveries" ? "ready" : "arriving");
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
  }, [orders, attempt, ar]);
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
              if (["BUYER", "ADMIN", "DELIVERY"].includes(user.role))
                retry((n) => n + 1);
              else setError(t("هذا الحساب غير مدعوم.", "Unsupported account."));
            } catch {
              setError(t("تعذر تسجيل الدخول.", "Sign-in failed."));
            } finally {
              setBusy(false);
            }
          }}
        >
          <h1>{t("تسجيل الدخول", "Sign in")}</h1>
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
  const history = role === "DELIVERY" || (role === "BUYER" && orders);
  const admin = role === "ADMIN";
  return (
    <div className={role === "BUYER" ? "buyer-view" : "staff-view"}>
      {role && (
        <div className="session">
          <strong>
            {admin
              ? t("المدير", "Admin")
              : role === "DELIVERY"
                ? t("مندوب التوصيل", "Delivery")
                : t("المشتري", "Buyer")}
          </strong>
          <button
            onClick={async () => {
              try {
                await api("session", { method: "DELETE" });
                sessionStorage.removeItem("egypt-basket:" + buyer);
                window.location.replace("/" + locale);
              } catch {
                setError(t("تعذر تسجيل الخروج", "Sign-out failed"));
              }
            }}
          >
            {t("تسجيل الخروج", "Sign out")}
          </button>
        </div>
      )}
      {admin && phase === "ready" && (
        <CatalogAdmin initial={items as Product[]} ar={ar} />
      )}
      {!admin && (history || phase !== "ready" || !items.length) && (
        <h1>
          {history
            ? t("طلبات التوصيل", "Delivery orders")
            : t("منتجات البقالة", "Grocery products")}
        </h1>
      )}
      {(phase === "arriving" ||
        (phase === "loading" && !history && !orders)) && (
        <CourierLoader
          ar={ar}
          loaded={phase === "arriving"}
          onFinish={finishLoading}
        />
      )}
      {phase === "loading" && (history || orders) && (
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
      {history && phase === "ready" && (
        <button className="back" onClick={refresh}>
          {t("تحديث الطلبات", "Refresh orders")}
        </button>
      )}
      {!admin && phase === "ready" && !items.length && (
        <p>
          {history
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
      {phase === "ready" && role === "BUYER" && !orders && items.length > 0 && (
        <Shopping key={buyer} buyer={buyer} items={items} ar={ar} />
      )}
      {history && (
        <section className="orders">
          {items.map((item) => (
            <article key={item.trip || item.id}>
              {item.trip && (
                <Trip
                  item={item}
                  driver={role === "DELIVERY"}
                  ar={ar}
                  sharing={sharing}
                  setSharing={setSharing}
                  refresh={refresh}
                />
              )}
              <div className="contact">
                <bdi>#{item.id.slice(0, 8)}</bdi>
                {item.customerPhone && (
                  <a href={"tel:" + item.customerPhone} dir="ltr">
                    {item.customerPhone}
                  </a>
                )}
                {item.mapPin ? (
                  <>
                    {item.location !== item.mapPin && (
                      <span dir="auto">{item.location}</span>
                    )}
                    <a
                      href={
                        "https://www.google.com/maps/search/?api=1&query=" +
                        encodeURIComponent(item.mapPin)
                      }
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      {t("فتح الموقع على الخريطة", "Open pin in Maps")}
                    </a>
                  </>
                ) : item.location ? (
                  <a
                    href={
                      /^https:\/\/(?:maps\.app\.goo\.gl\/|(?:www\.)?google\.com\/maps\/|maps\.google\.com\/|goo\.gl\/maps\/)/i.test(
                        item.location,
                      )
                        ? item.location
                        : "https://www.google.com/maps/search/?api=1&query=" +
                          encodeURIComponent(item.location)
                    }
                    target="_blank"
                    rel="noopener noreferrer"
                    dir="auto"
                  >
                    {item.location}
                  </a>
                ) : (
                  <small>
                    {t(
                      "طلب سابق بدون بيانات التوصيل",
                      "Older order without delivery details",
                    )}
                  </small>
                )}
              </div>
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
    </div>
  );
}
