import { listed } from './menouf';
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
  IsIn,
  IsArray,
  IsLatLong,
  IsOptional,
  IsInt,
  IsBoolean,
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
  @IsOptional() @IsInt() @Min(1) @Max(50000) weightGrams?: number;
}

class Address {
  @Transform(({ value }) => mobile(value))
  @Matches(egyptMobile)
  customerPhone!: string;
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MinLength(3)
  @MaxLength(500)
  @Matches(/(?:^|\s)(?!(?:https?:\/\/|www\.))\S*\p{L}{2}/iu, {
    message: 'Enter a street, area or landmark for the driver.',
  })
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

class TripAction {
  @IsIn(['accept', 'estimate', 'depart', 'share', 'stop', 'complete']) action!:
    'accept' | 'estimate' | 'depart' | 'share' | 'stop' | 'complete';
  @IsOptional() @IsInt() @Min(1) @Max(240) etaMinutes?: number;
  @IsOptional() @IsLatLong() @MaxLength(32) pin?: string;
}
class FinalQuote {
  @IsInt() @Min(0) @Max(100000000) productTotalPiasters!: number;
  @IsInt() @Min(0) @Max(100000000) deliveryFeePiasters!: number;
}
class QuoteResponse {
  @IsInt() @Min(1) @Max(2147483647) version!: number;
  @IsBoolean() approved!: boolean;
}
@Controller('egypt')
@UseGuards(RolesGuard)
@Roles('BUYER')
export class EgyptController {
  @Get('addresses') addresses(@Req() req: AuthRequest) {
    return prisma.egyptAddress.findMany({
      where: { buyerId: req.user.sub },
      select: { id: true, customerPhone: true, location: true, mapPin: true },
      orderBy: { createdAt: 'desc' },
    });
  }
  @Post('addresses') saveAddress(
    @Req() req: AuthRequest,
    @Body() body: Address,
  ) {
    const address = {
      buyerId: req.user.sub,
      customerPhone: body.customerPhone,
      location: body.location,
      mapPin: body.mapPin ?? '',
    };
    return prisma.egyptAddress.upsert({
      where: { buyerId_customerPhone_location_mapPin: address },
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
      where: { buyerId: req.user.sub, id },
    });
    if (!result.count) throw new NotFoundException();
    return { id };
  }

  @Get('products') products() {
    return prisma.$queryRaw`SELECT id, section, title, image, "soldByWeight", "weightStepGrams", CASE WHEN "priceUpdatedAt" IS NOT NULL AND price > 0 THEN round(price*100)::int END AS "pricePiasters", "priceUpdatedAt", "priceFrom", source->>'altname' AS alternate, source->>'barcode' AS barcode FROM "EgyptProduct" WHERE ${listed} ORDER BY section, title, id`;
  }

  @Roles('ADMIN')
  @Get('drivers')
  drivers() {
    return prisma.$queryRaw`SELECT u.id,u.name,u.email,count(d.id)::int AS total,
    count(d."completedAt")::int AS completed FROM "User" u LEFT JOIN "Dispatch" d ON u.id=d."driverId"
    WHERE u.role='DELIVERY' GROUP BY u.id ORDER BY u.name,u.email`;
  }

  @Roles('DELIVERY')
  @Post('trips/:id/quote')
  async quote(@Req() req: AuthRequest, @Param('id', ParseUUIDPipe) id: string, @Body() body: FinalQuote) {
    const result = await prisma.dispatch.updateMany({
      where: { id, driverId: req.user.sub, departedAt: null, completedAt: null,
        pricingStatus: { in: ['PENDING', 'QUOTED', 'APPROVED', 'REJECTED'] } },
      data: { pricingStatus: 'QUOTED', quoteVersion: { increment: 1 },
        quotedProductPiasters: body.productTotalPiasters, deliveryFeePiasters: body.deliveryFeePiasters,
        quotedAt: new Date(), priceApprovedAt: null },
    });
    if (!result.count) throw new ConflictException('Request unavailable');
    return { updated: true };
  }

  @Roles('BUYER')
  @Post('trips/:id/quote-response')
  async quoteResponse(@Req() req: AuthRequest, @Param('id', ParseUUIDPipe) id: string, @Body() body: QuoteResponse) {
    const result = await prisma.dispatch.updateMany({
      where: { id, buyerId: req.user.sub, departedAt: null, completedAt: null,
        pricingStatus: 'QUOTED', quoteVersion: body.version },
      data: { pricingStatus: body.approved ? 'APPROVED' : 'REJECTED',
        priceApprovedAt: body.approved ? new Date() : null },
    });
    if (!result.count) throw new ConflictException('Price quote has changed or is unavailable');
    return { updated: true };
  }

