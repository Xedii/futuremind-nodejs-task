import type { ImageEntity } from '../entities/image.entity';
import type { FindImagesResult } from '../repositories/image.repository';

export interface ImageResponse {
  id: string;
  url: string;
  title: string;
  width: number;
  height: number;
}

export interface PaginatedImagesResponse {
  data: ImageResponse[];
  meta: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

export class ImagePresenter {
  static toResponse(image: ImageEntity, url: string): ImageResponse {
    return {
      id: image.id,
      url,
      title: image.title,
      width: image.width,
      height: image.height,
    };
  }

  static toPaginatedResponse(
    result: FindImagesResult,
    urlResolver: (storageKey: string) => string,
  ): PaginatedImagesResponse {
    return {
      data: result.items.map((image) =>
        this.toResponse(image, urlResolver(image.storageKey)),
      ),
      meta: {
        page: result.page,
        limit: result.limit,
        total: result.total,
        totalPages: Math.ceil(result.total / result.limit) || 1,
      },
    };
  }
}
