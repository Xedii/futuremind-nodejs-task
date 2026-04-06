import { TypeOrmModule } from '@nestjs/typeorm';

import { buildTypeOrmDataSourceOptions } from '../src/common/persistence/typeorm.config';
import { ImageEntity } from '../src/images/entities/image.entity';

export function createTypeOrmTestModule() {
  if (process.env.E2E_DATABASE_DRIVER === 'postgres') {
    return TypeOrmModule.forRoot({
      ...buildTypeOrmDataSourceOptions({
        POSTGRES_HOST: process.env.POSTGRES_HOST ?? 'localhost',
        POSTGRES_PORT: Number(process.env.POSTGRES_PORT ?? '5432'),
        POSTGRES_DB: process.env.POSTGRES_DB ?? 'futuremind_images_test',
        POSTGRES_USER: process.env.POSTGRES_USER ?? 'postgres',
        POSTGRES_PASSWORD: process.env.POSTGRES_PASSWORD ?? 'postgres',
      }),
      migrationsRun: true,
      autoLoadEntities: false,
      synchronize: false,
    });
  }

  return TypeOrmModule.forRoot({
    type: 'sqljs',
    autoSave: false,
    autoLoadEntities: false,
    entities: [ImageEntity],
    synchronize: true,
  });
}
