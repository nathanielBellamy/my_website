import { Routes } from '@angular/router';
import { MARKED_EXTENSIONS, provideMarkdown } from 'ngx-markdown';
import { markedImageResizeExtension } from './utils/markdown-image-renderer';
import { markedYouTubeExtension } from './utils/markdown-youtube-extension';

// Keep Markdown and its extensions off the home and instrument pages.
export const contentRoutes: Routes = [{
  path: '',
  providers: [
    provideMarkdown({
      markedExtensions: [
        {
          provide: MARKED_EXTENSIONS,
          useValue: markedImageResizeExtension,
          multi: true,
        },
        {
          provide: MARKED_EXTENSIONS,
          useValue: markedYouTubeExtension,
          multi: true,
        },
      ],
    }),
  ],
  children: [
    {
      path: 'work',
      loadComponent: () => import('./pages/work/work.component').then(m => m.WorkComponent),
      title: 'Work - Nate Schieber',
    },
    {
      path: 'about',
      loadComponent: () => import('./pages/about/about.component').then(m => m.AboutComponent),
      title: 'About - Nate Schieber',
    },
    {
      path: 'about/:id',
      loadComponent: () => import('./pages/about-content-details/about-content-details.component').then(m => m.AboutContentDetailsComponent),
      title: 'About - Nate Schieber',
    },
    {
      path: 'groovejr',
      loadComponent: () => import('./pages/groove-jr/groove-jr.component').then(m => m.GrooveJrComponent),
      title: 'Groove Jr. - Nate Schieber',
    },
    {
      path: 'groovejr/:id',
      loadComponent: () => import('./pages/groove-jr-content-details/groove-jr-content-details.component').then(m => m.GrooveJrContentDetailsComponent),
      title: 'Groove Jr. - Nate Schieber',
    },
    {
      path: 'work/:id',
      loadComponent: () => import('./pages/work-content-details/work-content-details.component').then(m => m.WorkContentDetailsComponent),
      title: 'Nate Schieber - Software Engineer',
    },
    {
      path: 'blog',
      loadComponent: () => import('./pages/blog/blog.component').then(m => m.BlogComponent),
      title: 'Blog - Nate Schieber',
    },
    {
      path: 'blog/:id',
      loadComponent: () => import('./pages/blog-content-details/blog-content-details.component').then(m => m.BlogContentDetailsComponent),
      title: 'Blog Post - Nate Schieber',
    },
  ],
}];
