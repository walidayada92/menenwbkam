import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Shell } from "@/components/shell";
import { siteUrl } from "@/lib/site";
import "leaflet/dist/leaflet.css";
import "./mobile.css";
export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const ar = locale === "ar";
  const title = ar
    ? "منين وبكام | طلبات وتوصيل من المطاعم والبقالة في منوف"
    : "Menenwbkam | Food & Grocery Delivery in Menouf, Egypt";
  const description = ar
    ? "اطلب احتياجاتك من المطاعم والمخابز والحلويات والبقالة في منوف، المنوفية، عبر منين وبكام. تصفح المنتجات وأضف طلباتك للسلة واطلب التوصيل."
    : "Order from local restaurants, bakeries, dessert shops and grocery stores in Menouf, Menoufia, Egypt. Browse products, build your basket and request delivery.";
  return {
    metadataBase: siteUrl(),
    title,
    description,
    manifest: "/egypt.webmanifest",
    icons: { apple: "/apple-touch-icon.png" },
    openGraph: {
      type: "website",
      siteName: ar ? "منين وبكام" : "Menenwbkam",
      locale: ar ? "ar_EG" : "en_EG",
      alternateLocale: ar ? ["en_EG"] : ["ar_EG"],
      title,
      description,
    },
    twitter: { card: "summary", title, description },
  };
}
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
        <Shell locale={locale}>{children}</Shell>
      </body>
    </html>
  );
}
