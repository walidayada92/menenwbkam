import Link from "next/link";
import type { Metadata } from "next";
import { SearchForm } from "@/components/search-form";
import { ExternalPriceResults } from "@/components/external-price-results";
import { siteUrl } from "@/lib/site";
import { MenuIcon, type IconName } from "./menu-icon";

const categories = [
  { q: "iphone 17", ar: "آيفون 17", en: "iPhone 17", icon: "phone" },
  { q: "tv", ar: "تلفزيونات", en: "Televisions", icon: "tv" },
  { q: "laptop", ar: "لابتوب", en: "Laptops", icon: "laptop" },
  { q: "headphones", ar: "سماعات", en: "Headphones", icon: "headphones" },
  { q: "watch", ar: "ساعات", en: "Watches", icon: "tag" },
  { q: "power bank", ar: "باور بانك", en: "Power banks", icon: "billing" },
  {
    q: "samsung galaxy",
    ar: "سامسونج جالاكسي",
    en: "Samsung Galaxy",
    icon: "phone",
  },
  { q: "microwave", ar: "ميكروويف", en: "Microwaves", icon: "products" },
] satisfies { q: string; ar: string; en: string; icon: IconName }[];

type Props = {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};
export async function generateMetadata({
  params,
  searchParams,
}: Props): Promise<Metadata> {
  const { locale } = await params;
  const { q, browse } = await searchParams;
  return {
    title:
      locale === "ar"
        ? "منين وبكام | قارن أسعار المتاجر"
        : "Menenwbkam | Compare store prices",
    description:
      locale === "ar"
        ? "ابحث وقارن أسعار المنتجات في المتاجر السعودية. شاهد السعر والتوفر وتاريخ الرصد، ثم أكمل الشراء في المتجر."
        : "Compare product prices across Saudi stores. Check availability and price dates, then buy directly from the store.",
    alternates: {
      canonical: "/" + locale,
      languages: { ar: "/ar", en: "/en" },
    },
    robots:
      q || browse
        ? { index: false, follow: true }
        : { index: true, follow: true },
  };
}

export default async function ComparisonHome({ params, searchParams }: Props) {
  const { locale } = await params;
  const raw = await searchParams;
  const query = typeof raw.q === "string" ? raw.q.trim().slice(0, 100) : "";
  const browse = raw.browse === "1" && !query;
  const ar = locale === "ar";
  const structured = {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: "Menenwbkam — منين وبكام",
    url: siteUrl().origin,
    inLanguage: ["ar", "en"],
  };
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(structured).replace(/</g, "\\u003c"),
        }}
      />
      <section className="comparison-hero">
        <div className="market-hero-inner">
          <div className="hero-copy">
            <h1>
              {ar ? "منين تشتري؟ وبكام؟" : "Compare prices across Saudi stores"}
            </h1>
            <p>
              {ar
                ? "ابحث عن المنتج، وقارن العروض بالريال السعودي، وأكمل الشراء مباشرة في المتجر."
                : "Find a product, compare offers in Saudi riyals, and buy directly from the store."}
            </p>
          </div>
          {!query && !browse && (
            <div className="comparison-scene" aria-hidden="true">
              <div className="comparison-scene-stack">
                <div className="comparison-scene-card scene-back">
                  <MenuIcon name="tag" />
                </div>
                <div className="comparison-scene-card scene-middle">
                  <MenuIcon name="tag" />
                </div>
                <div className="comparison-scene-card scene-front">
                  <MenuIcon name="compare" />
                </div>
              </div>
            </div>
          )}
          <SearchForm locale={locale} query={{ q: query }} />
          <div className="hero-promises">
            <span>
              <MenuIcon name="account" />
              {ar ? "بدون تسجيل حساب" : "No account required"}
            </span>
          </div>
        </div>
      </section>
      {browse || query.length >= 2 ? (
        <ExternalPriceResults locale={locale} query={query} browse={browse} />
      ) : (
        <section className="content comparison-intro">
          {query && (
            <p role="status">
              {ar
                ? "اكتب حرفين على الأقل للبحث."
                : "Enter at least two characters to search."}
            </p>
          )}
          <div className="section-heading">
            <h2>{ar ? "ابدأ المقارنة" : "Start comparing"}</h2>
            <Link className="button" href={`/${locale}?browse=1`}>
              {ar ? "تصفّح كل العروض المحدّثة" : "Browse all verified offers"}
            </Link>
          </div>
          <div className="category-chips">
            {categories.map((item) => (
              <Link
                key={item.q}
                href={"/" + locale + "?q=" + encodeURIComponent(item.q)}
              >
                <span className="category-icon">
                  <MenuIcon name={item.icon} />
                </span>
                {ar ? item.ar : item.en}
              </Link>
            ))}
          </div>
          <div className="comparison-story">
            <div className="story-lede">
              <h2>
                {ar
                  ? "اعرف السعر قبل القرار."
                  : "A better-informed purchase starts here."}
              </h2>
              <p>
                {ar
                  ? "منين وبكام خدمة لمقارنة الأسعار، وليس متجرًا. لا نستقبل طلبات أو مدفوعات."
                  : "Menenwbkam is a price-comparison service. We do not sell products, take orders, or collect payments."}
              </p>
            </div>
            <div className="story-steps">
              {(
                [
                  {
                    icon: "search",
                    ar: "ابحث عن المنتج",
                    en: "Find your product",
                  },
                  {
                    icon: "compare",
                    ar: "قارن النسخة والسعر",
                    en: "Compare model and price",
                  },
                  {
                    icon: "seller",
                    ar: "انتقل للمتجر للشراء",
                    en: "Visit the store to buy",
                  },
                ] as const
              ).map((step) => (
                <article key={step.icon}>
                  <span className="category-icon">
                    <MenuIcon name={step.icon} />
                  </span>
                  <h3>{ar ? step.ar : step.en}</h3>
                </article>
              ))}
            </div>
          </div>
        </section>
      )}
    </>
  );
}
