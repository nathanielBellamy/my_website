import { render } from '@testing-library/angular';
import { animateLogoBar, BrandLogoComponent, LOGO_BARS } from './brand-logo.component';

describe('BrandLogoComponent', () => {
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

  function setupPointer(surface: Element, host: Element) {
    jest.spyOn(host, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 36, 36));
    const frames = new Map<number, FrameRequestCallback>();
    let id = 0;
    let time = 0;
    jest.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
      frames.set(++id, cb);
      return id;
    });
    jest.spyOn(window, 'cancelAnimationFrame').mockImplementation((key) => {
      frames.delete(key);
    });

    return {
      move(clientX: number, clientY = 18, pointerType = 'mouse') {
        surface.dispatchEvent(new PointerEvent('pointermove', { pointerType, clientX, clientY }));
      },
      leave() {
        surface.dispatchEvent(new PointerEvent('pointerleave'));
      },
      settle() {
        for (let i = 0; i < 60 && frames.size; i++) {
          const batch = Array.from(frames.values());
          frames.clear();
          time += 32;
          batch.forEach((cb) => cb(time));
        }
        expect(frames.size).toBe(0);
      },
      frames,
    };
  }

  it('renders the five favicon waveform bars and animates them on desktop hover', async () => {
    const { container, fixture } = await render(
      `<a href="/"><app-brand-logo /><span>Nate</span></a>`,
      { imports: [BrandLogoComponent] }
    );

    const link = container.querySelector('a')!;
    const logoHost = link.querySelector('app-brand-logo')!;
    const svg = logoHost.querySelector('svg')!;
    const lines = Array.from(svg.querySelectorAll('line.bar'));

    expect(lines).toHaveLength(LOGO_BARS.length);
    const restMarkup = svg.innerHTML;
    const pointer = setupPointer(link, logoHost);

    // Touch events must not trigger desktop hover motion.
    pointer.move(18, 18, 'touch');
    expect(pointer.frames.size).toBe(0);

    // Mouse hover bends the bars within viewBox bounds.
    pointer.move(6, 12);
    pointer.settle();
    const animatedMarkup = svg.innerHTML;
    expect(animatedMarkup).not.toBe(restMarkup);

    for (const line of lines) {
      const y1 = Number(line.getAttribute('y1'));
      const y2 = Number(line.getAttribute('y2'));
      expect(y1).toBeGreaterThanOrEqual(4);
      expect(y2).toBeLessThanOrEqual(36);
      expect(y2).toBeGreaterThan(y1);
    }

    // Leaving restores exact favicon geometry.
    pointer.leave();
    pointer.settle();
    expect(svg.innerHTML).toBe(restMarkup);

    // Disabling motion resets immediately and ignores future hover events.
    pointer.move(30, 10);
    media.matches = false;
    media.dispatchEvent(new Event('change'));
    expect(svg.innerHTML).toBe(restMarkup);

    pointer.move(12, 10);
    expect(pointer.frames.size).toBe(0);
    fixture.destroy();
  });

  it('keeps bar endpoints clamped inside [4, 36] across extreme pointer sweeps', () => {
    for (let i = 0; i < LOGO_BARS.length; i++) {
      const [y1, y2] = animateLogoBar(LOGO_BARS[i], i, LOGO_BARS.length, {
        x: 1,
        y: -1,
        dragX: 2.5,
        dragY: -2.5,
        strength: 1,
      });
      expect(y1).toBeGreaterThanOrEqual(4);
      expect(y2).toBeLessThanOrEqual(36);
      expect(y2 - y1).toBeGreaterThanOrEqual(4);
    }
  });
});
