import type { QueryRunner, Table } from 'typeorm';
import type { TableIndex } from 'typeorm';

import { CreateImagesTable1712345678901 } from './1712345678901-create-images-table';

describe('CreateImagesTable1712345678901', () => {
  it('creates the UUID extension, stores UUID generation in the schema and keeps only the deterministic list index', async () => {
    const queryRunner = {
      query: jest.fn(),
      createTable: jest.fn(),
      createIndices: jest.fn(),
    } as unknown as QueryRunner;
    const migration = new CreateImagesTable1712345678901();

    await migration.up(queryRunner);

    expect(queryRunner.query).toHaveBeenCalledWith(
      'CREATE EXTENSION IF NOT EXISTS "pgcrypto"',
    );

    const table = (queryRunner.createTable as jest.Mock).mock.calls[0]?.[0] as
      | Table
      | undefined;
    const idColumn = table?.columns.find((column) => column.name === 'id');

    expect(idColumn?.default).toBe('gen_random_uuid()');

    const indices = (queryRunner.createIndices as jest.Mock).mock
      .calls[0]?.[1] as TableIndex[] | undefined;

    expect(indices).toHaveLength(1);
    expect(indices?.[0]?.name).toBe('IDX_images_created_at');
  });
});
