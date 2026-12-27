"use client";
import { useParams } from "next/navigation";
import { CourierLoader } from "@/components/courier-loader";

export default function Loading() {
  const { locale } = useParams<{ locale: string }>();
  return <CourierLoader ar={locale === "ar"} />;
}
