import { render, screen, waitFor } from '@testing-library/angular';
import {
  WATERCOLOR_ENGINE_LOADER,
  WatercolorEngineCreator,
  WatercolorNameComponent,
} from './watercolor-name.component';
import { FluidBackend, WatercolorEngine } from './watercolor/watercolor-types';

describe('WatercolorNameComponent', () => {
  const originalMatchMedia = window.matchMedia;
  let media: EventTarget & { matches: boolean };
  let frames: Map<number, FrameRequestCallback>;
  let nextFrameId: number;
  let now: number;

  function flushFrames(steps = 1, dtMs = 16) {
    for (let i = 0; i < steps && frames.size > 0; i++) {
      const batch = Array.from(frames.values());
      frames.clear();
      now += dtMs;
      batch.forEach((cb) => cb(now));
    }
  }

  function mock2dMaskContext() {
    jest.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
      scale: jest.fn(),
      fillText: jest.fn(),
      measureText: jest.fn().mockReturnValue({
        fontBoundingBoxAscent: 64,
        fontBoundingBoxDescent: 16,
      }),
      font: '',
      fillStyle: '',
      textAlign: 'left',
      textBaseline: 'alphabetic',
    } as unknown as CanvasRenderingContext2D);
  }

  function createMockEngine(backend = FluidBackend.WebGPU) {
    const engine: jest.Mocked<WatercolorEngine> = {
      backend,
      updateMask: jest.fn(),
      step: jest.fn(),
      render: jest.fn(),
      destroy: jest.fn(),
    };
    const creator = jest.fn<ReturnType<WatercolorEngineCreator>, Parameters<WatercolorEngineCreator>>()
      .mockResolvedValue(engine);
    const loader = jest.fn().mockResolvedValue(creator);
    return { engine, creator, loader };
  }

  beforeEach(() => {
    media = Object.assign(new EventTarget(), { matches: true });
    window.matchMedia = jest.fn().mockReturnValue(media);
    frames = new Map();
    nextFrameId = 0;
    now = 0;

    jest.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
      frames.set(++nextFrameId, cb);
      return nextFrameId;
    });
    jest.spyOn(window, 'cancelAnimationFrame').mockImplementation((id) => {
      frames.delete(id);
    });
    jest.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 500, 90));
  });

  afterEach(() => {
    window.matchMedia = originalMatchMedia;
    jest.restoreAllMocks();
  });

  it('does not load the GPU engine on mobile or reduced-motion devices', async () => {
    media.matches = false;
    const { loader } = createMockEngine();

    await render(WatercolorNameComponent, {
      componentInputs: { text: 'Nate Schieber' },
      providers: [{ provide: WATERCOLOR_ENGINE_LOADER, useValue: loader }],
    });

    flushFrames(5);

    expect(screen.getByText('Nate Schieber')).toBeTruthy();
    expect(screen.getByTestId('watercolor-name-surface').classList.contains('ready')).toBe(false);
    expect(loader).not.toHaveBeenCalled();
  });

  it('preps the GPU sim in the background, crossfades seamlessly, and paints watercolor drops on hover', async () => {
    mock2dMaskContext();
    const { engine, loader } = createMockEngine(FluidBackend.WebGPU);

    const { fixture } = await render(WatercolorNameComponent, {
      componentInputs: { text: 'Nate Schieber' },
      providers: [{ provide: WATERCOLOR_ENGINE_LOADER, useValue: loader }],
    });

    const surface = screen.getByTestId('watercolor-name-surface');
    expect(surface.classList.contains('ready')).toBe(false);

    // Trigger deferred background init callback.
    flushFrames(1);

    await waitFor(() => {
      expect(surface.classList.contains('ready')).toBe(true);
    });
    expect(surface.getAttribute('data-backend')).toBe(FluidBackend.WebGPU);
    expect(engine.updateMask).toHaveBeenCalledTimes(1);
    expect(engine.render).toHaveBeenCalledTimes(1);

    // Idle at rest: no continuous animation frames scheduled before hover.
    expect(frames.size).toBe(0);

    // Touch pointers are ignored on desktop sim.
    surface.dispatchEvent(new PointerEvent('pointerenter', { pointerType: 'touch', clientX: 100, clientY: 40 }));
    expect(frames.size).toBe(0);

    // Mouse hover wakes the sim and injects watercolor brush drops.
    surface.dispatchEvent(new PointerEvent('pointerenter', { pointerType: 'mouse', clientX: 100, clientY: 40 }));
    surface.dispatchEvent(new PointerEvent('pointermove', { pointerType: 'mouse', clientX: 220, clientY: 45 }));
    expect(frames.size).toBe(1);

    flushFrames(1);
    expect(engine.step).toHaveBeenCalledTimes(1);
    const [, splats, isHovering] = engine.step.mock.calls[0];
    expect(isHovering).toBe(true);
    expect(splats.length).toBeGreaterThan(2);

    // Click drops a 3-droplet radial watercolor burst.
    surface.dispatchEvent(new PointerEvent('pointerdown', { pointerType: 'mouse', clientX: 250, clientY: 45 }));
    flushFrames(1);
    const [, burstSplats] = engine.step.mock.calls[1];
    expect(burstSplats).toHaveLength(3);

    // Desktop pen pointers also paint drops.
    surface.dispatchEvent(new PointerEvent('pointerdown', { pointerType: 'pen', clientX: 280, clientY: 45 }));
    flushFrames(1);
    const [, penSplats] = engine.step.mock.calls[2];
    expect(penSplats).toHaveLength(3);

    // Disabling motion tears down GPU resources and restores plain white HTML text.
    media.matches = false;
    media.dispatchEvent(new Event('change'));
    fixture.detectChanges();

    expect(engine.destroy).toHaveBeenCalledTimes(1);
    expect(surface.classList.contains('ready')).toBe(false);
    expect(frames.size).toBe(0);
  });

  it('stays cleanly on plain HTML text when GPU backends are unavailable', async () => {
    mock2dMaskContext();
    const loader = jest.fn().mockResolvedValue(jest.fn().mockResolvedValue(null));

    await render(WatercolorNameComponent, {
      componentInputs: { text: 'Nate Schieber' },
      providers: [{ provide: WATERCOLOR_ENGINE_LOADER, useValue: loader }],
    });

    flushFrames(2);
    await Promise.resolve();
    await Promise.resolve();

    const surface = screen.getByTestId('watercolor-name-surface');
    expect(screen.getByText('Nate Schieber')).toBeTruthy();
    expect(surface.classList.contains('ready')).toBe(false);
  });
});
