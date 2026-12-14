import { afterNextRender, DestroyRef, ElementRef, inject, NgZone } from '@angular/core';

export interface ArtMotion {
  // Position relative to the image, from -1 to 1. Drag trails a quick sweep.
  x: number;
  y: number;
  dragX: number;
  dragY: number;
  strength: number;
}

export interface ArtMotionOptions {
  readonly withinHostBounds?: boolean;
  readonly excludeSelector?: string;
}

type Draw = (motion: ArtMotion) => void;

// The link or hero receives events even where copy overlaps the illustration.
// Keep animation frames out of Angular change detection, including on long lists.
export function useArtMotion(
  surface: 'a' | 'section',
  prepare: (svg: SVGSVGElement) => Draw,
  options: ArtMotionOptions = {}
) {
  const host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  const zone = inject(NgZone);
  const destroy = inject(DestroyRef);

  afterNextRender(() => zone.runOutsideAngular(() => {
    const target = host.closest(surface) ?? host;
    const media = window.matchMedia?.('(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)');
    if (!media) return;

    let draw: Draw | undefined;
    let frame = 0;
    let last = 0;
    let active = false;
    let aimX = 0, aimY = 0;
    const motion: ArtMotion = { x: 0, y: 0, dragX: 0, dragY: 0, strength: 0 };

    function schedule() {
      if (!frame) frame = requestAnimationFrame(tick);
    }

    function tick(now: number) {
      frame = 0;
      const dt = last ? Math.min(50, now - last) : 16;
      last = now;
      const follow = 1 - Math.exp(-dt / 43);
      const decay = Math.exp(-dt / 115);
      const dx = (aimX - motion.x) * follow;
      const dy = (aimY - motion.y) * follow;
      motion.x += dx;
      motion.y += dy;
      motion.dragX = motion.dragX * decay + dx;
      motion.dragY = motion.dragY * decay + dy;
      const amount = active ? 1 : 0;
      motion.strength += (amount - motion.strength) * (1 - Math.exp(-dt / (active ? 80 : 105)));

      if (Math.max(Math.abs(amount - motion.strength), Math.abs(motion.dragX),
                   Math.abs(motion.dragY), Math.abs(dx), Math.abs(dy)) > .002) {
        schedule();
      } else {
        last = 0;
        Object.assign(motion, { x: aimX, y: aimY, dragX: 0, dragY: 0, strength: amount });
      }
      draw!(motion);
    }

    function move(event: PointerEvent) {
      if (event.pointerType !== 'mouse') return;
      if (
        options.excludeSelector &&
        event.target instanceof Element &&
        event.target.closest(options.excludeSelector)
      ) {
        leave();
        return;
      }
      const { left, top, width, height } = host.getBoundingClientRect();
      if (!width || !height) return;
      if (
        options.withinHostBounds &&
        (event.clientX < left ||
          event.clientX > left + width ||
          event.clientY < top ||
          event.clientY > top + height)
      ) {
        leave();
        return;
      }
      aimX = Math.max(-1, Math.min(1, 2 * (event.clientX - left) / width - 1));
      aimY = Math.max(-1, Math.min(1, 2 * (event.clientY - top) / height - 1));
      if (!active) {
        draw ??= prepare(host.querySelector('svg')!);
        if (!motion.strength) {
          motion.x = aimX;
          motion.y = aimY;
        }
        active = true;
        window.addEventListener('blur', reset);
      }
      schedule();
    }

    function leave() {
      if (!active) return;
      active = false;
      window.removeEventListener('blur', reset);
      schedule();
    }

    function reset() {
      active = false;
      window.removeEventListener('blur', reset);
      if (frame) cancelAnimationFrame(frame);
      frame = last = 0;
      motion.strength = motion.dragX = motion.dragY = 0;
      draw?.(motion);
    }

    function disconnect() {
      target.removeEventListener('pointerenter', move);
      target.removeEventListener('pointermove', move);
      target.removeEventListener('pointerleave', leave);
      target.removeEventListener('pointercancel', leave);
      reset();
    }

    function configure() {
      if (!media.matches) return disconnect();
      target.addEventListener('pointerenter', move);
      target.addEventListener('pointermove', move);
      target.addEventListener('pointerleave', leave);
      target.addEventListener('pointercancel', leave);
    }

    configure();
    media.addEventListener('change', configure);
    destroy.onDestroy(() => {
      media.removeEventListener('change', configure);
      disconnect();
    });
  }));
}
