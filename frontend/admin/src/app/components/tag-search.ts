import { DestroyRef, inject, signal } from '@angular/core';
import { Tag } from '../models/data-models';

export type GetTags = (search: string) => Promise<Tag[]>;

export class TagSearch {
  readonly results = signal<Tag[]>([]);
  readonly failed = signal(false);
  private timer?: ReturnType<typeof setTimeout>;
  private request = 0;
  private query = '';

  constructor(private readonly getTags: () => GetTags | undefined) {
    inject(DestroyRef).onDestroy(() => clearTimeout(this.timer));
  }

  search(query: string) {
    this.query = query;
    this.request++;
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.refresh(), 300);
  }

  async refresh() {
    clearTimeout(this.timer);
    const fetchTags = this.getTags();
    if (!fetchTags) return;
    const request = ++this.request;
    this.failed.set(false);
    try {
      const tags = await fetchTags(this.query);
      if (request === this.request) this.results.set(tags ?? []);
    } catch {
      if (request === this.request) this.failed.set(true);
    }
  }
}
