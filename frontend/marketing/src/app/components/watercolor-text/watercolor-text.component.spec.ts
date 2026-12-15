import { render, screen, waitFor } from '@testing-library/angular';
import {
  WATERCOLOR_ENGINE_LOADER,
  WatercolorEngineCreator,
  WatercolorTextComponent,
} from './watercolor-text.component';
import { WatercolorWebGLPool } from './watercolor/watercolor-pool';
import { FluidBackend, WatercolorEngine } from './watercolor/watercolor-types';

describe('WatercolorTextComponent', () => {
  const originalMatchMedia = window.matchMedia;
  const originalIntersectionObserver = globalThis.IntersectionObserver;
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
    globalThis.IntersectionObserver = originalIntersectionObserver;
    jest.restoreAllMocks();
  });

  it('does not load the GPU engine on mobile or reduced-motion devices', async () => {
    media.matches = false;
    const { loader } = createMockEngine();

    await render(WatercolorTextComponent, {
      componentInputs: { text: 'Nate Schieber', testId: 'watercolor-name' },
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

    const { fixture } = await render(WatercolorTextComponent, {
      componentInputs: { text: 'Nate Schieber', testId: 'watercolor-name' },
      providers: [{ provide: WATERCOLOR_ENGINE_LOADER, useValue: loader }],
    });

    const surface = screen.getByTestId('watercolor-name-surface');
    expect(surface.classList.contains('ready')).toBe(false);
    expect(screen.getByTestId('watercolor-name-canvas')).toBeTruthy();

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

    await render(WatercolorTextComponent, {
      componentInputs: { text: 'Nate Schieber', testId: 'watercolor-name' },
      providers: [{ provide: WATERCOLOR_ENGINE_LOADER, useValue: loader }],
    });

    flushFrames(2);
    await Promise.resolve();
    await Promise.resolve();

    const surface = screen.getByTestId('watercolor-name-surface');
    expect(screen.getByText('Nate Schieber')).toBeTruthy();
    expect(surface.classList.contains('ready')).toBe(false);
  });

  it('re-rasterizes the text mask when the text input changes dynamically', async () => {
    mock2dMaskContext();
    const { engine, loader } = createMockEngine(FluidBackend.WebGPU);

    const { rerender } = await render(WatercolorTextComponent, {
      componentInputs: { text: 'First Post Title', testId: 'blog-details-title' },
      providers: [{ provide: WATERCOLOR_ENGINE_LOADER, useValue: loader }],
    });

    flushFrames(1);
    await waitFor(() => {
      expect(screen.getByTestId('blog-details-title-surface').classList.contains('ready')).toBe(true);
    });
    expect(engine.updateMask).toHaveBeenCalledTimes(1);

    await rerender({
      componentInputs: { text: 'Updated Post Title', testId: 'blog-details-title' },
    });

    await waitFor(() => {
      expect(engine.updateMask).toHaveBeenCalledTimes(2);
    });
    expect(screen.getByText('Updated Post Title')).toBeTruthy();
  });

  it('scales brush droplet radius proportionally on wrapped multi-line titles', async () => {
    mock2dMaskContext();
    const { engine, loader } = createMockEngine(FluidBackend.WebGPU);

    const originalGetComputedStyle = window.getComputedStyle;
    jest.spyOn(window, 'getComputedStyle').mockImplementation((el) => {
      const style = originalGetComputedStyle(el);
      return Object.assign(Object.create(style), {
        fontStyle: 'normal',
        fontWeight: '700',
        fontSize: '48px',
        lineHeight: '54px',
        fontFamily: 'sans-serif',
        letterSpacing: 'normal',
      });
    });
    // Simulate a 2-line wrapped title (~108px tall for 54px line-height).
    jest.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 500, 108));

    await render(WatercolorTextComponent, {
      componentInputs: { text: 'A Longer Multi-Line Blog Post Title', testId: 'multiline-title' },
      providers: [{ provide: WATERCOLOR_ENGINE_LOADER, useValue: loader }],
    });

    flushFrames(1);
    const surface = screen.getByTestId('multiline-title-surface');
    await waitFor(() => {
      expect(surface.classList.contains('ready')).toBe(true);
    });

    surface.dispatchEvent(new PointerEvent('pointerdown', { pointerType: 'mouse', clientX: 200, clientY: 54 }));
    flushFrames(1);

    const [, burstSplats] = engine.step.mock.calls[0];
    expect(burstSplats).toHaveLength(3);
    // Single-line burst radius is 0.22; 2-line title scales it to ~0.11.
    expect(burstSplats[0].radius).toBeCloseTo(0.11, 2);
  });

  it('defers initialization until intersecting the viewport and mounts a fresh canvas after WebGL eviction', async () => {
    mock2dMaskContext();

    type ObserverRecord = {
      callback: IntersectionObserverCallback;
      elements: Set<Element>;
    };
    const observers: ObserverRecord[] = [];
    class FakeIntersectionObserver implements IntersectionObserver {
      readonly root = null;
      readonly rootMargin = '200px 0px';
      readonly thresholds = [0];
      private readonly record: ObserverRecord;

      constructor(callback: IntersectionObserverCallback) {
        this.record = { callback, elements: new Set() };
        observers.push(this.record);
      }

      observe(target: Element) {
        this.record.elements.add(target);
      }

      unobserve(target: Element) {
        this.record.elements.delete(target);
      }

      disconnect() {
        this.record.elements.clear();
      }

      takeRecords(): IntersectionObserverEntry[] {
        return [];
      }
    }
    globalThis.IntersectionObserver = FakeIntersectionObserver;

    const triggerIntersection = (target: Element, isIntersecting: boolean) => {
      for (const observer of observers) {
        if (observer.elements.has(target)) {
          observer.callback(
            [{ target, isIntersecting } as IntersectionObserverEntry],
            {} as IntersectionObserver
          );
        }
      }
    };

    const createdEngines: jest.Mocked<WatercolorEngine>[] = [];
    const createdCanvases: HTMLCanvasElement[] = [];
    const creator = jest.fn<ReturnType<WatercolorEngineCreator>, Parameters<WatercolorEngineCreator>>(
      async (canvas) => {
        createdCanvases.push(canvas);
        const engine: jest.Mocked<WatercolorEngine> = {
          backend: FluidBackend.WebGL2,
          updateMask: jest.fn(),
          step: jest.fn(),
          render: jest.fn(),
          destroy: jest.fn(),
        };
        createdEngines.push(engine);
        return engine;
      }
    );
    const loader = jest.fn().mockResolvedValue(creator);
    const pool = new WatercolorWebGLPool();
    pool.setMaxActive(1);

    const { fixture } = await render(WatercolorTextComponent, {
      componentInputs: { text: 'Fuzz Buck', testId: 'gofpsynth-fuzz-buck' },
      providers: [
        { provide: WATERCOLOR_ENGINE_LOADER, useValue: loader },
        { provide: WatercolorWebGLPool, useValue: pool },
      ],
    });

    const surface = screen.getByTestId('gofpsynth-fuzz-buck-surface');

    // Heading does not initialize while outside the viewport.
    flushFrames(3);
    expect(creator).not.toHaveBeenCalled();

    // Entering the viewport initializes the WebGL engine.
    triggerIntersection(surface, true);
    flushFrames(1);
    await waitFor(() => {
      expect(surface.classList.contains('ready')).toBe(true);
    });
    expect(createdEngines).toHaveLength(1);
    const initialCanvas = createdCanvases[0];

    // Scrolling off-screen while another heading claims the pool slot evicts this WebGL engine.
    triggerIntersection(surface, false);
    const otherHeadingEvict = jest.fn();
    pool.register({
      isVisible: () => true,
      isActive: () => false,
      evict: otherHeadingEvict,
    });
    fixture.detectChanges();

    expect(createdEngines[0].destroy).toHaveBeenCalledTimes(1);
    expect(otherHeadingEvict).not.toHaveBeenCalled();
    expect(surface.classList.contains('ready')).toBe(false);

    // Scrolling back into view re-initializes on a brand-new unlocked <canvas>.
    triggerIntersection(surface, true);
    flushFrames(1);
    await waitFor(() => {
      expect(surface.classList.contains('ready')).toBe(true);
    });
    expect(createdCanvases).toHaveLength(2);
    expect(createdCanvases[1]).not.toBe(initialCanvas);
  });
});
