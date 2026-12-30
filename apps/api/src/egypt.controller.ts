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
  BadRequestException,
  StreamableFile,
  Header,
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
import { Prisma, prisma } from '@menenwbkam/database';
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
  @IsOptional() @IsIn(['REMOVE','SIMILAR','CALL']) substitutionPolicy?: string;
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
  @IsIn(['accept', 'estimate', 'shop', 'depart', 'share', 'stop', 'complete']) action!:
    'accept' | 'estimate' | 'shop' | 'depart' | 'share' | 'stop' | 'complete';
  @IsOptional() @IsInt() @Min(1) @Max(240) etaMinutes?: number;
  @IsOptional() @IsLatLong() @MaxLength(32) pin?: string;
}
class ActualPrice {
  @IsInt() @Min(0) @Max(100000000) productTotalPiasters!: number;
  @IsInt() @Min(0) @Max(100000000) deliveryFeePiasters!: number;
}
class AvailabilityChange {
  @IsIn(['REQUESTED','OMITTED','SUBSTITUTED']) status!: string;
  @IsOptional() @IsString() @MinLength(2) @MaxLength(200) substituteTitle?: string;
}
class ReceiptUpload {
  @IsString() @MaxLength(600000) @Matches(/^[A-Za-z0-9+/]+={0,2}$/) image!: string;
}
class ServiceSettings {
  @IsBoolean() acceptingOrders!: boolean;
  @IsString() @MinLength(2) @MaxLength(150) areaAr!: string;
  @IsString() @MinLength(2) @MaxLength(150) areaEn!: string;
  @IsString() @MaxLength(150) hoursAr!: string;
  @IsString() @MaxLength(150) hoursEn!: string;
  @Transform(({ value }) => mobile(value))
  @Matches(/^(?:01[0125]\d{8})?$/) supportPhone!: string;
}
async function event(tx: Prisma.TransactionClient, dispatchId: string, kind: string) {
  await tx.egyptOrderUpdate.create({ data: {dispatchId, kind} });
}
async function lockTrip(tx: Prisma.TransactionClient, id: string) {
  const rows = await tx.$queryRaw<{id: string}[]>`SELECT id FROM "Dispatch" WHERE id=${id}::uuid FOR UPDATE`;
  if (!rows.length) throw new NotFoundException();
  return tx.dispatch.findUniqueOrThrow({where:{id}});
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

  @Roles('BUYER','ADMIN','DELIVERY')
  @Get('settings') settings() {
    return prisma.egyptServiceSettings.findUniqueOrThrow({where:{id:1}});
  }
  @Roles('ADMIN')
  @Post('settings') updateSettings(@Body() body: ServiceSettings) {
    return prisma.egyptServiceSettings.update({where:{id:1},data:{
      acceptingOrders: body.acceptingOrders, areaAr:body.areaAr.trim(), areaEn:body.areaEn.trim(),
      hoursAr:body.hoursAr.trim() || null, hoursEn:body.hoursEn.trim() || null, supportPhone:body.supportPhone || null
    }});
  }

  @Roles('BUYER','DELIVERY','ADMIN')
  @Get('notifications') notifications(@Req() req: AuthRequest) {
    const role=req.user.role, user=req.user.sub;
    return prisma.$queryRaw`SELECT e.id, e.kind, e."createdAt", d.id AS trip, d."orderId"
      FROM "EgyptOrderUpdate" e JOIN "Dispatch" d ON d.id=e."dispatchId"
      WHERE CASE WHEN ${role==='ADMIN'} THEN true
        WHEN ${role==='BUYER'} THEN d."buyerId"=${user}
        ELSE (d."driverId"=${user} OR (e.kind='PLACED' AND d."driverId" IS NULL AND d."cancelledAt" IS NULL)) END
      ORDER BY e."createdAt" DESC,e.id DESC LIMIT 40`;
  }

  @Roles('BUYER','ADMIN')
  @Post('trips/:id/cancel')
  async cancel(@Req() req: AuthRequest, @Param('id', ParseUUIDPipe) id: string) {
    return prisma.$transaction(async tx => {
      const trip=await lockTrip(tx,id);
      const admin=req.user.role==='ADMIN';
      if ((!admin && trip.buyerId!==req.user.sub) || trip.completedAt || trip.cancelledAt || trip.shoppingAt || trip.departedAt || trip.actualPriceAt || (!admin && trip.driverId))
        throw new ConflictException('Cancellation unavailable');
      await tx.dispatch.update({where:{id},data:{cancelledAt:new Date(),pin:null,seenAt:null}});
      await event(tx,id,'CANCELLED');
      return {updated:true};
    });
  }

  @Roles('DELIVERY')
  @Post('trips/:id/actual-price')
  async actualPrice(@Req() req: AuthRequest, @Param('id', ParseUUIDPipe) id: string, @Body() body: ActualPrice) {
    return prisma.$transaction(async tx => {
      const trip=await lockTrip(tx,id);
      if (trip.driverId!==req.user.sub || trip.completedAt || trip.cancelledAt || trip.orderMode!=='DIRECT') throw new ConflictException('Request unavailable');
      await tx.dispatch.update({where:{id},data:{
        shoppingAt:trip.shoppingAt ?? new Date(), actualProductsPiasters:body.productTotalPiasters,
        actualDeliveryPiasters:body.deliveryFeePiasters, actualPriceAt:new Date()
      }});
      await event(tx,id,'ACTUAL_PRICE');
      return {updated:true};
    });
  }

  @Roles('DELIVERY')
  @Post('trips/:id/items/:productId')
  async availability(@Req() req: AuthRequest, @Param('id',ParseUUIDPipe) id:string, @Param('productId') productId:string, @Body() body:AvailabilityChange) {
    return prisma.$transaction(async tx => {
      const trip=await lockTrip(tx,id);
      if (trip.driverId!==req.user.sub || trip.cancelledAt || trip.completedAt || trip.departedAt || trip.actualPriceAt || trip.orderMode!=='DIRECT')
        throw new ConflictException('Request unavailable');
      const replacement=body.substituteTitle?.trim();
      if (body.status==='SUBSTITUTED' && (trip.substitutionPolicy==='REMOVE' || !replacement || replacement.length<2))
        throw new BadRequestException('Substitution not permitted or missing');
      const updated=await tx.egyptDelivery.updateMany({where:{buyerId:trip.buyerId,orderId:trip.orderId,productId},
        data:{availabilityStatus:body.status,substituteTitle:body.status==='SUBSTITUTED'?replacement:null,availabilityUpdatedAt:new Date()}});
      if (!updated.count) throw new NotFoundException();
      if (!trip.shoppingAt) await tx.dispatch.update({where:{id},data:{shoppingAt:new Date()}});
      await event(tx,id,'ITEM_UPDATED');
      return {updated:true};
    });
  }

  @Roles('DELIVERY')
  @Post('trips/:id/receipts')
  async uploadReceipt(@Req() req: AuthRequest, @Param('id',ParseUUIDPipe) id:string, @Body() body:ReceiptUpload) {
    const image=Buffer.from(body.image,'base64');
    if (image.length<4 || image.length>450000 || image[0]!==255 || image[1]!==216 || image[image.length-2]!==255 || image[image.length-1]!==217)
      throw new BadRequestException('A JPEG image of at most 450 KB is required');
    return prisma.$transaction(async tx => {
      const trip=await lockTrip(tx,id);
      if (trip.driverId!==req.user.sub || trip.completedAt || trip.cancelledAt || trip.orderMode!=='DIRECT') throw new ConflictException('Request unavailable');
      if (await tx.egyptReceipt.count({where:{dispatchId:id}})>=10) throw new ConflictException('Receipt limit reached');
      const receipt=await tx.egyptReceipt.create({data:{dispatchId:id,image:new Uint8Array(image)},select:{id:true}});
      if(!trip.shoppingAt) await tx.dispatch.update({where:{id},data:{shoppingAt:new Date()}});
      await event(tx,id,'RECEIPT');
      return receipt;
    });
  }
  @Roles('BUYER','DELIVERY','ADMIN')
  @Get('trips/:id/receipts/:receiptId')
  @Header('Cache-Control','private, no-store')
  async receipt(@Req() req: AuthRequest, @Param('id',ParseUUIDPipe) id:string, @Param('receiptId',ParseUUIDPipe) receiptId:string) {
    const trip=await prisma.dispatch.findUnique({where:{id},select:{buyerId:true,driverId:true}});
    if (!trip || !(req.user.role==='ADMIN' || (req.user.role==='BUYER' && trip.buyerId===req.user.sub) || (req.user.role==='DELIVERY' && trip.driverId===req.user.sub))) throw new NotFoundException();
    const receipt=await prisma.egyptReceipt.findFirst({where:{id:receiptId,dispatchId:id},select:{image:true}});
    if (!receipt) throw new NotFoundException();
    return new StreamableFile(Buffer.from(receipt.image),{type:'image/jpeg',disposition:'inline'});
  }

  @Roles('DELIVERY')
  @Post('trips/:id')
  async trip(
    @Req() req: AuthRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: TripAction,
  ) {
    const driverId=req.user.sub;
    const {action,pin}=body;
    if(action==='share' && !pin) throw new ConflictException('Missing location');
    return prisma.$transaction(async tx => {
      const trip=await lockTrip(tx,id);
      if(trip.cancelledAt || trip.completedAt || (action==='accept' ? trip.driverId!==null : trip.driverId!==driverId))
        throw new ConflictException('Request unavailable');
      const now=new Date();
      if(action==='accept') {
        await tx.dispatch.update({where:{id},data:{driverId,acceptedAt:now,estimatedArrival:new Date(now.getTime()+(body.etaMinutes??30)*60000)}});
        await event(tx,id,'ACCEPTED');
      } else if(action==='shop') {
        if(!trip.shoppingAt) {
          await tx.dispatch.update({where:{id},data:{shoppingAt:now}});
          await event(tx,id,'SHOPPING');
        }
      } else if(action==='estimate') {
        if(trip.estimatedArrival) throw new ConflictException('Request unavailable');
        await tx.dispatch.update({where:{id},data:{estimatedArrival:new Date(now.getTime()+(body.etaMinutes??30)*60000)}});
      } else if(action==='depart' || action==='share') {
        await tx.dispatch.update({where:{id},data:{shoppingAt:trip.shoppingAt??now,departedAt:trip.departedAt??now,...(action==='share'?{pin,seenAt:now}:{})}});
        if(!trip.departedAt) await event(tx,id,'DEPARTED');
      } else if(action==='complete') {
        if(trip.orderMode==='DIRECT' && (!trip.departedAt || !trip.actualPriceAt)) throw new ConflictException('Record actual price before delivery completion');
        await tx.dispatch.update({where:{id},data:{completedAt:now,pin:null,seenAt:null}});
        await event(tx,id,'COMPLETED');
      } else {
        await tx.dispatch.update({where:{id},data:{pin:null,seenAt:null}});
      }
      return {updated:true};
    });
  }

  @Roles('BUYER', 'DELIVERY','ADMIN') @Get('deliveries') deliveries(
    @Req() req: AuthRequest,
  ) {
    // Localize matching snapshots without replacing a historical product with a renamed one.
    return prisma.$queryRaw`WITH localized AS (
      SELECT t.id AS trip, t."seenAt",split_part(trim(courier.name),' ',1) AS "driverName",t."acceptedAt",t."estimatedArrival",t."departedAt",t."completedAt",t."driverId" IS NOT NULL AS assigned,t."completedAt" IS NOT NULL AS done,
      coalesce(t."orderMode",'LEGACY') AS "orderMode",t."substitutionPolicy",t."cancelledAt",t."shoppingAt",
      t."actualProductsPiasters",t."actualDeliveryPiasters",t."actualPriceAt",
      d."availabilityStatus",d."substituteTitle",
      coalesce(t."pricingStatus",'LEGACY') AS "pricingStatus",t."quoteVersion",t."quotedProductPiasters",t."deliveryFeePiasters",t."quotedAt",t."priceApprovedAt",
      CASE WHEN (t."orderMode"='DIRECT' OR t."pricingStatus" <> 'LEGACY') AND d.price IS NOT NULL THEN round(d.price * 100 * (CASE WHEN d."weightGrams" IS NULL THEN d.quantity::numeric ELSE d."weightGrams"::numeric / 1000 END)) END AS "estimatedPiasters",
      CASE WHEN (t."orderMode"='DIRECT' OR t."pricingStatus" <> 'LEGACY') AND d.price IS NOT NULL AND d."priceFrom" THEN true END AS "estimateFrom",
      CASE WHEN t."seenAt">now()-interval '90 seconds' THEN t.pin END AS gps,
      coalesce(d."orderId", d.id) AS id, d."createdAt",d."sellerId",d."customerPhone",d.location,d."mapPin", d."productId", d.quantity, d."weightGrams",
        CASE WHEN p.source ? 'importAltname' AND d.title = p.source->>'name'
          THEN p.title ELSE d.title END AS title,
        CASE WHEN d.title = p.title OR (p.source ? 'importAltname' AND d.title = p.source->>'name')
          THEN nullif(p.source->>'altname','') END AS alternate
      FROM "EgyptDelivery" d JOIN "EgyptProduct" p ON p.id=d."productId"
      LEFT JOIN "Dispatch" t ON t."buyerId"=d."sellerId" AND t."orderId"=d."orderId"
      LEFT JOIN "User" courier ON courier.id=t."driverId"
      WHERE CASE WHEN ${req.user.role === 'ADMIN'} THEN true
      WHEN ${req.user.role === 'DELIVERY'} THEN t.id IS NOT NULL AND (t."driverId"=${req.user.sub} OR (t."driverId" IS NULL AND t."cancelledAt" IS NULL))
      ELSE d."sellerId"=${req.user.sub} END
    )
    SELECT id,trip,assigned,done,gps,
      max("orderMode") AS "orderMode",max("substitutionPolicy") AS "substitutionPolicy",max("cancelledAt") AS "cancelledAt",max("shoppingAt") AS "shoppingAt",
      max("actualProductsPiasters") AS "actualProductsPiasters",max("actualDeliveryPiasters") AS "actualDeliveryPiasters",max("actualPriceAt") AS "actualPriceAt",
      coalesce((SELECT jsonb_agg(r.id ORDER BY r."createdAt") FROM "EgyptReceipt" r WHERE r."dispatchId"=trip),'[]'::jsonb) AS "receiptIds",
      max("pricingStatus") AS "pricingStatus",max("quoteVersion") AS "quoteVersion",max("quotedProductPiasters") AS "quotedProductPiasters",max("deliveryFeePiasters") AS "deliveryFeePiasters",max("quotedAt") AS "quotedAt",max("priceApprovedAt") AS "priceApprovedAt",min("seenAt") AS "seenAt",min("driverName") AS "driverName",min("acceptedAt") AS "acceptedAt",min("estimatedArrival") AS "estimatedArrival",min("departedAt") AS "departedAt",min("completedAt") AS "completedAt",min("customerPhone") AS "customerPhone",min(location) AS location,min("mapPin") AS "mapPin", min(title) AS title, min("createdAt") AS "createdAt",
      jsonb_agg(jsonb_strip_nulls(jsonb_build_object('title',title,'alternate',alternate,'quantity',quantity,'weightGrams',"weightGrams",'estimatedPiasters',"estimatedPiasters",'estimateFrom',"estimateFrom",'productId',"productId",'availabilityStatus',"availabilityStatus",'substituteTitle',"substituteTitle"))
        ORDER BY title,"productId") AS lines
      FROM localized GROUP BY id,"sellerId",trip,assigned,done,gps ORDER BY (trip IS NOT NULL AND NOT done AND max("cancelledAt") IS NULL) DESC,assigned DESC,min("createdAt") DESC, id`;
  }

  @Post('checkout') checkout(@Req() req: AuthRequest, @Body() body: Checkout) {
    const buyer = req.user.sub;
    const substitutionPolicy=body.substitutionPolicy??'REMOVE';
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
        const existing=await tx.dispatch.findUnique({where:{buyerId_orderId:{buyerId:buyer,orderId:body.id}}});
        if(!existing || existing.substitutionPolicy!==substitutionPolicy) throw new ConflictException();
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
        const settings=await tx.egyptServiceSettings.findUniqueOrThrow({where:{id:1}});
        if(!settings.acceptingOrders) throw new ConflictException('Orders temporarily closed');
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
        const dispatch=await tx.dispatch.create({
          data: { buyerId: buyer, orderId: body.id, pricingStatus: 'PENDING', orderMode:'DIRECT', substitutionPolicy },
        });
        await event(tx,dispatch.id,'PLACED');
      }
      return { id: body.id };
    });
  }
}
