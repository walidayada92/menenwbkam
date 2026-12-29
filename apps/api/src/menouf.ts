import { Prisma } from '@menenwbkam/database';
export const merchants = [
  'Aljelany',
  'Albasmla',
  'Makany',
  'Laroutnda',
  'Amer',
];
export const listed = Prisma.sql`enabled AND "deletedAt" IS NULL
 AND jsonb_typeof(source->'menouf') = 'array'
 AND (source->'menouf') ?| ARRAY[${Prisma.join(merchants)}]::text[]`;
