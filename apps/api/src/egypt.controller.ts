import { mobile, egyptMobile } from './auth/mobile';
import { Transform } from 'class-transformer';
import { Matches, MinLength } from 'class-validator';
import {
  Body,
  Delete,
  Param,
  ParseUUIDPipe,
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
  IsLatLong,
  IsOptional,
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

class Address {
  @Transform(({ value }) => mobile(value))
  @Matches(egyptMobile)
  customerPhone!: string;
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MinLength(3)
  @MaxLength(500)
  location!: string;
  @IsOptional()
  @IsString()
  @MaxLength(32)
  @IsLatLong()
  mapPin?: string;
}
class Checkout extends Address {
  @IsUUID() id!: string;
  @IsArray()
  @ArrayNotEmpty()
  @IsObject({ each: true })
  @ArrayUnique((line: CartLine) => line?.productId)
  @ValidateNested({ each: true })
  @Type(() => CartLine)
  items!: CartLine[];
}

@Controller('egypt')
@UseGuards(RolesGuard)
@Roles('SELLER')
export class EgyptController {
  @Get('addresses') addresses(@Req() req: AuthRequest) {
    return prisma.egyptAddress.findMany({
      where: { sellerId: req.user.sub },
      select: { id: true, customerPhone: true, location: true, mapPin: true },
      orderBy: { createdAt: 'desc' },
    });
  }
  @Post('addresses') saveAddress(
    @Req() req: AuthRequest,
    @Body() body: Address,
  ) {
    const address = {
      sellerId: req.user.sub,
      customerPhone: body.customerPhone,
      location: body.location,
      mapPin: body.mapPin ?? '',
    };
    return prisma.egyptAddress.upsert({
      where: { sellerId_customerPhone_location_mapPin: address },
      create: address,
      update: {},
      select: { id: true, customerPhone: true, location: true, mapPin: true },
    });
  }
  @Delete('addresses/:id') async removeAddress(
    @Req() req: AuthRequest,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    const result = await prisma.egyptAddress.deleteMany({
      where: { sellerId: req.user.sub, id },
    });
    if (!result.count) throw new NotFoundException();
    return { id };
  }

  @Get('products') products() {
    return prisma.$queryRaw`SELECT id, section, title, image, source->>'altname' AS alternate, source->>'barcode' AS barcode FROM "EgyptProduct" WHERE enabled AND "deletedAt" IS NULL ORDER BY section, title, id`;
  }

  @Roles('SELLER', 'DELIVERY') @Get('deliveries') deliveries(
    @Req() req: AuthRequest,
  ) {
    // Localize matching snapshots without replacing a historical product with a renamed one.
    return prisma.$queryRaw`WITH localized AS (
      SELECT coalesce(d."orderId", d.id) AS id, d."createdAt",d."sellerId",d."customerPhone",d.location,d."mapPin", d."productId", d.quantity,
        CASE WHEN p.source ? 'importAltname' AND d.title = p.source->>'name'
          THEN p.title ELSE d.title END AS title,
        CASE WHEN d.title = p.title OR (p.source ? 'importAltname' AND d.title = p.source->>'name')
          THEN nullif(p.source->>'altname','') END AS alternate
      FROM "EgyptDelivery" d JOIN "EgyptProduct" p ON p.id=d."productId"
      WHERE (${req.user.role === 'DELIVERY'} OR d."sellerId" = ${req.user.sub})
    )
    SELECT id,min("customerPhone") AS "customerPhone",min(location) AS location,min("mapPin") AS "mapPin", min(title) AS title, min("createdAt") AS "createdAt",
      jsonb_agg(jsonb_strip_nulls(jsonb_build_object('title',title,'alternate',alternate,'quantity',quantity))
        ORDER BY title,"productId") AS lines
      FROM localized GROUP BY id,"sellerId" ORDER BY min("createdAt") DESC, id`;
  }

  @Post('checkout') checkout(@Req() req: AuthRequest, @Body() body: Checkout) {
    const seller = req.user.sub;
    return prisma.$transaction(async (tx) => {
      // Serialize retries of the same checkout, including requests from a refreshed tab.
      await tx.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(hashtextextended(${seller + body.id.toLowerCase()}, 0))`;
      const saved = await tx.$queryRaw<
        (CartLine & {
          customerPhone: string;
          location: string;
          mapPin: string | null;
        })[]
      >`SELECT "productId", quantity, "customerPhone", location,"mapPin" FROM "EgyptDelivery"
        WHERE "sellerId"=${seller} AND "orderId"=${body.id}::uuid`;
      if (saved.length) {
        const quantities = new Map(
          saved.map((row) => [row.productId, row.quantity]),
        );
        if (
          saved[0].customerPhone !== body.customerPhone ||
          saved[0].location !== body.location ||
          saved[0].mapPin !== (body.mapPin ?? null) ||
          saved.length !== body.items.length ||
          body.items.some(
            (row) => quantities.get(row.productId) !== row.quantity,
          )
        )
          throw new ConflictException();
      } else {
        const count =
          await tx.$executeRaw`INSERT INTO "EgyptDelivery" (id,"orderId","sellerId","productId",title,quantity,"customerPhone",location,"mapPin")
          SELECT gen_random_uuid(), ${body.id}::uuid, ${seller}, p.id, p.title, line.quantity, ${body.customerPhone}, ${body.location}, ${body.mapPin ?? null}
          FROM jsonb_to_recordset(${JSON.stringify(body.items)}::jsonb) AS line("productId" text,quantity integer)
          JOIN "EgyptProduct" p ON p.id=line."productId" AND p.enabled AND p."deletedAt" IS NULL`;
        if (count !== body.items.length) throw new NotFoundException();
      }
      return { id: body.id };
    });
  }
}
