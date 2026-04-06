import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import type { Request, Response } from 'express';

import type { RequestWithId } from './request-id.middleware';

interface ErrorBody {
  statusCode: number;
  code: string;
  message: string;
  details?: string[];
  path: string;
  requestId?: string;
  timestamp: string;
}

const FILE_TOO_LARGE_MESSAGE =
  'Uploaded file exceeds the configured size limit.';

@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(HttpExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const context = host.switchToHttp();
    const request = context.getRequest<RequestWithId>();
    const response = context.getResponse<Response>();

    const statusCode =
      exception instanceof HttpException
        ? exception.getStatus()
        : HttpStatus.INTERNAL_SERVER_ERROR;

    const body = this.buildErrorBody(exception, statusCode, request);

    if (!(exception instanceof HttpException)) {
      this.logger.error(
        `[${body.requestId ?? 'unknown'}] ${request.method} ${request.originalUrl}`,
        exception instanceof Error ? exception.stack : undefined,
      );
    }

    response.status(statusCode).json(body);
  }

  private buildErrorBody(
    exception: unknown,
    statusCode: number,
    request: Request,
  ): ErrorBody {
    if (exception instanceof HttpException) {
      const payload = exception.getResponse();

      if (typeof payload === 'string') {
        return {
          statusCode,
          code: exception.name,
          message: payload,
          path: request.originalUrl,
          requestId: (request as RequestWithId).requestId,
          timestamp: new Date().toISOString(),
        };
      }

      if (typeof payload === 'object' && payload !== null) {
        const normalizedPayload = payload as {
          message?: string | string[];
          error?: string;
        };
        const details = Array.isArray(normalizedPayload.message)
          ? normalizedPayload.message
          : undefined;
        const message =
          typeof normalizedPayload.message === 'string'
            ? normalizedPayload.message
            : (details?.[0] ?? normalizedPayload.error ?? exception.message);

        return {
          statusCode,
          code: this.mapStatusToCode(statusCode, details),
          message: this.normalizeMessage(statusCode, message),
          ...(details ? { details } : {}),
          path: request.originalUrl,
          requestId: (request as RequestWithId).requestId,
          timestamp: new Date().toISOString(),
        };
      }
    }

    return {
      statusCode,
      code: 'INTERNAL_SERVER_ERROR',
      message: 'Internal server error.',
      path: request.originalUrl,
      requestId: (request as RequestWithId).requestId,
      timestamp: new Date().toISOString(),
    };
  }

  private normalizeMessage(statusCode: number, message: string): string {
    if (
      statusCode === HttpStatus.PAYLOAD_TOO_LARGE &&
      message === 'File too large'
    ) {
      return FILE_TOO_LARGE_MESSAGE;
    }

    return message;
  }

  private mapStatusToCode(statusCode: number, details?: string[]): string {
    if (statusCode === HttpStatus.BAD_REQUEST && details?.length) {
      return 'VALIDATION_ERROR';
    }

    switch (statusCode) {
      case HttpStatus.BAD_REQUEST:
        return 'BAD_REQUEST';
      case HttpStatus.NOT_FOUND:
        return 'NOT_FOUND';
      case HttpStatus.PAYLOAD_TOO_LARGE:
        return 'PAYLOAD_TOO_LARGE';
      case HttpStatus.SERVICE_UNAVAILABLE:
        return 'SERVICE_UNAVAILABLE';
      case HttpStatus.UNPROCESSABLE_ENTITY:
        return 'VALIDATION_ERROR';
      default:
        return 'HTTP_ERROR';
    }
  }
}
