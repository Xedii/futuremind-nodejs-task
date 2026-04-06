import { Logger, ServiceUnavailableException } from '@nestjs/common';
import type { DataSource } from 'typeorm';

import type { ImageStorageService } from '../images/services/image-storage.service';
import { HealthService } from './health.service';

describe('HealthService', () => {
  let dataSource: Pick<DataSource, 'query'>;
  let imageStorageService: Pick<ImageStorageService, 'checkReady'>;
  let service: HealthService;

  beforeEach(() => {
    dataSource = {
      query: jest.fn(),
    };
    imageStorageService = {
      checkReady: jest.fn(),
    };
    service = new HealthService(
      dataSource as DataSource,
      imageStorageService as ImageStorageService,
    );
  });

  it('returns live status without checking dependencies', () => {
    expect(service.getLiveStatus()).toEqual({
      status: 'ok',
    });
  });

  it('returns readiness status when dependencies are available', async () => {
    (dataSource.query as jest.Mock).mockResolvedValue([{ '?column?': 1 }]);
    (imageStorageService.checkReady as jest.Mock).mockResolvedValue(undefined);

    await expect(service.getReadinessStatus()).resolves.toEqual({
      status: 'ok',
      checks: {
        database: 'up',
        storage: 'up',
      },
    });
    expect(dataSource.query).toHaveBeenCalledWith('SELECT 1');
    expect(imageStorageService.checkReady).toHaveBeenCalled();
  });

  it('logs the root cause when any dependency is not ready', async () => {
    const loggerSpy = jest
      .spyOn(Logger.prototype, 'error')
      .mockImplementation(() => undefined);

    (dataSource.query as jest.Mock).mockRejectedValue(new Error('db down'));

    await expect(service.getReadinessStatus()).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
    expect(loggerSpy).toHaveBeenCalledWith(
      'Readiness check failed: db down',
      expect.any(String),
    );

    loggerSpy.mockRestore();
  });
});
