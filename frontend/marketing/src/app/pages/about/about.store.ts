import { inject } from '@angular/core';
import { patchState, signalStore, withMethods, withState } from '@ngrx/signals';
import { AboutContent } from '../../models/about.model';
import { AboutService } from '../../services/about.service';

type AboutState = {
  content: AboutContent[];
  loading: boolean;
  error: string | null;
  page: number;
  allLoaded: boolean;
};

const initialState: AboutState = {
  content: [],
  loading: false,
  error: null,
  page: 1,
  allLoaded: false,
};

export const AboutStore = signalStore(
  { providedIn: 'root' },
  withState(initialState),
  withMethods((store, aboutService = inject(AboutService)) => ({
    async loadMore() {
      if (store.loading() || store.allLoaded()) return;

      const pageSize = 10;

      patchState(store, { loading: true, error: null });
      try {
        const newContent = await aboutService.getAll(store.page(), pageSize);
        patchState(store, {
          content: [...store.content(), ...newContent],
          page: store.page() + 1,
          allLoaded: newContent.length < pageSize,
          loading: false,
          error: null,
        });
      } catch (error) {
        patchState(store, { error: 'Failed to fetch about content', loading: false });
      }
    },
  }))
);