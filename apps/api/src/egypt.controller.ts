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
import { IsString, IsUUID, MaxLength } from 'class-validator';
import { prisma } from '@menenwbkam/database';
import { AuthRequest, RolesGuard } from './auth/roles.guard';
import { Roles } from './auth/roles.decorator';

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
    return prisma.$queryRaw`SELECT id, title, "createdAt" FROM "EgyptDelivery"
      WHERE "sellerId" = ${req.user.sub} ORDER BY "createdAt" DESC, id`;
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
