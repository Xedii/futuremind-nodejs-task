import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { MulterModule } from '@nestjs/platform-express';
import { memoryStorage } from 'multer';

import { ImageEntity } from './entities/image.entity';
import { ImagesController } from './images.controller';
import { IMAGE_REPOSITORY } from './repositories/image.repository';
import { TypeOrmImageRepository } from './repositories/typeorm-image.repository';
import { ImageProcessingService } from './services/image-processing.service';
import { ImagesService } from './services/images.service';
import { ImageStorageService } from './services/image-storage.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([ImageEntity]),
    MulterModule.registerAsync({
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => ({
        storage: memoryStorage(),
        limits: {
          fileSize: configService.getOrThrow<number>(
            'UPLOAD_MAX_FILE_SIZE_BYTES',
          ),
        },
      }),
    }),
  ],
  controllers: [ImagesController],
  providers: [
    ImagesService,
    ImageProcessingService,
    ImageStorageService,
    TypeOrmImageRepository,
    {
      provide: IMAGE_REPOSITORY,
      useExisting: TypeOrmImageRepository,
    },
  ],
  exports: [ImageStorageService],
})
export class ImagesModule {}
