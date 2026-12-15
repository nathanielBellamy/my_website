import { createWebGLEngine } from './webgl-engine';
import { createWebGPUEngine } from './webgpu-engine';
import { WatercolorEngine } from './watercolor-types';

export interface EngineFactories {
  readonly webgpu: typeof createWebGPUEngine;
  readonly webgl: typeof createWebGLEngine;
}

const DEFAULT_FACTORIES: EngineFactories = {
  webgpu: createWebGPUEngine,
  webgl: createWebGLEngine,
};

export async function createWatercolorEngine(
  canvas: HTMLCanvasElement,
  simWidth: number,
  simHeight: number,
  factories: EngineFactories = DEFAULT_FACTORIES
): Promise<WatercolorEngine | null> {
  const webgpuEngine = await factories.webgpu(canvas, simWidth, simHeight);
  if (webgpuEngine) {
    return webgpuEngine;
  }

  return factories.webgl(canvas, simWidth, simHeight);
}
