"use client";
import { CourierLoader } from "./courier-loader";
import { DeliveryAddress } from "./delivery-address";
import { Trip } from "./trip";
import { PriceQuote, CancelOrder, Availability } from "./price-quote";
import { ServiceAdmin } from "./service-settings";
import { OrderNotifications } from "./order-notifications";
import { SignInForm } from "./sign-in-form";
import { egp } from "./pricing";
import { estimateText } from "./pricing";
import { useCallback, useRef, useEffect, useState } from "react";
import { CatalogAdmin, type Product } from "./catalog-admin";
import { Shopping, formatWeight } from "./cart";
import { api, ApiError } from "@/lib/api";

import { Welcome, type Item, type OrderLine } from "./market";
export function Store({ locale, orders }: { locale: string; orders: boolean }) {
  const ar = locale === "ar";
  const t = (arabic: string, english: string) => (ar ? arabic : english);
  const [buyer, setBuyer] = useState("");
  const [role, setRole] = useState("");
  const [items, setItems] = useState<Item[]>([]);
  const [orderFilter,setOrderFilter]=useState("active");
  const [phase, setPhase] = useState("loading");
  const finishLoading = useCallback(
    () => setPhase((current) => (current === "show-login" ? "login" : "ready")),
    [],
  );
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
      !(role === "DELIVERY" || (["BUYER","ADMIN"].includes(role) && orders))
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
          user.role === "ADMIN" && !orders
            ? "admin/products"
            : user.role === "DELIVERY" || orders
              ? "deliveries"
              : "products";
        const data = await api<Item[]>("egypt/" + route);
        if (active) {
          setItems(data);
          setPhase("arriving");
        }
      })
      .catch((err) => {
        if (active)
          setPhase(
            err instanceof ApiError && [401, 403].includes(err.status)
              ? "show-login"
              : "failed",
          );
      });
    return () => {
      active = false;
    };
  }, [orders, attempt, ar]);
  if (phase === "loading" || phase === "arriving" || phase === "show-login")
    return (
      <>
        {!orders && <Welcome ar={ar} />}
        <CourierLoader
          ar={ar}
          loaded={phase !== "loading"}
          onFinish={finishLoading}
        />
      </>
    );
  if (phase === "login")
    return (
      <div className="signin">
        <Welcome ar={ar} login />
        <SignInForm ar={ar} onLogin={()=>retry(n=>n+1)}/>
      </div>
    );
  const history = role === "DELIVERY" || (["BUYER","ADMIN"].includes(role) && orders);
  const admin = role === "ADMIN";
  const activeOrders=items.filter(i=>!i.done&&!i.cancelledAt), deliveredOrders=items.filter(i=>i.done), cancelledOrders=items.filter(i=>i.cancelledAt);
  const collected=deliveredOrders.filter(i=>i.actualPriceAt).reduce((n,i)=>n+(i.actualProductsPiasters??0)+(i.actualDeliveryPiasters??0),0);
  const fees=deliveredOrders.filter(i=>i.actualPriceAt).reduce((n,i)=>n+(i.actualDeliveryPiasters??0),0);
  const shownOrders=!admin||orderFilter==="all"?items:orderFilter==="active"?activeOrders:orderFilter==="delivered"?deliveredOrders:cancelledOrders;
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
      {phase==="ready"&&role&&<OrderNotifications ar={ar} userId={buyer}/>}
      {admin && phase === "ready" && !orders && <>
        <div className="admin-order-link"><a href={"/"+locale+"/delivery-orders"}>{t("إدارة الطلبات والتحصيل","Manage orders & collections")} ←</a></div>
        <ServiceAdmin ar={ar}/>
        <CatalogAdmin initial={items as Product[]} ar={ar} />
      </>}
      {admin&&history&&phase==="ready"&&<div className="admin-order-summary">
        <h1>{t("إدارة الطلبات","Order management")}</h1>
        <div className="order-kpis">
          <div><small>{t("طلبات جارية","Active")}</small><b>{activeOrders.length}</b></div>
          <div><small>{t("تم تسليمها","Delivered")}</small><b>{deliveredOrders.length}</b></div>
          <div><small>{t("ملغاة","Cancelled")}</small><b>{cancelledOrders.length}</b></div>
          <div><small>{t("إجمالي تحصيل الطلبات المسجلة","Recorded delivered collections")}</small><b>{egp(collected,ar)}</b></div>
          <div><small>{t("رسوم التوصيل المحصّلة","Collected delivery fees")}</small><b>{egp(fees,ar)}</b></div>
        </div>
        <small>{t("الإجماليات تشمل الطلبات المسلّمة ذات الحساب الفعلي المسجل فقط، وليست صافي الربح.","Totals include delivered orders with recorded bills; they are not net profit.")}</small>
        <label>{t("عرض","Show")} <select value={orderFilter} onChange={e=>setOrderFilter(e.target.value)}><option value="active">{t("الجارية","Active")}</option><option value="delivered">{t("المسلّمة","Delivered")}</option><option value="cancelled">{t("الملغاة","Cancelled")}</option><option value="all">{t("الكل","All")}</option></select></label>
      </div>}
      {!admin && (history || phase !== "ready" || !items.length) && (
        <h1>
          {history
            ? t("الطلبات", "Orders")
            : t("منتجات البقالة", "Grocery products")}
        </h1>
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
            ? t("لا توجد طلبات بعد.", "No orders yet.")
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
          {admin&&!shownOrders.length&&<p>{t("لا توجد طلبات في هذا التصنيف","No orders in this filter")}</p>}
          {shownOrders.map((item) => (
            <article id={"order-"+(item.trip||item.id)} key={item.trip || item.id}>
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
              <PriceQuote item={item} ar={ar} driver={role === "DELIVERY"} refresh={refresh} />
              {(role==="BUYER"||admin)&&<CancelOrder item={item} ar={ar} admin={admin} refresh={refresh}/>}
              {item.orderMode==="DIRECT"&&!item.cancelledAt&&<p className="substitution-summary">{t("لو المنتج غير متوفر: ","If unavailable: ")}{item.substitutionPolicy==="SIMILAR"?t("بديل مشابه بسعر قريب","Comparable replacement"):item.substitutionPolicy==="CALL"?t("اتصل بالعميل قبل الاستبدال","Call before substituting"):t("حذف المنتج","Omit item")}</p>}
              <div className="contact">
                <bdi>#{item.id.slice(0, 8)}</bdi>
                {item.customerPhone && (
                  <a href={"tel:" + item.customerPhone} dir="ltr">
                    {item.customerPhone}
                  </a>
                )}
                <DeliveryAddress
                  ar={ar}
                  location={item.location}
                  mapPin={item.mapPin}
                />
              </div>
              <details className="order-items" open={role==="DELIVERY"&&item.assigned&&!item.done&&!item.cancelledAt&&!item.actualPriceAt}>
                <summary>
                  {t("تفاصيل الطلب", "Order details")} (
                  {item.lines?.length ?? 1})
                </summary>
                {(item.lines ?? [{ title: item.title, quantity: 1 } as OrderLine]).map(
                  (line, i) => (
                    <div className="history-line" key={i}>
                      <strong dir="auto">
                        {(!ar && line.alternate) || line.title}
                      </strong>
                      <bdi>{line.weightGrams ? formatWeight(line.weightGrams, ar) : `× ${line.quantity}`}</bdi>
                      {(item.orderMode==="DIRECT"||item.pricingStatus!=="LEGACY") && <small className="estimate-price">{estimateText(line.estimatedPiasters, line.estimateFrom, ar)}</small>}
                      <Availability key={line.productId??i} item={item} line={line} ar={ar} driver={role==="DELIVERY"} refresh={refresh}/>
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
              </details>
            </article>
          ))}
        </section>
      )}
    </div>
  );
}
