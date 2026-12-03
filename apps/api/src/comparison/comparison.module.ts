import { Module, OnApplicationShutdown } from '@nestjs/common';
import { prisma } from '@menenwbkam/database';
import { ComparisonController } from './comparison.controller';

@Module({
  controllers: [ComparisonController],
})
export class ComparisonModule implements OnApplicationShutdown {
  async onApplicationShutdown() {
    await prisma.$disconnect();
  }
}
