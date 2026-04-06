import { ValidationPipe, type INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { NextFunction, Request, Response } from 'express';
import { static as serveStatic } from 'express';
import { resolve } from 'node:path';

import { HttpExceptionFilter } from './common/http/http-exception.filter';
import { RequestLoggingInterceptor } from './common/http/request-logging.interceptor';
import { RequestIdMiddleware } from './common/http/request-id.middleware';
import { setupSwagger } from './common/swagger/setup-swagger';

function getNormalizedAppBasePath(appUrl: string): string | null {
  const basePath = new URL(appUrl).pathname.replace(/\/+$/, '');

  return basePath.length > 0 ? basePath : null;
}

function getMountPaths(appUrl: string, routeSuffix: string): string[] {
  const basePath = getNormalizedAppBasePath(appUrl);

  return Array.from(
    new Set([routeSuffix, ...(basePath ? [`${basePath}${routeSuffix}`] : [])]),
  );
}

export function configureApp(app: INestApplication): INestApplication {
  const requestIdMiddleware = new RequestIdMiddleware();

  app.enableShutdownHooks();
  app.use((request: Request, response: Response, next: NextFunction) =>
    requestIdMiddleware.use(request, response, next),
  );
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      forbidNonWhitelisted: true,
      transformOptions: {
        enableImplicitConversion: true,
      },
    }),
  );
  app.useGlobalFilters(new HttpExceptionFilter());
  app.useGlobalInterceptors(new RequestLoggingInterceptor());

  const configService = app.get(ConfigService);
  const storageDir = configService.getOrThrow<string>('STORAGE_DIR');
  const appUrl = configService.getOrThrow<string>('APP_URL');

  for (const mountPath of getMountPaths(appUrl, '/uploads')) {
    app.use(mountPath, serveStatic(resolve(process.cwd(), storageDir)));
  }

  setupSwagger(app, appUrl);

  return app;
}
