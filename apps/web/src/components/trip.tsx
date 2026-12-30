"use client";
import { useEffect, useState } from "react";
import { TrackingMap } from "./tracking-map";
import { api } from "@/lib/api";
import type { Item } from "./market";
import styles from "./dispatch.module.css";
function minutes(a: string, b: string) {
  const [x, y, u, v] = (a + "," + b)
    .split(",")
    .map((s) => (Number(s) * Math.PI) / 180);
  const h =
    Math.sin((x - u) / 2) ** 2 +
    Math.cos(x) * Math.cos(u) * Math.sin((y - v) / 2) ** 2;
  const km = 12742 * Math.asin(Math.sqrt(Math.min(1, h)));
  return Math.max(1, Math.ceil((km * 1.3 * 60) / 25));
}
function update(id: string, action: string, pin?: string, etaMinutes?: number) {
  return api("egypt/trips/" + id, {
    method: "POST",
    body: JSON.stringify({ action, pin, etaMinutes }),
    keepalive: action === "stop",
  });
}
export function Trip({
  item,
  driver,
  ar,
  sharing,
  setSharing,
  refresh,
}: {
  item: Item;
  driver: boolean;
  ar: boolean;
  sharing: string;
  setSharing: (id: string) => void;
  refresh: () => void;
}) {
  const id = item.trip!;
  const live = sharing === id && !item.done && !item.cancelledAt;
  const [error, say] = useState("");
  const [eta, setEta] = useState(30);
  const [busy, lock] = useState(false);
  const t = (a: string, b: string) => (ar ? a : b);
  useEffect(() => {
    if (!live) return;
    let active = true;
    let pending = Promise.resolve<unknown>(null);
    let timer: number;
    function stop() {
      if (!active) return;
      active = false;
      window.clearTimeout(timer);
      setSharing("");
      void pending
        .then(() => update(id, "stop"))
        .then(refresh)
        .catch(() =>
          say(
            ar
              ? "تعذر تأكيد الإيقاف. يختفي الموقع خلال ٩٠ ثانية"
              : "Stop unconfirmed. Pin expires within 90 seconds.",
          ),
        );
    }
    function fail() {
      if (!active) return;
      say(
        ar
          ? "تعذر إرسال الموقع. تحقق من الإذن والاتصال"
          : "Sharing failed. Check location permission and connection.",
      );
      stop();
    }
    function locate() {
      if (!navigator.geolocation) return fail();
      navigator.geolocation.getCurrentPosition(
        ({ coords }) => {
          if (!active) return;
          pending = update(
            id,
            "share",
            coords.latitude.toFixed(6) + "," + coords.longitude.toFixed(6),
          )
            .then(() => {
              if (active) {
                refresh();
                timer = window.setTimeout(locate, 20000);
              }
            })
            .catch(fail);
        },
        fail,
        { enableHighAccuracy: true, timeout: 15000, maximumAge: 5000 },
      );
    }
    function hide() {
      if (document.hidden) stop();
    }
    document.addEventListener("visibilitychange", hide);
    window.addEventListener("pagehide", stop);
    locate();
    return () => {
      document.removeEventListener("visibilitychange", hide);
      window.removeEventListener("pagehide", stop);
      stop();
    };
  }, [live, id, ar, setSharing, refresh]);
  async function change(action: string) {
    lock(true);
    say("");
    try {
      await update(
        id,
        action,
        undefined,
        action === "accept" || action === "estimate" ? eta : undefined,
      );
      refresh();
    } catch {
      say(
        t(
          "تعذر تحديث الطلب. حدّث القائمة",
          "Could not update request. Refresh orders.",
        ),
      );
    } finally {
      lock(false);
    }
  }
  const clock = (iso: string) =>
    new Date(iso).toLocaleTimeString(ar ? "ar-EG" : "en-EG", {
      hour: "numeric",
      minute: "2-digit",
      timeZone: "Africa/Cairo",
    });
  const steps = [
    t("تم الطلب", "Placed"),
    item.shoppingAt ? t("المندوب يتسوق", "Driver shopping") : t("قبِل المندوب الطلب", "Driver accepted"),
    t("في الطريق", "On the way"),
    t("تم التسليم", "Delivered"),
  ];
  const times = [
    item.createdAt,
    item.acceptedAt,
    item.departedAt,
    item.completedAt,
  ];
  const stage = item.done ? 3 : item.departedAt ? 2 : item.assigned ? 1 : 0;
  const gpsMinutes =
    item.gps && item.mapPin ? minutes(item.gps, item.mapPin) : null;
  const arrival =
    gpsMinutes && item.seenAt
      ? new Date(Date.parse(item.seenAt) + gpsMinutes * 60000).toISOString()
      : item.estimatedArrival;
  const remaining = arrival
    ? Math.ceil((Date.parse(arrival) - Date.now()) / 60000)
    : 0;
  const status = [
    t("بانتظار قبول المندوب", "Waiting for a driver"),
    item.shoppingAt ? t("جاري شراء طلباتك", "Shopping for your order") : t("قبل المندوب طلبك", "Driver accepted your order"),
    t("طلبك في الطريق", "Your order is on the way"),
    steps[3],
  ];
  const timeline = (
    <ol className={styles.flow} aria-label={t("حالة الطلب", "Order progress")}>
      {steps.map((label, i) => (
        <li
          key={i}
          aria-current={stage === i ? "step" : undefined}
          className={i <= stage ? styles.reached : undefined}
        >
          <span aria-hidden="true">{i <= stage ? "✓" : i + 1}</span>
          {label}
          {times[i] && (
            <small>
              <bdi>{clock(times[i]!)}</bdi>
            </small>
          )}
        </li>
      ))}
    </ol>
  );
  if(item.cancelledAt) return <div className="order-cancelled" role="status">{t("تم إلغاء الطلب", "Order cancelled")}</div>;
  if (item.done)
    return (
      <details className={styles.past}>
        <summary>
          {steps[3]} {item.completedAt && <bdi>{clock(item.completedAt)}</bdi>}
        </summary>
        {timeline}
      </details>
    );
  return (
    <section className={styles.trip}>
      <div className={styles.top}>
        <div>
          <strong role="status">{driver ? steps[stage] : status[stage]}</strong>
          {arrival && remaining > 0 ? (
            <div className={styles.arrival}>
              <bdi>{clock(arrival)}</bdi>
              <span>{t("الوصول المتوقع", "Estimated arrival")}</span>
            </div>
          ) : (
            <small>
              {arrival
                ? t("ننتظر تحديث وقت الوصول", "Awaiting an updated ETA")
                : item.assigned
                  ? t(
                      "بانتظار تقدير المندوب",
                      "Waiting for the driver’s estimate",
                    )
                  : t(
                      "يظهر وقت الوصول عند قبول الطلب",
                      "ETA appears when a driver accepts",
                    )}
            </small>
          )}
        </div>
        {remaining > 0 && (
          <div className={styles.duration}>
            ≈ {remaining}
            <small>{t("دقيقة", "min")}</small>
          </div>
        )}
      </div>
      {item.gps && !driver && (
        <TrackingMap ar={ar} gps={item.gps} destination={item.mapPin} />
      )}
      {item.assigned && (
        <div className={styles.person}>
          <span className={styles.avatar} aria-hidden="true">
            {item.driverName?.slice(0, 1) || "✓"}
          </span>
          <div>
            <strong dir="auto">
              {item.driverName || t("مندوب التوصيل", "Delivery driver")}
            </strong>
            <small>
              {item.gps
                ? t("آخر تحديث للموقع", "Last GPS update")
                : t(
                    "الموقع غير متاح حاليًا",
                    "Location currently unavailable",
                  )}{" "}
              {item.gps && item.seenAt && <bdi>{clock(item.seenAt)}</bdi>}
            </small>
          </div>
          {item.gps && (
            <a
              target="_blank"
              rel="noreferrer"
              href={
                "https://www.google.com/maps/search/?api=1&query=" +
                encodeURIComponent(item.gps)
              }
            >
              {t("الخريطة", "Maps")}
            </a>
          )}
        </div>
      )}
      {timeline}
      {gpsMinutes && (
        <small>
          {t(
            "التقدير حسب المسافة دون حركة المرور",
            "Distance estimate, excludes traffic",
          )}{" "}
          {item.estimatedArrival && (
            <>
              {" "}
              · {t("الموعد المبدئي", "Initial ETA")}{" "}
              <bdi>{clock(item.estimatedArrival)}</bdi>
            </>
          )}
        </small>
      )}
      {driver && !item.done && (!item.assigned || !item.estimatedArrival) && (
        <>
          <label className={styles.estimate}>
            {t("الوقت المتوقع للوصول", "Estimated time to arrive")}
            <select
              value={eta}
              disabled={busy}
              onChange={(e) => setEta(Number(e.target.value))}
            >
              {[
                5, 10, 15, 20, 25, 30, 40, 45, 60, 75, 90, 120, 150, 180, 240,
              ].map((n) => (
                <option key={n} value={n}>
                  {n} {t("دقيقة", "min")}
                </option>
              ))}
            </select>
          </label>
          <button
            disabled={busy}
            onClick={() => change(item.assigned ? "estimate" : "accept")}
          >
            {item.assigned
              ? t("إرسال وقت الوصول", "Send estimate")
              : t("قبول الطلب", "Accept request")}
          </button>
        </>
      )}
      {driver && item.assigned && !item.done && (

        <>
          {!item.shoppingAt && !item.departedAt && <button disabled={busy} onClick={() => change("shop")}>{t("بدء الشراء", "Start shopping")}</button>}
          {!item.departedAt && (
            <button disabled={busy} onClick={() => change("depart")}>
              {t("بدء التوصيل", "Start delivery")}
            </button>
          )}
          <small>
            {t(
              "شارك موقعك مع المشتري كل ٢٠ ثانية. أبقِ الصفحة مفتوحة ومرئية.",
              "Share your location with this buyer every 20 seconds. Keep this page visible.",
            )}
          </small>
          <button
            disabled={busy || (!!sharing && !live)}
            onClick={() => {
              say("");
              setSharing(live ? "" : id);
            }}
          >
            {live
              ? t("إيقاف مشاركة الموقع", "Stop sharing location")
              : t("مشاركة موقعي", "Share my location")}
          </button>
          {item.orderMode === "DIRECT" && !item.actualPriceAt && <small>{t("سجّل إجمالي الفاتورة ورسوم التوصيل قبل تأكيد التسليم.", "Record the actual bill and delivery fee before marking delivered.")}</small>}
          <button
            disabled={busy || (item.orderMode === "DIRECT" && (!item.departedAt || !item.actualPriceAt))}
            onClick={() => {
              if (confirm(t("تأكيد تسليم الطلب؟", "Confirm delivery?")))
                void change("complete");
            }}
          >
            {t("تأكيد التسليم", "Mark delivered")}
          </button>
        </>
      )}
      {error && <small role="alert">{error}</small>}
    </section>
  );
}
