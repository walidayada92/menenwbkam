import { Prisma } from '@menenwbkam/database';
export const merchants = [
  'Aljelany',
  'Albasmla',
  'Makany',
  'Laroutnda',
  'Amer',
  'One More',
  'linguini',
  'كشري المجنون',
  'مطعم مرضي الأشموني',
  'كشري العمده',
  'واحد شاورما',
  'Creviano',
  'البحار مندي',
  'لاروتندا فرايد تشيكن اند برجر',
  'عمار السوري',
  'مشويات أبو السعود',
  'فوسفوريكا',
  'CuPcAkeS',
  'مخبز فجر الإسلام',
  'هريسة أولاد فتح اللة فرع منوف',
  'Choco dom',
];
export const listed = Prisma.sql`enabled AND "deletedAt" IS NULL
 AND jsonb_typeof(source->'menouf') = 'array'
 AND (source->'menouf') ?| ARRAY[${Prisma.join(merchants)}]::text[]`;
