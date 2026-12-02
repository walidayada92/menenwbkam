import {
  Body,
  Controller,
  Get,
  Post,
  Query,
  ServiceUnavailableException,
} from '@nestjs/common';
import { IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';
import { createHash } from 'node:crypto';
import { prisma } from '@menenwbkam/database';
import { searchIntent } from '../catalog/search-intent';
import { externalSuggestions } from '../external-sync/search-index';

export class ComparisonSearchQuery {
  @IsOptional() @IsString() @MaxLength(100) q?: string;
}

class SiteVisitBody {
  @IsUUID('4') visitorId!: string;
}

const ONLINE_WINDOW_MS = 120_000;

@Controller()
export class ComparisonController {
  @Post('site-visitors')
  async recordSiteVisit(@Body() { visitorId }: SiteVisitBody) {
    const visitorHash = createHash('sha256')
      .update(visitorId.toLowerCase())
      .digest('hex');
    const lastSeenAt = new Date();
    await prisma.siteVisitor.upsert({
      where: { visitorHash },
      create: { visitorHash, lastSeenAt },
      update: { lastSeenAt },
    });
    const [total, online] = await Promise.all([
      prisma.siteVisitor.count(),
      prisma.siteVisitor.count({
        where: { lastSeenAt: { gte: new Date(Date.now() - ONLINE_WINDOW_MS) } },
      }),
    ]);
    return { total, online };
  }

  @Get('health/live') live() {
    return { status: 'ok', service: 'price-comparison' };
  }
  @Get('health/ready') async ready() {
    try {
      await prisma.$queryRaw`SELECT 1`;
      return { status: 'ok' };
    } catch {
      throw new ServiceUnavailableException('Database unavailable');
    }
  }
  @Get('catalog/search-intent') intent(@Query() query: ComparisonSearchQuery) {
    return searchIntent(query.q || '');
  }
  @Get('catalog/autocomplete') autocomplete(
    @Query() query: ComparisonSearchQuery,
  ) {
    return externalSuggestions(query.q || '');
  }
}
