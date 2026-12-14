import { signal } from '@angular/core';
import { fireEvent, render, screen } from '@testing-library/angular';
import { InfiniteScrollComponent } from './infinite-scroll.component';

describe('InfiniteScrollComponent', () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  async function renderInfiniteScroll(options?: {
    items?: string[];
    loading?: boolean;
    allLoaded?: boolean;
    error?: string | null;
  }) {
    const items = signal<string[]>(options?.items ?? []);
    const loading = signal<boolean>(options?.loading ?? false);
    const allLoaded = signal<boolean>(options?.allLoaded ?? false);
    const error = signal<string | null>(options?.error ?? null);
    const onScrolled = jest.fn();

    const result = await render(
      `
        <ng-template #itemTmpl let-item>
          <p>{{ item }}</p>
        </ng-template>
        <app-infinite-scroll
          [itemTemplate]="itemTmpl"
          [items]="items()"
          [loading]="loading()"
          [allLoaded]="allLoaded()"
          [error]="error()"
          (scrolled)="onScrolled()">
        </app-infinite-scroll>
      `,
      {
        imports: [InfiniteScrollComponent],
        componentProperties: {
          items,
          loading,
          allLoaded,
          error,
          onScrolled,
        },
      }
    );

    return { ...result, items, loading, allLoaded, error, onScrolled };
  }

  it('shows Loading... while loading and hides error alerts', async () => {
    await renderInfiniteScroll({ loading: true, error: null });

    expect(screen.getByTestId('loading-indicator')).toBeTruthy();
    expect(screen.getByText('Loading...')).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('shows the error message without scheduling background timer retries', async () => {
    const { loading, error, onScrolled, detectChanges } = await renderInfiniteScroll({
      loading: true,
    });

    expect(onScrolled).not.toHaveBeenCalled();

    error.set('Failed to fetch');
    loading.set(false);
    detectChanges();

    expect(screen.getByRole('alert')).toBeTruthy();
    expect(screen.getByTestId('retry-load-btn')).toBeTruthy();

    await jest.advanceTimersByTimeAsync(10000);
    expect(onScrolled).not.toHaveBeenCalled();
  });

  it('emits scrolled when the user clicks Try again and returns to Loading...', async () => {
    const { loading, error, onScrolled, detectChanges } = await renderInfiniteScroll({
      loading: false,
      error: 'Failed to fetch',
    });

    fireEvent.click(screen.getByTestId('retry-load-btn'));
    expect(onScrolled).toHaveBeenCalledTimes(1);

    loading.set(true);
    error.set(null);
    detectChanges();

    expect(screen.getByText('Loading...')).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('shows empty state when all items are loaded and the list is empty', async () => {
    await renderInfiniteScroll({ items: [], loading: false, allLoaded: true });

    expect(screen.getByText('No entries to show.')).toBeTruthy();
  });
});
