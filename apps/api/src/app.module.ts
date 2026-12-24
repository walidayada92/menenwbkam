import {
  Controller,
  Get,
  Module,
  ServiceUnavailableException,
} from '@nestjs/common';
import { AuthModule } from './auth/auth.module';
import { EgyptController } from './egypt.controller';
import { EgyptAdminController } from './egypt-admin.controller';

import { prisma } from '@menenwbkam/database';

@Controller('health')
class HealthController {
  @Get('live') live() {
    return { status: 'ok', service: 'egypt-delivery' };
  }
  @Get('ready') async ready() {
    try {
      await prisma.$queryRaw`SELECT 1`;
      return { status: 'ok' };
    } catch {
      throw new ServiceUnavailableException('Database unavailable');
    }
  }
}

@Module({
  imports: [AuthModule],
  controllers: [EgyptController, EgyptAdminController, HealthController],
})
export class AppModule {}
