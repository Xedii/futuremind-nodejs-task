import {
  REQUEST_ID_HEADER,
  RequestIdMiddleware,
} from './request-id.middleware';

describe('RequestIdMiddleware', () => {
  let middleware: RequestIdMiddleware;

  beforeEach(() => {
    middleware = new RequestIdMiddleware();
  });

  it('reuses an incoming request id', () => {
    const request = {
      headers: {
        [REQUEST_ID_HEADER]: 'incoming-id',
      },
    };
    const response = {
      setHeader: jest.fn(),
    };
    const next = jest.fn();

    middleware.use(request as never, response as never, next);

    expect((request as { requestId?: string }).requestId).toBe('incoming-id');
    expect(response.setHeader).toHaveBeenCalledWith(
      REQUEST_ID_HEADER,
      'incoming-id',
    );
    expect(next).toHaveBeenCalled();
  });

  it('creates a request id when none is provided', () => {
    const request = {
      headers: {},
    };
    const response = {
      setHeader: jest.fn(),
    };
    const next = jest.fn();

    middleware.use(request as never, response as never, next);
    const generatedRequestId = (request as { requestId?: string }).requestId;

    expect(generatedRequestId).toMatch(/^[0-9a-f-]{36}$/i);
    expect(response.setHeader).toHaveBeenCalledWith(
      REQUEST_ID_HEADER,
      generatedRequestId,
    );
    expect(next).toHaveBeenCalled();
  });
});
