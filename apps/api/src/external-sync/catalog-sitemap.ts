import { load } from 'cheerio';
import { PublicStoreClient, Store, storeUrl } from './public-store';

export const catalogSitemaps = {
  ALMANEA: 'https://www.almanea.sa/index_sitemap.xml',
  EXTRA: 'https://www.extra.com/en-sa/sitemap.xml',
} as const;

export function isCatalogSitemap(url: string, store: Store) {
  return catalogSitemaps[store as keyof typeof catalogSitemaps] === url;
}

export async function discoverCatalogSitemap(
  store: Store,
  indexUrl: string,
  client: Pick<PublicStoreClient, 'get'>,
  signal: AbortSignal,
) {
  async function read(url: string, root: 'sitemapindex' | 'urlset') {
    signal.throwIfAborted();
    const response = await client.get(url, 0, undefined, 'sitemap');
    const xml = load(response.body, { xml: true });
    if (response.status !== 200 || !xml.root().children(root).length)
      throw new Error('Unexpected retailer sitemap response');
    const entry = root === 'sitemapindex' ? 'sitemap' : 'url';
    return xml(root + ' > ' + entry + ' > loc')
      .map((_, element) => xml(element).text().trim())
      .get();
  }

  const leafPath =
    store === 'EXTRA'
      ? /^\/en-sa\/sitemap\/Product-en-SAR-[\w-]+\.xml$/
      : /^\/[\w-]+-c-\d+-sitemap\.xml$/;
  const productPath =
    store === 'EXTRA'
      ? /^\/en-sa\/.+\/p\/\d+\/?$/
      : /^\/(?:en\/|ar\/)?product\/.+-p-\d+\/?$/;
  const leaves = [
    ...new Set(
      (await read(indexUrl, 'sitemapindex')).flatMap((value) => {
        const url = new URL(storeUrl(value, store));
        return !url.search && leafPath.test(url.pathname) ? [url.href] : [];
      }),
    ),
  ];
  if (!leaves.length || leaves.length > 256)
    throw new Error(
      'Retailer product sitemap count is outside the supported range',
    );

  const leafBudget = 6;
  const dailySlot = Math.floor(Date.now() / 86400000);
  const start =
    leaves.length > leafBudget ? (dailySlot * leafBudget) % leaves.length : 0;
  const selected = Array.from(
    { length: Math.min(leafBudget, leaves.length) },
    (_, index) => leaves[(start + index) % leaves.length],
  );
  const products: string[] = [];
  const skuPattern = store === 'EXTRA' ? /\/p\/(\d+)\/?$/ : /-p-(\d+)\/?$/;
  const leavesByProduct: string[][] = [];
  for (const leaf of selected) {
    const urls = await read(leaf, 'urlset');
    leavesByProduct.push(
      urls.flatMap((value) => {
        const url = new URL(storeUrl(value, store));
        if (!productPath.test(url.pathname)) return [];
        url.search = '';
        if (store === 'ALMANEA')
          url.pathname = '/en' + url.pathname.replace(/^\/(?:ar|en)(?=\/)/, '');
        return [url.href];
      }),
    );
  }

  // Interleave category leaves so the first refresh batches span the catalog.
  const seen = new Set<string>();
  for (
    let i = 0;
    i < Math.max(...leavesByProduct.map((urls) => urls.length));
    i++
  ) {
    for (const urls of leavesByProduct) {
      const url = urls[i];
      if (!url) continue;
      const sku = new URL(url).pathname.match(skuPattern)?.[1] || url;
      if (seen.has(sku)) continue;
      seen.add(sku);
      products.push(url);
    }
  }
  if (!products.length)
    throw new Error('Retailer sitemaps contain no supported products');
  return { urls: products, pages: selected.length + 1 };
}
