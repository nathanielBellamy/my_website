import {
  HttpErrorResponse,
  HttpInterceptorFn,
  HttpResponse,
  provideHttpClient,
  withInterceptors,
} from '@angular/common/http';
import { provideRouter } from '@angular/router';
import { fireEvent, render, screen } from '@testing-library/angular';
import { defer, of, throwError } from 'rxjs';
import {
  RetryableHttpStatus,
  retryGetInterceptor,
} from '../../interceptors/retry-get.interceptor';
import { WorkContent } from '../../models/work.model';
import { WorkComponent } from './work.component';
import { WorkStore } from './work.store';

const mockWorkItems: WorkContent[] = [
  { id: '550e8400-e29b-41d4-a716-446655440000', title: 'Recovered Project', content: 'Loaded smoothly.', order: 1 },
];

describe('WorkStore loading and retry flow', () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('keeps showing Loading... across a transient 503 and renders content without flashing an error', async () => {
    let attempts = 0;
    const stubBackend: HttpInterceptorFn = () =>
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
        return of(new HttpResponse({ status: 200, body: mockWorkItems }));
      });

    const { detectChanges } = await render(WorkComponent, {
      providers: [
        provideRouter([]),
        WorkStore,
        provideHttpClient(withInterceptors([retryGetInterceptor, stubBackend])),
      ],
    });

    expect(attempts).toBe(1);
    expect(screen.getByText('Loading...')).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();

    await jest.advanceTimersByTimeAsync(150);
    detectChanges();
    expect(screen.getByText('Loading...')).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();

    await jest.advanceTimersByTimeAsync(200);
    detectChanges();

    expect(attempts).toBe(2);
    expect(screen.getByText('Recovered Project')).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.queryByText('Loading...')).toBeNull();
  });

  it('shows the error only after all retries fail and clears it immediately on Try again', async () => {
    let attempts = 0;
    let shouldFail = true;

    const stubBackend: HttpInterceptorFn = () =>
      defer(() => {
        attempts++;
        if (shouldFail) {
          return throwError(
            () =>
              new HttpErrorResponse({
                status: RetryableHttpStatus.ServiceUnavailable,
              })
          );
        }
        return of(new HttpResponse({ status: 200, body: mockWorkItems }));
      });

    const { detectChanges } = await render(WorkComponent, {
      providers: [
        provideRouter([]),
        WorkStore,
        provideHttpClient(withInterceptors([retryGetInterceptor, stubBackend])),
      ],
    });

    // Still loading during the automatic retry window.
    await jest.advanceTimersByTimeAsync(350);
    detectChanges();
    expect(screen.getByText('Loading...')).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();

    // After retries are exhausted, display the alert and stop retrying automatically.
    await jest.advanceTimersByTimeAsync(750);
    detectChanges();
    expect(attempts).toBe(3);
    expect(screen.getByRole('alert')).toBeTruthy();

    await jest.advanceTimersByTimeAsync(5000);
    detectChanges();
    expect(attempts).toBe(3);

    // Clicking Try again recovers cleanly.
    shouldFail = false;
    fireEvent.click(screen.getByTestId('retry-load-btn'));
    await Promise.resolve();
    detectChanges();

    expect(attempts).toBe(4);
    expect(screen.getByText('Recovered Project')).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
  });
});
