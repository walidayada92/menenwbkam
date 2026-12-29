import type { Metadata } from "next";
import { Store } from "@/components/egypt-store";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  return {
    title: locale === "ar" ? "طلباتي | منين وبكام" : "My orders | Menenwbkam",
    robots: { index: false, follow: false },
  };
}

export default async function Page({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  return <Store locale={(await params).locale} orders />;
}
