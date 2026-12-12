import { Routes } from '@angular/router';
import { DashboardComponent } from './pages/dashboard/dashboard.component';

export const routes: Routes = [
  {
    path: '',
    redirectTo: 'dashboard',
    pathMatch: 'full'
  },
  {
    path: 'dashboard',
    component: DashboardComponent,
  },
  {
    path: 'logs',
    loadComponent: () => import('./pages/logs/logs.component').then(m => m.LogsComponent),
  },
  {
    path: 'work',
    loadComponent: () => import('./pages/work/work-content-list/work-content-list.component').then(m => m.WorkContentListComponent),
  },
  {
    path: 'work/new',
    loadComponent: () => import('./pages/work/create-work-content/create-work-content.component').then(m => m.CreateWorkContentComponent),
  },
  {
    path: 'work/:id/edit',
    loadComponent: () => import('./pages/work/edit-work-content/edit-work-content.component').then(m => m.EditWorkContentComponent),
  },
  {
    path: 'groovejr',
    loadComponent: () => import('./pages/groovejr/groove-jr-content-list/groove-jr-content-list.component').then(m => m.GrooveJrContentListComponent),
  },
  {
    path: 'groovejr/new',
    loadComponent: () => import('./pages/groovejr/create-groove-jr-content/create-groove-jr-content.component').then(m => m.CreateGrooveJrContentComponent),
  },
  {
    path: 'groovejr/:id/edit',
    loadComponent: () => import('./pages/groovejr/edit-groove-jr-content/edit-groove-jr-content.component').then(m => m.EditGrooveJrContentComponent),
  },
  {
    path: 'about',
    loadComponent: () => import('./pages/about/about-content-list/about-content-list.component').then(m => m.AboutContentListComponent),
  },
  {
    path: 'about/new',
    loadComponent: () => import('./pages/about/create-about-content/create-about-content.component').then(m => m.CreateAboutContentComponent),
  },
  {
    path: 'about/:id/edit',
    loadComponent: () => import('./pages/about/edit-about-content/edit-about-content.component').then(m => m.EditAboutContentComponent),
  },
  {
    path: 'blog',
    loadComponent: () => import('./pages/blog/blog-content-list/blog.component').then(m => m.BlogComponent),
  },
  {
    path: 'blog/new',
    loadComponent: () => import('./pages/blog/create-blog-post/create-blog-post.component').then(m => m.CreateBlogPostComponent),
  },
  {
    path: 'blog/:id/edit',
    loadComponent: () => import('./pages/blog/edit-blog-post/edit-blog-post.component').then(m => m.EditBlogPostComponent),
  },
  {
    path: 'gallery',
    loadComponent: () => import('./pages/gallery/gallery.component').then(m => m.GalleryComponent),
  },
  { path: '**', redirectTo: 'dashboard' },
];