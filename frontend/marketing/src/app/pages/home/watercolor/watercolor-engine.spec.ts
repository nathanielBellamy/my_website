import { rasterizeTextMask } from './text-mask';
import { createWatercolorEngine } from './watercolor-engine';
import {
  FluidBackend,
  sampleWatercolorPigment,
  WATERCOLOR_PALETTE,
  WatercolorEngine,
} from './watercolor-types';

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
});
