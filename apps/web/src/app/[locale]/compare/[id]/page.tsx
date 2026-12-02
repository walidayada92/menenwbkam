import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { cache } from "react";
import { catalog } from "@/lib/api";
import { ExternalPriceResults } from "@/components/external-price-results";
type Props = {
  params: Promise<{ locale: string; id: string }>;
};

const getProduct = cache(async (id: string) => {
  try {
    return await catalog<{ id: string; title: string }>(
      `comparison-products/${encodeURIComponent(id)}`,
    );
  } catch {
    notFound();
  }
});

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, id } = await params;
  const product = await getProduct(id);
  const path = "/compare/" + encodeURIComponent(product.id);
  return {
    title: product.title,
    alternates: {
      canonical: "/" + locale + path,
      languages: { ar: "/ar" + path, en: "/en" + path },
    },
  };
}

export default async function ExactComparison({ params }: Props) {
  const { locale, id } = await params;
  const product = await getProduct(id);
  const ar = locale === "ar";
  return (
    <section className="content">
      <Link href={`/${locale}`}>{ar ? "العودة للبحث" : "Back to search"}</Link>
      <h1>{product.title}</h1>
      <p>
        {ar
          ? "هذه العروض مرتبطة بنفس هوية المنتج وحالته. تحقق من الشحن والضمان في المتجر."
          : "These offers share the same product identity and condition. Check shipping and warranty at the store."}
      </p>
      <ExternalPriceResults
        locale={locale}
        query={product.title.slice(0, 100)}
        productId={product.id}
      />
    </section>
  );
}
