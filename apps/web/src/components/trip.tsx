"use client";
import { useEffect, useState } from "react";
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
function update(id: string, action: string, pin?: string) {
  return api("egypt/trips/" + id, {
    method: "POST",
    body: JSON.stringify({ action, pin }),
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
  const live = sharing === id && !item.done;
  const [error, say] = useState("");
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
      await update(id, action);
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
  return (
    <section className={styles.trip}>
      <strong>
        {item.done
          ? t("تم التسليم", "Delivered")
          : item.assigned
            ? t("قيد التوصيل", "Out for delivery")
            : t("بانتظار مندوب", "Awaiting driver")}
      </strong>
      {!item.done && item.gps && (
        <>
          <a
            target="_blank"
            rel="noreferrer"
            href={
              "https://www.google.com/maps/search/?api=1&query=" +
              encodeURIComponent(item.gps)
            }
          >
            {t("آخر موقع للمندوب", "Latest driver location")}
          </a>
          {item.mapPin ? (
            <span>
              {t("الوصول التقريبي بالدقائق", "Estimated minutes to arrival")} ≈{" "}
              {minutes(item.gps, item.mapPin)} ·{" "}
              {t(
                "حسب المسافة دون حركة المرور",
                "Distance only, excludes traffic",
              )}
            </span>
          ) : (
            <span>
              {t(
                "لا يوجد دبوس للوجهة لتقدير الوقت",
                "ETA unavailable without destination pin",
              )}
            </span>
          )}
        </>
      )}
      {driver &&
        !item.done &&
        (!item.assigned ? (
          <button disabled={busy} onClick={() => change("accept")}>
            {t("قبول الطلب", "Accept request")}
          </button>
        ) : (
          <>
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
            <button
              disabled={busy}
              onClick={() => {
                if (confirm(t("تأكيد تسليم الطلب؟", "Confirm delivery?")))
                  void change("complete");
              }}
            >
              {t("تأكيد التسليم", "Mark delivered")}
            </button>
          </>
        ))}
      {error && <small role="alert">{error}</small>}
    </section>
  );
}
