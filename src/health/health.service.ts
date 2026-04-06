import {
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { DataSource } from 'typeorm';

import { ImageStorageService } from '../images/services/image-storage.service';

export interface ReadinessResponse {
  status: 'ok';
  checks: {
    database: 'up';
    storage: 'up';
  };
}

@Injectable()
export class HealthService {
  private readonly logger = new Logger(HealthService.name);

  constructor(
    private readonly dataSource: DataSource,
    private readonly imageStorageService: ImageStorageService,
  ) {}

  getLiveStatus(): { status: 'ok' } {
    return {
      status: 'ok',
    };
  }

  async getReadinessStatus(): Promise<ReadinessResponse> {
    try {
      await this.dataSource.query('SELECT 1');
      await this.imageStorageService.checkReady();
    } catch (error) {
      this.logger.error(
        `Readiness check failed: ${error instanceof Error ? error.message : 'unknown error'}`,
        error instanceof Error ? error.stack : undefined,
      );
      throw new ServiceUnavailableException(
        'Application dependencies are not ready.',
      );
    }

    return {
      status: 'ok',
      checks: {
        database: 'up',
        storage: 'up',
      },
    };
  }
}
