"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
export function Shell({
  locale,
  children,
}: {
  locale: string;
  children: React.ReactNode;
}) {
  const ar = locale === "ar",
    path = usePathname(),
    orders = path.endsWith("/delivery-orders");
  return (
    <>
      <header>
        <div>
          <Link className="brand" href={"/" + locale}>
            <svg viewBox="0 0 32 32" aria-hidden="true">
              <path d="M4 11h24l-2 17H6Z" fill="#ffdc65" stroke="none" />
              <path
                d="M11 13V9a5 5 0 0 1 10 0v4M12 19q4 6 8 0"
                stroke="#073f36"
              />
            </svg>
            {ar ? "منين وبكام" : "Menenwbkam"}
          </Link>
          <span>{ar ? "مصر" : "Egypt"}</span>
          <Link
            className="lang"
            scroll={false}
            onClick={() => window.dispatchEvent(new Event("language-switch"))}
            href={path.replace(/^\/(ar|en)/, ar ? "/en" : "/ar")}
            lang={ar ? "en" : "ar"}
          >
            {ar ? "English" : "العربية"}
          </Link>
        </div>
      </header>
      <main>{children}</main>
      <nav>
        <Link
          href={"/" + locale}
          aria-current={!orders ? "page" : undefined}
          onClick={() => {
            if (!orders) window.dispatchEvent(new Event("market-home"));
          }}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M3 10l9-7 9 7v11h-7v-7h-4v7H3Z" />
          </svg>
          {ar ? "الرئيسية" : "Home"}
        </Link>
        <Link
          href={"/" + locale + "/delivery-orders"}
          aria-current={orders ? "page" : undefined}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M4 3h16v19l-4-2-4 2-4-2-4 2zM8 9h8M8 14h5" />
          </svg>
          {ar ? "طلبات التوصيل" : "Delivery orders"}
        </Link>
      </nav>
    </>
  );
}
