import {
  HttpErrorResponse,
  HttpHeaders,
  HttpRequest,
  HttpResponse,
} from '@angular/common/http';
import { defer, firstValueFrom, of, throwError } from 'rxjs';
import {
  createRetryGetInterceptor,
  getRetryDelayMs,
  HttpMethod,
  isRetryableHttpError,
  RetryableHttpStatus,
  retryGetInterceptor,
} from './retry-get.interceptor';

describe('retryGetInterceptor', () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('retries transient GET 503 responses and resolves once the server recovers', async () => {
    const request = new HttpRequest(HttpMethod.Get, '/v1/api/marketing/work');
    let attempts = 0;

    const next = jest.fn(() =>
      defer(() => {
        attempts++;
        if (attempts === 1) {
          return throwError(
            () =>
              new HttpErrorResponse({
                status: RetryableHttpStatus.ServiceUnavailable,
                statusText: 'Service Unavailable',
              })
          );
        }
        return of(new HttpResponse({ status: 200, body: [{ id: '1' }] }));
      })
    );

    const responsePromise = firstValueFrom(retryGetInterceptor(request, next));

    expect(attempts).toBe(1);

    await jest.advanceTimersByTimeAsync(300);
    const response = (await responsePromise) as HttpResponse<unknown>;

    expect(attempts).toBe(2);
    expect(response.status).toBe(200);
    expect(response.body).toEqual([{ id: '1' }]);
  });

  it('retries network, 429, 502, and 504 GET errors', async () => {
    const statuses = [
      RetryableHttpStatus.NetworkError,
      RetryableHttpStatus.TooManyRequests,
      RetryableHttpStatus.BadGateway,
      RetryableHttpStatus.GatewayTimeout,
    ];

    for (const status of statuses) {
      const request = new HttpRequest(HttpMethod.Get, '/v1/api/marketing/blog');
      let attempts = 0;

      const next = jest.fn(() =>
        defer(() => {
          attempts++;
          if (attempts === 1) {
            return throwError(() => new HttpErrorResponse({ status }));
          }
          return of(new HttpResponse({ status: 200, body: [] }));
        })
      );

      const responsePromise = firstValueFrom(retryGetInterceptor(request, next));
      await jest.advanceTimersByTimeAsync(300);
      await responsePromise;

      expect(attempts).toBe(2);
    }
  });

  it('surfaces the error after exhausting all retries', async () => {
    const request = new HttpRequest(HttpMethod.Get, '/v1/api/marketing/about');
    let attempts = 0;

    const next = jest.fn(() =>
      defer(() => {
        attempts++;
        return throwError(
          () =>
            new HttpErrorResponse({
              status: RetryableHttpStatus.ServiceUnavailable,
            })
        );
      })
    );

    const errorPromise = firstValueFrom(retryGetInterceptor(request, next)).catch(
      (err) => err
    );

    await jest.advanceTimersByTimeAsync(1000);
    const err = await errorPromise;

    expect(attempts).toBe(3);
    expect(err).toBeInstanceOf(HttpErrorResponse);
    expect(err.status).toBe(RetryableHttpStatus.ServiceUnavailable);
  });

  it('does not retry non-transient HTTP errors like 404 or 500', async () => {
    for (const status of [400, 404, 500]) {
      const request = new HttpRequest(HttpMethod.Get, '/v1/api/marketing/work/missing');
      let attempts = 0;

      const next = jest.fn(() =>
        defer(() => {
          attempts++;
          return throwError(() => new HttpErrorResponse({ status }));
        })
      );

      await expect(firstValueFrom(retryGetInterceptor(request, next))).rejects.toMatchObject({
        status,
      });
      expect(attempts).toBe(1);
    }
  });

  it('does not retry non-GET requests', async () => {
    const request = new HttpRequest('POST', '/v1/api/admin/work', { title: 'Test' });
    let attempts = 0;

    const next = jest.fn(() =>
      defer(() => {
        attempts++;
        return throwError(
          () =>
            new HttpErrorResponse({
              status: RetryableHttpStatus.ServiceUnavailable,
            })
        );
      })
    );

    await expect(firstValueFrom(retryGetInterceptor(request, next))).rejects.toMatchObject({
      status: RetryableHttpStatus.ServiceUnavailable,
    });
    expect(attempts).toBe(1);
  });

  it('honors Retry-After header up to the cap and falls back to staged backoff', () => {
    const withRetryAfter = new HttpErrorResponse({
      status: RetryableHttpStatus.TooManyRequests,
      headers: new HttpHeaders({ 'Retry-After': '1' }),
    });
    expect(getRetryDelayMs(withRetryAfter, 1)).toBe(1000);

    const withHugeRetryAfter = new HttpErrorResponse({
      status: RetryableHttpStatus.TooManyRequests,
      headers: new HttpHeaders({ 'Retry-After': '60' }),
    });
    expect(getRetryDelayMs(withHugeRetryAfter, 1)).toBe(3000);

    const withoutHeader = new HttpErrorResponse({
      status: RetryableHttpStatus.ServiceUnavailable,
    });
    expect(getRetryDelayMs(withoutHeader, 1)).toBe(300);
    expect(getRetryDelayMs(withoutHeader, 2)).toBe(700);
  });

  it('identifies only retryable HttpErrorResponse errors', () => {
    expect(
      isRetryableHttpError(
        new HttpErrorResponse({ status: RetryableHttpStatus.ServiceUnavailable })
      )
    ).toBe(true);
    expect(isRetryableHttpError(new HttpErrorResponse({ status: 404 }))).toBe(false);
    expect(isRetryableHttpError(new Error('boom'))).toBe(false);
  });

  it('supports custom retry counts via createRetryGetInterceptor', async () => {
    const interceptor = createRetryGetInterceptor(1);
    const request = new HttpRequest(HttpMethod.Get, '/v1/api/marketing/groovejr');
    let attempts = 0;

    const next = jest.fn(() =>
      defer(() => {
        attempts++;
        return throwError(
          () =>
            new HttpErrorResponse({
              status: RetryableHttpStatus.ServiceUnavailable,
            })
        );
      })
    );

    const errorPromise = firstValueFrom(interceptor(request, next)).catch((err) => err);
    await jest.advanceTimersByTimeAsync(500);
    const err = await errorPromise;

    expect(attempts).toBe(2);
    expect(err.status).toBe(RetryableHttpStatus.ServiceUnavailable);
  });
});
