"use client";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import styles from "./dispatch.module.css";
type Driver = {
  id: string;
  name: string;
  email: string;
  total: number;
  completed: number;
};
export function Drivers({ ar, revision }: { ar: boolean; revision: number }) {
  const [drivers, set] = useState<Driver[]>([]);
  const [refresh, reload] = useState(0);
  const [selected, select] = useState("");
  const [message, say] = useState("");
  const [busy, lock] = useState(false);
  const t = (a: string, b: string) => (ar ? a : b);
  useEffect(() => {
    let active = true;
    api<Driver[]>("egypt/drivers")
      .then((data) => {
        if (active) set(data);
      })
      .catch(() => {
        if (active) say(ar ? "تعذر تحميل الحسابات" : "Could not load accounts");
      });
    return () => {
      active = false;
    };
  }, [revision, refresh, ar]);
  return (
    <details className={styles.panel}>
      <summary>
        {t("حسابات التوصيل", "Delivery accounts")} ({drivers.length})
      </summary>
      <button
        onClick={() => {
          say("");
          reload((n) => n + 1);
        }}
      >
        {t("تحديث الطلبات", "Refresh counts")}
      </button>
      {message && <p role="status">{message}</p>}
      <div className={styles.grid}>
        {drivers.map((d) => (
          <div key={d.id} className={styles.card}>
            <strong dir="auto">{d.name}</strong>
            <bdi>{d.email}</bdi>
            <div>
              {t("إجمالي الطلبات", "Total requests")} {d.total} ·{" "}
              {t("قيد التوصيل", "Active")} {d.total - d.completed} ·{" "}
              {t("تم التسليم", "Delivered")} {d.completed}
            </div>
            {selected !== d.id ? (
              <button
                disabled={busy}
                onClick={() => {
                  select(d.id);
                  say("");
                }}
              >
                {t("إعادة تعيين كلمة المرور", "Reset password")}
              </button>
            ) : (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const data = new FormData(e.currentTarget);
                  const password = String(data.get("password"));
                  if (password !== data.get("confirm"))
                    return say(
                      t("كلمتا المرور غير متطابقتين", "Passwords do not match"),
                    );
                  if (new TextEncoder().encode(password).length > 72)
                    return say(
                      t("كلمة المرور طويلة جداً", "Password exceeds 72 bytes"),
                    );
                  lock(true);
                  say("");
                  try {
                    await api(
                      "auth/delivery-account/" +
                        encodeURIComponent(d.id) +
                        "/reset",
                      { method: "POST", body: JSON.stringify({ password }) },
                    );
                    select("");
                    say(
                      t(
                        "تم تغيير كلمة المرور وتسجيل الخروج من الأجهزة السابقة",
                        "Password changed and existing sessions signed out",
                      ) +
                        " · " +
                        d.email,
                    );
                  } catch {
                    say(t("فشل تغيير كلمة المرور", "Password reset failed"));
                  } finally {
                    lock(false);
                  }
                }}
              >
                <label>
                  {t(
                    "كلمة مرور جديدة (١٠ أحرف على الأقل)",
                    "New password (10+ characters)",
                  )}
                  <input
                    name="password"
                    type="password"
                    autoComplete="new-password"
                    required
                    minLength={10}
                  />
                </label>
                <label>
                  {t("تأكيد كلمة المرور", "Confirm password")}
                  <input
                    name="confirm"
                    type="password"
                    autoComplete="new-password"
                    required
                  />
                </label>
                <button disabled={busy}>
                  {t("حفظ وتسجيل خروج المندوب", "Save and sign driver out")}
                </button>
                <button
                  disabled={busy}
                  type="button"
                  onClick={() => select("")}
                >
                  {t("إلغاء", "Cancel")}
                </button>
              </form>
            )}
          </div>
        ))}
      </div>
    </details>
  );
}
