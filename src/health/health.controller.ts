import { Controller, Get } from '@nestjs/common';
import {
  ApiOkResponse,
  ApiOperation,
  ApiProperty,
  ApiServiceUnavailableResponse,
  ApiTags,
} from '@nestjs/swagger';

import { HealthService, type ReadinessResponse } from './health.service';

class LivenessResponseDto {
  @ApiProperty({
    example: 'ok',
  })
  status!: 'ok';
}

class ReadinessChecksDto {
  @ApiProperty({
    example: 'up',
  })
  database!: 'up';

  @ApiProperty({
    example: 'up',
  })
  storage!: 'up';
}

class ReadinessResponseDto {
  @ApiProperty({
    example: 'ok',
  })
  status!: 'ok';

  @ApiProperty({
    type: ReadinessChecksDto,
  })
  checks!: ReadinessChecksDto;
}

@ApiTags('health')
@Controller('health')
export class HealthController {
  constructor(private readonly healthService: HealthService) {}

  @Get()
  @ApiOperation({
    summary: 'Application readiness endpoint.',
  })
  @ApiOkResponse({
    type: ReadinessResponseDto,
  })
  @ApiServiceUnavailableResponse({
    description: 'Application dependencies are not ready.',
  })
  getHealth(): Promise<ReadinessResponse> {
    return this.healthService.getReadinessStatus();
  }

  @Get('live')
  @ApiOperation({
    summary: 'Process liveness endpoint.',
  })
  @ApiOkResponse({
    type: LivenessResponseDto,
  })
  getLiveness(): LivenessResponseDto {
    return this.healthService.getLiveStatus();
  }

  @Get('ready')
  @ApiOperation({
    summary: 'Dependency readiness endpoint.',
  })
  @ApiOkResponse({
    type: ReadinessResponseDto,
  })
  @ApiServiceUnavailableResponse({
    description: 'Application dependencies are not ready.',
  })
  getReadiness(): Promise<ReadinessResponse> {
    return this.healthService.getReadinessStatus();
  }
}
