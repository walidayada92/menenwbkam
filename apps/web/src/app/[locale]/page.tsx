import type { Metadata } from "next";
import { Store } from "@/components/egypt-store";
import { siteUrl } from "@/lib/site";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const canonical = new URL("/" + locale, siteUrl()).href;
  return {
    alternates: {
      canonical,
      languages: { ar: "/ar", en: "/en", "x-default": "/ar" },
    },
    robots: { index: true, follow: true },
  };
}

export default async function Page({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const origin = siteUrl().origin;
  const structuredData = {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: "منين وبكام",
    alternateName: "Menenwbkam",
    url: origin + "/",
    inLanguage: ["ar-EG", "en-EG"],
    description: locale === "ar"
      ? "منصة طلبات وتوصيل من المطاعم والمخابز والبقالة في منوف، مصر."
      : "Local food and grocery ordering and delivery in Menouf, Egypt.",
  };
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(structuredData).replace(/</g, "\\u003c"),
        }}
      />
      <Store locale={locale} orders={false} />
    </>
  );
}
