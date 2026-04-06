import { Logger, NotFoundException } from '@nestjs/common';

import type { ImageEntity } from '../entities/image.entity';
import { ImageEntity as ImageEntityClass } from '../entities/image.entity';
import type {
  FindImagesResult,
  ImageRepository,
} from '../repositories/image.repository';
import type { ImageProcessingService } from './image-processing.service';
import { ImagesService } from './images.service';
import type { ImageStorageService } from './image-storage.service';

describe('ImagesService', () => {
  let service: ImagesService;

  const imageRepository: jest.Mocked<ImageRepository> = {
    create: jest.fn(),
    findMany: jest.fn(),
    findById: jest.fn(),
    deleteById: jest.fn(),
  };

  const imageProcessingService: jest.Mocked<
    Pick<ImageProcessingService, 'process'>
  > = {
    process: jest.fn(),
  };

  const imageStorageService: jest.Mocked<
    Pick<
      ImageStorageService,
      | 'save'
      | 'remove'
      | 'moveToTrash'
      | 'restoreFromTrash'
      | 'purgeTrash'
      | 'getPublicUrl'
    >
  > = {
    save: jest.fn(),
    remove: jest.fn(),
    moveToTrash: jest.fn(),
    restoreFromTrash: jest.fn(),
    purgeTrash: jest.fn(),
    getPublicUrl: jest.fn(),
  };

  beforeEach(() => {
    jest.clearAllMocks();

    service = new ImagesService(
      imageRepository,
      imageProcessingService as unknown as ImageProcessingService,
      imageStorageService as unknown as ImageStorageService,
    );
  });

  it('creates an image after processing and saving the file', async () => {
    const file = {
      buffer: Buffer.from('test-file'),
    } as Express.Multer.File;

    const dto = {
      title: 'Homepage hero banner',
      width: 1200,
      height: 800,
    };

    const persistedImage: ImageEntity = Object.assign(new ImageEntityClass(), {
      id: 'image-id',
      title: dto.title,
      storageKey: 'stored-file.webp',
      mimeType: 'image/webp',
      width: 1200,
      height: 800,
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    imageProcessingService.process.mockResolvedValue({
      buffer: Buffer.from('optimized-file'),
      width: 1200,
      height: 800,
      mimeType: 'image/webp',
      extension: 'webp',
    });
    imageStorageService.save.mockResolvedValue('stored-file.webp');
    imageRepository.create.mockResolvedValue(persistedImage);
    imageStorageService.getPublicUrl.mockReturnValue(
      'http://localhost:3000/uploads/stored-file.webp',
    );

    await expect(service.create(file, dto)).resolves.toEqual({
      id: 'image-id',
      url: 'http://localhost:3000/uploads/stored-file.webp',
      title: 'Homepage hero banner',
      width: 1200,
      height: 800,
    });

    expect(imageRepository.create).toHaveBeenCalledWith({
      title: dto.title,
      storageKey: 'stored-file.webp',
      mimeType: 'image/webp',
      width: 1200,
      height: 800,
    });
    expect(imageStorageService.remove).not.toHaveBeenCalled();
  });

  it('returns paginated image list', async () => {
    const repositoryResult: FindImagesResult = {
      items: [
        Object.assign(new ImageEntityClass(), {
          id: 'image-id',
          title: 'Homepage hero banner',
          storageKey: 'stored-file.webp',
          mimeType: 'image/webp',
          width: 1200,
          height: 800,
          createdAt: new Date(),
          updatedAt: new Date(),
        }),
      ],
      total: 1,
      page: 1,
      limit: 20,
    };

    imageRepository.findMany.mockResolvedValue(repositoryResult);
    imageStorageService.getPublicUrl.mockReturnValue(
      'http://localhost:3000/uploads/stored-file.webp',
    );

    await expect(
      service.findMany({
        title: 'hero',
        page: 1,
        limit: 20,
      }),
    ).resolves.toEqual({
      data: [
        {
          id: 'image-id',
          url: 'http://localhost:3000/uploads/stored-file.webp',
          title: 'Homepage hero banner',
          width: 1200,
          height: 800,
        },
      ],
      meta: {
        page: 1,
        limit: 20,
        total: 1,
        totalPages: 1,
      },
    });
  });

  it('forwards list requests without the optional title filter', async () => {
    imageRepository.findMany.mockResolvedValue({
      items: [],
      total: 0,
      page: 2,
      limit: 5,
    });

    await service.findMany({
      page: 2,
      limit: 5,
    });

    expect(imageRepository.findMany).toHaveBeenCalledWith({
      page: 2,
      limit: 5,
    });
  });

  it('throws when image does not exist', async () => {
    imageRepository.findById.mockResolvedValue(null);

    await expect(service.findById('missing-image')).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it('removes an already stored file when database persistence fails', async () => {
    const file = {
      buffer: Buffer.from('test-file'),
    } as Express.Multer.File;

    const dto = {
      title: 'Homepage hero banner',
      width: 1200,
      height: 800,
    };

    const persistenceError = new Error('database write failed');

    imageProcessingService.process.mockResolvedValue({
      buffer: Buffer.from('optimized-file'),
      width: 1200,
      height: 800,
      mimeType: 'image/webp',
      extension: 'webp',
    });
    imageStorageService.save.mockResolvedValue('stored-file.webp');
    imageRepository.create.mockRejectedValue(persistenceError);

    await expect(service.create(file, dto)).rejects.toThrow(persistenceError);
    expect(imageStorageService.remove).toHaveBeenCalledWith('stored-file.webp');
  });

  it('logs cleanup failures but rethrows the original persistence error', async () => {
    const loggerSpy = jest
      .spyOn(Logger.prototype, 'error')
      .mockImplementation(() => undefined);
    const file = {
      buffer: Buffer.from('test-file'),
    } as Express.Multer.File;
    const dto = {
      title: 'Homepage hero banner',
      width: 1200,
      height: 800,
    };
    const persistenceError = new Error('database write failed');

    imageProcessingService.process.mockResolvedValue({
      buffer: Buffer.from('optimized-file'),
      width: 1200,
      height: 800,
      mimeType: 'image/webp',
      extension: 'webp',
    });
    imageStorageService.save.mockResolvedValue('stored-file.webp');
    imageRepository.create.mockRejectedValue(persistenceError);
    imageStorageService.remove.mockRejectedValue(new Error('cleanup failed'));

    await expect(service.create(file, dto)).rejects.toThrow(persistenceError);
    expect(loggerSpy).toHaveBeenCalledWith(
      'Failed to clean up stored image "stored-file.webp" after persistence error.',
      expect.any(String),
    );

    loggerSpy.mockRestore();
  });

  it('deletes an image and purges the trashed file on success', async () => {
    const image: ImageEntity = Object.assign(new ImageEntityClass(), {
      id: 'image-id',
      title: 'Homepage hero banner',
      storageKey: 'stored-file.webp',
      mimeType: 'image/webp',
      width: 1200,
      height: 800,
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    imageRepository.findById.mockResolvedValue(image);
    imageStorageService.moveToTrash.mockResolvedValue({
      storageKey: 'stored-file.webp',
      trashKey: 'trash-file.webp',
    });
    imageRepository.deleteById.mockResolvedValue(true);

    await expect(service.deleteById('image-id')).resolves.toBeUndefined();
    expect(imageRepository.deleteById).toHaveBeenCalledWith('image-id');
    expect(imageStorageService.moveToTrash).toHaveBeenCalledWith(
      'stored-file.webp',
    );
    expect(imageStorageService.purgeTrash).toHaveBeenCalledWith(
      'trash-file.webp',
    );
    expect(imageStorageService.restoreFromTrash).not.toHaveBeenCalled();
  });

  it('continues successful deletes even when trash purge fails', async () => {
    const loggerSpy = jest
      .spyOn(Logger.prototype, 'error')
      .mockImplementation(() => undefined);
    const image: ImageEntity = Object.assign(new ImageEntityClass(), {
      id: 'image-id',
      title: 'Homepage hero banner',
      storageKey: 'stored-file.webp',
      mimeType: 'image/webp',
      width: 1200,
      height: 800,
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    imageRepository.findById.mockResolvedValue(image);
    imageStorageService.moveToTrash.mockResolvedValue({
      storageKey: 'stored-file.webp',
      trashKey: 'trash-file.webp',
    });
    imageRepository.deleteById.mockResolvedValue(true);
    imageStorageService.purgeTrash.mockRejectedValue(new Error('purge failed'));

    await expect(service.deleteById('image-id')).resolves.toBeUndefined();
    expect(loggerSpy).toHaveBeenCalledWith(
      'Failed to purge trashed image "trash-file.webp" after successful delete.',
      expect.any(String),
    );

    loggerSpy.mockRestore();
  });

  it('restores the stored file from trash when repository delete fails', async () => {
    const image: ImageEntity = Object.assign(new ImageEntityClass(), {
      id: 'image-id',
      title: 'Homepage hero banner',
      storageKey: 'stored-file.webp',
      mimeType: 'image/webp',
      width: 1200,
      height: 800,
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    const deleteError = new Error('database delete failed');

    imageRepository.findById.mockResolvedValue(image);
    imageStorageService.moveToTrash.mockResolvedValue({
      storageKey: 'stored-file.webp',
      trashKey: 'trash-file.webp',
    });
    imageRepository.deleteById.mockRejectedValue(deleteError);

    await expect(service.deleteById('image-id')).rejects.toThrow(deleteError);
    expect(imageStorageService.restoreFromTrash).toHaveBeenCalledWith({
      storageKey: 'stored-file.webp',
      trashKey: 'trash-file.webp',
    });
    expect(imageStorageService.purgeTrash).not.toHaveBeenCalled();
  });

  it('restores from trash when delete returns false after staging the file', async () => {
    const image: ImageEntity = Object.assign(new ImageEntityClass(), {
      id: 'image-id',
      title: 'Homepage hero banner',
      storageKey: 'stored-file.webp',
      mimeType: 'image/webp',
      width: 1200,
      height: 800,
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    imageRepository.findById.mockResolvedValue(image);
    imageStorageService.moveToTrash.mockResolvedValue({
      storageKey: 'stored-file.webp',
      trashKey: 'trash-file.webp',
    });
    imageRepository.deleteById.mockResolvedValue(false);

    await expect(service.deleteById('image-id')).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(imageStorageService.restoreFromTrash).toHaveBeenCalledWith({
      storageKey: 'stored-file.webp',
      trashKey: 'trash-file.webp',
    });
  });

  it('logs restore failures but rethrows the original delete error', async () => {
    const loggerSpy = jest
      .spyOn(Logger.prototype, 'error')
      .mockImplementation(() => undefined);
    const image: ImageEntity = Object.assign(new ImageEntityClass(), {
      id: 'image-id',
      title: 'Homepage hero banner',
      storageKey: 'stored-file.webp',
      mimeType: 'image/webp',
      width: 1200,
      height: 800,
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    const deleteError = new Error('database delete failed');

    imageRepository.findById.mockResolvedValue(image);
    imageStorageService.moveToTrash.mockResolvedValue({
      storageKey: 'stored-file.webp',
      trashKey: 'trash-file.webp',
    });
    imageRepository.deleteById.mockRejectedValue(deleteError);
    imageStorageService.restoreFromTrash.mockRejectedValue(
      new Error('restore failed'),
    );

    await expect(service.deleteById('image-id')).rejects.toThrow(deleteError);
    expect(loggerSpy).toHaveBeenCalledWith(
      'Failed to restore image "stored-file.webp" from trash after delete rollback.',
      expect.any(String),
    );

    loggerSpy.mockRestore();
  });
});
