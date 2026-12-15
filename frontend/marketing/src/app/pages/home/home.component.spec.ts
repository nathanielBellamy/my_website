import { fireEvent, render, screen } from '@testing-library/angular';
import { provideRouter } from '@angular/router';
import { HomeComponent } from './home.component';
import { WATERCOLOR_ENGINE_LOADER } from '../../components/watercolor-text/watercolor-text.component';

describe('HomeComponent', () => {
  const originalMatchMedia = window.matchMedia;

  afterEach(() => {
    window.matchMedia = originalMatchMedia;
    jest.restoreAllMocks();
  });

  it('previews the suite without fetching audio on page load', async () => {
    const { container } = await render(HomeComponent, { providers: [provideRouter([])] });
    screen.getByTestId('hero-heading');
    screen.getByTestId('watercolor-name-surface');
    screen.getByTestId('home-gofpsynth-watercolor-surface');
    expect(container.querySelectorAll('article a[href^="/gofpsynth#"]')).toHaveLength(4);
    const audio = container.querySelector('audio')!;
    expect(audio.hasAttribute('src')).toBe(false);
    audio.play = jest.fn().mockResolvedValue(undefined);
    audio.pause = jest.fn();
    fireEvent.click(screen.getByRole('button', { name: 'Play REAPER mix' }));
    expect(audio.src).toContain('/midi-ranger-reaper.mp3');
    screen.getByRole('button', { name: 'Stop REAPER mix' });
    fireEvent.click(screen.getByRole('button', { name: 'Play Fuzz Buck sample' }));
    expect(audio.src).toContain('/fuzz-buck.mp3');
    fireEvent.click(screen.getByRole('button', { name: 'Play Midi Ranger sample' }));
    expect(audio.src).toContain('/midi-ranger.mp3');
    expect(audio.play).toHaveBeenCalledTimes(3);
    fireEvent.click(screen.getByRole('button', { name: 'Stop Midi Ranger sample' }));
    expect(audio.pause).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('button', { name: /Stop/ })).toBeNull();
  });

  it('disables the polynomial wave animation while hovering over the watercolor name and animates over the wave', async () => {
    const media = Object.assign(new EventTarget(), { matches: true });
    window.matchMedia = jest.fn().mockReturnValue(media);

    const frames = new Map<number, FrameRequestCallback>();
    let frameId = 0;
    let time = 0;
    jest.spyOn(window, 'requestAnimationFrame').mockImplementation(callback => {
      frames.set(++frameId, callback);
      return frameId;
    });
    jest.spyOn(window, 'cancelAnimationFrame').mockImplementation(key => {
      frames.delete(key);
    });

    const settleFrames = () => {
      for (let i = 0; i < 60 && frames.size; i++) {
        const batch = Array.from(frames.values());
        frames.clear();
        time += 32;
        batch.forEach(callback => callback(time));
      }
    };

    const { container } = await render(HomeComponent, {
      providers: [
        provideRouter([]),
        {
          provide: WATERCOLOR_ENGINE_LOADER,
          useValue: () => Promise.resolve(() => Promise.resolve(null)),
        },
      ],
    });

    // Clear any deferred watercolor init frame before exercising wave motion.
    settleFrames();

    const hero = container.querySelector('section.hero')!;
    const waveHost = container.querySelector('app-wave')!;
    const waveSvg = waveHost.querySelector('svg')!;
    const watercolorSurface = screen.getByTestId('watercolor-name-surface');
    const restSvg = waveSvg.innerHTML;

    // Position the wave on the right half (x = 500..1100, y = 0..400).
    jest.spyOn(waveHost, 'getBoundingClientRect').mockReturnValue(new DOMRect(500, 0, 600, 400));

    // Hovering over the watercolor name (even where it overlaps x >= 500) must not animate the wave.
    watercolorSurface.dispatchEvent(
      new PointerEvent('pointermove', { bubbles: true, pointerType: 'mouse', clientX: 540, clientY: 160 })
    );
    expect(frames.size).toBe(0);
    expect(waveSvg.innerHTML).toBe(restSvg);

    // Hovering on the left side of the hero outside the wave bounds must not animate the wave.
    hero.dispatchEvent(
      new PointerEvent('pointermove', { bubbles: true, pointerType: 'mouse', clientX: 250, clientY: 280 })
    );
    expect(frames.size).toBe(0);
    expect(waveSvg.innerHTML).toBe(restSvg);

    // Hovering over the polynomial graph itself animates the curves.
    hero.dispatchEvent(
      new PointerEvent('pointermove', { bubbles: true, pointerType: 'mouse', clientX: 800, clientY: 200 })
    );
    settleFrames();
    expect(waveSvg.innerHTML).not.toBe(restSvg);

    // Moving onto the watercolor name smoothly settles the curves back to rest.
    watercolorSurface.dispatchEvent(
      new PointerEvent('pointermove', { bubbles: true, pointerType: 'mouse', clientX: 540, clientY: 160 })
    );
    settleFrames();
    expect(waveSvg.innerHTML).toBe(restSvg);
  });
});
