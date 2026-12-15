import { Injectable } from '@angular/core';

export const MAX_ACTIVE_WEBGL_ENGINES = 5;

export interface WatercolorPoolHandle {
  isVisible(): boolean;
  isActive(): boolean;
  evict(): void;
}

// Bounds the number of live WebGL contexts across multi-heading pages so we never
// hit browser WebGL context limits (typically 8–16 contexts per tab).
@Injectable({ providedIn: 'root' })
export class WatercolorWebGLPool {
  private readonly handles: WatercolorPoolHandle[] = [];
  private maxActive = MAX_ACTIVE_WEBGL_ENGINES;

  setMaxActive(limit: number): void {
    this.maxActive = Math.max(1, limit);
  }

  register(handle: WatercolorPoolHandle): void {
    this.touch(handle);
    this.evictOverflow(handle);
  }

  touch(handle: WatercolorPoolHandle): void {
    const idx = this.handles.indexOf(handle);
    if (idx >= 0) {
      this.handles.splice(idx, 1);
    }
    this.handles.push(handle);
  }

  unregister(handle: WatercolorPoolHandle): void {
    const idx = this.handles.indexOf(handle);
    if (idx >= 0) {
      this.handles.splice(idx, 1);
    }
  }

  size(): number {
    return this.handles.length;
  }

  private evictOverflow(keep: WatercolorPoolHandle): void {
    while (this.handles.length > this.maxActive) {
      const candidate =
        this.handles.find((h) => h !== keep && !h.isVisible() && !h.isActive()) ??
        this.handles.find((h) => h !== keep && !h.isVisible()) ??
        this.handles.find((h) => h !== keep && !h.isActive()) ??
        this.handles.find((h) => h !== keep);
      if (!candidate) {
        break;
      }
      this.unregister(candidate);
      candidate.evict();
    }
  }
}
