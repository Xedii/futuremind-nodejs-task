import type { ConfigService } from '@nestjs/config';
import { access, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { mkdtemp, rm } from 'node:fs/promises';

import { ImageStorageService } from './image-storage.service';

describe('ImageStorageService', () => {
  let rootDir: string;
  let configValues: Record<string, string>;
  let configService: Pick<ConfigService, 'getOrThrow'>;
  let service: ImageStorageService;

  beforeEach(async () => {
    rootDir = await mkdtemp(join(tmpdir(), 'futuremind-storage-service-'));
    configValues = {
      STORAGE_DIR: rootDir,
      APP_URL: 'http://localhost:3000',
    };
    configService = {
      getOrThrow: jest.fn((key: string) => configValues[key]),
    };
    service = new ImageStorageService(configService as ConfigService);
  });

  afterEach(async () => {
    await rm(rootDir, {
      recursive: true,
      force: true,
    });
  });

  it('saves a file and exposes its public URL', async () => {
    const buffer = Buffer.from('stored-image');

    const storageKey = await service.save(buffer, 'webp');

    expect(storageKey).toMatch(/^[0-9a-f-]{36}\.webp$/i);
    await expect(readFile(join(rootDir, storageKey))).resolves.toEqual(buffer);
    expect(service.getPublicUrl(storageKey)).toBe(
      `http://localhost:3000/uploads/${storageKey}`,
    );
  });

  it('preserves subpaths from APP_URL when building public URLs', () => {
    configValues.APP_URL = 'http://localhost:3000/api';

    expect(service.getPublicUrl('image.webp')).toBe(
      'http://localhost:3000/api/uploads/image.webp',
    );
  });

  it('creates the storage directory when ensuring readiness', async () => {
    const nestedStorageRoot = join(rootDir, 'nested-storage');

    configValues.STORAGE_DIR = nestedStorageRoot;

    await service.ensureReady();

    await expect(access(nestedStorageRoot)).resolves.toBeUndefined();
  });

  it('creates the storage directory during module initialization', async () => {
    const nestedStorageRoot = join(rootDir, 'boot-storage');

    configValues.STORAGE_DIR = nestedStorageRoot;

    await service.onModuleInit();

    await expect(access(nestedStorageRoot)).resolves.toBeUndefined();
  });

  it('checks readiness without creating missing directories', async () => {
    const nestedStorageRoot = join(rootDir, 'missing-storage');

    configValues.STORAGE_DIR = nestedStorageRoot;

    await expect(service.checkReady()).rejects.toMatchObject({
      code: 'ENOENT',
    });
  });

  it('ignores missing files during remove', async () => {
    await expect(service.remove('missing.webp')).resolves.toBeUndefined();
  });

  it('moves files to trash, restores them and purges trashed files', async () => {
    const storageKey = await service.save(Buffer.from('image'), 'webp');

    const trashedFile = await service.moveToTrash(storageKey);

    expect(trashedFile).toEqual({
      storageKey,
      trashKey: expect.stringContaining(storageKey),
    });
    await expect(access(join(rootDir, storageKey))).rejects.toMatchObject({
      code: 'ENOENT',
    });
    await expect(
      readFile(join(rootDir, '.trash', trashedFile!.trashKey)),
    ).resolves.toEqual(Buffer.from('image'));

    await service.restoreFromTrash(trashedFile!);
    await expect(readFile(join(rootDir, storageKey))).resolves.toEqual(
      Buffer.from('image'),
    );

    const trashedAgain = await service.moveToTrash(storageKey);

    await service.purgeTrash(trashedAgain!.trashKey);

    await expect(
      access(join(rootDir, '.trash', trashedAgain!.trashKey)),
    ).rejects.toMatchObject({
      code: 'ENOENT',
    });
  });

  it('returns null when moving a missing file to trash', async () => {
    await expect(service.moveToTrash('missing.webp')).resolves.toBeNull();
  });

  it('ignores missing trashed files during purge', async () => {
    await expect(service.purgeTrash('missing.webp')).resolves.toBeUndefined();
  });
});
