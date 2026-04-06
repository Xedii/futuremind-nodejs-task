import type { ImageEntity } from '../entities/image.entity';

export const IMAGE_REPOSITORY = Symbol('IMAGE_REPOSITORY');

export interface CreateImageRecord {
  title: string;
  storageKey: string;
  mimeType: string;
  width: number;
  height: number;
}

export interface FindImagesParams {
  title?: string;
  page: number;
  limit: number;
}

export interface FindImagesResult {
  items: ImageEntity[];
  total: number;
  page: number;
  limit: number;
}

export interface ImageRepository {
  create(data: CreateImageRecord): Promise<ImageEntity>;
  findMany(params: FindImagesParams): Promise<FindImagesResult>;
  findById(id: string): Promise<ImageEntity | null>;
  deleteById(id: string): Promise<boolean>;
}
