import { provideRouter } from '@angular/router';
import { fireEvent, render, screen, waitFor } from '@testing-library/angular';
import { provideMarkdown } from 'ngx-markdown';
import { BlogPost, Tag } from '../../models/blog-post.model';
import { BlogService } from '../../services/blog.service';
import { BlogComponent } from './blog.component';
import { BlogStore } from './blog.store';

function createDeferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

const mockTags: Tag[] = [{ id: 'tag-go', name: 'go', usageCount: 2 }];

const unfilteredPosts: BlogPost[] = [
  {
    id: '550e8400-e29b-41d4-a716-446655440001',
    title: 'Unfiltered Post',
    content: 'Initial body',
    author: { id: 'a1', name: 'Nate' },
    tags: [],
    createdAt: '',
    updatedAt: '',
    order: 1,
  },
];

const filteredPosts: BlogPost[] = [
  {
    id: '550e8400-e29b-41d4-a716-446655440002',
    title: 'Go Filtered Post',
    content: 'Filtered body',
    author: { id: 'a1', name: 'Nate' },
    tags: mockTags,
    createdAt: '',
    updatedAt: '',
    order: 1,
  },
];

describe('BlogStore state transitions', () => {
  it('clears stale error immediately when retrying after a failed load', async () => {
    const initialDeferred = createDeferred<BlogPost[]>();
    const retryDeferred = createDeferred<BlogPost[]>();
    const blogService = {
      getAll: jest
        .fn()
        .mockReturnValueOnce(initialDeferred.promise)
        .mockReturnValueOnce(retryDeferred.promise),
      getTags: jest.fn().mockResolvedValue(mockTags),
    };

    const { detectChanges } = await render(BlogComponent, {
      providers: [
        provideRouter([]),
        provideMarkdown(),
        BlogStore,
        { provide: BlogService, useValue: blogService },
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

    retryDeferred.resolve(unfilteredPosts);
    await waitFor(() => {
      expect(screen.getByText('Unfiltered Post')).toBeTruthy();
    });
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('ignores stale initial load errors when a tag filter is toggled mid-flight', async () => {
    const initialLoad = createDeferred<BlogPost[]>();
    const filteredLoad = createDeferred<BlogPost[]>();

    const blogService = {
      getAll: jest
        .fn()
        .mockReturnValueOnce(initialLoad.promise)
        .mockReturnValueOnce(filteredLoad.promise),
      getTags: jest.fn().mockResolvedValue(mockTags),
    };

    await render(BlogComponent, {
      providers: [
        provideRouter([]),
        provideMarkdown(),
        BlogStore,
        { provide: BlogService, useValue: blogService },
      ],
    });

    const tagButton = await screen.findByRole('button', { name: /go/i });
    fireEvent.click(tagButton);

    // Filtered response arrives first; stale initial load then fails.
    filteredLoad.resolve(filteredPosts);
    await waitFor(() => {
      expect(screen.getByText('Go Filtered Post')).toBeTruthy();
    });

    initialLoad.reject(new Error('stale failure'));
    await Promise.resolve();

    expect(screen.getByText('Go Filtered Post')).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
  });
});
