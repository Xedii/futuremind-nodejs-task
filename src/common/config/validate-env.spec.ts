import 'reflect-metadata';

import { validateEnv } from './validate-env';

describe('validateEnv', () => {
  const validConfig = {
    NODE_ENV: 'test',
    PORT: '3000',
    APP_URL: 'http://localhost:3000',
    POSTGRES_HOST: 'localhost',
    POSTGRES_PORT: '5432',
    POSTGRES_DB: 'futuremind_images',
    POSTGRES_USER: 'postgres',
    POSTGRES_PASSWORD: 'postgres',
    STORAGE_DIR: 'storage',
    UPLOAD_MAX_FILE_SIZE_BYTES: '10485760',
  };

  it('returns validated and converted environment variables', () => {
    expect(validateEnv(validConfig)).toMatchObject({
      NODE_ENV: 'test',
      PORT: 3000,
      POSTGRES_PORT: 5432,
      UPLOAD_MAX_FILE_SIZE_BYTES: 10485760,
    });
  });

  it('throws when required variables are invalid', () => {
    expect(() =>
      validateEnv({
        ...validConfig,
        PORT: '0',
      }),
    ).toThrow('Environment validation failed');
  });
});
