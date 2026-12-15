import { Component, OnInit, OnDestroy, inject } from '@angular/core';
import { BlogStore } from './blog.store';
import { CommonModule } from '@angular/common';
import { InfiniteScrollComponent } from '../../components/infinite-scroll/infinite-scroll.component';
import { EntryCardComponent } from '../../components/entry-card/entry-card.component';
import { ScrollFadeInDirective } from '../../directives/scroll-fade-in.directive';
import { Subject, debounceTime, distinctUntilChanged, takeUntil } from 'rxjs';
import { PageComponent } from '../../components/page/page.component';
import { WatercolorTextComponent } from '../../components/watercolor-text/watercolor-text.component';

@Component({
  selector: 'app-blog',
  standalone: true,
  imports: [
    CommonModule,
    InfiniteScrollComponent,
    EntryCardComponent,
    ScrollFadeInDirective,
    PageComponent,
    WatercolorTextComponent,
  ],
  templateUrl: './blog.component.html',
  styleUrl: './blog.component.css',
})
export class BlogComponent implements OnInit, OnDestroy {
  protected readonly store = inject(BlogStore);
  private readonly searchSubject = new Subject<string>();
  private readonly destroy$ = new Subject<void>();

  ngOnInit() {
    this.store.loadMore();
    this.store.loadTags();

    this.searchSubject.pipe(
      debounceTime(500),
      distinctUntilChanged(),
      takeUntil(this.destroy$)
    ).subscribe(query => {
      this.store.searchTags(query);
    });
  }

  ngOnDestroy() {
    this.destroy$.next();
    this.destroy$.complete();
  }

  onScroll() {
    this.store.loadMore();
  }

  onSearchTags(event: Event) {
    const input = event.target as HTMLInputElement;
    this.searchSubject.next(input.value);
  }

  onToggleTag(tagId: string) {
    this.store.toggleTag(tagId);
  }
}
