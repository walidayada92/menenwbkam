import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Shell } from "@/components/shell";
import "leaflet/dist/leaflet.css";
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
        <Shell locale={locale}>{children}</Shell>
      </body>
    </html>
  );
}
