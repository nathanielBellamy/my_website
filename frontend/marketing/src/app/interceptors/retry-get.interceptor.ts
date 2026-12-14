import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { retry, throwError, timer } from 'rxjs';

export enum HttpMethod {
  Get = 'GET',
}

export enum RetryableHttpStatus {
  NetworkError = 0,
  TooManyRequests = 429,
  BadGateway = 502,
  ServiceUnavailable = 503,
  GatewayTimeout = 504,
}

const RETRYABLE_STATUSES = new Set<number>([
  RetryableHttpStatus.NetworkError,
  RetryableHttpStatus.TooManyRequests,
  RetryableHttpStatus.BadGateway,
  RetryableHttpStatus.ServiceUnavailable,
  RetryableHttpStatus.GatewayTimeout,
]);

const DEFAULT_MAX_RETRIES = 2;
const RETRY_DELAYS_MS = [300, 700];
const MAX_RETRY_AFTER_MS = 3000;

export function isRetryableHttpError(error: unknown): error is HttpErrorResponse {
  return error instanceof HttpErrorResponse && RETRYABLE_STATUSES.has(error.status);
}

export function getRetryDelayMs(error: HttpErrorResponse, retryCount: number): number {
  const retryAfter = error.headers?.get('Retry-After');
  if (retryAfter) {
    const seconds = Number(retryAfter);
    if (Number.isFinite(seconds) && seconds > 0) {
      return Math.min(seconds * 1000, MAX_RETRY_AFTER_MS);
    }
  }

  const index = Math.min(Math.max(retryCount - 1, 0), RETRY_DELAYS_MS.length - 1);
  return RETRY_DELAYS_MS[index];
}

export function createRetryGetInterceptor(maxRetries = DEFAULT_MAX_RETRIES): HttpInterceptorFn {
  return (req, next) => {
    if (req.method !== HttpMethod.Get) {
      return next(req);
    }

    return next(req).pipe(
      retry({
        count: maxRetries,
        delay: (error, retryCount) => {
          if (!isRetryableHttpError(error)) {
            return throwError(() => error);
          }

          return timer(getRetryDelayMs(error, retryCount));
        },
      })
    );
  };
}

export const retryGetInterceptor: HttpInterceptorFn = createRetryGetInterceptor();
