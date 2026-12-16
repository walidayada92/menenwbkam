import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Link from "next/link";
import "./mobile.css";
export const metadata: Metadata = {
  title: "منين وبكام | مصر",
  manifest: "/egypt.webmanifest",
  icons: { apple: "/apple-touch-icon.png" },
};
export default async function Layout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!["ar", "en"].includes(locale)) notFound();
  const ar = locale === "ar";
  return (
    <html lang={ar ? "ar-EG" : "en-EG"} dir={ar ? "rtl" : "ltr"}>
      <body>
        <header>
          <strong>{ar ? "منين وبكام" : "Menenwbkam"}</strong>
          <span>{ar ? "مصر" : "Egypt"}</span>
          <Link href={ar ? "/en" : "/ar"}>{ar ? "English" : "العربية"}</Link>
        </header>
        <main>{children}</main>
        <nav>
          <Link href={`/${locale}`}>{ar ? "المنتجات" : "Products"}</Link>
          <Link href={`/${locale}/delivery-orders`}>
            {ar ? "طلبات التوصيل" : "Delivery orders"}
          </Link>
        </nav>
      </body>
    </html>
  );
}
