import { Component, OnInit, inject } from '@angular/core';
import { GrooveJrStore } from './groove-jr.store';
import { CommonModule } from '@angular/common';
import { InfiniteScrollComponent } from '../../components/infinite-scroll/infinite-scroll.component';
import { EntryCardComponent } from '../../components/entry-card/entry-card.component';
import { ScrollFadeInDirective } from '../../directives/scroll-fade-in.directive';
import { PageComponent } from '../../components/page/page.component';
import { WatercolorTextComponent } from '../../components/watercolor-text/watercolor-text.component';

@Component({
  selector: 'app-groove-jr',
  standalone: true,
  imports: [
    CommonModule,
    InfiniteScrollComponent,
    EntryCardComponent,
    ScrollFadeInDirective,
    PageComponent,
    WatercolorTextComponent,
  ],
  templateUrl: './groove-jr.component.html',
})
export class GrooveJrComponent implements OnInit {
  protected readonly store = inject(GrooveJrStore);

  ngOnInit() {
    this.store.loadMore();
  }

  onScroll() {
    this.store.loadMore();
  }
}
