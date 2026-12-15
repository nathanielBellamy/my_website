export enum FluidBackend {
  WebGPU = 'webgpu',
  WebGL2 = 'webgl2',
  WebGL1 = 'webgl1',
}

export interface WatercolorSplat {
  readonly x: number;
  readonly y: number;
  readonly dx: number;
  readonly dy: number;
  readonly absorbR: number;
  readonly absorbG: number;
  readonly absorbB: number;
  readonly radius: number;
  readonly strength: number;
}

export interface WatercolorEngine {
  readonly backend: FluidBackend;
  updateMask(maskCanvas: HTMLCanvasElement, pixelWidth: number, pixelHeight: number): void;
  step(dt: number, splats: readonly WatercolorSplat[], isHovering: boolean): void;
  render(): void;
  destroy(): void;
}

export const MAX_SPLATS_PER_FRAME = 16;

// Site accent colors converted to Beer-Lambert optical absorption coefficients K = -ln(rgb)
// so dropping pigments onto pure #f6f8fb white produces the exact site hues and mixes
// subtractively like real watercolor in clear water.
export interface WatercolorSwatch {
  readonly name: string;
  readonly hex: string;
  readonly absorption: readonly [number, number, number];
}

function rgbToAbsorption(r: number, g: number, b: number): readonly [number, number, number] {
  const floor = 0.14;
  return [
    -Math.log(Math.max(r / 255, floor)),
    -Math.log(Math.max(g / 255, floor)),
    -Math.log(Math.max(b / 255, floor)),
  ];
}

// Harmonized directly with styles.css, wave.component.ts, and entry-card.component.css tones.
export const WATERCOLOR_PALETTE: readonly WatercolorSwatch[] = [
  { name: 'mint', hex: '#53f8be', absorption: rgbToAbsorption(0x53, 0xf8, 0xbe) },
  { name: 'aqua', hex: '#5effe8', absorption: rgbToAbsorption(0x5e, 0xff, 0xe8) },
  { name: 'azure', hex: '#51acff', absorption: rgbToAbsorption(0x51, 0xac, 0xff) },
  { name: 'iris', hex: '#aa83ff', absorption: rgbToAbsorption(0xaa, 0x83, 0xff) },
  { name: 'orchid', hex: '#f399c8', absorption: rgbToAbsorption(0xf3, 0x99, 0xc8) },
  { name: 'apricot', hex: '#fb923c', absorption: rgbToAbsorption(0xfb, 0x92, 0x3c) },
];

export function sampleWatercolorPigment(phase: number): readonly [number, number, number] {
  const count = WATERCOLOR_PALETTE.length;
  const wrapped = ((phase % count) + count) % count;
  const indexA = Math.floor(wrapped);
  const indexB = (indexA + 1) % count;
  const t = wrapped - indexA;
  const smoothT = t * t * (3 - 2 * t);
  const a = WATERCOLOR_PALETTE[indexA].absorption;
  const b = WATERCOLOR_PALETTE[indexB].absorption;

  return [
    a[0] + (b[0] - a[0]) * smoothT,
    a[1] + (b[1] - a[1]) * smoothT,
    a[2] + (b[2] - a[2]) * smoothT,
  ];
}

// Minimal WebGPU DOM interfaces to avoid requiring external @webgpu/types packages.
export interface GPUAdapterLike {
  requestDevice(): Promise<GPUDeviceLike | null>;
}

export interface GPUQueueLike {
  writeBuffer(buffer: GPUBufferLike, bufferOffset: number, data: ArrayBufferView): void;
  copyExternalImageToTexture(
    source: { source: HTMLCanvasElement },
    destination: { texture: GPUTextureLike },
    copySize: [number, number]
  ): void;
  submit(commandBuffers: unknown[]): void;
}

export interface GPUBufferLike {
  destroy(): void;
}

export interface GPUTextureViewLike {}

export interface GPUTextureLike {
  createView(): GPUTextureViewLike;
  destroy(): void;
}

export interface GPUSamplerLike {}

export interface GPUShaderModuleLike {}

export interface GPUComputePipelineLike {
  getBindGroupLayout(index: number): unknown;
}

export interface GPURenderPipelineLike {
  getBindGroupLayout(index: number): unknown;
}

export interface GPUBindGroupLike {}

export interface GPUComputePassEncoderLike {
  setPipeline(pipeline: GPUComputePipelineLike): void;
  setBindGroup(index: number, bindGroup: GPUBindGroupLike): void;
  dispatchWorkgroups(x: number, y?: number, z?: number): void;
  end(): void;
}

export interface GPURenderPassEncoderLike {
  setPipeline(pipeline: GPURenderPipelineLike): void;
  setBindGroup(index: number, bindGroup: GPUBindGroupLike): void;
  draw(vertexCount: number): void;
  end(): void;
}

export interface GPUCommandEncoderLike {
  beginComputePass(): GPUComputePassEncoderLike;
  beginRenderPass(descriptor: unknown): GPURenderPassEncoderLike;
  finish(): unknown;
}

export interface GPUDeviceLike {
  readonly queue: GPUQueueLike;
  readonly lost?: Promise<unknown>;
  pushErrorScope(filter: 'validation' | 'out-of-memory' | 'internal'): void;
  popErrorScope(): Promise<{ message: string } | null>;
  createShaderModule(descriptor: { code: string }): GPUShaderModuleLike;
  createBuffer(descriptor: { size: number; usage: number }): GPUBufferLike;
  createTexture(descriptor: {
    size: [number, number];
    format: string;
    usage: number;
  }): GPUTextureLike;
  createSampler(descriptor: {
    magFilter: string;
    minFilter: string;
    addressModeU: string;
    addressModeV: string;
  }): GPUSamplerLike;
  createComputePipeline(descriptor: unknown): GPUComputePipelineLike;
  createRenderPipeline(descriptor: unknown): GPURenderPipelineLike;
  createBindGroup(descriptor: unknown): GPUBindGroupLike;
  createCommandEncoder(): GPUCommandEncoderLike;
  destroy(): void;
}

export interface GPUCanvasContextLike {
  configure(config: { device: GPUDeviceLike; format: string; alphaMode: string }): void;
  unconfigure?(): void;
  getCurrentTexture(): GPUTextureLike;
}

export interface GPULike {
  requestAdapter(options?: { powerPreference?: string }): Promise<GPUAdapterLike | null>;
  getPreferredCanvasFormat(): string;
}
