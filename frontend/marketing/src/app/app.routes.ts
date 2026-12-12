import { Routes } from '@angular/router';
import { HomeComponent } from './pages/home/home.component';

export const routes: Routes = [
  { path: '', component: HomeComponent, title: 'Nate Schieber - Software Engineer' },
  {
    path: 'gofpsynth',
    loadComponent: () => import('./pages/gofpsynth/gofpsynth.component').then(m => m.GoFPSynthComponent),
    title: 'GoFPSynth - Nate Schieber',
  },
  {
    path: 'old-site-preview',
    loadComponent: () => import('./pages/old-site/old-site.component').then(m => m.OldSiteComponent),
    title: 'Old Site - Nate Schieber',
  },
  {
    path: 'privacy-policy',
    loadComponent: () => import('./pages/privacy-policy/privacy-policy.component').then(m => m.PrivacyPolicyComponent),
    title: 'Privacy Policy - Nate Schieber',
  },
  { path: '', loadChildren: () => import('./content.routes').then(m => m.contentRoutes) },
  { path: '**', redirectTo: '' }
];
