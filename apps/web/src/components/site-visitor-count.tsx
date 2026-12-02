"use client";

import { useEffect, useState } from "react";

const HEARTBEAT_MS = 30_000;

export function SiteVisitorCount({ locale }: { locale: string }) {
  const [online, setOnline] = useState<number | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    let pending = false;

    async function recordVisit() {
      if (pending || document.visibilityState !== "visible") return;
      pending = true;
      try {
        const storageKey = "mw_site_visitor";
        let visitorId = localStorage.getItem(storageKey);
        if (!visitorId) {
          visitorId = crypto.randomUUID();
          localStorage.setItem(storageKey, visitorId);
        }

        const response = await fetch("/api/site-visitors", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ visitorId }),
          signal: controller.signal,
        });
        if (!response.ok) {
          setOnline(null);
          return;
        }

        const { online } = await response.json();
        if (!controller.signal.aborted)
          setOnline(
            Number.isSafeInteger(online) && online >= 0 ? online : null,
          );
      } catch {
        if (!controller.signal.aborted) setOnline(null);
      } finally {
        pending = false;
      }
    }

    void recordVisit();
    const heartbeat = window.setInterval(recordVisit, HEARTBEAT_MS);
    document.addEventListener("visibilitychange", recordVisit);
    return () => {
      controller.abort();
      window.clearInterval(heartbeat);
      document.removeEventListener("visibilitychange", recordVisit);
    };
  }, []);

  if (online === null) return null;
  const formatted = new Intl.NumberFormat(
    locale === "ar" ? "ar-SA" : "en",
  ).format(online);
  return (
    <p>
      {locale === "ar"
        ? `المتصلون الآن: ${formatted}`
        : `Online now: ${formatted}`}
    </p>
  );
}
