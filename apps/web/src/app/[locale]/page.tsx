import { Store } from "@/components/egypt-store";
export default async function Page({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  return <Store locale={(await params).locale} orders={false} />;
}
