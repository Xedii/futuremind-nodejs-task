import type { ConfigService } from '@nestjs/config';
import type { TypeOrmModuleOptions } from '@nestjs/typeorm';
import type { DataSourceOptions } from 'typeorm';

import type { EnvironmentVariables } from '../config/environment-variables';
import { ImageEntity } from '../../images/entities/image.entity';
import { persistenceMigrations } from './typeorm.migrations';

type PersistenceEnv = Pick<
  EnvironmentVariables,
  | 'POSTGRES_HOST'
  | 'POSTGRES_PORT'
  | 'POSTGRES_USER'
  | 'POSTGRES_PASSWORD'
  | 'POSTGRES_DB'
>;

export function buildTypeOrmDataSourceOptions(
  env: PersistenceEnv,
): DataSourceOptions {
  return {
    type: 'postgres',
    host: env.POSTGRES_HOST,
    port: env.POSTGRES_PORT,
    username: env.POSTGRES_USER,
    password: env.POSTGRES_PASSWORD,
    database: env.POSTGRES_DB,
    uuidExtension: 'pgcrypto',
    entities: [ImageEntity],
    migrations: persistenceMigrations,
    migrationsTableName: 'typeorm_migrations',
  };
}

export function buildTypeOrmOptions(
  configService: ConfigService,
): TypeOrmModuleOptions {
  return {
    ...buildTypeOrmDataSourceOptions({
      POSTGRES_HOST: configService.getOrThrow<string>('POSTGRES_HOST'),
      POSTGRES_PORT: configService.getOrThrow<number>('POSTGRES_PORT'),
      POSTGRES_USER: configService.getOrThrow<string>('POSTGRES_USER'),
      POSTGRES_PASSWORD: configService.getOrThrow<string>('POSTGRES_PASSWORD'),
      POSTGRES_DB: configService.getOrThrow<string>('POSTGRES_DB'),
    }),
    autoLoadEntities: false,
    synchronize: false,
  };
}
