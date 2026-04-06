import type { Repository, SelectQueryBuilder } from 'typeorm';

import type { ImageEntity } from '../entities/image.entity';
import { TypeOrmImageRepository } from './typeorm-image.repository';

type QueryBuilderMock = Pick<
  SelectQueryBuilder<ImageEntity>,
  'orderBy' | 'addOrderBy' | 'skip' | 'take' | 'andWhere' | 'getManyAndCount'
>;

describe('TypeOrmImageRepository', () => {
  function createQueryBuilder(): jest.Mocked<QueryBuilderMock> {
    return {
      orderBy: jest.fn().mockReturnThis(),
      addOrderBy: jest.fn().mockReturnThis(),
      skip: jest.fn().mockReturnThis(),
      take: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      getManyAndCount: jest.fn().mockResolvedValue([[], 0]),
    };
  }

  it('adds a deterministic secondary sort for paginated lists', async () => {
    const queryBuilder = createQueryBuilder();
    const repository = {
      createQueryBuilder: jest.fn().mockReturnValue(queryBuilder),
    } as unknown as Repository<ImageEntity>;
    const service = new TypeOrmImageRepository(repository);

    await service.findMany({
      page: 2,
      limit: 10,
    });

    expect(queryBuilder.orderBy).toHaveBeenCalledWith(
      'image.createdAt',
      'DESC',
    );
    expect(queryBuilder.addOrderBy).toHaveBeenCalledWith('image.id', 'DESC');
    expect(queryBuilder.skip).toHaveBeenCalledWith(10);
    expect(queryBuilder.take).toHaveBeenCalledWith(10);
  });

  it('escapes SQL wildcard characters in title filters', async () => {
    const queryBuilder = createQueryBuilder();
    const repository = {
      createQueryBuilder: jest.fn().mockReturnValue(queryBuilder),
    } as unknown as Repository<ImageEntity>;
    const service = new TypeOrmImageRepository(repository);

    await service.findMany({
      title: '100%_',
      page: 1,
      limit: 20,
    });

    expect(queryBuilder.andWhere).toHaveBeenCalledWith(
      "LOWER(image.title) LIKE LOWER(:title) ESCAPE '\\'",
      {
        title: '%100\\%\\_%',
      },
    );
  });
});
