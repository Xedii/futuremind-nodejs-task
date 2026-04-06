import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import type { Repository } from 'typeorm';

import { ImageEntity } from '../entities/image.entity';
import type {
  CreateImageRecord,
  FindImagesParams,
  FindImagesResult,
  ImageRepository,
} from './image.repository';

function escapeLikePattern(value: string): string {
  return value
    .replaceAll('\\', '\\\\')
    .replaceAll('%', '\\%')
    .replaceAll('_', '\\_');
}

@Injectable()
export class TypeOrmImageRepository implements ImageRepository {
  constructor(
    @InjectRepository(ImageEntity)
    private readonly repository: Repository<ImageEntity>,
  ) {}

  async create(data: CreateImageRecord): Promise<ImageEntity> {
    const image = this.repository.create(data);
    return this.repository.save(image);
  }

  async findMany(params: FindImagesParams): Promise<FindImagesResult> {
    const queryBuilder = this.repository
      .createQueryBuilder('image')
      .orderBy('image.createdAt', 'DESC')
      .addOrderBy('image.id', 'DESC')
      .skip((params.page - 1) * params.limit)
      .take(params.limit);

    if (params.title) {
      queryBuilder.andWhere(
        "LOWER(image.title) LIKE LOWER(:title) ESCAPE '\\'",
        {
          title: `%${escapeLikePattern(params.title)}%`,
        },
      );
    }

    const [items, total] = await queryBuilder.getManyAndCount();

    return {
      items,
      total,
      page: params.page,
      limit: params.limit,
    };
  }

  findById(id: string): Promise<ImageEntity | null> {
    return this.repository.findOne({
      where: { id },
    });
  }

  async deleteById(id: string): Promise<boolean> {
    const result = await this.repository.delete({
      id,
    });

    return (result.affected ?? 0) > 0;
  }
}
