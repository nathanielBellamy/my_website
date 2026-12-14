import { provideRouter } from '@angular/router';
import { fireEvent, render, screen, waitFor } from '@testing-library/angular';
import { GrooveJrContent } from '../../models/groove-jr.model';
import { GrooveJrService } from '../../services/groove-jr.service';
import { GrooveJrComponent } from './groove-jr.component';
import { GrooveJrStore } from './groove-jr.store';

function createDeferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

const mockGrooveJrItems: GrooveJrContent[] = [
  {
    id: '550e8400-e29b-41d4-a716-446655440020',
    title: 'GrooveJr Track',
    content: 'Track notes.',
    order: 1,
  },
];

describe('GrooveJrStore state transitions', () => {
  it('clears stale error immediately when retrying after a failed load', async () => {
    const initialDeferred = createDeferred<GrooveJrContent[]>();
    const retryDeferred = createDeferred<GrooveJrContent[]>();
    const grooveJrService = {
      getAll: jest
        .fn()
        .mockReturnValueOnce(initialDeferred.promise)
        .mockReturnValueOnce(retryDeferred.promise),
    };

    const { detectChanges } = await render(GrooveJrComponent, {
      providers: [
        provideRouter([]),
        GrooveJrStore,
        { provide: GrooveJrService, useValue: grooveJrService },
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

    retryDeferred.resolve(mockGrooveJrItems);
    await waitFor(() => {
      expect(screen.getByText('GrooveJr Track')).toBeTruthy();
    });
    expect(screen.queryByRole('alert')).toBeNull();
  });
});
