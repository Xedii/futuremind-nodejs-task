import { Injectable, type OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  access,
  constants,
  mkdir,
  rename,
  unlink,
  writeFile,
} from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { randomUUID } from 'node:crypto';

export interface TrashedFileHandle {
  storageKey: string;
  trashKey: string;
}

function hasErrorCode(
  error: unknown,
  code: string,
): error is NodeJS.ErrnoException {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    error.code === code
  );
}

@Injectable()
export class ImageStorageService implements OnModuleInit {
  constructor(private readonly configService: ConfigService) {}

  async onModuleInit(): Promise<void> {
    await this.ensureReady();
  }

  async save(buffer: Buffer, extension: string): Promise<string> {
    await this.ensureReady();

    const storageKey = `${randomUUID()}.${extension}`;

    await writeFile(this.getStoragePath(storageKey), buffer);

    return storageKey;
  }

  async remove(storageKey: string): Promise<void> {
    try {
      await unlink(this.getStoragePath(storageKey));
    } catch (error) {
      if (!hasErrorCode(error, 'ENOENT')) {
        throw error;
      }
    }
  }

  async moveToTrash(storageKey: string): Promise<TrashedFileHandle | null> {
    await this.ensureReady();
    await mkdir(this.getTrashRoot(), {
      recursive: true,
    });

    const trashKey = `${randomUUID()}-${storageKey}`;

    try {
      await rename(
        this.getStoragePath(storageKey),
        this.getTrashPath(trashKey),
      );
    } catch (error) {
      if (hasErrorCode(error, 'ENOENT')) {
        return null;
      }

      throw error;
    }

    return {
      storageKey,
      trashKey,
    };
  }

  async restoreFromTrash(handle: TrashedFileHandle): Promise<void> {
    await this.ensureReady();
    await rename(
      this.getTrashPath(handle.trashKey),
      this.getStoragePath(handle.storageKey),
    );
  }

  async purgeTrash(trashKey: string): Promise<void> {
    try {
      await unlink(this.getTrashPath(trashKey));
    } catch (error) {
      if (!hasErrorCode(error, 'ENOENT')) {
        throw error;
      }
    }
  }

  async ensureReady(): Promise<void> {
    const storageRoot = this.getStorageRoot();

    await mkdir(storageRoot, {
      recursive: true,
    });
    await access(storageRoot, constants.R_OK | constants.W_OK);
  }

  async checkReady(): Promise<void> {
    await access(this.getStorageRoot(), constants.R_OK | constants.W_OK);
  }

  getPublicUrl(storageKey: string): string {
    const appUrl = this.configService.getOrThrow<string>('APP_URL');

    return new URL(
      `uploads/${storageKey}`,
      appUrl.endsWith('/') ? appUrl : `${appUrl}/`,
    ).toString();
  }

  private getStorageRoot(): string {
    return resolve(
      process.cwd(),
      this.configService.getOrThrow<string>('STORAGE_DIR'),
    );
  }

  private getTrashRoot(): string {
    return join(this.getStorageRoot(), '.trash');
  }

  private getStoragePath(storageKey: string): string {
    return join(this.getStorageRoot(), storageKey);
  }

  private getTrashPath(trashKey: string): string {
    return join(this.getTrashRoot(), trashKey);
  }
}
