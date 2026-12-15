import { Component, OnInit, inject } from '@angular/core';
import { EntryCardComponent } from '../../components/entry-card/entry-card.component';
import { InfiniteScrollComponent } from '../../components/infinite-scroll/infinite-scroll.component';
import { PageComponent } from '../../components/page/page.component';
import { WatercolorTextComponent } from '../../components/watercolor-text/watercolor-text.component';
import { ScrollFadeInDirective } from '../../directives/scroll-fade-in.directive';
import { WorkStore } from './work.store';

@Component({
  selector: 'app-work',
  imports: [
    EntryCardComponent,
    InfiniteScrollComponent,
    ScrollFadeInDirective,
    PageComponent,
    WatercolorTextComponent,
  ],
  templateUrl: './work.component.html',
})
export class WorkComponent implements OnInit {
  protected readonly store = inject(WorkStore);

  ngOnInit() {
    this.store.loadMore();
  }
}
