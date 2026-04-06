import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import type { INestApplication } from '@nestjs/common';

function getNormalizedAppBasePath(appUrl?: string): string | null {
  if (!appUrl) {
    return null;
  }

  const basePath = new URL(appUrl).pathname.replace(/^\/+|\/+$/g, '');

  return basePath.length > 0 ? basePath : null;
}

function getSwaggerMountPaths(appUrl?: string): string[] {
  const basePath = getNormalizedAppBasePath(appUrl);

  return Array.from(
    new Set(['docs', ...(basePath ? [`${basePath}/docs`] : [])]),
  );
}

export function setupSwagger(app: INestApplication, appUrl?: string): void {
  const documentBuilder = new DocumentBuilder()
    .setTitle('Future Mind NodeJS Task')
    .setDescription('REST API for uploading, processing and listing images.')
    .setVersion('1.0.0');

  if (appUrl) {
    documentBuilder.addServer(appUrl);
  }

  const config = documentBuilder.build();

  const document = SwaggerModule.createDocument(app, config);

  for (const mountPath of getSwaggerMountPaths(appUrl)) {
    SwaggerModule.setup(mountPath, app, document);
  }
}
