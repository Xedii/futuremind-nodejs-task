import { INestApplication, Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { mkdir, mkdtemp, readdir, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import sharp from 'sharp';
import request from 'supertest';
import { DataSource } from 'typeorm';

import { configureApp } from '../src/app.setup';
import { HealthModule } from '../src/health/health.module';
import { ImageEntity } from '../src/images/entities/image.entity';
import { ImagesModule } from '../src/images/images.module';
import { createTypeOrmTestModule } from './create-typeorm-test-module';

interface TestAppContext {
  app: INestApplication;
  dataSource: DataSource;
  storageDir: string;
}

async function bootstrapTestApp(
  appUrl = 'http://localhost:3000',
): Promise<TestAppContext> {
  const storageDir = await mkdtemp(join(tmpdir(), 'futuremind-nodejs-task-'));

  @Module({
    imports: [
      ConfigModule.forRoot({
        isGlobal: true,
        ignoreEnvFile: true,
        load: [
          () => ({
            NODE_ENV: 'test',
            PORT: 3000,
            APP_URL: appUrl,
            POSTGRES_HOST: 'unused',
            POSTGRES_PORT: 5432,
            POSTGRES_DB: 'unused',
            POSTGRES_USER: 'unused',
            POSTGRES_PASSWORD: 'unused',
            STORAGE_DIR: storageDir,
            UPLOAD_MAX_FILE_SIZE_BYTES: 10 * 1024 * 1024,
          }),
        ],
      }),
      createTypeOrmTestModule(),
      HealthModule,
      ImagesModule,
    ],
  })
  class TestAppModule {}

  const moduleRef = await Test.createTestingModule({
    imports: [TestAppModule],
  }).compile();

  const app = configureApp(moduleRef.createNestApplication());
  await app.init();

  return {
    app,
    dataSource: app.get(DataSource),
    storageDir,
  };
}

async function destroyTestApp(context?: TestAppContext): Promise<void> {
  if (!context) {
    return;
  }

  await context.app.close();
  await rm(context.storageDir, {
    recursive: true,
    force: true,
  });
}

describe('Images API (e2e)', () => {
  let context: TestAppContext;

  function api(targetApp = context.app) {
    return request(targetApp.getHttpServer());
  }

  async function createPngBuffer(
    color: { r: number; g: number; b: number },
    dimensions: { width: number; height: number } = { width: 20, height: 10 },
  ): Promise<Buffer> {
    return sharp({
      create: {
        width: dimensions.width,
        height: dimensions.height,
        channels: 3,
        background: color,
      },
    })
      .png()
      .toBuffer();
  }

  beforeAll(async () => {
    context = await bootstrapTestApp();
  });

  afterEach(async () => {
    await context.dataSource.getRepository(ImageEntity).clear();
    await rm(context.storageDir, {
      recursive: true,
      force: true,
    });
    await mkdir(context.storageDir, {
      recursive: true,
    });
  });

  afterAll(async () => {
    await destroyTestApp(context);
  });

  it('uploads, stores and lists an image end-to-end', async () => {
    const imageBuffer = await createPngBuffer({
      r: 14,
      g: 132,
      b: 201,
    });

    const uploadResponse = await api()
      .post('/images')
      .field('title', 'Homepage hero banner')
      .field('width', '120')
      .field('height', '80')
      .attach('file', imageBuffer, {
        filename: 'banner.png',
        contentType: 'image/png',
      })
      .expect(201);

    expect(uploadResponse.headers['x-request-id']).toBeTruthy();
    expect(uploadResponse.body).toMatchObject({
      id: expect.any(String),
      title: 'Homepage hero banner',
      width: 120,
      height: 80,
      url: expect.stringMatching(
        /^http:\/\/localhost:3000\/uploads\/.+\.webp$/,
      ),
    });

    const storedFiles = await readdir(context.storageDir);
    expect(storedFiles).toHaveLength(1);
    expect(storedFiles[0]).toMatch(/\.webp$/);

    const storedFileBuffer = await readFile(
      join(context.storageDir, storedFiles[0]!),
    );
    const storedMetadata = await sharp(storedFileBuffer).metadata();
    expect(storedMetadata.format).toBe('webp');
    expect(storedMetadata.width).toBe(120);
    expect(storedMetadata.height).toBe(80);

    const listResponse = await api()
      .get('/images')
      .query({
        title: 'hero',
        page: 1,
        limit: 10,
      })
      .expect(200);

    expect(listResponse.body).toEqual({
      data: [uploadResponse.body],
      meta: {
        page: 1,
        limit: 10,
        total: 1,
        totalPages: 1,
      },
    });

    await api()
      .get(`/images/${uploadResponse.body.id}`)
      .expect(200, uploadResponse.body);
  });

  it('rejects invalid binary payloads even if multipart field names are correct', async () => {
    const response = await api()
      .post('/images')
      .field('title', 'Invalid image payload')
      .field('width', '120')
      .field('height', '80')
      .attach('file', Buffer.from('not-an-image'), {
        filename: 'payload.png',
        contentType: 'image/png',
      })
      .expect(422);

    expect(response.body).toMatchObject({
      statusCode: 422,
      code: 'VALIDATION_ERROR',
      message: 'Uploaded file is not a valid image.',
    });
    expect(response.headers['x-request-id']).toBeTruthy();
  });

  it('rejects requests without a file part', async () => {
    const response = await api()
      .post('/images')
      .field('title', 'Missing file')
      .field('width', '120')
      .field('height', '80')
      .expect(422);

    expect(response.body).toMatchObject({
      statusCode: 422,
      code: 'VALIDATION_ERROR',
      message: 'File is required',
    });
  });

  it('returns specific validation messages for invalid form fields', async () => {
    const imageBuffer = await createPngBuffer({
      r: 14,
      g: 132,
      b: 201,
    });

    const response = await api()
      .post('/images')
      .field('title', '   ')
      .field('width', '120')
      .field('height', '80')
      .attach('file', imageBuffer, {
        filename: 'banner.png',
        contentType: 'image/png',
      })
      .expect(400);

    expect(response.body).toMatchObject({
      statusCode: 400,
      code: 'VALIDATION_ERROR',
      message: 'title must be longer than or equal to 1 characters',
      details: ['title must be longer than or equal to 1 characters'],
    });
    expect(response.headers['x-request-id']).toBeTruthy();
  });

  it('rejects files that exceed the configured upload size limit', async () => {
    const oversizedPayload = Buffer.alloc(10 * 1024 * 1024 + 1, 1);

    const response = await api()
      .post('/images')
      .field('title', 'Too large')
      .field('width', '120')
      .field('height', '80')
      .attach('file', oversizedPayload, {
        filename: 'too-large.png',
        contentType: 'image/png',
      })
      .expect(413);

    expect(response.body).toMatchObject({
      statusCode: 413,
      code: 'PAYLOAD_TOO_LARGE',
      message: 'Uploaded file exceeds the configured size limit.',
    });
    expect(response.headers['x-request-id']).toBeTruthy();
  });

  it('rejects animated images', async () => {
    const firstFrame = await createPngBuffer(
      { r: 255, g: 0, b: 0 },
      { width: 1, height: 1 },
    );
    const secondFrame = await createPngBuffer(
      { r: 0, g: 255, b: 0 },
      { width: 1, height: 1 },
    );
    const animatedGif = await sharp([firstFrame, secondFrame], {
      join: {
        animated: true,
      },
    })
      .gif()
      .toBuffer();

    const response = await api()
      .post('/images')
      .field('title', 'Animated image')
      .field('width', '120')
      .field('height', '80')
      .attach('file', animatedGif, {
        filename: 'animated.gif',
        contentType: 'image/gif',
      })
      .expect(422);

    expect(response.body).toMatchObject({
      statusCode: 422,
      code: 'VALIDATION_ERROR',
      message: 'Animated or multi-page images are not supported.',
    });
  });

  it('deletes an uploaded image and removes the stored file', async () => {
    const imageBuffer = await createPngBuffer(
      {
        r: 255,
        g: 180,
        b: 50,
      },
      {
        width: 12,
        height: 12,
      },
    );

    const uploadResponse = await api()
      .post('/images')
      .field('title', 'Image to delete')
      .field('width', '64')
      .field('height', '64')
      .attach('file', imageBuffer, {
        filename: 'to-delete.png',
        contentType: 'image/png',
      })
      .expect(201);

    const uploadedFilename = new URL(uploadResponse.body.url).pathname
      .split('/')
      .pop();

    expect(uploadedFilename).toBeTruthy();
    expect(await readdir(context.storageDir)).toContain(uploadedFilename);

    await api().delete(`/images/${uploadResponse.body.id}`).expect(204);

    expect(await readdir(context.storageDir)).not.toContain(uploadedFilename);

    await api().get(`/images/${uploadResponse.body.id}`).expect(404);
  });

  it('serves uploaded files from the returned URL when APP_URL contains a subpath', async () => {
    const subpathContext = await bootstrapTestApp('http://localhost:3000/api');

    try {
      const imageBuffer = await createPngBuffer({
        r: 25,
        g: 90,
        b: 180,
      });

      const uploadResponse = await api(subpathContext.app)
        .post('/images')
        .field('title', 'Subpath upload')
        .field('width', '120')
        .field('height', '80')
        .attach('file', imageBuffer, {
          filename: 'subpath.png',
          contentType: 'image/png',
        })
        .expect(201);

      expect(uploadResponse.body.url).toMatch(
        /^http:\/\/localhost:3000\/api\/uploads\/.+\.webp$/,
      );

      await api(subpathContext.app)
        .get(new URL(uploadResponse.body.url).pathname)
        .expect(200);
    } finally {
      await destroyTestApp(subpathContext);
    }
  });

  it('treats % and _ in title filters as literal characters', async () => {
    const literalMatchBuffer = await createPngBuffer({
      r: 200,
      g: 50,
      b: 50,
    });
    const otherBuffer = await createPngBuffer({
      r: 50,
      g: 200,
      b: 50,
    });

    await api()
      .post('/images')
      .field('title', '100%_coverage')
      .field('width', '40')
      .field('height', '40')
      .attach('file', literalMatchBuffer, {
        filename: 'literal.png',
        contentType: 'image/png',
      })
      .expect(201);

    await api()
      .post('/images')
      .field('title', '100xcoverage')
      .field('width', '40')
      .field('height', '40')
      .attach('file', otherBuffer, {
        filename: 'other.png',
        contentType: 'image/png',
      })
      .expect(201);

    const response = await api()
      .get('/images')
      .query({
        title: '%_',
      })
      .expect(200);

    expect(response.body.data).toHaveLength(1);
    expect(response.body.data[0]).toMatchObject({
      title: '100%_coverage',
    });
  });

  it('returns a normalized error for invalid UUIDs', async () => {
    const response = await api().get('/images/not-a-uuid').expect(400);

    expect(response.body).toMatchObject({
      statusCode: 400,
      code: 'BAD_REQUEST',
      message: 'Validation failed (uuid is expected)',
    });
  });

  it('returns not found for valid but unknown image ids', async () => {
    const response = await api()
      .delete('/images/5f8a6e83-7ebf-4e08-9dcc-b0d4bb5c3241')
      .expect(404);

    expect(response.body).toMatchObject({
      statusCode: 404,
      code: 'NOT_FOUND',
      message: 'Image "5f8a6e83-7ebf-4e08-9dcc-b0d4bb5c3241" was not found.',
    });
  });

  it('exposes liveness and readiness endpoints', async () => {
    await api().get('/health/live').expect(200, {
      status: 'ok',
    });

    await api()
      .get('/health/ready')
      .expect(200, {
        status: 'ok',
        checks: {
          database: 'up',
          storage: 'up',
        },
      });

    await api()
      .get('/health')
      .expect(200, {
        status: 'ok',
        checks: {
          database: 'up',
          storage: 'up',
        },
      });
  });

  it('returns service unavailable when readiness dependencies fail', async () => {
    const databaseQuerySpy = jest
      .spyOn(context.dataSource, 'query')
      .mockRejectedValueOnce(new Error('database down'));

    const response = await api().get('/health/ready').expect(503);

    expect(response.body).toMatchObject({
      statusCode: 503,
      code: 'SERVICE_UNAVAILABLE',
      message: 'Application dependencies are not ready.',
    });

    databaseQuerySpy.mockRestore();
  });
});
