import { Controller, Get, Param, Query } from '@nestjs/common';
import { CatalogService } from './catalog.service';
import { SearchDto } from '../seller/seller.dto';
@Controller('catalog')
export class CatalogController {
  constructor(private service: CatalogService) {}
  @Get('taxonomy') taxonomy() {
    return this.service.taxonomy();
  }
  @Get('products') search(@Query() query: SearchDto) {
    return this.service.search(query);
  }
  @Get('marketplace-autocomplete') async autocomplete(@Query() query: SearchDto) {
    if (!query.q?.trim()) return [];
    query.page = 1;
    const catalog = await this.service.search(query);
    return catalog.items
      .slice(0, 8)
      .map((p) => ({ id: p.id, title: p.modelName }));
  }
  @Get('products/:id') detail(@Param('id') id: string) {
    return this.service.detail(id);
  }
  @Get('products/:id/price-history') history(
    @Param('id') id: string,
    @Query('days') days?: string,
  ) {
    return this.service.priceHistory(id, Number(days) || 90);
  }
}