  @Roles('DELIVERY')
  @Post('trips/:id')
  async trip(
    @Req() req: AuthRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: TripAction,
  ) {
    const driverId = req.user.sub;
    const { action, pin } = body;
    if (action === 'share' && !pin)
      throw new ConflictException('Missing location');
    const now = new Date();
    if (action === 'depart' || action === 'share') {
      // Preserve the first departure across location updates and pauses.
      const updated = await prisma.$executeRaw`UPDATE "Dispatch"
        SET "departedAt"=coalesce("departedAt",now()),
            pin=coalesce(${action === 'share' ? pin : null}::text,pin),
            "seenAt"=CASE WHEN ${action === 'share'} THEN now() ELSE "seenAt" END
        WHERE id=${id}::uuid AND "driverId"=${driverId} AND "completedAt" IS NULL AND "pricingStatus" IN ('LEGACY','APPROVED')`;
      if (!updated) throw new ConflictException('Request unavailable');
      return { updated: true };
    }
    const estimatedArrival = new Date(
      now.getTime() + (body.etaMinutes ?? 30) * 60000,
    );
    const result = await prisma.dispatch.updateMany({
      where: {
        id,
        driverId: action === 'accept' ? null : driverId,
        ...(action === 'stop' ? {} : { completedAt: null }),
        ...(action === 'estimate' ? { estimatedArrival: null } : {}),
        ...(action === 'complete' ? { pricingStatus: { in: ['LEGACY', 'APPROVED'] } } : {}),
      },
      data:
        action === 'accept'
          ? {
              driverId,
              acceptedAt: now,
              estimatedArrival,
            }
          : action === 'estimate'
            ? { estimatedArrival }
            : {
                pin: null,
                seenAt: null,
                ...(action === 'complete' ? { completedAt: new Date() } : {}),
              },
    });
    if (!result.count) throw new ConflictException('Request unavailable');
    return { updated: true };
  }

  @Roles('BUYER', 'DELIVERY') @Get('deliveries') deliveries(
    @Req() req: AuthRequest,
  ) {
    // Localize matching snapshots without replacing a historical product with a renamed one.
    return prisma.$queryRaw`WITH localized AS (
      SELECT t.id AS trip, t."seenAt",split_part(trim(courier.name),' ',1) AS "driverName",t."acceptedAt",t."estimatedArrival",t."departedAt",t."completedAt",t."driverId" IS NOT NULL AS assigned,t."completedAt" IS NOT NULL AS done,
      coalesce(t."pricingStatus",'LEGACY') AS "pricingStatus",t."quoteVersion",t."quotedProductPiasters",t."deliveryFeePiasters",t."quotedAt",t."priceApprovedAt",
      CASE WHEN t."pricingStatus" <> 'LEGACY' AND d.price IS NOT NULL THEN round(d.price * 100 * (CASE WHEN d."weightGrams" IS NULL THEN d.quantity::numeric ELSE d."weightGrams"::numeric / 1000 END)) END AS "estimatedPiasters",
      CASE WHEN t."pricingStatus" <> 'LEGACY' AND d.price IS NOT NULL AND d."priceFrom" THEN true END AS "estimateFrom",
      CASE WHEN t."seenAt">now()-interval '90 seconds' THEN t.pin END AS gps,
      coalesce(d."orderId", d.id) AS id, d."createdAt",d."sellerId",d."customerPhone",d.location,d."mapPin", d."productId", d.quantity, d."weightGrams",
        CASE WHEN p.source ? 'importAltname' AND d.title = p.source->>'name'
          THEN p.title ELSE d.title END AS title,
        CASE WHEN d.title = p.title OR (p.source ? 'importAltname' AND d.title = p.source->>'name')
          THEN nullif(p.source->>'altname','') END AS alternate
      FROM "EgyptDelivery" d JOIN "EgyptProduct" p ON p.id=d."productId"
      LEFT JOIN "Dispatch" t ON t."buyerId"=d."sellerId" AND t."orderId"=d."orderId"
      LEFT JOIN "User" courier ON courier.id=t."driverId"
      WHERE CASE WHEN ${req.user.role === 'DELIVERY'} THEN t.id IS NOT NULL AND (t."driverId" IS NULL OR t."driverId"=${req.user.sub})
      ELSE d."sellerId"=${req.user.sub} END
    )
    SELECT id,trip,assigned,done,gps,max("pricingStatus") AS "pricingStatus",max("quoteVersion") AS "quoteVersion",max("quotedProductPiasters") AS "quotedProductPiasters",max("deliveryFeePiasters") AS "deliveryFeePiasters",max("quotedAt") AS "quotedAt",max("priceApprovedAt") AS "priceApprovedAt",min("seenAt") AS "seenAt",min("driverName") AS "driverName",min("acceptedAt") AS "acceptedAt",min("estimatedArrival") AS "estimatedArrival",min("departedAt") AS "departedAt",min("completedAt") AS "completedAt",min("customerPhone") AS "customerPhone",min(location) AS location,min("mapPin") AS "mapPin", min(title) AS title, min("createdAt") AS "createdAt",
      jsonb_agg(jsonb_strip_nulls(jsonb_build_object('title',title,'alternate',alternate,'quantity',quantity,'weightGrams',"weightGrams",'estimatedPiasters',"estimatedPiasters",'estimateFrom',"estimateFrom"))
        ORDER BY title,"productId") AS lines
      FROM localized GROUP BY id,"sellerId",trip,assigned,done,gps ORDER BY (trip IS NOT NULL AND NOT done) DESC,assigned DESC,min("createdAt") DESC, id`;
  }

