import { Inject, Injectable, Logger, NotFoundException } from '@nestjs/common';

import type { CreateImageDto } from '../dto/create-image.dto';
import type { ListImagesQueryDto } from '../dto/list-images-query.dto';
import { ImagePresenter } from '../presenters/image.presenter';
import type {
  ImageResponse,
  PaginatedImagesResponse,
} from '../presenters/image.presenter';
import {
  IMAGE_REPOSITORY,
  type ImageRepository,
} from '../repositories/image.repository';
import { ImageProcessingService } from './image-processing.service';
import { ImageStorageService } from './image-storage.service';
import type { TrashedFileHandle } from './image-storage.service';

@Injectable()
export class ImagesService {
  private readonly logger = new Logger(ImagesService.name);

  constructor(
    @Inject(IMAGE_REPOSITORY)
    private readonly imageRepository: ImageRepository,
    private readonly imageProcessingService: ImageProcessingService,
    private readonly imageStorageService: ImageStorageService,
  ) {}

  async create(
    file: Express.Multer.File,
    dto: CreateImageDto,
  ): Promise<ImageResponse> {
    const processedImage = await this.imageProcessingService.process({
      buffer: file.buffer,
      width: dto.width,
      height: dto.height,
    });

    let storageKey: string | null = null;

    try {
      storageKey = await this.imageStorageService.save(
        processedImage.buffer,
        processedImage.extension,
      );

      const image = await this.imageRepository.create({
        title: dto.title,
        storageKey,
        mimeType: processedImage.mimeType,
        width: processedImage.width,
        height: processedImage.height,
      });

      return ImagePresenter.toResponse(
        image,
        this.imageStorageService.getPublicUrl(image.storageKey),
      );
    } catch (error) {
      if (storageKey) {
        await this.safeCleanup(storageKey);
      }

      throw error;
    }
  }

  async findMany(query: ListImagesQueryDto): Promise<PaginatedImagesResponse> {
    const result = await this.imageRepository.findMany({
      page: query.page,
      limit: query.limit,
      ...(query.title ? { title: query.title } : {}),
    });

    return ImagePresenter.toPaginatedResponse(result, (storageKey) =>
      this.imageStorageService.getPublicUrl(storageKey),
    );
  }

  async findById(id: string): Promise<ImageResponse> {
    const image = await this.imageRepository.findById(id);

    if (!image) {
      throw new NotFoundException(`Image "${id}" was not found.`);
    }

    return ImagePresenter.toResponse(
      image,
      this.imageStorageService.getPublicUrl(image.storageKey),
    );
  }

  async deleteById(id: string): Promise<void> {
    const image = await this.imageRepository.findById(id);

    if (!image) {
      throw new NotFoundException(`Image "${id}" was not found.`);
    }

    const trashedFile = await this.imageStorageService.moveToTrash(
      image.storageKey,
    );

    try {
      const wasDeleted = await this.imageRepository.deleteById(id);

      if (!wasDeleted) {
        throw new NotFoundException(`Image "${id}" was not found.`);
      }

      if (trashedFile) {
        await this.safePurgeTrash(trashedFile.trashKey);
      }
    } catch (error) {
      if (trashedFile) {
        await this.safeRestoreFromTrash(trashedFile);
      }

      throw error;
    }
  }

  private async safeCleanup(storageKey: string): Promise<void> {
    try {
      await this.imageStorageService.remove(storageKey);
    } catch (cleanupError) {
      this.logger.error(
        `Failed to clean up stored image "${storageKey}" after persistence error.`,
        cleanupError instanceof Error ? cleanupError.stack : undefined,
      );
    }
  }

  private async safeRestoreFromTrash(
    trashedFile: TrashedFileHandle,
  ): Promise<void> {
    try {
      await this.imageStorageService.restoreFromTrash(trashedFile);
    } catch (restoreError) {
      this.logger.error(
        `Failed to restore image "${trashedFile.storageKey}" from trash after delete rollback.`,
        restoreError instanceof Error ? restoreError.stack : undefined,
      );
    }
  }

  private async safePurgeTrash(trashKey: string): Promise<void> {
    try {
      await this.imageStorageService.purgeTrash(trashKey);
    } catch (purgeError) {
      this.logger.error(
        `Failed to purge trashed image "${trashKey}" after successful delete.`,
        purgeError instanceof Error ? purgeError.stack : undefined,
      );
    }
  }
}
