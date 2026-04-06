import { Module } from '@nestjs/common';

import { ImagesModule } from '../images/images.module';
import { HealthController } from './health.controller';
import { HealthService } from './health.service';

@Module({
  imports: [ImagesModule],
  controllers: [HealthController],
  providers: [HealthService],
})
export class HealthModule {}