  @Post('checkout') checkout(@Req() req: AuthRequest, @Body() body: Checkout) {
    const buyer = req.user.sub;
    return prisma.$transaction(async (tx) => {
      // Serialize retries of the same checkout, including requests from a refreshed tab.
      await tx.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(hashtextextended(${buyer + body.id.toLowerCase()}, 0))`;
      const saved = await tx.$queryRaw<
        (Omit<CartLine, 'weightGrams'> & {
          weightGrams: number | null;
          customerPhone: string;
          location: string;
          mapPin: string | null;
        })[]
      >`SELECT "productId", quantity, "weightGrams", "customerPhone", location,"mapPin" FROM "EgyptDelivery"
        WHERE "sellerId"=${buyer} AND "orderId"=${body.id}::uuid`;
      if (saved.length) {
        const quantities = new Map(
          saved.map((row) => [row.productId, row]),
        );
        if (
          saved[0].customerPhone !== body.customerPhone ||
          saved[0].location !== body.location ||
          saved[0].mapPin !== (body.mapPin ?? null) ||
          saved.length !== body.items.length ||
          body.items.some(
            (row) => quantities.get(row.productId)?.quantity !== row.quantity ||
              quantities.get(row.productId)?.weightGrams !== (row.weightGrams ?? null),
          )
        )
          throw new ConflictException();
      } else {
        const products = await tx.$queryRaw<{ id: string; soldByWeight: boolean; weightStepGrams: number }[]>`SELECT p.id,p."soldByWeight",p."weightStepGrams"
          FROM "EgyptProduct" p
          JOIN jsonb_to_recordset(${JSON.stringify(body.items)}::jsonb) AS line("productId" text) ON p.id=line."productId"
          WHERE ${listed} FOR SHARE OF p`;
        if (products.length !== body.items.length) throw new NotFoundException();
        const modes = new Map(products.map(p => [p.id, p]));
        for (const row of body.items) {
          const grams = row.weightGrams;
          const product = modes.get(row.productId);
          if (product?.soldByWeight
            ? row.quantity !== 1 || grams == null || !Number.isInteger(grams) || grams < 1 || grams > 50000 || grams % product.weightStepGrams !== 0
            : grams != null) throw new ConflictException('Invalid sale unit or weight');
        }
        const count =
          await tx.$executeRaw`INSERT INTO "EgyptDelivery" (id,"orderId","sellerId","productId",title,quantity,"weightGrams","customerPhone",location,"mapPin",price,"priceFrom")
          SELECT gen_random_uuid(), ${body.id}::uuid, ${buyer}, p.id, p.title, line.quantity, line."weightGrams", ${body.customerPhone}, ${body.location}, ${body.mapPin ?? null}, CASE WHEN p."priceUpdatedAt" IS NOT NULL THEN p.price END, CASE WHEN p."priceUpdatedAt" IS NOT NULL THEN p."priceFrom" ELSE false END
          FROM jsonb_to_recordset(${JSON.stringify(body.items)}::jsonb) AS line("productId" text,quantity integer,"weightGrams" integer)
          JOIN "EgyptProduct" p ON p.id=line."productId" AND ${listed}`;
        if (count !== body.items.length) throw new NotFoundException();
        await tx.dispatch.create({
          data: { buyerId: buyer, orderId: body.id, pricingStatus: 'PENDING' },
        });
      }
      return { id: body.id };
    });
  }
}
