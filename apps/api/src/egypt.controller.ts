import {
  Body,
  ConflictException,
  Controller,
  Get,
  NotFoundException,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import {
  ArrayNotEmpty,
  ArrayUnique,
  IsArray,
  IsInt,
  IsString,
  IsUUID,
  MaxLength,
  Min,
  Max,
  ValidateNested,
  IsObject,
} from 'class-validator';
import { Type } from 'class-transformer';
import { prisma } from '@menenwbkam/database';
import { AuthRequest, RolesGuard } from './auth/roles.guard';
import { Roles } from './auth/roles.decorator';

class CartLine {
  @IsString() @MaxLength(255) productId!: string;
  @IsInt() @Min(1) @Max(2147483647) quantity!: number;
}

class Checkout {
  @IsUUID() id!: string;
  @IsArray()
  @ArrayNotEmpty()
  @IsObject({ each: true })
  @ArrayUnique((line: CartLine) => line?.productId)
  @ValidateNested({ each: true })
  @Type(() => CartLine)
  items!: CartLine[];
}

class DeliveryRequest {
  @IsUUID() id!: string;
  @IsString() @MaxLength(255) productId!: string;
}

@Controller('egypt')
@UseGuards(RolesGuard)
@Roles('SELLER')
export class EgyptController {
  @Get('products') products() {
    return prisma.$queryRaw`SELECT id, section, title, image, source->>'altname' AS alternate, source->>'barcode' AS barcode FROM "EgyptProduct" ORDER BY section, title, id`;
  }

  @Get('deliveries') deliveries(@Req() req: AuthRequest) {
    // Localize matching snapshots without replacing a historical product with a renamed one.
    return prisma.$queryRaw`WITH localized AS (
      SELECT coalesce(d."orderId", d.id) AS id, d."createdAt", d."productId", d.quantity,
        CASE WHEN p.source ? 'importAltname' AND d.title = p.source->>'name'
          THEN p.title ELSE d.title END AS title,
        CASE WHEN d.title = p.title OR (p.source ? 'importAltname' AND d.title = p.source->>'name')
          THEN nullif(p.source->>'altname','') END AS alternate
      FROM "EgyptDelivery" d JOIN "EgyptProduct" p ON p.id=d."productId"
      WHERE d."sellerId" = ${req.user.sub}
    )
    SELECT id, min(title) AS title, min("createdAt") AS "createdAt",
      jsonb_agg(jsonb_strip_nulls(jsonb_build_object('title',title,'alternate',alternate,'quantity',quantity))
        ORDER BY title,"productId") AS lines
      FROM localized GROUP BY id ORDER BY min("createdAt") DESC, id`;
  }

  @Post('checkout') checkout(@Req() req: AuthRequest, @Body() body: Checkout) {
    const seller = req.user.sub;
    return prisma.$transaction(async (tx) => {
      // Serialize retries of the same checkout, including requests from a refreshed tab.
      await tx.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(hashtextextended(${seller + body.id.toLowerCase()}, 0))`;
      const saved = await tx.$queryRaw<
        CartLine[]
      >`SELECT "productId", quantity FROM "EgyptDelivery"
        WHERE "sellerId"=${seller} AND "orderId"=${body.id}::uuid`;
      if (saved.length) {
        const quantities = new Map(
          saved.map((row) => [row.productId, row.quantity]),
        );
        if (
          saved.length !== body.items.length ||
          body.items.some(
            (row) => quantities.get(row.productId) !== row.quantity,
          )
        )
          throw new ConflictException();
      } else {
        const count =
          await tx.$executeRaw`INSERT INTO "EgyptDelivery" (id,"orderId","sellerId","productId",title,quantity)
          SELECT gen_random_uuid(), ${body.id}::uuid, ${seller}, p.id, p.title, line.quantity
          FROM jsonb_to_recordset(${JSON.stringify(body.items)}::jsonb) AS line("productId" text,quantity integer)
          JOIN "EgyptProduct" p ON p.id=line."productId"`;
        if (count !== body.items.length) throw new NotFoundException();
      }
      return { id: body.id };
    });
  }

  @Post('deliveries') async order(
    @Req() req: AuthRequest,
    @Body() body: DeliveryRequest,
  ) {
    const saved = await prisma.$queryRaw<
      { id: string }[]
    >`INSERT INTO "EgyptDelivery" (id, "sellerId", "productId", title, price)
      SELECT ${body.id}::uuid, ${req.user.sub}, id, title, price FROM "EgyptProduct" WHERE id = ${body.productId}
      ON CONFLICT (id) DO UPDATE SET id = EXCLUDED.id
      WHERE "EgyptDelivery"."sellerId" = EXCLUDED."sellerId" AND "EgyptDelivery"."productId" = EXCLUDED."productId"
      RETURNING id`;
    if (saved.length) return saved[0];
    const exists = await prisma.$queryRaw<
      unknown[]
    >`SELECT id FROM "EgyptProduct" WHERE id = ${body.productId}`;
    if (exists.length) throw new ConflictException();
    throw new NotFoundException();
  }
}
