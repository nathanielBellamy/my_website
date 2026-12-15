import {
  afterNextRender,
  afterRenderEffect,
  Component,
  DestroyRef,
  ElementRef,
  inject,
  InjectionToken,
  input,
  NgZone,
  signal,
  viewChild,
} from '@angular/core';
import { rasterizeTextMask } from './watercolor/text-mask';
import {
  WatercolorPoolHandle,
  WatercolorWebGLPool,
} from './watercolor/watercolor-pool';
import {
  FluidBackend,
  MAX_SPLATS_PER_FRAME,
  sampleWatercolorPigment,
  WatercolorEngine,
  WatercolorSplat,
} from './watercolor/watercolor-types';

export type WatercolorEngineCreator = (
  canvas: HTMLCanvasElement,
  simWidth: number,
  simHeight: number
) => Promise<WatercolorEngine | null>;

export type WatercolorEngineLoader = () => Promise<WatercolorEngineCreator>;

export const WATERCOLOR_ENGINE_LOADER = new InjectionToken<WatercolorEngineLoader>(
  'WATERCOLOR_ENGINE_LOADER',
  {
    providedIn: 'root',
    factory: () => () =>
      import('./watercolor/watercolor-engine').then((m) => m.createWatercolorEngine),
  }
);

const DESKTOP_MOTION_QUERY =
  '(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)';
const VIEWPORT_ROOT_MARGIN = '200px 0px';
const SIM_WIDTH = 256;
const SETTLE_SECONDS = 12;

@Component({
  selector: 'app-watercolor-text',
  standalone: true,
  templateUrl: './watercolor-text.component.html',
  styleUrl: './watercolor-text.component.css',
})
export class WatercolorTextComponent {
  readonly text = input.required<string>();
  readonly testId = input<string>('watercolor-text');
  readonly ready = signal(false);
  readonly backend = signal<FluidBackend | null>(null);
  readonly canvasParity = signal(false);

  private readonly layerRef = viewChild.required<ElementRef<HTMLElement>>('layer');
  private readonly labelRef = viewChild.required<ElementRef<HTMLElement>>('label');
  private readonly canvasRef = viewChild<ElementRef<HTMLCanvasElement>>('canvas');

  private readonly zone = inject(NgZone);
  private readonly destroyRef = inject(DestroyRef);
  private readonly loadEngine = inject(WATERCOLOR_ENGINE_LOADER);
  private readonly webglPool = inject(WatercolorWebGLPool);

  private onTextRendered: (() => void) | null = null;

  constructor() {
    afterNextRender(() => {
      this.zone.runOutsideAngular(() => {
        this.setupDesktopLifecycle();
      });
    });

    afterRenderEffect(() => {
      this.text();
      this.zone.runOutsideAngular(() => {
        this.onTextRendered?.();
      });
    });
  }

