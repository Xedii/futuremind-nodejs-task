import { Injectable, UnprocessableEntityException } from '@nestjs/common';
import sharp from 'sharp';

export interface ProcessImageInput {
  buffer: Buffer;
  width: number;
  height: number;
}

export interface ProcessImageResult {
  buffer: Buffer;
  width: number;
  height: number;
  mimeType: string;
  extension: string;
}

const SUPPORTED_INPUT_FORMATS = new Set([
  'jpeg',
  'png',
  'webp',
  'gif',
  'bmp',
  'tiff',
  'heif',
]);

const MAX_INPUT_PIXELS = 40_000_000;
const PIXEL_LIMIT_ERROR_FRAGMENT = 'pixel limit';

@Injectable()
export class ImageProcessingService {
  async process(input: ProcessImageInput): Promise<ProcessImageResult> {
    const metadata = await this.readMetadata(input.buffer);

    if (!metadata.format || !SUPPORTED_INPUT_FORMATS.has(metadata.format)) {
      throw new UnprocessableEntityException(
        'Uploaded image format is not supported.',
      );
    }

    if ((metadata.pages ?? 1) > 1) {
      throw new UnprocessableEntityException(
        'Animated or multi-page images are not supported.',
      );
    }

    const result = await this.processSingleFrameImage(input);

    return {
      buffer: result.data,
      width: result.info.width ?? input.width,
      height: result.info.height ?? input.height,
      mimeType: 'image/webp',
      extension: 'webp',
    };
  }

  private async readMetadata(buffer: Buffer): Promise<sharp.Metadata> {
    try {
      return await sharp(buffer, {
        failOn: 'error',
        limitInputPixels: MAX_INPUT_PIXELS,
        animated: true,
      }).metadata();
    } catch (error) {
      this.rethrowImageValidationError(error);
    }
  }

  private async processSingleFrameImage(
    input: ProcessImageInput,
  ): Promise<{ data: Buffer; info: sharp.OutputInfo }> {
    try {
      return await sharp(input.buffer, {
        failOn: 'error',
        limitInputPixels: MAX_INPUT_PIXELS,
        animated: false,
      })
        .rotate()
        .resize({
          width: input.width,
          height: input.height,
          fit: 'cover',
        })
        .webp({
          quality: 82,
          effort: 4,
        })
        .toBuffer({
          resolveWithObject: true,
        });
    } catch (error) {
      this.rethrowImageValidationError(error);
    }
  }

  private rethrowImageValidationError(error: unknown): never {
    if (
      error instanceof Error &&
      error.message.toLowerCase().includes(PIXEL_LIMIT_ERROR_FRAGMENT)
    ) {
      throw new UnprocessableEntityException(
        'Uploaded image is too large to process safely.',
      );
    }

    throw new UnprocessableEntityException(
      'Uploaded file is not a valid image.',
    );
  }
}
