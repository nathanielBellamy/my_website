import { Component, inject } from '@angular/core';
import { DOCUMENT, ViewportScroller } from '@angular/common';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterOutlet } from '@angular/router';
import { NavbarComponent } from './components/navbar/navbar.component';
import { FooterComponent } from './components/footer/footer.component';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, NavbarComponent, FooterComponent],
  templateUrl: './app.component.html',
})
export class AppComponent {
  constructor() {
    const document = inject(DOCUMENT);
    inject(ViewportScroller).setOffset(() => [0, document.querySelector('app-navbar')?.clientHeight ?? 0]);
    const canonical = document.querySelector<HTMLLinkElement>('link[rel=canonical]');
    inject(Router).events.pipe(takeUntilDestroyed()).subscribe(event => {
      if (canonical && event instanceof NavigationEnd) {
        canonical.href = 'https://nateschieber.dev' + event.urlAfterRedirects.split(/[?#]/)[0];
      }
    });
  }
}
