import { rasterizeTextMask } from './text-mask';
import { createWatercolorEngine } from './watercolor-engine';
import { WatercolorPoolHandle, WatercolorWebGLPool } from './watercolor-pool';
import {
  FluidBackend,
  GPUCanvasContextLike,
  GPUDeviceLike,
  GPULike,
  sampleWatercolorPigment,
  WATERCOLOR_PALETTE,
  WatercolorEngine,
} from './watercolor-types';
import { createWebGLEngine } from './webgl-engine';
import { createWebGPUEngine, resetSharedWebGPURuntime } from './webgpu-engine';

function createStubEngine(backend: FluidBackend): WatercolorEngine {
  return {
    backend,
    updateMask: jest.fn(),
    step: jest.fn(),
    render: jest.fn(),
    destroy: jest.fn(),
  };
}

describe('watercolor fluid engine utilities', () => {
  afterEach(() => {
    resetSharedWebGPURuntime();
    jest.restoreAllMocks();
  });

  it('prefers WebGPU when available and does not invoke WebGL fallback', async () => {
    const canvas = document.createElement('canvas');
    const webgpuEngine = createStubEngine(FluidBackend.WebGPU);
    const webgpu = jest.fn().mockResolvedValue(webgpuEngine);
    const webgl = jest.fn().mockReturnValue(createStubEngine(FluidBackend.WebGL2));

    const result = await createWatercolorEngine(canvas, 256, 64, { webgpu, webgl });

    expect(result).toBe(webgpuEngine);
    expect(webgpu).toHaveBeenCalledWith(canvas, 256, 64);
    expect(webgl).not.toHaveBeenCalled();
  });

  it('falls back to WebGL when WebGPU is unavailable', async () => {
    const canvas = document.createElement('canvas');
    const webglEngine = createStubEngine(FluidBackend.WebGL2);
    const webgpu = jest.fn().mockResolvedValue(null);
    const webgl = jest.fn().mockReturnValue(webglEngine);

    const result = await createWatercolorEngine(canvas, 256, 64, { webgpu, webgl });

    expect(result).toBe(webglEngine);
    expect(webgpu).toHaveBeenCalledTimes(1);
    expect(webgl).toHaveBeenCalledWith(canvas, 256, 64);
  });

  it('returns null gracefully when neither WebGPU nor WebGL is available', async () => {
    const canvas = document.createElement('canvas');
    const result = await createWatercolorEngine(canvas, 256, 64, {
      webgpu: jest.fn().mockResolvedValue(null),
      webgl: jest.fn().mockReturnValue(null),
    });

    expect(result).toBeNull();
  });

  it('samples site-harmonized Beer-Lambert pigment absorptions smoothly across phase wrap', () => {
    expect(WATERCOLOR_PALETTE.map((s) => s.hex)).toEqual([
      '#53f8be',
      '#5effe8',
      '#51acff',
      '#aa83ff',
      '#f399c8',
      '#fb923c',
    ]);

    const start = sampleWatercolorPigment(0);
    const wrapped = sampleWatercolorPigment(WATERCOLOR_PALETTE.length);
    const negative = sampleWatercolorPigment(-WATERCOLOR_PALETTE.length);

    expect(start).toEqual(wrapped);
    expect(start).toEqual(negative);
    for (const channel of start) {
      expect(channel).toBeGreaterThanOrEqual(0);
      expect(Number.isFinite(channel)).toBe(true);
    }

    const blended = sampleWatercolorPigment(0.5);
    expect(blended[0]).toBeGreaterThan(0);
    expect(blended[1]).toBeGreaterThanOrEqual(0);
    expect(blended[2]).toBeGreaterThan(0);
  });

  it('returns null from rasterizeTextMask when element has zero bounds', () => {
    const el = document.createElement('span');
    el.textContent = 'Nate Schieber';
    jest.spyOn(el, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 0, 0));

    expect(rasterizeTextMask(el, 2)).toBeNull();
  });

  it('rasterizes text into a DPR-scaled offscreen canvas when 2d context is available', () => {
    const el = document.createElement('span');
    el.textContent = 'Nate Schieber';
    jest.spyOn(el, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 400, 80));

    const fillText = jest.fn();
    const scale = jest.fn();
    const mockCtx = {
      scale,
      fillText,
      measureText: jest.fn().mockReturnValue({
        fontBoundingBoxAscent: 60,
        fontBoundingBoxDescent: 16,
      }),
      font: '',
      fillStyle: '',
      textAlign: 'left',
      textBaseline: 'alphabetic',
    };
    jest
      .spyOn(HTMLCanvasElement.prototype, 'getContext')
      .mockReturnValue(mockCtx as unknown as CanvasRenderingContext2D);

    const mask = rasterizeTextMask(el, 2);

    expect(mask).not.toBeNull();
    expect(mask!.pixelWidth).toBe(800);
    expect(mask!.pixelHeight).toBe(160);
    expect(scale).toHaveBeenCalledWith(2, 2);
    expect(fillText).toHaveBeenCalled();
  });

  describe('WatercolorWebGLPool', () => {
    function createHandle(visible: boolean, active: boolean) {
      let currentVisible = visible;
      let currentActive = active;
      const evict = jest.fn();
      const handle: WatercolorPoolHandle = {
        isVisible: () => currentVisible,
        isActive: () => currentActive,
        evict,
      };
      return {
        handle,
        evict,
        setVisible: (v: boolean) => {
          currentVisible = v;
        },
        setActive: (a: boolean) => {
          currentActive = a;
        },
      };
    }

    it('evicts the least-recently-used off-screen idle handle first when over capacity', () => {
      const pool = new WatercolorWebGLPool();
      pool.setMaxActive(2);

      const navbar = createHandle(true, false);
      const offscreenOld = createHandle(false, false);
      const onscreenNew = createHandle(true, false);

      pool.register(navbar.handle);
      pool.register(offscreenOld.handle);
      pool.register(onscreenNew.handle);

      expect(offscreenOld.evict).toHaveBeenCalledTimes(1);
      expect(navbar.evict).not.toHaveBeenCalled();
      expect(onscreenNew.evict).not.toHaveBeenCalled();
      expect(pool.size()).toBe(2);
    });

    it('respects LRU touch order when choosing between equal eviction candidates', () => {
      const pool = new WatercolorWebGLPool();
      pool.setMaxActive(2);

      const first = createHandle(false, false);
      const second = createHandle(false, false);
      const third = createHandle(true, false);

      pool.register(first.handle);
      pool.register(second.handle);
      // Touching first makes second the least-recently-used candidate.
      pool.touch(first.handle);
      pool.register(third.handle);

      expect(second.evict).toHaveBeenCalledTimes(1);
      expect(first.evict).not.toHaveBeenCalled();
      expect(pool.size()).toBe(2);
    });
  });

  describe('WebGPU validation, shared device reuse, and canvas context-lock safety', () => {
    const originalGpuDescriptor = Object.getOwnPropertyDescriptor(navigator, 'gpu');

    afterEach(() => {
      resetSharedWebGPURuntime();
      if (originalGpuDescriptor) {
        Object.defineProperty(navigator, 'gpu', originalGpuDescriptor);
      } else {
        delete (navigator as unknown as Record<string, unknown>)['gpu'];
      }
    });

    function installMockWebGPU(validationError: { message: string } | null) {
      const shaderSources: string[] = [];
      const device: GPUDeviceLike = {
        queue: {
          writeBuffer: jest.fn(),
          copyExternalImageToTexture: jest.fn(),
          submit: jest.fn(),
        },
        pushErrorScope: jest.fn(),
        popErrorScope: jest.fn().mockResolvedValue(validationError),
        createShaderModule: jest.fn(({ code }) => {
          shaderSources.push(code);
          return {};
        }),
        createBuffer: jest.fn(() => ({ destroy: jest.fn() })),
        createTexture: jest.fn(() => ({ createView: jest.fn(() => ({})), destroy: jest.fn() })),
        createSampler: jest.fn(() => ({})),
        createComputePipeline: jest.fn(() => ({ getBindGroupLayout: jest.fn(() => ({})) })),
        createRenderPipeline: jest.fn(() => ({ getBindGroupLayout: jest.fn(() => ({})) })),
        createBindGroup: jest.fn(() => ({})),
        createCommandEncoder: jest.fn(() => ({
          beginComputePass: jest.fn(),
          beginRenderPass: jest.fn(),
          finish: jest.fn(),
        })),
        destroy: jest.fn(),
      };

      const adapter = {
        requestDevice: jest.fn().mockResolvedValue(device),
      };

      const gpu: GPULike = {
        requestAdapter: jest.fn().mockResolvedValue(adapter),
        getPreferredCanvasFormat: jest.fn().mockReturnValue('bgra8unorm'),
      };

      Object.defineProperty(navigator, 'gpu', {
        configurable: true,
        writable: true,
        value: gpu,
      });

      return { gpu, adapter, device, shaderSources };
    }

    it('does not lock the canvas to webgpu when pipeline validation fails, allowing WebGL fallback', async () => {
      const warnSpy = jest.spyOn(console, 'warn').mockImplementation(() => {});
      const { device } = installMockWebGPU({ message: 'synthetic validation error' });

      const canvas = document.createElement('canvas');
      let lockedContextType = '';
      const getContextSpy = jest
        .spyOn(canvas, 'getContext')
        .mockImplementation(((type: string) => {
          if (lockedContextType && lockedContextType !== type) {
            return null;
          }
          lockedContextType = type;
          return { configure: jest.fn(), getCurrentTexture: jest.fn() };
        }) as unknown as typeof canvas.getContext);

      const webglEngine = createStubEngine(FluidBackend.WebGL2);
      const webglFactory = jest.fn((targetCanvas: HTMLCanvasElement) => {
        const glCtx = targetCanvas.getContext('webgl2');
        return glCtx ? webglEngine : null;
      });

      const result = await createWatercolorEngine(canvas, 256, 64, {
        webgpu: createWebGPUEngine,
        webgl: webglFactory,
      });

      expect(result).toBe(webglEngine);
      expect(device.destroy).toHaveBeenCalledTimes(1);
      expect(warnSpy).toHaveBeenCalled();
      expect(getContextSpy).not.toHaveBeenCalledWith('webgpu');
      expect(getContextSpy).toHaveBeenCalledWith('webgl2');
      expect(lockedContextType).toBe('webgl2');
    });

    it('shares one GPUDevice and compiled pipelines across canvases without destroying the device on instance teardown', async () => {
      const { gpu, adapter, device, shaderSources } = installMockWebGPU(null);
      const callOrder: string[] = [];

      (device.popErrorScope as jest.Mock).mockImplementation(async () => {
        callOrder.push('popErrorScope');
        return null;
      });

      const makeCanvasWithContext = () => {
        const gpuContext: GPUCanvasContextLike = {
          configure: jest.fn(() => {
            callOrder.push('configure');
          }),
          unconfigure: jest.fn(),
          getCurrentTexture: jest.fn(() => ({ createView: jest.fn(() => ({})), destroy: jest.fn() })),
        };
        const canvas = document.createElement('canvas');
        jest.spyOn(canvas, 'getContext').mockImplementation(((type: string) => {
          callOrder.push(`getContext:${type}`);
          return type === 'webgpu' ? gpuContext : null;
        }) as unknown as typeof canvas.getContext);
        return { canvas, gpuContext };
      };

      const first = makeCanvasWithContext();
      const second = makeCanvasWithContext();

      const engine1 = await createWebGPUEngine(first.canvas, 256, 64);
      const engine2 = await createWebGPUEngine(second.canvas, 256, 64);

      expect(engine1).not.toBeNull();
      expect(engine2).not.toBeNull();
      expect(engine1!.backend).toBe(FluidBackend.WebGPU);
      expect(engine2!.backend).toBe(FluidBackend.WebGPU);
      expect(callOrder.slice(0, 3)).toEqual(['popErrorScope', 'getContext:webgpu', 'configure']);
      expect(gpu.requestAdapter).toHaveBeenCalledTimes(1);
      expect(adapter.requestDevice).toHaveBeenCalledTimes(1);
      expect(shaderSources.length).toBe(11);
      for (const wgsl of shaderSources) {
        expect(wgsl).not.toMatch(/\bmeta\b/);
      }

      // Destroying one heading releases its canvas context and textures while keeping the shared device alive.
      engine1!.destroy();
      expect(first.gpuContext.unconfigure).toHaveBeenCalledTimes(1);
      expect(device.destroy).not.toHaveBeenCalled();

      engine2!.destroy();
      expect(second.gpuContext.unconfigure).toHaveBeenCalledTimes(1);
      expect(device.destroy).not.toHaveBeenCalled();
    });

    it('does not attempt webgl1 context acquisition after webgl2 locks the canvas without float FBO extensions', () => {
      const canvas = document.createElement('canvas');
      const fakeGl2 = {
        RGBA16F: 0x881a,
        HALF_FLOAT: 0x140b,
        getExtension: jest.fn().mockReturnValue(null),
      };
      const getContextSpy = jest.spyOn(canvas, 'getContext').mockImplementation(((type: string) =>
        type === 'webgl2' ? fakeGl2 : null
      ) as unknown as typeof canvas.getContext);

      const result = createWebGLEngine(canvas, 256, 64);

      expect(result).toBeNull();
      expect(getContextSpy).toHaveBeenCalledWith('webgl2', expect.any(Object));
      expect(getContextSpy).not.toHaveBeenCalledWith('webgl', expect.any(Object));
    });
  });
});
