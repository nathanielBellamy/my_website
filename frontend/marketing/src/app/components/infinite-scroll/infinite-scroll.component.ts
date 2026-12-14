import { CommonModule } from '@angular/common';
import { AfterViewInit, Component, ElementRef, OnDestroy, OnInit, ViewChild, effect, input, output, TemplateRef } from '@angular/core';

@Component({
  selector: 'app-infinite-scroll',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './infinite-scroll.component.html',
  styleUrls: ['./infinite-scroll.component.css'],
})
export class InfiniteScrollComponent implements OnInit, AfterViewInit, OnDestroy {
  itemTemplate = input.required<TemplateRef<any>>();
  items = input<any[]>([]);
  loading = input<boolean>(false);
  allLoaded = input<boolean>(false);
  error = input<string | null>(null);
  scrolled = output<void>();

  @ViewChild('sentinel') sentinel!: ElementRef<HTMLElement>;
  private observer: IntersectionObserver | null = null;
  private isIntersecting = false;

  constructor() {
    effect(() => {
      const isLoading = this.loading();
      const isAllLoaded = this.allLoaded();
      const hasError = !!this.error();

      if (isLoading || isAllLoaded || hasError) {
        return;
      }

      if (this.isIntersecting) {
        this.scrolled.emit();
      }
    });
  }

  ngOnInit() {
    this.observer = new IntersectionObserver((entries) => {
      this.isIntersecting = entries[0]?.isIntersecting ?? false;

      if (this.isIntersecting && !this.loading() && !this.allLoaded() && !this.error()) {
        this.scrolled.emit();
      }
    });
  }

  ngAfterViewInit() {
    if (this.sentinel) {
      this.observer?.observe(this.sentinel.nativeElement);
    }
  }

  ngOnDestroy() {
    this.observer?.disconnect();
  }

  onRetry() {
    this.scrolled.emit();
  }
}
