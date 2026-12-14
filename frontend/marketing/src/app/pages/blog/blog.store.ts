import { patchState, signalStore, withMethods, withState } from '@ngrx/signals';
import { BlogPost, Tag } from '../../models/blog-post.model';
import { inject } from '@angular/core';
import { BlogService } from '../../services/blog.service';

type BlogState = {
  posts: BlogPost[];
  loading: boolean;
  error: string | null;
  page: number;
  allLoaded: boolean;
  availableTags: Tag[];
  selectedTags: string[];
};

const initialState: BlogState = {
  posts: [],
  loading: false,
  error: null,
  page: 1,
  allLoaded: false,
  availableTags: [],
  selectedTags: [],
};

export const BlogStore = signalStore(
  { providedIn: 'root' },
  withState(initialState),
  withMethods((store, blogService = inject(BlogService)) => {
    let requestId = 0;

    return {
      async loadMore() {
        if (store.loading() || store.allLoaded()) return;

        const pageSize = 10;
        const currentRequest = ++requestId;
        const page = store.page();
        const selectedTags = store.selectedTags();

        patchState(store, { loading: true, error: null });
        try {
          const newPosts = await blogService.getAll(page, pageSize, selectedTags);
          if (currentRequest !== requestId) return;

          patchState(store, {
            posts: [...store.posts(), ...newPosts],
            page: page + 1,
            allLoaded: newPosts.length < pageSize,
            loading: false,
            error: null,
          });
        } catch (error) {
          if (currentRequest !== requestId) return;
          patchState(store, { error: 'Failed to fetch blog posts', loading: false });
        }
      },
      async loadTags() {
        try {
          const tags = await blogService.getTags();
          patchState(store, { availableTags: tags });
        } catch (error) {
          console.error('Failed to fetch tags', error);
        }
      },
      async searchTags(query: string) {
        try {
          const tags = await blogService.getTags(query);
          patchState(store, { availableTags: tags });
        } catch (error) {
          console.error('Failed to search tags', error);
        }
      },
      async toggleTag(tagId: string) {
        const pageSize = 10;
        const current = store.selectedTags();
        const newTags = current.includes(tagId)
          ? current.filter(id => id !== tagId)
          : [...current, tagId];

        const currentRequest = ++requestId;

        patchState(store, {
          selectedTags: newTags,
          posts: [],
          page: 1,
          allLoaded: false,
          loading: true,
          error: null,
        });

        try {
          const newPosts = await blogService.getAll(1, pageSize, newTags);
          if (currentRequest !== requestId) return;

          patchState(store, {
            posts: newPosts,
            page: 2,
            allLoaded: newPosts.length < pageSize,
            loading: false,
            error: null,
          });
        } catch (error) {
          if (currentRequest !== requestId) return;
          patchState(store, { error: 'Failed to fetch blog posts', loading: false });
        }
      },
    };
  })
);
