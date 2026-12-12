import { DatePipe, TitleCasePipe } from '@angular/common';
import { Component, computed, input, OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { BlogPost, FilterOptions, PaginatedResponse, Tag, ContentEntry } from '../../models/data-models';
import { GetTags, TagSearch } from '../tag-search';
import { CsvControlsComponent } from '../csv-controls/csv-controls.component';

type Entry = ContentEntry & Partial<BlogPost>;

@Component({
  selector: 'app-content-list',
  imports: [RouterLink, DatePipe, TitleCasePipe, CsvControlsComponent],
  templateUrl: './content-list.component.html',
  styleUrl: './content-list.component.css',
})
export class ContentListComponent implements OnInit {
  readonly section = input.required<string>();
  readonly heading = input.required<string>();
  readonly fetchPage = input.required<(options: FilterOptions) => Promise<PaginatedResponse<Entry>>>();
  readonly remove = input.required<(id: string) => Promise<void>>();
  readonly getTags = input<GetTags>();
  readonly statuses = ['current', 'inactive', 'past', 'future'] as const;
  readonly sorts = [
    { key: 'ordering', name: 'Order' },
    { key: 'title', name: 'Title' },
    { key: 'activatedAt', name: 'Activated' },
    { key: 'deactivatedAt', name: 'Deactivated' },
  ];
  readonly status = signal<FilterOptions['status']>('current');
  readonly sort = signal('ordering');
  readonly direction = signal<'asc' | 'desc'>('asc');
  readonly page = signal(1);
  readonly total = signal(0);
  readonly limit = 10;
  readonly pages = computed(() => Math.ceil(this.total() / this.limit));
  readonly items = signal<Entry[]>([]);
  readonly loading = signal(false);
  readonly failed = signal(false);
  readonly deleting = signal(false);
  readonly deleteError = signal(false);
  readonly selected = signal<Tag[]>([]);
  readonly suggestions = new TagSearch(this.getTags);
  readonly tags = computed(() => [
    ...this.selected(),
    ...this.suggestions.results().filter(tag => !this.isSelected(tag.id)),
  ]);
  private request = 0;

  ngOnInit() {
    this.refresh();
  }

  refresh() {
    this.load();
    this.suggestions.refresh();
  }

  async load(page = this.page()): Promise<void> {
    const request = ++this.request;
    this.loading.set(true);
    this.failed.set(false);
    this.deleteError.set(false);
    try {
      const response = await this.fetchPage()({
        page, limit: this.limit, status: this.status(), sortField: this.sort(), sortOrder: this.direction(),
        ...(this.getTags() && { tags: this.selected().map(tag => tag.id) }),
      });
      if (request !== this.request) return;
      const lastPage = Math.max(1, Math.ceil(response.total / this.limit));
      if (page > lastPage) return this.load(lastPage);
      this.items.set(response.data ?? []);
      this.total.set(response.total);
      this.page.set(page);
    } catch {
      if (request === this.request) this.failed.set(true);
    } finally {
      if (request === this.request) this.loading.set(false);
    }
  }

  setStatus(status: FilterOptions['status']) {
    this.status.set(status);
    this.load(1);
  }

  setSort(field: string) {
    this.direction.set(this.sort() === field && this.direction() === 'asc' ? 'desc' : 'asc');
    this.sort.set(field);
    this.load(1);
  }

  isSelected(id: string) {
    return this.selected().some(tag => tag.id === id);
  }

  toggleTag(tag: Tag) {
    this.selected.update(tags => this.isSelected(tag.id) ? tags.filter(t => t.id !== tag.id) : [...tags, tag]);
    this.load(1);
  }

  async deleteItem(item: Entry) {
    if (this.deleting() || !confirm('Delete “' + item.title + '”?')) return;
    this.deleting.set(true);
    try {
      await this.remove()(item.id);
      this.refresh();
    } catch {
      this.deleteError.set(true);
    } finally {
      this.deleting.set(false);
    }
  }
}
