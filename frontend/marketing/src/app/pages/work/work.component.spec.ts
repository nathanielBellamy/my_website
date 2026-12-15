import { fireEvent, render, screen, waitFor } from '@testing-library/angular';
import { WorkComponent } from './work.component';
import { WorkStore } from './work.store';
import { signal, WritableSignal } from '@angular/core';
import { WorkContent } from '../../models/work.model';
import { provideRouter } from '@angular/router';

const mockWorkContent: WorkContent[] = [
  { id: '1', title: 'Title 1', content: 'Body 1', order: 1 },
  { id: '2', title: 'Title 2', content: 'Body 2', order: 2 },
];

describe('WorkComponent', () => {
  let contentSignal: WritableSignal<WorkContent[]>;
  let loadingSignal: WritableSignal<boolean>;
  let errorSignal: WritableSignal<string | null>;
  let allLoadedSignal: WritableSignal<boolean>;
  let loadMoreMock: jest.Mock;

  beforeEach(async () => {
    contentSignal = signal([]);
    loadingSignal = signal(false);
    errorSignal = signal(null);
    allLoadedSignal = signal(false);
    loadMoreMock = jest.fn();

    await render(WorkComponent, {
      providers: [
        provideRouter([]),
        {
          provide: WorkStore,
          useValue: {
            content: contentSignal,
            loading: loadingSignal,
            error: errorSignal,
            allLoaded: allLoadedSignal,
            loadMore: loadMoreMock,
          },
        },
      ],
    });
  });

  it('should call loadMore on init', () => {
    expect(loadMoreMock).toHaveBeenCalled();
    screen.getByTestId('work-title-watercolor-surface');
  });

  it('should render cards based on store content', async () => {
    contentSignal.set(mockWorkContent);

    await waitFor(() => {
      expect(screen.getAllByRole('article').length).toBe(2);
      screen.getByText('Title 1');
      screen.getByText('Body 2');
    });
  });

  it('links to each Work entry and numbers cards across pages', async () => {
    contentSignal.set(mockWorkContent);
    await screen.findByText('02');
    contentSignal.set([...mockWorkContent, {
      id: '550e8400-e29b-41d4-a716-446655440000',
      title: 'Next project',
      content: '## Preview\n\n![Editor|400x200](/v1/api/images/editor.jpg)\n\nAn audio tool.',
      order: 3,
    }]);

    const link = await screen.findByRole('link', { name: 'Next project' });
    expect(link.getAttribute('href')).toBe('/work/550e8400e29b41d4a716446655440000');
    expect(link.textContent).toContain('03');
    expect(link.textContent).toContain('An audio tool.');
    const image = link.querySelector('img')!;
    expect(image.getAttribute('src')).toBe('/v1/api/images/editor.jpg');
    fireEvent.error(image);
    expect(link.querySelector('app-work-art')).toBeTruthy();
  });

  it('should show loading indicator when loading', async () => {
    loadingSignal.set(true);
    await waitFor(() => {
      screen.getByText('Loading...');
    });
  });

  it('should show error message on error', async () => {
    errorSignal.set('Test Error');
    await waitFor(() => {
      screen.getByRole('alert');
      screen.getByRole('button', { name: 'Try again' });
    });
  });
});
