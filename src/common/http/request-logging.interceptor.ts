import {
  CallHandler,
  ExecutionContext,
  Injectable,
  Logger,
  type NestInterceptor,
} from '@nestjs/common';
import type { Response } from 'express';
import { Observable } from 'rxjs';

import type { RequestWithId } from './request-id.middleware';

@Injectable()
export class RequestLoggingInterceptor implements NestInterceptor {
  private readonly logger = new Logger(RequestLoggingInterceptor.name);

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const httpContext = context.switchToHttp();
    const request = httpContext.getRequest<RequestWithId>();
    const response = httpContext.getResponse<Response>();
    const startedAt = performance.now();
    let didLog = false;

    const logCompletedRequest = (wasAborted = false): void => {
      if (didLog) {
        return;
      }

      didLog = true;

      const logLine = this.buildLogLine(
        request,
        response,
        startedAt,
        wasAborted,
      );

      if (wasAborted || response.statusCode >= 500) {
        this.logger.warn(logLine);
        return;
      }

      this.logger.log(logLine);
    };

    response.once('finish', () => {
      logCompletedRequest();
    });
    response.once('close', () => {
      if (!response.writableEnded) {
        logCompletedRequest(true);
      }
    });

    return next.handle();
  }

  private buildLogLine(
    request: RequestWithId,
    response: Response,
    startedAt: number,
    wasAborted = false,
  ): string {
    return [
      `[${request.requestId ?? 'unknown'}]`,
      request.method,
      request.originalUrl,
      response.statusCode,
      `${Math.round(performance.now() - startedAt)}ms`,
      ...(wasAborted ? ['aborted'] : []),
    ].join(' ');
  }
}
