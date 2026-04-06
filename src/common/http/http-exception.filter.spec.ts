import {
  BadRequestException,
  PayloadTooLargeException,
  ServiceUnavailableException,
} from '@nestjs/common';
import type { ArgumentsHost } from '@nestjs/common';
import { Logger } from '@nestjs/common';

import { HttpExceptionFilter } from './http-exception.filter';
import type { RequestWithId } from './request-id.middleware';

describe('HttpExceptionFilter', () => {
  let filter: HttpExceptionFilter;
  let request: RequestWithId;
  let response: {
    status: jest.Mock;
    json: jest.Mock;
  };

  beforeEach(() => {
    filter = new HttpExceptionFilter();
    request = {
      method: 'POST',
      originalUrl: '/images',
      requestId: 'request-123',
    } as RequestWithId;
    response = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn(),
    };
  });

  function createHost(): ArgumentsHost {
    return {
      switchToHttp: () => ({
        getRequest: () => request,
        getResponse: () => response,
      }),
    } as ArgumentsHost;
  }

  it('normalizes payload-too-large errors', () => {
    filter.catch(new PayloadTooLargeException('File too large'), createHost());

    expect(response.status).toHaveBeenCalledWith(413);
    expect(response.json).toHaveBeenCalledWith(
      expect.objectContaining({
        statusCode: 413,
        code: 'PAYLOAD_TOO_LARGE',
        message: 'Uploaded file exceeds the configured size limit.',
        path: '/images',
        requestId: 'request-123',
        timestamp: expect.any(String),
      }),
    );
  });

  it('uses the first validation detail as the top-level message', () => {
    filter.catch(
      new BadRequestException({
        message: ['title should not be empty'],
        error: 'Bad Request',
      }),
      createHost(),
    );

    expect(response.status).toHaveBeenCalledWith(400);
    expect(response.json).toHaveBeenCalledWith(
      expect.objectContaining({
        statusCode: 400,
        code: 'VALIDATION_ERROR',
        message: 'title should not be empty',
        details: ['title should not be empty'],
      }),
    );
  });

  it('does not log handled http exceptions in the filter', () => {
    const loggerSpy = jest
      .spyOn(Logger.prototype, 'error')
      .mockImplementation(() => undefined);

    filter.catch(
      new ServiceUnavailableException(
        'Application dependencies are not ready.',
      ),
      createHost(),
    );

    expect(loggerSpy).not.toHaveBeenCalled();

    loggerSpy.mockRestore();
  });

  it('returns a normalized internal server error for unknown exceptions', () => {
    const loggerSpy = jest
      .spyOn(Logger.prototype, 'error')
      .mockImplementation(() => undefined);

    filter.catch(new Error('boom'), createHost());

    expect(response.status).toHaveBeenCalledWith(500);
    expect(response.json).toHaveBeenCalledWith(
      expect.objectContaining({
        statusCode: 500,
        code: 'INTERNAL_SERVER_ERROR',
        message: 'Internal server error.',
      }),
    );

    loggerSpy.mockRestore();
  });
});
