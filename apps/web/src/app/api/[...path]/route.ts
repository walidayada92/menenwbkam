import { comparisonProxy, isComparisonTarget } from "@/lib/comparison-proxy";
import { marketplaceProxy } from "@/lib/marketplace-proxy";
import type { NextRequest } from "next/server";
export const dynamic = "force-dynamic";

async function proxy(
  request: NextRequest,
  context: { params: Promise<{ path: string[] }> },
) {
  const { path } = await context.params;
  return isComparisonTarget(path.join("/"))
    ? comparisonProxy(request, context)
    : marketplaceProxy(request, context);
}

export { proxy as GET, proxy as POST, proxy as PUT, proxy as DELETE };
