import { Component, OnInit, inject } from '@angular/core';
import { AboutStore } from './about.store';
import { CommonModule } from '@angular/common';
import { InfiniteScrollComponent } from '../../components/infinite-scroll/infinite-scroll.component';
import { EntryCardComponent } from '../../components/entry-card/entry-card.component';
import { ScrollFadeInDirective } from '../../directives/scroll-fade-in.directive';
import { PageComponent } from '../../components/page/page.component';
import { WatercolorTextComponent } from '../../components/watercolor-text/watercolor-text.component';

@Component({
  selector: 'app-about',
  standalone: true,
  imports: [
    CommonModule,
    InfiniteScrollComponent,
    EntryCardComponent,
    ScrollFadeInDirective,
    PageComponent,
    WatercolorTextComponent,
  ],
  templateUrl: './about.component.html',
})
export class AboutComponent implements OnInit {
  protected readonly store = inject(AboutStore);

  ngOnInit() {
    this.store.loadMore();
  }

  onScroll() {
    this.store.loadMore();
  }
}
