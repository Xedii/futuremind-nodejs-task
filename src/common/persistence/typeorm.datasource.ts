import 'dotenv/config';
import 'reflect-metadata';

import { DataSource } from 'typeorm';

import { validateEnv } from '../config/validate-env';
import { buildTypeOrmDataSourceOptions } from './typeorm.config';

const env = validateEnv(process.env);

export default new DataSource(buildTypeOrmDataSourceOptions(env));
