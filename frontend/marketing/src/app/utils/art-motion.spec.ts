import { provideRouter } from '@angular/router';
import { render } from '@testing-library/angular';
import { EntryCardComponent } from '../components/entry-card/entry-card.component';
import { WaveComponent } from '../pages/home/wave.component';

describe('interactive artwork', () => {
  const originalMatchMedia = window.matchMedia;
  let media: EventTarget & { matches: boolean };

  beforeEach(() => {
    media = Object.assign(new EventTarget(), { matches: true });
    window.matchMedia = jest.fn().mockReturnValue(media);
  });

  afterEach(() => {
    window.matchMedia = originalMatchMedia;
    jest.restoreAllMocks();
  });

  function pointer(surface: Element, host: Element) {
    jest.spyOn(host, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 400, 200));
    const frames = new Map<number, FrameRequestCallback>();
    let id = 0;
    let time = 0;
    jest.spyOn(window, 'requestAnimationFrame').mockImplementation(callback => {
      frames.set(++id, callback);
      return id;
    });
    jest.spyOn(window, 'cancelAnimationFrame').mockImplementation(key => { frames.delete(key); });

    return {
      move(clientX: number, pointerType = 'mouse') {
        surface.dispatchEvent(new PointerEvent('pointermove', { pointerType, clientX, clientY: 80 }));
      },
      settle() {
        for (let i = 0; i < 60 && frames.size; i++) {
          const batch = Array.from(frames.values());
          frames.clear();
          time += 32;
          batch.forEach(callback => callback(time));
        }
        expect(frames.size).toBe(0);
      },
      frames,
    };
  }

  it('bends individual strands, coalesces input and resets when motion is disabled', async () => {
    const { container: host } = await render(WaveComponent);
    const svg = host.querySelector('svg')!;
    const rest = svg.innerHTML;
    const mouse = pointer(host, host);
    mouse.move(160, 'touch');
    expect(mouse.frames.size).toBe(0);
    mouse.move(160);
    mouse.move(200);
    expect(mouse.frames.size).toBe(1);
    mouse.settle();
    const bent = svg.innerHTML;
    expect(bent).not.toBe(rest);
    mouse.move(340);
    mouse.settle();
    expect(svg.innerHTML).not.toBe(bent);
    mouse.move(250);
    media.matches = false;
    media.dispatchEvent(new Event('change'));
    mouse.move(100);
    expect(mouse.frames.size).toBe(0);
    expect(svg.innerHTML).toBe(rest);
  });

  it('ignores pointer movement outside wave bounds and settles back to rest when leaving them', async () => {
    const { container: host } = await render(WaveComponent);
    const svg = host.querySelector('svg')!;
    const rest = svg.innerHTML;
    const mouse = pointer(host, host);

    // Left of host bounds (0..400): stays completely still.
    mouse.move(-40);
    expect(mouse.frames.size).toBe(0);
    expect(svg.innerHTML).toBe(rest);

    // Inside host bounds: animates strands.
    mouse.move(200);
    mouse.settle();
    expect(svg.innerHTML).not.toBe(rest);

    // Moving back outside host bounds eases strands back to rest.
    mouse.move(-10);
    mouse.settle();
    expect(svg.innerHTML).toBe(rest);
  });

  const cards = (['about', 'blog', 'groovejr', 'work'] as const).flatMap(section =>
    [0, 1, 2, 3, 4].map(index => ({ section, index })));

  it.each(cards)(
    'moves $section illustration $index from the link and restores it on exit', async ({ section, index }) => {
      const { container, fixture } = await render(EntryCardComponent, {
        providers: [provideRouter([])],
        componentInputs: {
          section, index,
          item: { id: '550e8400-e29b-41d4-a716-446655440000', title: 'Example', content: '' },
        },
      });
      const link = container.querySelector('a')!;
      const svg = link.querySelector('.cover svg')!;
      const mouse = pointer(link, svg.parentElement!);
      const rest = svg.innerHTML;
      mouse.move(280);
      mouse.settle();
      expect(svg.innerHTML).not.toBe(rest);
      link.dispatchEvent(new PointerEvent('pointerleave'));
      mouse.settle();
      expect(svg.innerHTML).toBe(rest);
      mouse.move(40);
      fixture.destroy();
      expect(mouse.frames.size).toBe(0);
    });
});
