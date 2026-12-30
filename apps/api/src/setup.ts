import { json } from 'express';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { apiRateLimit } from './http/rate-limit';
import { proxyAccess } from './http/proxy-access';
export function configureApp(app: INestApplication) {
  app.use(proxyAccess);
  app.use(apiRateLimit());
  app.use(json({limit:'1mb'}));
  app.use(
    (
      _request: unknown,
      response: { setHeader(name: string, value: string): void },
      next: () => void,
    ) => {
      response.setHeader('X-Content-Type-Options', 'nosniff');
      response.setHeader('X-Frame-Options', 'DENY');
      next();
    },
  );
  app.enableCors({
    origin: (process.env.WEB_ORIGIN || 'http://localhost:3001').split(','),
  });
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );
}
