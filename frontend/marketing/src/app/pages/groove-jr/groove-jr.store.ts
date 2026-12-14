import { patchState, signalStore, withMethods, withState } from '@ngrx/signals';
import { GrooveJrContent } from '../../models/groove-jr.model';
import { inject } from '@angular/core';
import { GrooveJrService } from '../../services/groove-jr.service';

type GrooveJrState = {
  content: GrooveJrContent[];
  loading: boolean;
  error: string | null;
  page: number;
  allLoaded: boolean;
};

const initialState: GrooveJrState = {
  content: [],
  loading: false,
  error: null,
  page: 1,
  allLoaded: false,
};

export const GrooveJrStore = signalStore(
  { providedIn: 'root' },
  withState(initialState),
  withMethods((store, grooveJrService = inject(GrooveJrService)) => ({
    async loadMore() {
      if (store.loading() || store.allLoaded()) return;

      const pageSize = 10;

      patchState(store, { loading: true, error: null });
      try {
        const newContent = await grooveJrService.getAll(store.page(), pageSize);
        patchState(store, {
          content: [...store.content(), ...newContent],
          page: store.page() + 1,
          allLoaded: newContent.length < pageSize,
          loading: false,
          error: null,
        });
      } catch (error) {
        patchState(store, { error: 'Failed to fetch groove-jr content', loading: false });
      }
    },
  }))
);