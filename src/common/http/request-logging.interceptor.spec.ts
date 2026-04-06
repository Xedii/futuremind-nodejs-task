import { Logger } from '@nestjs/common';
import type { CallHandler, ExecutionContext } from '@nestjs/common';
import { EventEmitter } from 'node:events';
import { firstValueFrom, of } from 'rxjs';

import { RequestLoggingInterceptor } from './request-logging.interceptor';

interface MockResponse extends EventEmitter {
  statusCode: number;
  writableEnded: boolean;
}

describe('RequestLoggingInterceptor', () => {
  let interceptor: RequestLoggingInterceptor;

  beforeEach(() => {
    interceptor = new RequestLoggingInterceptor();
  });

  function createContext(
    request: { method: string; originalUrl: string; requestId: string },
    response: MockResponse,
  ): ExecutionContext {
    return {
      switchToHttp: () => ({
        getRequest: () => request,
        getResponse: () => response,
      }),
    } as ExecutionContext;
  }

  function createResponse(statusCode: number): MockResponse {
    const response = new EventEmitter() as MockResponse;

    response.statusCode = statusCode;
    response.writableEnded = false;

    return response;
  }

  it('logs successful HTTP requests', async () => {
    const loggerSpy = jest
      .spyOn(Logger.prototype, 'log')
      .mockImplementation(() => undefined);
    const response = createResponse(200);

    await firstValueFrom(
      interceptor.intercept(
        createContext(
          {
            method: 'GET',
            originalUrl: '/health/live',
            requestId: 'request-123',
          },
          response,
        ),
        {
          handle: () => of('ok'),
        } as CallHandler,
      ),
    );
    response.writableEnded = true;
    response.emit('finish');

    expect(loggerSpy).toHaveBeenCalledWith(
      expect.stringMatching(/^\[request-123\] GET \/health\/live 200 \d+ms$/),
    );

    loggerSpy.mockRestore();
  });

  it('warns when the final response status is a server error', async () => {
    const warnSpy = jest
      .spyOn(Logger.prototype, 'warn')
      .mockImplementation(() => undefined);
    const response = createResponse(500);

    await firstValueFrom(
      interceptor.intercept(
        createContext(
          {
            method: 'POST',
            originalUrl: '/images',
            requestId: 'request-456',
          },
          response,
        ),
        {
          handle: () => of('ok'),
        } as CallHandler,
      ),
    );
    response.writableEnded = true;
    response.emit('finish');

    expect(warnSpy).toHaveBeenCalledWith(
      expect.stringMatching(/^\[request-456\] POST \/images 500 \d+ms$/),
    );

    warnSpy.mockRestore();
  });
});
