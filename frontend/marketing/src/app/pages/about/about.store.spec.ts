import { provideRouter } from '@angular/router';
import { fireEvent, render, screen, waitFor } from '@testing-library/angular';
import { AboutContent } from '../../models/about.model';
import { AboutService } from '../../services/about.service';
import { AboutComponent } from './about.component';
import { AboutStore } from './about.store';

function createDeferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

const mockAboutItems: AboutContent[] = [
  {
    id: '550e8400-e29b-41d4-a716-446655440010',
    title: 'About Chapter',
    content: 'Chapter body.',
    order: 1,
  },
];

describe('AboutStore state transitions', () => {
  it('clears stale error immediately when retrying after a failed load', async () => {
    const initialDeferred = createDeferred<AboutContent[]>();
    const retryDeferred = createDeferred<AboutContent[]>();
    const aboutService = {
      getAll: jest
        .fn()
        .mockReturnValueOnce(initialDeferred.promise)
        .mockReturnValueOnce(retryDeferred.promise),
    };

    const { detectChanges } = await render(AboutComponent, {
      providers: [
        provideRouter([]),
        AboutStore,
        { provide: AboutService, useValue: aboutService },
      ],
    });

    expect(screen.getByText('Loading...')).toBeTruthy();

    initialDeferred.reject(new Error('503'));
    await waitFor(() => {
      expect(screen.getByRole('alert')).toBeTruthy();
    });

    fireEvent.click(screen.getByTestId('retry-load-btn'));
    detectChanges();

    expect(screen.getByText('Loading...')).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();

    retryDeferred.resolve(mockAboutItems);
    await waitFor(() => {
      expect(screen.getByText('About Chapter')).toBeTruthy();
    });
    expect(screen.queryByRole('alert')).toBeNull();
  });
});
