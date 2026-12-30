import { merchants } from './menouf';
import { IsArray, ArrayUnique, IsIn } from 'class-validator';
import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  UseGuards,
  NotFoundException,
} from '@nestjs/common';
import {
  IsBoolean,
  IsInt,
  Min,
  Max,
  ValidateIf,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';
import { Transform } from 'class-transformer';
import { randomUUID } from 'node:crypto';
import { prisma } from '@menenwbkam/database';
import { RolesGuard } from './auth/roles.guard';
import { Roles } from './auth/roles.decorator';

const trim = () =>
  Transform(({ value }) => (typeof value === 'string' ? value.trim() : value));
class Listings {
  @IsArray() @ArrayUnique() @IsIn(merchants, { each: true }) menouf!: string[];
}
class Visibility {
  @IsBoolean() enabled!: boolean;
}
const weightSteps = [50, 100, 125, 250, 500, 750, 1000, 2000, 2500];
class SaleMode {
  @IsBoolean() soldByWeight!: boolean;
  @IsOptional() @IsIn(weightSteps) weightStepGrams?: number;
}
class PriceEdit {
  @ValidateIf((_, value) => value !== null) @IsInt() @Min(1) @Max(100000000) pricePiasters!: number | null;
  @IsBoolean() priceFrom!: boolean;
}
class NewProduct extends Visibility {
  @IsOptional() @IsInt() @Min(1) @Max(100000000) pricePiasters?: number | null;
  @IsOptional() @IsBoolean() priceFrom?: boolean;
  @IsOptional() @IsBoolean() soldByWeight?: boolean;
  @IsOptional() @IsIn(weightSteps) weightStepGrams?: number;
  @trim() @IsString() @Matches(/[ء-ي]/) @MaxLength(200) title!: string;
  @trim() @IsString() @Matches(/[A-Za-z]/) @MaxLength(200) alternate!: string;
  @trim() @IsString() @MinLength(1) @MaxLength(180) section!: string;
  @trim() @IsString() @MaxLength(50) barcode!: string;
}

@Controller('egypt/admin/products')
@UseGuards(RolesGuard)
@Roles('ADMIN')
export class EgyptAdminController {
  @Get() list() {
    return prisma.$queryRaw`SELECT id,section,title,image,enabled,"soldByWeight","weightStepGrams",CASE WHEN "priceUpdatedAt" IS NOT NULL AND price > 0 THEN round(price*100)::int END AS "pricePiasters","priceUpdatedAt","priceFrom",source->'menouf' AS menouf,source->>'altname' AS alternate,source->>'barcode' AS barcode FROM "EgyptProduct" WHERE "deletedAt" IS NULL ORDER BY section,title,id`;
  }
  @Post() async create(@Body() data: NewProduct) {
    const id = randomUUID();
    const weightStepGrams = data.weightStepGrams ?? (await prisma.$queryRaw<{ step: number }[]>`SELECT egypt_suggest_weight_step(${data.title},${data.alternate}) AS step`)[0].step;
    const priceUpdatedAt = data.pricePiasters == null ? null : new Date();
    const priceFrom = priceUpdatedAt !== null && !!data.priceFrom;
    await prisma.egyptProduct.create({
      data: {
        id,
        title: data.title,
        section: data.section,
        enabled: data.enabled,
        soldByWeight: data.soldByWeight ?? false,
        weightStepGrams,
        price: data.pricePiasters == null ? null : (data.pricePiasters / 100).toFixed(2),
        priceUpdatedAt,
        priceFrom,
        source: {
          name: data.title,
          altname: data.alternate,
          barcode: data.barcode,
        },
      },
    });
    return { id, ...data, soldByWeight: data.soldByWeight ?? false, weightStepGrams, priceUpdatedAt, priceFrom };
  }
  @Post(':id/menouf')
  async assign(@Param('id') id: string, @Body() data: Listings) {
    const count =
      await prisma.$executeRaw`UPDATE "EgyptProduct" SET source=source || ${JSON.stringify({ menouf: data.menouf })}::jsonb WHERE id=${id} AND "deletedAt" IS NULL`;
    if (!count) throw new NotFoundException();
    return data;
  }
  @Post(':id/price') async price(@Param('id') id: string, @Body() data: PriceEdit) {
    const priceUpdatedAt = data.pricePiasters === null ? null : new Date();
    const priceFrom = priceUpdatedAt !== null && data.priceFrom;
    const result = await prisma.egyptProduct.updateMany({
      where: { id, deletedAt: null },
      data: { price: data.pricePiasters === null ? null : (data.pricePiasters / 100).toFixed(2), priceUpdatedAt, priceFrom },
    });
    if (!result.count) throw new NotFoundException();
    return { id, pricePiasters: data.pricePiasters, priceUpdatedAt, priceFrom };
  }
  @Post(':id/sale-mode') async saleMode(@Param('id') id: string, @Body() data: SaleMode) {
    const [result] = await prisma.$queryRaw<Record<string, unknown>[]>`UPDATE "EgyptProduct" SET
      "weightStepGrams"=coalesce(${data.weightStepGrams ?? null}::int,"weightStepGrams"),
      price=CASE WHEN "soldByWeight"<> ${data.soldByWeight} THEN NULL ELSE price END,
      "priceUpdatedAt"=CASE WHEN "soldByWeight"<> ${data.soldByWeight} THEN NULL ELSE "priceUpdatedAt" END,
      "priceFrom"=CASE WHEN "soldByWeight"<> ${data.soldByWeight} THEN false ELSE "priceFrom" END,
      "soldByWeight"=${data.soldByWeight}
      WHERE id=${id} AND "deletedAt" IS NULL
      RETURNING id,"soldByWeight","weightStepGrams",CASE WHEN "priceUpdatedAt" IS NOT NULL AND price > 0 THEN round(price*100)::int END AS "pricePiasters","priceUpdatedAt","priceFrom"`;
    if (!result) throw new NotFoundException();
    return result;
  }
  @Post(':id/visibility') async visibility(
    @Param('id') id: string,
    @Body() data: Visibility,
  ) {
    const result = await prisma.egyptProduct.updateMany({
      where: { id, deletedAt: null },
      data: { enabled: data.enabled },
    });
    if (!result.count) throw new NotFoundException();
    return { id, enabled: data.enabled };
  }
  @Delete(':id') async remove(@Param('id') id: string) {
    // Keep the row for delivery history and prevent it from being re-enabled.
    const result = await prisma.egyptProduct.updateMany({
      where: { id, deletedAt: null },
      data: { deletedAt: new Date(), enabled: false },
    });
    if (!result.count) throw new NotFoundException();
    return { id };
  }
}
