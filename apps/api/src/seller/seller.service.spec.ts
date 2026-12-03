import { describe, it, expect, vi } from 'vitest';
import type { Prisma } from '@menenwbkam/database';
import { matchKey, SellerService } from './seller.service';

vi.mock('../billing/entitlements', async (original) => ({
  ...(await original<typeof import('../billing/entitlements')>()),
  entitlements: vi.fn().mockResolvedValue({ productLimit: 10, features: {} }),
}));
vi.mock('../workspace/alerts', () => ({ recordOfferChange: vi.fn() }));
describe('Product model normalization', () => {
  it('matches case, Unicode width and whitespace differences within one brand', () => {
    expect(matchKey('apple', '  ＩＰＨＯＮＥ   16 ')).toBe(
      matchKey('apple', 'iphone 16'),
    );
    expect(matchKey('apple', 'Phone')).not.toBe(matchKey('samsung', 'Phone'));
  });
});

describe('Shared seller catalog', () => {
  it('uses the selected product identity and photos and rejects a repeat listing', async () => {
    const product = {
      id: 'catalog-phone',
      modelName: 'Catalog model',
      brandId: 'brand',
      categoryId: 'phones',
      barcode: '0123456789012',
      images: ['https://example.test/catalog-photo.webp'],
    };
    const offer = {
      count: vi.fn().mockResolvedValue(0),
      findUnique: vi.fn().mockResolvedValue(null),
      create: vi.fn().mockResolvedValue({ id: 'offer' }),
    };
    const tx = {
      offer,
      product: { findUnique: vi.fn().mockResolvedValue(product) },
    } as unknown as Prisma.TransactionClient;
    const seller = { id: 'seller', plan: null };
    const data = {
      catalogBarcode: product.barcode,
      brandId: 'ignored',
      categoryId: 'ignored',
      title: 'Different seller title',
      images: ['https://example.test/seller-photo.webp'],
      price: 50,
      stock: 2,
    };
    const service = new SellerService();
    await service.write(tx, seller, data);
    expect(offer.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        sellerId: seller.id,
        productId: product.id,
        title: product.modelName,
        images: product.images,
      }),
    });
    offer.findUnique.mockResolvedValueOnce({ id: 'offer' });
    await expect(service.write(tx, seller, data)).rejects.toThrow(
      'already list this product',
    );
    expect(offer.create).toHaveBeenCalledTimes(1);
  });
});
