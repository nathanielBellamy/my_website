import { Component, signal } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { RouterOutlet, RouterLink, RouterLinkActive } from '@angular/router';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, NgTemplateOutlet],
  templateUrl: './app.component.html',
  styleUrl: './app.component.css',
  host: { '(document:keydown.escape)': 'mobileMenuOpen.set(false)' },
})
export class AppComponent {
  readonly mobileMenuOpen = signal(false);
  readonly links = [
    { path: 'dashboard', label: 'Dashboard' },
    { path: 'work', label: 'Work' },
    { path: 'groovejr', label: 'GrooveJr' },
    { path: 'about', label: 'About' },
    { path: 'blog', label: 'Blog' },
    { path: 'gallery', label: 'Gallery' },
    { path: 'logs', label: 'Logs' },
  ];
}
