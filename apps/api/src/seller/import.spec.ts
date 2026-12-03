import 'reflect-metadata';
import { describe, it, expect } from 'vitest';
import { parseCatalogImport, parseImport } from './import';
import { xlsx } from '../../test/xlsx';
const file = (buffer: Buffer, originalname: string) =>
  ({ buffer, originalname }) as Express.Multer.File;
describe('Spreadsheet imports', () => {
  it('retains distinct barcode and pack size values for grocery variants', async () => {
    const rows = await parseCatalogImport(
      file(
        Buffer.from(
          'title,brandId,categoryId,barcode,packSize,images\nCola,brand,drinks,0123456789012,330 ml,\nCola,brand,drinks,0123456789013,6 x 330 ml,',
        ),
        'groceries.csv',
      ),
    );
    expect(rows.map(({ barcode, packSize }) => [barcode, packSize])).toEqual([
      ['0123456789012', '330 ml'],
      ['0123456789013', '6 x 330 ml'],
    ]);
  });
  it('accepts shared catalog products without prices and matched seller rows without duplicate metadata', async () => {
    const catalog = file(
      Buffer.from(
        'title,brandId,categoryId,barcode,images\nPhone,apple,phones,0123456789012,https://example.com/phone.jpg',
      ),
      'catalog.csv',
    );
    const [product] = await parseCatalogImport(catalog);
    expect(product).toMatchObject({ title: 'Phone', barcode: '0123456789012' });
    const [offer] = await parseImport(
      file(
        Buffer.from('catalogBarcode,price,stock\n0123456789012,550,4'),
        'offers.csv',
      ),
    );
    expect(offer).toMatchObject({
      catalogBarcode: '0123456789012',
      price: 550,
      stock: 4,
    });
  });
  it('resolves local photo filenames and retains hosted images', async () => {
    const draft = file(
      Buffer.from(
        'title,brandId,categoryId,images,price,stock\nPhone,apple,phones,front side.JPG|https://example.com/back.jpg,50,2',
      ),
      'products.csv',
    );
    const uploaded = '/api/uploads/00000000-0000-0000-0000-000000000000.jpg';
    const rows = await parseImport(draft, (name) =>
      name === 'front side.JPG' ? uploaded : undefined,
    );
    expect(rows[0].images).toEqual([uploaded, 'https://example.com/back.jpg']);
    await expect(parseImport(draft, () => undefined)).rejects.toThrow(
      'Missing uploaded image in row 2: front side.JPG',
    );
    await expect(
      parseImport(draft, () => 'https://example.com/unexpected.jpg'),
    ).rejects.toThrow('Missing uploaded image');
  });
  it('parses XLSX with leading-zero barcode strings', async () => {
    const rows = await parseImport(
      file(
        xlsx([
          [
            'title',
            'brandId',
            'categoryId',
            'images',
            'price',
            'stock',
            'barcode',
          ],
          [
            'Phone X',
            'apple',
            'phones',
            'https://example.com/a.jpg',
            50.25,
            3,
            '0123456789012',
          ],
        ]),
        'products.xlsx',
      ),
    );
    expect(rows[0]).toMatchObject({
      title: 'Phone X',
      price: 50.25,
      stock: 3,
      barcode: '0123456789012',
    });
  });
  it('supports quoted UTF-8 CSV and rejects malformed numeric fields', async () => {
    const csv =
      'title,brandId,categoryId,images,price,stock\n"هاتف, جديد",apple,phones,,50,2';
    expect(
      (await parseImport(file(Buffer.from(csv), 'products.csv')))[0].title,
    ).toBe('هاتف, جديد');
    await expect(
      parseImport(
        file(Buffer.from(csv.replace('50,2', 'oops,2')), 'products.csv'),
      ),
    ).rejects.toThrow('Invalid row 2');
  });
  it('rejects missing/duplicate headers and oversized row counts', async () => {
    await expect(
      parseImport(file(Buffer.from('title,title\nA,B'), 'products.csv')),
    ).rejects.toThrow();
    await expect(
      parseImport(
        file(
          Buffer.from('title\n' + Array(501).fill('Phone').join('\n')),
          'products.csv',
        ),
      ),
    ).rejects.toThrow('1–500');
  });
});
