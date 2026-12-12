import { render, screen } from '@testing-library/angular';
import { AppComponent } from './app.component';
import { provideRouter } from '@angular/router';
import userEvent from '@testing-library/user-event';

describe('AppComponent', () => {
  beforeEach(async () => {
    await render(AppComponent, {
      providers: [provideRouter([{ path: '**', children: [] }])],
    });
  });

  it('should create the app', () => {
    expect(screen.getByText('Admin Panel')).toBeInTheDocument();
  });

  it('should display desktop navigation links', () => {
    const workLink = screen.getByTestId('nav-admin-work');
    expect(workLink).toBeInTheDocument();
    expect(workLink).toHaveAttribute('href', '/work');

    const grooveJrLink = screen.getByTestId('nav-admin-groovejr');
    expect(grooveJrLink).toBeInTheDocument();
    expect(grooveJrLink).toHaveAttribute('href', '/groovejr');

    const aboutLink = screen.getByTestId('nav-admin-about');
    expect(aboutLink).toBeInTheDocument();
    expect(aboutLink).toHaveAttribute('href', '/about');

    const blogLink = screen.getByTestId('nav-admin-blog');
    expect(blogLink).toBeInTheDocument();
    expect(blogLink).toHaveAttribute('href', '/blog');
  });

  it('should show hamburger button', () => {
    const hamburger = screen.getByTestId('nav-hamburger');
    expect(hamburger).toBeInTheDocument();
    expect(hamburger).toHaveAttribute('aria-label', 'Toggle navigation menu');
    expect(hamburger).toHaveAttribute('aria-expanded', 'false');
  });

  it('should not show mobile menu by default', () => {
    expect(screen.queryByTestId('nav-mobile-menu')).not.toBeInTheDocument();
  });

  it('should toggle mobile menu when hamburger is clicked', async () => {
    const hamburger = screen.getByTestId('nav-hamburger');

    await userEvent.click(hamburger);
    expect(screen.getByTestId('nav-mobile-menu')).toBeInTheDocument();
    expect(hamburger).toHaveAttribute('aria-expanded', 'true');

    await userEvent.click(hamburger);
    expect(screen.queryByTestId('nav-mobile-menu')).not.toBeInTheDocument();
    expect(hamburger).toHaveAttribute('aria-expanded', 'false');
  });

  it('should close mobile menu when a nav link is clicked', async () => {
    const hamburger = screen.getByTestId('nav-hamburger');
    await userEvent.click(hamburger);
    expect(screen.getByTestId('nav-mobile-menu')).toBeInTheDocument();

    const mobileWorkLink = screen.getByTestId('nav-mobile-work');
    await userEvent.click(mobileWorkLink);
    expect(screen.queryByTestId('nav-mobile-menu')).not.toBeInTheDocument();
  });
});
