"use client";

import { useEffect, useState } from "react";

export function SiteVisitorCount({ locale }: { locale: string }) {
  const [total, setTotal] = useState<number | null>(null);

  useEffect(() => {
    let active = true;

    async function recordVisit() {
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
        });
        if (!response.ok) return;

        const { total } = await response.json();
        if (active && Number.isSafeInteger(total) && total >= 0) {
          setTotal(total);
        }
      } catch {
        // The footer remains usable when storage or the count is unavailable.
      }
    }

    void recordVisit();
    return () => {
      active = false;
    };
  }, []);

  if (total === null) return null;
  const formatted = new Intl.NumberFormat(
    locale === "ar" ? "ar-SA" : "en",
  ).format(total);
  return (
    <p>
      {locale === "ar"
        ? `إجمالي زوار الموقع: ${formatted}`
        : `Total site visitors: ${formatted}`}
    </p>
  );
}
