import { Component, ElementRef, inject, signal } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { BrandLogoComponent } from '../brand-logo/brand-logo.component';
import { WatercolorTextComponent } from '../watercolor-text/watercolor-text.component';

@Component({
  selector: 'app-navbar',
  imports: [RouterLink, RouterLinkActive, BrandLogoComponent, WatercolorTextComponent],
  templateUrl: './navbar.component.html',
  styleUrl: './navbar.component.css',
  host: {
    '(document:keydown.escape)': 'isOpen.set(false)',
    '(document:click)': 'closeOutside($event)',
    '(document:focusin)': 'closeOutside($event)',
  },
})
export class NavbarComponent {
  private readonly host = inject(ElementRef<HTMLElement>);
  readonly isOpen = signal(false);
  readonly links = [
    { path: '/', name: 'Home', id: 'home' },
    { path: '/work', name: 'Work', id: 'work' },
    { path: '/gofpsynth', name: 'GoFPSynth', id: 'gofpsynth' },
    { path: '/groovejr', name: 'GrooveJr', id: 'groovejr' },
    { path: '/blog', name: 'Blog', id: 'blog' },
    { path: '/about', name: 'About', id: 'about' },
  ];

  closeOutside(event: Event) {
    if (this.isOpen() && !event.composedPath().includes(this.host.nativeElement)) {
      this.isOpen.set(false);
    }
  }

  toggleMenu() {
    this.isOpen.update(open => !open);
  }
}
