import { UnprocessableEntityException } from '@nestjs/common';
import sharp from 'sharp';

import { ImageProcessingService } from './image-processing.service';

describe('ImageProcessingService', () => {
  let service: ImageProcessingService;

  beforeEach(() => {
    service = new ImageProcessingService();
  });

  it('processes a valid image into the requested dimensions', async () => {
    const inputBuffer = await sharp({
      create: {
        width: 20,
        height: 10,
        channels: 3,
        background: {
          r: 255,
          g: 0,
          b: 0,
        },
      },
    })
      .png()
      .toBuffer();

    await expect(
      service.process({
        buffer: inputBuffer,
        width: 12,
        height: 12,
      }),
    ).resolves.toMatchObject({
      width: 12,
      height: 12,
      mimeType: 'image/webp',
      extension: 'webp',
    });
  });

  it('rejects files that are not valid images', async () => {
    await expect(
      service.process({
        buffer: Buffer.from('not-an-image'),
        width: 12,
        height: 12,
      }),
    ).rejects.toBeInstanceOf(UnprocessableEntityException);
  });

  it('rejects unsupported image formats', async () => {
    const svgBuffer = Buffer.from(
      '<svg xmlns="http://www.w3.org/2000/svg" width="12" height="12"></svg>',
    );

    await expect(
      service.process({
        buffer: svgBuffer,
        width: 12,
        height: 12,
      }),
    ).rejects.toMatchObject({
      message: 'Uploaded image format is not supported.',
    });
  });

  it('rejects animated images', async () => {
    const firstFrame = await sharp({
      create: {
        width: 1,
        height: 1,
        channels: 3,
        background: {
          r: 255,
          g: 0,
          b: 0,
        },
      },
    })
      .png()
      .toBuffer();

    const secondFrame = await sharp({
      create: {
        width: 1,
        height: 1,
        channels: 3,
        background: {
          r: 0,
          g: 255,
          b: 0,
        },
      },
    })
      .png()
      .toBuffer();

    const animatedGif = await sharp([firstFrame, secondFrame], {
      join: {
        animated: true,
      },
    })
      .gif()
      .toBuffer();

    await expect(
      service.process({
        buffer: animatedGif,
        width: 12,
        height: 12,
      }),
    ).rejects.toMatchObject({
      message: 'Animated or multi-page images are not supported.',
    });
  });

  it('rejects images that exceed the safe pixel limit', async () => {
    const oversizedImage = await sharp({
      create: {
        width: 8000,
        height: 6000,
        channels: 3,
        background: {
          r: 255,
          g: 255,
          b: 255,
        },
      },
    })
      .png()
      .toBuffer();

    await expect(
      service.process({
        buffer: oversizedImage,
        width: 12,
        height: 12,
      }),
    ).rejects.toMatchObject({
      message: 'Uploaded image is too large to process safely.',
    });
  });
});