  private setupDesktopLifecycle(): void {
    const media = window.matchMedia?.(DESKTOP_MOTION_QUERY);
    if (!media) {
      return;
    }

    const layer = this.layerRef().nativeElement;
    const label = this.labelRef().nativeElement;

    let destroyed = false;
    let initStarted = false;
    let initGeneration = 0;
    let isInViewport = false;
    let idleHandle = 0;
    let initRafHandle = 0;
    let animFrame = 0;
    let lastTimestamp = 0;
    let engine: WatercolorEngine | null = null;
    let resizeObserver: ResizeObserver | null = null;
    let intersectionObserver: IntersectionObserver | null = null;

    let isHovering = false;
    let hasPrevPointer = false;
    let prevX = 0;
    let prevY = 0;
    let colorPhase = 0;
    let settleRemaining = 0;
    let currentRadiusScale = 1;
    const pendingSplats: WatercolorSplat[] = [];

    const computeRadiusScale = (cssHeight: number): number => {
      const style = window.getComputedStyle(label);
      const fontSize = parseFloat(style.fontSize);
      const parsedLineHeight = parseFloat(style.lineHeight);
      const singleLineHeight =
        Number.isFinite(parsedLineHeight) && parsedLineHeight > 0
          ? parsedLineHeight
          : Number.isFinite(fontSize) && fontSize > 0
            ? fontSize * 1.15
            : cssHeight;
      if (!Number.isFinite(cssHeight) || cssHeight <= 0 || !Number.isFinite(singleLineHeight)) {
        return 1;
      }
      // Keep droplets proportional to one line of text on wrapped multi-line titles.
      return Math.max(0.32, Math.min(1, singleLineHeight / cssHeight));
    };

    const scheduleFrame = () => {
      if (!animFrame && engine && !destroyed) {
        animFrame = requestAnimationFrame(tick);
      }
    };

    const enqueueSplat = (
      x: number,
      y: number,
      dx: number,
      dy: number,
      radius: number,
      strength: number,
      phaseOffset = 0
    ) => {
      if (pendingSplats.length >= MAX_SPLATS_PER_FRAME) {
        pendingSplats.shift();
      }
      const [absorbR, absorbG, absorbB] = sampleWatercolorPigment(colorPhase + phaseOffset);
      pendingSplats.push({
        x,
        y,
        dx,
        dy,
        absorbR,
        absorbG,
        absorbB,
        radius: radius * currentRadiusScale,
        strength,
      });
      settleRemaining = SETTLE_SECONDS;
      scheduleFrame();
    };

    const tick = (now: number) => {
      animFrame = 0;
      if (!engine || destroyed) {
        return;
      }

      const dt = lastTimestamp ? Math.min(0.033, Math.max(0.004, (now - lastTimestamp) / 1000)) : 1 / 60;
      lastTimestamp = now;

      const batch = pendingSplats.splice(0, MAX_SPLATS_PER_FRAME);
      engine.step(dt, batch, isHovering);
      engine.render();

      if (!isHovering) {
        settleRemaining = Math.max(0, settleRemaining - dt);
      }

      if (isHovering || pendingSplats.length > 0 || settleRemaining > 0) {
        scheduleFrame();
      } else {
        lastTimestamp = 0;
      }
    };

    const syncMask = () => {
      if (!engine || destroyed) {
        return false;
      }
      const mask = rasterizeTextMask(label);
      if (!mask) {
        return false;
      }
      currentRadiusScale = computeRadiusScale(mask.cssHeight);
      engine.updateMask(mask.canvas, mask.pixelWidth, mask.pixelHeight);
      engine.render();
      return true;
    };

    const normalizedPointer = (event: PointerEvent): [number, number] | null => {
      const rect = layer.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) {
        return null;
      }
      const x = Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width));
      const y = Math.max(0, Math.min(1, (event.clientY - rect.top) / rect.height));
      return [x, y];
    };

    const poolHandle: WatercolorPoolHandle = {
      isVisible: () => isInViewport,
      isActive: () => isHovering || settleRemaining > 0 || pendingSplats.length > 0,
      evict: () => {
        teardownEngine();
      },
    };

    const touchWebGLPool = () => {
      if (engine && engine.backend !== FluidBackend.WebGPU) {
        this.webglPool.touch(poolHandle);
      }
    };

    const onPointerEnter = (event: PointerEvent) => {
      if (event.pointerType === 'touch' || destroyed || !media.matches) {
        return;
      }
      if (!engine) {
        startInitNow();
        return;
      }
      const pos = normalizedPointer(event);
      if (!pos) {
        return;
      }
      touchWebGLPool();
      isHovering = true;
      hasPrevPointer = true;
      prevX = pos[0];
      prevY = pos[1];
      colorPhase += 0.85;
      // Drop a gentle initial watercolor bloom where the brush enters the pool.
      enqueueSplat(pos[0], pos[1], 1.1, -0.45, 0.21, 0.42);
      enqueueSplat(pos[0], pos[1], -0.85, 0.55, 0.16, 0.28, 0.9);
    };

    const onPointerMove = (event: PointerEvent) => {
      if (event.pointerType === 'touch' || !engine) {
        return;
      }
      const pos = normalizedPointer(event);
      if (!pos) {
        return;
      }

      const [x, y] = pos;
      if (!hasPrevPointer) {
        onPointerEnter(event);
        return;
      }

      isHovering = true;
      const deltaX = x - prevX;
      const deltaY = y - prevY;
      const dist = Math.hypot(deltaX, deltaY);

      if (dist > 0.0008) {
        const steps = Math.max(1, Math.min(6, Math.ceil(dist / 0.022)));
        const forceX = Math.max(-14, Math.min(14, (deltaX / steps) * 78));
        const forceY = Math.max(-14, Math.min(14, (deltaY / steps) * 78));
        const radius = Math.max(0.11, Math.min(0.22, 0.13 + dist * 0.45));
        const strength = Math.max(0.16, Math.min(0.42, 0.22 + dist * 0.85)) / Math.sqrt(steps);

        for (let i = 1; i <= steps; i++) {
          const t = i / steps;
          colorPhase += (dist / steps) * 2.1;
          enqueueSplat(
            prevX + deltaX * t,
            prevY + deltaY * t,
            forceX,
            forceY,
            radius,
            strength
          );
        }
      }

      prevX = x;
      prevY = y;
    };

    const onPointerDown = (event: PointerEvent) => {
      if (event.pointerType === 'touch' || !engine) {
        return;
      }
      const pos = normalizedPointer(event);
      if (!pos) {
        return;
      }
      touchWebGLPool();
      colorPhase += 1.15;
      // Rich radial multi-drop watercolor burst on click.
      for (let i = 0; i < 3; i++) {
        const angle = (i * Math.PI * 2) / 3 + colorPhase;
        const speed = 4.2;
        enqueueSplat(
          pos[0],
          pos[1],
          Math.cos(angle) * speed,
          Math.sin(angle) * speed,
          0.22,
          0.46,
          i * 0.75
        );
      }
    };

    const onPointerLeave = () => {
      isHovering = false;
      hasPrevPointer = false;
      if (engine && settleRemaining > 0) {
        scheduleFrame();
      }
    };

    const attachPointerListeners = () => {
      layer.addEventListener('pointerenter', onPointerEnter);
      layer.addEventListener('pointermove', onPointerMove);
      layer.addEventListener('pointerdown', onPointerDown);
      layer.addEventListener('pointerleave', onPointerLeave);
      layer.addEventListener('pointercancel', onPointerLeave);
      window.addEventListener('blur', onPointerLeave);
    };

    const detachPointerListeners = () => {
      layer.removeEventListener('pointerenter', onPointerEnter);
      layer.removeEventListener('pointermove', onPointerMove);
      layer.removeEventListener('pointerdown', onPointerDown);
      layer.removeEventListener('pointerleave', onPointerLeave);
      layer.removeEventListener('pointercancel', onPointerLeave);
      window.removeEventListener('blur', onPointerLeave);
    };

    const teardownEngine = () => {
      initGeneration += 1;
      initStarted = false;
      if (idleHandle && typeof window.cancelIdleCallback === 'function') {
        window.cancelIdleCallback(idleHandle);
      }
      idleHandle = 0;
      if (initRafHandle) {
        cancelAnimationFrame(initRafHandle);
        initRafHandle = 0;
      }
      if (animFrame) {
        cancelAnimationFrame(animFrame);
        animFrame = 0;
      }
      lastTimestamp = 0;
      isHovering = false;
      hasPrevPointer = false;
      settleRemaining = 0;
      pendingSplats.length = 0;

      resizeObserver?.disconnect();
      resizeObserver = null;

      this.webglPool.unregister(poolHandle);
      const hadEngine = engine !== null;
      engine?.destroy();
      engine = null;

      if (!destroyed && (hadEngine || this.ready() || this.backend() !== null)) {
        this.zone.run(() => {
          if (hadEngine) {
            this.canvasParity.update((parity) => !parity);
          }
          if (this.ready() || this.backend() !== null) {
            this.ready.set(false);
            this.backend.set(null);
          }
        });
      }
    };

    const teardownAll = () => {
      intersectionObserver?.disconnect();
      intersectionObserver = null;
      isInViewport = false;
      detachPointerListeners();
      teardownEngine();
    };

    const initializeSim = async () => {
      const generation = initGeneration;
      if (destroyed || !media.matches) {
        initStarted = false;
        return;
      }

      if (document.fonts?.ready) {
        try {
          await document.fonts.ready;
        } catch {
          // Proceed with system font metrics if FontFaceSet rejects.
        }
      }

      if (destroyed || !media.matches || generation !== initGeneration) {
        return;
      }

      const canvas = this.canvasRef()?.nativeElement;
      if (!canvas) {
        initStarted = false;
        return;
      }

      const initialMask = rasterizeTextMask(label);
      if (!initialMask) {
        initStarted = false;
        return;
      }

      let createEngine: WatercolorEngineCreator;
      try {
        createEngine = await this.loadEngine();
      } catch {
        initStarted = false;
        return;
      }

      if (destroyed || !media.matches || generation !== initGeneration) {
        return;
      }

      const aspect = initialMask.cssWidth / Math.max(1, initialMask.cssHeight);
      const simHeight = Math.max(48, Math.min(128, Math.round(SIM_WIDTH / Math.max(aspect, 1.4))));
      const created = await createEngine(canvas, SIM_WIDTH, simHeight);

      if (!created) {
        return;
      }

      if (destroyed || !media.matches || generation !== initGeneration) {
        created.destroy();
        return;
      }

      engine = created;
      if (created.backend !== FluidBackend.WebGPU) {
        this.webglPool.register(poolHandle);
      }

      if (!syncMask()) {
        teardownEngine();
        return;
      }

      if (typeof ResizeObserver !== 'undefined') {
        resizeObserver = new ResizeObserver(() => {
          syncMask();
        });
        resizeObserver.observe(label);
      }

      this.zone.run(() => {
        this.backend.set(created.backend);
        this.ready.set(true);
      });
    };

    const startInitNow = () => {
      if (engine || destroyed || !media.matches) {
        return;
      }
      if (idleHandle && typeof window.cancelIdleCallback === 'function') {
        window.cancelIdleCallback(idleHandle);
        idleHandle = 0;
        void initializeSim();
        return;
      }
      if (initRafHandle) {
        cancelAnimationFrame(initRafHandle);
        initRafHandle = 0;
        void initializeSim();
        return;
      }
      if (!initStarted) {
        initStarted = true;
        void initializeSim();
      }
    };

    const scheduleInit = () => {
      if (initStarted || engine || destroyed || !media.matches) {
        return;
      }
      initStarted = true;

      if (typeof window.requestIdleCallback === 'function') {
        idleHandle = window.requestIdleCallback(
          () => {
            idleHandle = 0;
            void initializeSim();
          },
          { timeout: 600 }
        );
      } else {
        initRafHandle = requestAnimationFrame(() => {
          initRafHandle = 0;
          void initializeSim();
        });
      }
    };

    this.onTextRendered = () => {
      if (destroyed || !media.matches) {
        return;
      }
      if (engine) {
        syncMask();
      } else if (isInViewport && !initStarted) {
        scheduleInit();
      }
    };

    const configure = () => {
      if (!media.matches) {
        teardownAll();
        return;
      }

      attachPointerListeners();

      if (typeof IntersectionObserver !== 'undefined') {
        if (!intersectionObserver) {
          intersectionObserver = new IntersectionObserver(
            (entries) => {
              isInViewport = entries.some((entry) => entry.isIntersecting);
              if (isInViewport && !engine && !initStarted) {
                scheduleInit();
              }
            },
            { rootMargin: VIEWPORT_ROOT_MARGIN }
          );
          intersectionObserver.observe(layer);
        }
      } else {
        isInViewport = true;
        scheduleInit();
      }
    };

    configure();
    media.addEventListener('change', configure);

    this.destroyRef.onDestroy(() => {
      destroyed = true;
      this.onTextRendered = null;
      media.removeEventListener('change', configure);
      teardownAll();
    });
  }
}
