import { fireEvent, render, screen } from '@testing-library/angular';
import { provideRouter } from '@angular/router';
import { EntryCardComponent } from './entry-card.component';

describe('EntryCardComponent', () => {
  function setup(section: 'blog' | 'about' | 'groovejr', content: string) {
    return render(EntryCardComponent, {
      providers: [provideRouter([])],
      componentInputs: {
        section, index: 1,
        item: { id: '550e8400-e29b-41d4-a716-446655440000', title: 'Audio', content },
      },
    });
  }

  it('links to the encoded detail URL and keeps headings out of the excerpt', async () => {
    await setup('about', '## A heading\n\nA short introduction.');
    const link = screen.getByRole('link', { name: 'Audio' });
    expect(link.getAttribute('href')).toBe('/about/550e8400e29b41d4a716446655440000');
    expect(link.textContent).not.toContain('A heading');
    screen.getByText('Chapter 02');
    screen.getByText('A short introduction.');
  });

  it('uses the first Markdown image outside code and recovers from a failed request', async () => {
    const { container } = await setup('blog',
      '```\n![example](/example.png)\n```\n\n![UI|800x400](/v1/api/images/1.jpg)\n\nAn example.');
    const image = container.querySelector('img')!;
    expect(image.getAttribute('src')).toBe('/v1/api/images/1.jpg');
    expect(image.loading || image.getAttribute('loading')).toBe('lazy');
    fireEvent.error(image);
    expect(container.querySelector('img')).toBeNull();
    expect(container.querySelector('app-cover-art')).toBeTruthy();
    screen.getByText('An example.');
  });

  it('provides an illustrated track sleeve for a media-only GrooveJr entry', async () => {
    const { container } = await setup('groovejr', '[Watch](https://youtu.be/abcdefghijk)');
    screen.getByText('Track 02');
    expect(container.querySelector('app-cover-art')).toBeTruthy();
    expect(container.querySelectorAll('a')).toHaveLength(1);
  });
});
