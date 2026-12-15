import {
  FluidBackend,
  GPUBindGroupLike,
  GPUCanvasContextLike,
  GPUComputePipelineLike,
  GPUDeviceLike,
  GPULike,
  GPURenderPipelineLike,
  GPUSamplerLike,
  GPUTextureLike,
  MAX_SPLATS_PER_FRAME,
  WatercolorEngine,
  WatercolorSplat,
} from './watercolor-types';

const GPU_BUFFER_USAGE_UNIFORM = 0x0040;
const GPU_BUFFER_USAGE_COPY_DST = 0x0008;
const GPU_TEXTURE_USAGE_COPY_DST = 0x0002;
const GPU_TEXTURE_USAGE_TEXTURE_BINDING = 0x0004;
const GPU_TEXTURE_USAGE_STORAGE_BINDING = 0x0008;
const GPU_TEXTURE_USAGE_RENDER_ATTACHMENT = 0x0010;

const PRESSURE_ITERATIONS = 14;
const WORKGROUP_SIZE = 8;

const WGSL_COMMON = /* wgsl */ `
struct FrameUniforms {
  grid: vec4<f32>,   // simW, simH, invW, invH
  sim: vec4<f32>,    // dt, velDamping, dyeDamping, vorticity
  extra: vec4<f32>,  // diffusion, aspect, splatCount, pressureScale
};

struct SplatData {
  posVel: vec4<f32>,    // x, y, dx, dy
  absorbRad: vec4<f32>, // absorbR, absorbG, absorbB, radius
  params: vec4<f32>,    // strength, 0, 0, 0
};

struct SplatBatch {
  splats: array<SplatData, ${MAX_SPLATS_PER_FRAME}>,
};

fn clampCoord(coord: vec2<i32>, size: vec2<i32>) -> vec2<i32> {
  return clamp(coord, vec2<i32>(0), size - vec2<i32>(1));
}
`;

const WGSL_SPLAT_VEL = /* wgsl */ `
${WGSL_COMMON}

@group(0) @binding(0) var<uniform> frame: FrameUniforms;
@group(0) @binding(1) var<uniform> batch: SplatBatch;
@group(0) @binding(2) var velIn: texture_2d<f32>;
@group(0) @binding(3) var velOut: texture_storage_2d<rgba16float, write>;

@compute @workgroup_size(${WORKGROUP_SIZE}, ${WORKGROUP_SIZE})
fn main(@builtin(global_invocation_id) id: vec3<u32>) {
  let size = vec2<i32>(i32(frame.grid.x), i32(frame.grid.y));
  let coord = vec2<i32>(i32(id.x), i32(id.y));
  if (coord.x >= size.x || coord.y >= size.y) { return; }

  let uv = (vec2<f32>(coord) + vec2<f32>(0.5)) * frame.grid.zw;
  var vel = textureLoad(velIn, coord, 0).xy;
  let count = u32(frame.extra.z);
  let aspect = frame.extra.y;

  for (var i = 0u; i < count; i = i + 1u) {
    let s = batch.splats[i];
    var diff = uv - s.posVel.xy;
    diff.x = diff.x * aspect;
    let r = max(s.absorbRad.w, 0.001);
    let falloff = exp(-dot(diff, diff) / (r * r));
    // Add directional brush push plus a subtle swirling cross-kick so slow hovers bloom.
    let perp = vec2<f32>(-diff.y, diff.x);
    let swirl = perp * (falloff * s.params.x * 1.35);
    vel = vel + s.posVel.zw * falloff + swirl;
  }

  let speed = length(vel);
  if (speed > 18.0) {
    vel = vel * (18.0 / speed);
  }
  textureStore(velOut, coord, vec4<f32>(vel, 0.0, 1.0));
}
`;

const WGSL_SPLAT_DYE = /* wgsl */ `
${WGSL_COMMON}

@group(0) @binding(0) var<uniform> frame: FrameUniforms;
@group(0) @binding(1) var<uniform> batch: SplatBatch;
@group(0) @binding(2) var dyeIn: texture_2d<f32>;
@group(0) @binding(3) var dyeOut: texture_storage_2d<rgba16float, write>;

@compute @workgroup_size(${WORKGROUP_SIZE}, ${WORKGROUP_SIZE})
fn main(@builtin(global_invocation_id) id: vec3<u32>) {
  let size = vec2<i32>(i32(frame.grid.x), i32(frame.grid.y));
  let coord = vec2<i32>(i32(id.x), i32(id.y));
  if (coord.x >= size.x || coord.y >= size.y) { return; }

  let uv = (vec2<f32>(coord) + vec2<f32>(0.5)) * frame.grid.zw;
  var dye = textureLoad(dyeIn, coord, 0);
  let count = u32(frame.extra.z);
  let aspect = frame.extra.y;

  for (var i = 0u; i < count; i = i + 1u) {
    let s = batch.splats[i];
    var diff = uv - s.posVel.xy;
    diff.x = diff.x * aspect;
    let r = max(s.absorbRad.w, 0.001);
    let dist2 = dot(diff, diff);
    // Soft watercolor drop profile with a gentle wet halo.
    let core = exp(-dist2 / (r * r));
    let halo = exp(-dist2 / (r * r * 2.6)) * 0.28;
    let drop = (core + halo) * s.params.x;
    dye = vec4<f32>(dye.rgb + s.absorbRad.xyz * drop, min(dye.a + drop * 0.75, 1.5));
  }

  // Soft-compress peak pigment absorption so overlapping strokes stay luminous.
  let compressed = dye.rgb / (vec3<f32>(1.0) + max(dye.rgb - vec3<f32>(1.6), vec3<f32>(0.0)) * 0.35);
  textureStore(dyeOut, coord, vec4<f32>(min(compressed, vec3<f32>(3.0)), dye.a));
}
`;

const WGSL_CURL = /* wgsl */ `
${WGSL_COMMON}

@group(0) @binding(0) var<uniform> frame: FrameUniforms;
@group(0) @binding(1) var velTex: texture_2d<f32>;
@group(0) @binding(2) var curlOut: texture_storage_2d<rgba16float, write>;

@compute @workgroup_size(${WORKGROUP_SIZE}, ${WORKGROUP_SIZE})
fn main(@builtin(global_invocation_id) id: vec3<u32>) {
  let size = vec2<i32>(i32(frame.grid.x), i32(frame.grid.y));
  let coord = vec2<i32>(i32(id.x), i32(id.y));
  if (coord.x >= size.x || coord.y >= size.y) { return; }

  let vL = textureLoad(velTex, clampCoord(coord - vec2<i32>(1, 0), size), 0).y;
  let vR = textureLoad(velTex, clampCoord(coord + vec2<i32>(1, 0), size), 0).y;
  let vT = textureLoad(velTex, clampCoord(coord - vec2<i32>(0, 1), size), 0).x;
  let vB = textureLoad(velTex, clampCoord(coord + vec2<i32>(0, 1), size), 0).x;

  let c = 0.5 * ((vR - vL) - (vB - vT));
  textureStore(curlOut, coord, vec4<f32>(c, 0.0, 0.0, 1.0));
}
`;

const WGSL_VORTICITY = /* wgsl */ `
${WGSL_COMMON}

@group(0) @binding(0) var<uniform> frame: FrameUniforms;
@group(0) @binding(1) var velIn: texture_2d<f32>;
@group(0) @binding(2) var curlTex: texture_2d<f32>;
@group(0) @binding(3) var velOut: texture_storage_2d<rgba16float, write>;

@compute @workgroup_size(${WORKGROUP_SIZE}, ${WORKGROUP_SIZE})
fn main(@builtin(global_invocation_id) id: vec3<u32>) {
  let size = vec2<i32>(i32(frame.grid.x), i32(frame.grid.y));
  let coord = vec2<i32>(i32(id.x), i32(id.y));
  if (coord.x >= size.x || coord.y >= size.y) { return; }

  let cL = abs(textureLoad(curlTex, clampCoord(coord - vec2<i32>(1, 0), size), 0).x);
  let cR = abs(textureLoad(curlTex, clampCoord(coord + vec2<i32>(1, 0), size), 0).x);
  let cT = abs(textureLoad(curlTex, clampCoord(coord - vec2<i32>(0, 1), size), 0).x);
  let cB = abs(textureLoad(curlTex, clampCoord(coord + vec2<i32>(0, 1), size), 0).x);
  let cC = textureLoad(curlTex, coord, 0).x;

  var grad = vec2<f32>(cB - cT, cL - cR);
  let len = length(grad) + 0.0001;
  grad = grad / len;

  let vel = textureLoad(velIn, coord, 0).xy + grad * (cC * frame.sim.w * frame.sim.x);
  textureStore(velOut, coord, vec4<f32>(vel, 0.0, 1.0));
}
`;

const WGSL_DIVERGENCE = /* wgsl */ `
${WGSL_COMMON}

@group(0) @binding(0) var<uniform> frame: FrameUniforms;
@group(0) @binding(1) var velTex: texture_2d<f32>;
@group(0) @binding(2) var divOut: texture_storage_2d<rgba16float, write>;

@compute @workgroup_size(${WORKGROUP_SIZE}, ${WORKGROUP_SIZE})
fn main(@builtin(global_invocation_id) id: vec3<u32>) {
  let size = vec2<i32>(i32(frame.grid.x), i32(frame.grid.y));
  let coord = vec2<i32>(i32(id.x), i32(id.y));
  if (coord.x >= size.x || coord.y >= size.y) { return; }

  let c = textureLoad(velTex, coord, 0).xy;
  var vL = textureLoad(velTex, clampCoord(coord - vec2<i32>(1, 0), size), 0).x;
  var vR = textureLoad(velTex, clampCoord(coord + vec2<i32>(1, 0), size), 0).x;
  var vT = textureLoad(velTex, clampCoord(coord - vec2<i32>(0, 1), size), 0).y;
  var vB = textureLoad(velTex, clampCoord(coord + vec2<i32>(0, 1), size), 0).y;

  if (coord.x == 0) { vL = -c.x; }
  if (coord.x == size.x - 1) { vR = -c.x; }
  if (coord.y == 0) { vT = -c.y; }
  if (coord.y == size.y - 1) { vB = -c.y; }

  let div = 0.5 * ((vR - vL) + (vB - vT));
  textureStore(divOut, coord, vec4<f32>(div, 0.0, 0.0, 1.0));
}
`;

const WGSL_CLEAR_PRESSURE = /* wgsl */ `
${WGSL_COMMON}

@group(0) @binding(0) var<uniform> frame: FrameUniforms;
@group(0) @binding(1) var pIn: texture_2d<f32>;
@group(0) @binding(2) var pOut: texture_storage_2d<rgba16float, write>;

@compute @workgroup_size(${WORKGROUP_SIZE}, ${WORKGROUP_SIZE})
fn main(@builtin(global_invocation_id) id: vec3<u32>) {
  let size = vec2<i32>(i32(frame.grid.x), i32(frame.grid.y));
  let coord = vec2<i32>(i32(id.x), i32(id.y));
  if (coord.x >= size.x || coord.y >= size.y) { return; }

  let p = textureLoad(pIn, coord, 0).x * frame.extra.w;
  textureStore(pOut, coord, vec4<f32>(p, 0.0, 0.0, 1.0));
}
`;

const WGSL_PRESSURE = /* wgsl */ `
${WGSL_COMMON}

@group(0) @binding(0) var<uniform> frame: FrameUniforms;
@group(0) @binding(1) var pIn: texture_2d<f32>;
@group(0) @binding(2) var divTex: texture_2d<f32>;
@group(0) @binding(3) var pOut: texture_storage_2d<rgba16float, write>;

@compute @workgroup_size(${WORKGROUP_SIZE}, ${WORKGROUP_SIZE})
fn main(@builtin(global_invocation_id) id: vec3<u32>) {
  let size = vec2<i32>(i32(frame.grid.x), i32(frame.grid.y));
  let coord = vec2<i32>(i32(id.x), i32(id.y));
  if (coord.x >= size.x || coord.y >= size.y) { return; }

  let pL = textureLoad(pIn, clampCoord(coord - vec2<i32>(1, 0), size), 0).x;
  let pR = textureLoad(pIn, clampCoord(coord + vec2<i32>(1, 0), size), 0).x;
  let pT = textureLoad(pIn, clampCoord(coord - vec2<i32>(0, 1), size), 0).x;
  let pB = textureLoad(pIn, clampCoord(coord + vec2<i32>(0, 1), size), 0).x;
  let div = textureLoad(divTex, coord, 0).x;

  let p = (pL + pR + pT + pB - div) * 0.25;
  textureStore(pOut, coord, vec4<f32>(p, 0.0, 0.0, 1.0));
}
`;

const WGSL_GRADIENT_SUBTRACT = /* wgsl */ `
${WGSL_COMMON}

@group(0) @binding(0) var<uniform> frame: FrameUniforms;
@group(0) @binding(1) var velIn: texture_2d<f32>;
@group(0) @binding(2) var pTex: texture_2d<f32>;
@group(0) @binding(3) var velOut: texture_storage_2d<rgba16float, write>;

@compute @workgroup_size(${WORKGROUP_SIZE}, ${WORKGROUP_SIZE})
fn main(@builtin(global_invocation_id) id: vec3<u32>) {
  let size = vec2<i32>(i32(frame.grid.x), i32(frame.grid.y));
  let coord = vec2<i32>(i32(id.x), i32(id.y));
  if (coord.x >= size.x || coord.y >= size.y) { return; }

  let pL = textureLoad(pTex, clampCoord(coord - vec2<i32>(1, 0), size), 0).x;
  let pR = textureLoad(pTex, clampCoord(coord + vec2<i32>(1, 0), size), 0).x;
  let pT = textureLoad(pTex, clampCoord(coord - vec2<i32>(0, 1), size), 0).x;
  let pB = textureLoad(pTex, clampCoord(coord + vec2<i32>(0, 1), size), 0).x;

  let vel = textureLoad(velIn, coord, 0).xy - 0.5 * vec2<f32>(pR - pL, pB - pT);
  textureStore(velOut, coord, vec4<f32>(vel, 0.0, 1.0));
}
`;

const WGSL_ADVECT_VEL = /* wgsl */ `
${WGSL_COMMON}

@group(0) @binding(0) var<uniform> frame: FrameUniforms;
@group(0) @binding(1) var linSampler: sampler;
@group(0) @binding(2) var velIn: texture_2d<f32>;
@group(0) @binding(3) var velOut: texture_storage_2d<rgba16float, write>;

@compute @workgroup_size(${WORKGROUP_SIZE}, ${WORKGROUP_SIZE})
fn main(@builtin(global_invocation_id) id: vec3<u32>) {
  let size = vec2<i32>(i32(frame.grid.x), i32(frame.grid.y));
  let coord = vec2<i32>(i32(id.x), i32(id.y));
  if (coord.x >= size.x || coord.y >= size.y) { return; }

  let uv = (vec2<f32>(coord) + vec2<f32>(0.5)) * frame.grid.zw;
  let vel = textureLoad(velIn, coord, 0).xy;
  let backUv = clamp(uv - vel * frame.sim.x * frame.grid.zw * 26.0, vec2<f32>(0.0), vec2<f32>(1.0));
  let advected = textureSampleLevel(velIn, linSampler, backUv, 0.0).xy * frame.sim.y;
  textureStore(velOut, coord, vec4<f32>(advected, 0.0, 1.0));
}
`;

const WGSL_ADVECT_DYE = /* wgsl */ `
${WGSL_COMMON}

@group(0) @binding(0) var<uniform> frame: FrameUniforms;
@group(0) @binding(1) var linSampler: sampler;
@group(0) @binding(2) var velTex: texture_2d<f32>;
@group(0) @binding(3) var dyeIn: texture_2d<f32>;
@group(0) @binding(4) var dyeOut: texture_storage_2d<rgba16float, write>;

@compute @workgroup_size(${WORKGROUP_SIZE}, ${WORKGROUP_SIZE})
fn main(@builtin(global_invocation_id) id: vec3<u32>) {
  let size = vec2<i32>(i32(frame.grid.x), i32(frame.grid.y));
  let coord = vec2<i32>(i32(id.x), i32(id.y));
  if (coord.x >= size.x || coord.y >= size.y) { return; }

  let uv = (vec2<f32>(coord) + vec2<f32>(0.5)) * frame.grid.zw;
  let vel = textureLoad(velTex, coord, 0).xy;
  let backUv = clamp(uv - vel * frame.sim.x * frame.grid.zw * 26.0, vec2<f32>(0.0), vec2<f32>(1.0));

  let center = textureSampleLevel(dyeIn, linSampler, backUv, 0.0);
  // Subtle capillary pigment diffusion so drops feather organically into clear water.
  let dx = vec2<f32>(frame.grid.z, 0.0);
  let dy = vec2<f32>(0.0, frame.grid.w);
  let avg = 0.25 * (
    textureSampleLevel(dyeIn, linSampler, clamp(backUv - dx, vec2<f32>(0.0), vec2<f32>(1.0)), 0.0) +
    textureSampleLevel(dyeIn, linSampler, clamp(backUv + dx, vec2<f32>(0.0), vec2<f32>(1.0)), 0.0) +
    textureSampleLevel(dyeIn, linSampler, clamp(backUv - dy, vec2<f32>(0.0), vec2<f32>(1.0)), 0.0) +
    textureSampleLevel(dyeIn, linSampler, clamp(backUv + dy, vec2<f32>(0.0), vec2<f32>(1.0)), 0.0)
  );
  let diffused = mix(center, avg, frame.extra.x);
  let nextDye = max(diffused * frame.sim.z - vec4<f32>(0.00018), vec4<f32>(0.0));
  textureStore(dyeOut, coord, nextDye);
}
`;

const WGSL_DISPLAY = /* wgsl */ `
${WGSL_COMMON}

struct VsOut {
  @builtin(position) pos: vec4<f32>,
  @location(0) uv: vec2<f32>,
};

@vertex
fn vsMain(@builtin(vertex_index) idx: u32) -> VsOut {
  var positions = array<vec2<f32>, 3>(
    vec2<f32>(-1.0, -1.0),
    vec2<f32>(3.0, -1.0),
    vec2<f32>(-1.0, 3.0)
  );
  let p = positions[idx];
  var out: VsOut;
  out.pos = vec4<f32>(p, 0.0, 1.0);
  out.uv = vec2<f32>(p.x * 0.5 + 0.5, 0.5 - p.y * 0.5);
  return out;
}

@group(0) @binding(0) var<uniform> frame: FrameUniforms;
@group(0) @binding(1) var linSampler: sampler;
@group(0) @binding(2) var dyeTex: texture_2d<f32>;
@group(0) @binding(3) var velTex: texture_2d<f32>;
@group(0) @binding(4) var maskTex: texture_2d<f32>;

@fragment
fn fsMain(fragIn: VsOut) -> @location(0) vec4<f32> {
  let maskAlpha = textureSampleLevel(maskTex, linSampler, fragIn.uv, 0.0).a;
  if (maskAlpha <= 0.002) {
    return vec4<f32>(0.0, 0.0, 0.0, 0.0);
  }

  let dye = max(textureSampleLevel(dyeTex, linSampler, fragIn.uv, 0.0).rgb, vec3<f32>(0.0));
  let dx = vec2<f32>(frame.grid.z, 0.0);
  let dy = vec2<f32>(0.0, frame.grid.w);
  let dL = textureSampleLevel(dyeTex, linSampler, clamp(fragIn.uv - dx, vec2<f32>(0.0), vec2<f32>(1.0)), 0.0).rgb;
  let dR = textureSampleLevel(dyeTex, linSampler, clamp(fragIn.uv + dx, vec2<f32>(0.0), vec2<f32>(1.0)), 0.0).rgb;
  let dT = textureSampleLevel(dyeTex, linSampler, clamp(fragIn.uv - dy, vec2<f32>(0.0), vec2<f32>(1.0)), 0.0).rgb;
  let dB = textureSampleLevel(dyeTex, linSampler, clamp(fragIn.uv + dy, vec2<f32>(0.0), vec2<f32>(1.0)), 0.0).rgb;

  // Wet-edge pigment pooling along spreading watercolor fronts.
  let gradMag = length(dR - dL) + length(dB - dT);
  let edgePool = 1.0 + clamp(gradMag * 0.58, 0.0, 0.42);

  // Beer-Lambert subtractive transmittance on crisp #f6f8fb white letterforms.
  let baseWhite = vec3<f32>(0.965, 0.973, 0.984);
  let optical = (dye * edgePool) / (vec3<f32>(1.0) + dye * 0.22);
  var color = baseWhite * exp(-optical * 1.45);
  color = max(color, vec3<f32>(0.18, 0.21, 0.27));

  // Subtle liquid sheen driven by flow speed.
  let vel = textureSampleLevel(velTex, linSampler, fragIn.uv, 0.0).xy;
  let sheen = clamp(length(vel) * 0.018, 0.0, 0.08);
  color = min(color + vec3<f32>(sheen), vec3<f32>(1.0));

  return vec4<f32>(color * maskAlpha, maskAlpha);
}
`;

interface SharedWebGPURuntime {
  readonly device: GPUDeviceLike;
  readonly format: string;
  readonly sampler: GPUSamplerLike;
  readonly splatVelPipe: GPUComputePipelineLike;
  readonly splatDyePipe: GPUComputePipelineLike;
  readonly curlPipe: GPUComputePipelineLike;
  readonly vorticityPipe: GPUComputePipelineLike;
  readonly divergencePipe: GPUComputePipelineLike;
  readonly clearPressurePipe: GPUComputePipelineLike;
  readonly pressurePipe: GPUComputePipelineLike;
  readonly gradientSubtractPipe: GPUComputePipelineLike;
  readonly advectVelPipe: GPUComputePipelineLike;
  readonly advectDyePipe: GPUComputePipelineLike;
  readonly displayPipe: GPURenderPipelineLike;
}

let cachedGpu: GPULike | null = null;
let sharedRuntimePromise: Promise<SharedWebGPURuntime | null> | null = null;

export function resetSharedWebGPURuntime(): void {
  cachedGpu = null;
  sharedRuntimePromise = null;
}

async function initSharedWebGPURuntime(gpu: GPULike): Promise<SharedWebGPURuntime | null> {
  let device: GPUDeviceLike | null = null;
  try {
    const adapter = await gpu.requestAdapter({ powerPreference: 'high-performance' });
    if (!adapter) {
      return null;
    }

    device = await adapter.requestDevice();
    if (!device) {
      return null;
    }

    const format = gpu.getPreferredCanvasFormat();

    // Validate shaders, storage texture format, and pipelines BEFORE any canvas calls
    // canvas.getContext('webgpu'). Per the HTML Canvas spec, getContext('webgpu')
    // permanently locks the canvas to WebGPU, blocking a WebGL fallback on failure.
    device.pushErrorScope('validation');

    const probeTex = device.createTexture({
      size: [1, 1],
      format: 'rgba16float',
      usage: GPU_TEXTURE_USAGE_TEXTURE_BINDING | GPU_TEXTURE_USAGE_STORAGE_BINDING,
    });
    probeTex.destroy();

    const sampler = device.createSampler({
      magFilter: 'linear',
      minFilter: 'linear',
      addressModeU: 'clamp-to-edge',
      addressModeV: 'clamp-to-edge',
    });

    const makeCompute = (code: string) =>
      device!.createComputePipeline({
        layout: 'auto',
        compute: {
          module: device!.createShaderModule({ code }),
          entryPoint: 'main',
        },
      });

    const splatVelPipe = makeCompute(WGSL_SPLAT_VEL);
    const splatDyePipe = makeCompute(WGSL_SPLAT_DYE);
    const curlPipe = makeCompute(WGSL_CURL);
    const vorticityPipe = makeCompute(WGSL_VORTICITY);
    const divergencePipe = makeCompute(WGSL_DIVERGENCE);
    const clearPressurePipe = makeCompute(WGSL_CLEAR_PRESSURE);
    const pressurePipe = makeCompute(WGSL_PRESSURE);
    const gradientSubtractPipe = makeCompute(WGSL_GRADIENT_SUBTRACT);
    const advectVelPipe = makeCompute(WGSL_ADVECT_VEL);
    const advectDyePipe = makeCompute(WGSL_ADVECT_DYE);

    const displayModule = device.createShaderModule({ code: WGSL_DISPLAY });
    const displayPipe = device.createRenderPipeline({
      layout: 'auto',
      vertex: { module: displayModule, entryPoint: 'vsMain' },
      fragment: {
        module: displayModule,
        entryPoint: 'fsMain',
        targets: [{ format }],
      },
      primitive: { topology: 'triangle-list' },
    });

    const validationError = await device.popErrorScope();
    if (validationError) {
      console.warn(
        '[watercolor] WebGPU validation failed, falling back to WebGL:',
        validationError.message
      );
      device.destroy();
      return null;
    }

    const activeDevice = device;
    activeDevice.lost?.then(() => {
      if (cachedGpu === gpu) {
        resetSharedWebGPURuntime();
      }
    });

    return {
      device: activeDevice,
      format,
      sampler,
      splatVelPipe,
      splatDyePipe,
      curlPipe,
      vorticityPipe,
      divergencePipe,
      clearPressurePipe,
      pressurePipe,
      gradientSubtractPipe,
      advectVelPipe,
      advectDyePipe,
      displayPipe,
    };
  } catch (error) {
    console.warn('[watercolor] WebGPU initialization failed, falling back to WebGL:', error);
    device?.destroy();
    return null;
  }
}

function getSharedWebGPURuntime(gpu: GPULike): Promise<SharedWebGPURuntime | null> {
  if (cachedGpu === gpu && sharedRuntimePromise) {
    return sharedRuntimePromise;
  }

  cachedGpu = gpu;
  sharedRuntimePromise = initSharedWebGPURuntime(gpu);
  return sharedRuntimePromise;
}

export async function createWebGPUEngine(
  canvas: HTMLCanvasElement,
  simWidth: number,
  simHeight: number
): Promise<WatercolorEngine | null> {
  const nav = navigator as unknown as { gpu?: GPULike };
  const gpu = nav.gpu;
  if (!gpu) {
    return null;
  }

  const runtime = await getSharedWebGPURuntime(gpu);
  if (!runtime) {
    return null;
  }

  const context = canvas.getContext('webgpu') as unknown as GPUCanvasContextLike | null;
  if (!context) {
    return null;
  }

  const {
    device: gpuDevice,
    format,
    sampler,
    splatVelPipe,
    splatDyePipe,
    curlPipe,
    vorticityPipe,
    divergencePipe,
    clearPressurePipe,
    pressurePipe,
    gradientSubtractPipe,
    advectVelPipe,
    advectDyePipe,
    displayPipe,
  } = runtime;

  const simUsage = GPU_TEXTURE_USAGE_TEXTURE_BINDING | GPU_TEXTURE_USAGE_STORAGE_BINDING;
  const makeSimTex = () =>
    gpuDevice.createTexture({
      size: [simWidth, simHeight],
      format: 'rgba16float',
      usage: simUsage,
    });

  let velA = makeSimTex();
  let velB = makeSimTex();
  let dyeA = makeSimTex();
  let dyeB = makeSimTex();
  let pressureA = makeSimTex();
  let pressureB = makeSimTex();
  const curlTex = makeSimTex();
  const divergenceTex = makeSimTex();

  let maskTex: GPUTextureLike = gpuDevice.createTexture({
    size: [1, 1],
    format: 'rgba8unorm',
    usage:
      GPU_TEXTURE_USAGE_TEXTURE_BINDING |
      GPU_TEXTURE_USAGE_COPY_DST |
      GPU_TEXTURE_USAGE_RENDER_ATTACHMENT,
  });

  const frameUniformBuf = gpuDevice.createBuffer({
    size: 48,
    usage: GPU_BUFFER_USAGE_UNIFORM | GPU_BUFFER_USAGE_COPY_DST,
  });
  const splatBatchBuf = gpuDevice.createBuffer({
    size: MAX_SPLATS_PER_FRAME * 48,
    usage: GPU_BUFFER_USAGE_UNIFORM | GPU_BUFFER_USAGE_COPY_DST,
  });

  const destroyInstanceResources = () => {
    velA.destroy();
    velB.destroy();
    dyeA.destroy();
    dyeB.destroy();
    pressureA.destroy();
    pressureB.destroy();
    curlTex.destroy();
    divergenceTex.destroy();
    maskTex.destroy();
    frameUniformBuf.destroy();
    splatBatchBuf.destroy();
  };

  try {
    context.configure({ device: gpuDevice, format, alphaMode: 'premultiplied' });
  } catch (error) {
    console.warn('[watercolor] WebGPU canvas configuration failed, falling back to WebGL:', error);
    destroyInstanceResources();
    return null;
  }

  const wgX = Math.ceil(simWidth / WORKGROUP_SIZE);
  const wgY = Math.ceil(simHeight / WORKGROUP_SIZE);
  const frameData = new Float32Array(12);
  const splatData = new Float32Array(MAX_SPLATS_PER_FRAME * 12);
  let aspect = simWidth / simHeight;
  let destroyed = false;

  const bind = (
    pipeline: { getBindGroupLayout(i: number): unknown },
    entries: unknown[]
  ): GPUBindGroupLike =>
    gpuDevice.createBindGroup({
      layout: pipeline.getBindGroupLayout(0),
      entries,
    });

  return {
    backend: FluidBackend.WebGPU,

    updateMask(maskCanvas: HTMLCanvasElement, pixelWidth: number, pixelHeight: number) {
      if (destroyed) return;
      const nextWidth = Math.max(1, pixelWidth);
      const nextHeight = Math.max(1, pixelHeight);
      canvas.width = nextWidth;
      canvas.height = nextHeight;
      aspect = nextWidth / nextHeight;

      maskTex.destroy();
      maskTex = gpuDevice.createTexture({
        size: [nextWidth, nextHeight],
        format: 'rgba8unorm',
        usage:
          GPU_TEXTURE_USAGE_TEXTURE_BINDING |
          GPU_TEXTURE_USAGE_COPY_DST |
          GPU_TEXTURE_USAGE_RENDER_ATTACHMENT,
      });
      gpuDevice.queue.copyExternalImageToTexture(
        { source: maskCanvas },
        { texture: maskTex },
        [nextWidth, nextHeight]
      );
    },

    step(dt: number, splats: readonly WatercolorSplat[], isHovering: boolean) {
      if (destroyed) return;
      const count = Math.min(splats.length, MAX_SPLATS_PER_FRAME);

      frameData[0] = simWidth;
      frameData[1] = simHeight;
      frameData[2] = 1 / simWidth;
      frameData[3] = 1 / simHeight;
      frameData[4] = dt;
      frameData[5] = Math.pow(0.984, dt * 60);
      frameData[6] = Math.pow(isHovering ? 0.9978 : 0.9942, dt * 60);
      frameData[7] = 18.0;
      frameData[8] = isHovering ? 0.045 : 0.065;
      frameData[9] = aspect;
      frameData[10] = count;
      frameData[11] = 0.8;
      gpuDevice.queue.writeBuffer(frameUniformBuf, 0, frameData);

      if (count > 0) {
        splatData.fill(0);
        for (let i = 0; i < count; i++) {
          const s = splats[i];
          const offset = i * 12;
          splatData[offset] = s.x;
          splatData[offset + 1] = s.y;
          splatData[offset + 2] = s.dx;
          splatData[offset + 3] = s.dy;
          splatData[offset + 4] = s.absorbR;
          splatData[offset + 5] = s.absorbG;
          splatData[offset + 6] = s.absorbB;
          splatData[offset + 7] = s.radius;
          splatData[offset + 8] = s.strength;
        }
        gpuDevice.queue.writeBuffer(splatBatchBuf, 0, splatData);
      }

      const encoder = gpuDevice.createCommandEncoder();
      const pass = encoder.beginComputePass();

      if (count > 0) {
        pass.setPipeline(splatVelPipe);
        pass.setBindGroup(
          0,
          bind(splatVelPipe, [
            { binding: 0, resource: { buffer: frameUniformBuf } },
            { binding: 1, resource: { buffer: splatBatchBuf } },
            { binding: 2, resource: velA.createView() },
            { binding: 3, resource: velB.createView() },
          ])
        );
        pass.dispatchWorkgroups(wgX, wgY);
        [velA, velB] = [velB, velA];

        pass.setPipeline(splatDyePipe);
        pass.setBindGroup(
          0,
          bind(splatDyePipe, [
            { binding: 0, resource: { buffer: frameUniformBuf } },
            { binding: 1, resource: { buffer: splatBatchBuf } },
            { binding: 2, resource: dyeA.createView() },
            { binding: 3, resource: dyeB.createView() },
          ])
        );
        pass.dispatchWorkgroups(wgX, wgY);
        [dyeA, dyeB] = [dyeB, dyeA];
      }

      // Curl
      pass.setPipeline(curlPipe);
      pass.setBindGroup(
        0,
        bind(curlPipe, [
          { binding: 0, resource: { buffer: frameUniformBuf } },
          { binding: 1, resource: velA.createView() },
          { binding: 2, resource: curlTex.createView() },
        ])
      );
      pass.dispatchWorkgroups(wgX, wgY);

      // Vorticity confinement
      pass.setPipeline(vorticityPipe);
      pass.setBindGroup(
        0,
        bind(vorticityPipe, [
          { binding: 0, resource: { buffer: frameUniformBuf } },
          { binding: 1, resource: velA.createView() },
          { binding: 2, resource: curlTex.createView() },
          { binding: 3, resource: velB.createView() },
        ])
      );
      pass.dispatchWorkgroups(wgX, wgY);
      [velA, velB] = [velB, velA];

      // Divergence
      pass.setPipeline(divergencePipe);
      pass.setBindGroup(
        0,
        bind(divergencePipe, [
          { binding: 0, resource: { buffer: frameUniformBuf } },
          { binding: 1, resource: velA.createView() },
          { binding: 2, resource: divergenceTex.createView() },
        ])
      );
      pass.dispatchWorkgroups(wgX, wgY);

      // Warm-start pressure damping
      pass.setPipeline(clearPressurePipe);
      pass.setBindGroup(
        0,
        bind(clearPressurePipe, [
          { binding: 0, resource: { buffer: frameUniformBuf } },
          { binding: 1, resource: pressureA.createView() },
          { binding: 2, resource: pressureB.createView() },
        ])
      );
      pass.dispatchWorkgroups(wgX, wgY);
      [pressureA, pressureB] = [pressureB, pressureA];

      // Jacobi pressure projection
      pass.setPipeline(pressurePipe);
      for (let iter = 0; iter < PRESSURE_ITERATIONS; iter++) {
        pass.setBindGroup(
          0,
          bind(pressurePipe, [
            { binding: 0, resource: { buffer: frameUniformBuf } },
            { binding: 1, resource: pressureA.createView() },
            { binding: 2, resource: divergenceTex.createView() },
            { binding: 3, resource: pressureB.createView() },
          ])
        );
        pass.dispatchWorkgroups(wgX, wgY);
        [pressureA, pressureB] = [pressureB, pressureA];
      }

      // Subtract pressure gradient
      pass.setPipeline(gradientSubtractPipe);
      pass.setBindGroup(
        0,
        bind(gradientSubtractPipe, [
          { binding: 0, resource: { buffer: frameUniformBuf } },
          { binding: 1, resource: velA.createView() },
          { binding: 2, resource: pressureA.createView() },
          { binding: 3, resource: velB.createView() },
        ])
      );
      pass.dispatchWorkgroups(wgX, wgY);
      [velA, velB] = [velB, velA];

      // Advect velocity
      pass.setPipeline(advectVelPipe);
      pass.setBindGroup(
        0,
        bind(advectVelPipe, [
          { binding: 0, resource: { buffer: frameUniformBuf } },
          { binding: 1, resource: sampler },
          { binding: 2, resource: velA.createView() },
          { binding: 3, resource: velB.createView() },
        ])
      );
      pass.dispatchWorkgroups(wgX, wgY);
      [velA, velB] = [velB, velA];

      // Advect & diffuse watercolor pigment
      pass.setPipeline(advectDyePipe);
      pass.setBindGroup(
        0,
        bind(advectDyePipe, [
          { binding: 0, resource: { buffer: frameUniformBuf } },
          { binding: 1, resource: sampler },
          { binding: 2, resource: velA.createView() },
          { binding: 3, resource: dyeA.createView() },
          { binding: 4, resource: dyeB.createView() },
        ])
      );
      pass.dispatchWorkgroups(wgX, wgY);
      [dyeA, dyeB] = [dyeB, dyeA];

      pass.end();
      gpuDevice.queue.submit([encoder.finish()]);
    },

    render() {
      if (destroyed) return;
      frameData[0] = simWidth;
      frameData[1] = simHeight;
      frameData[2] = 1 / simWidth;
      frameData[3] = 1 / simHeight;
      gpuDevice.queue.writeBuffer(frameUniformBuf, 0, frameData);

      const encoder = gpuDevice.createCommandEncoder();
      const renderPass = encoder.beginRenderPass({
        colorAttachments: [
          {
            view: context.getCurrentTexture().createView(),
            clearValue: { r: 0, g: 0, b: 0, a: 0 },
            loadOp: 'clear',
            storeOp: 'store',
          },
        ],
      });
      renderPass.setPipeline(displayPipe);
      renderPass.setBindGroup(
        0,
        bind(displayPipe, [
          { binding: 0, resource: { buffer: frameUniformBuf } },
          { binding: 1, resource: sampler },
          { binding: 2, resource: dyeA.createView() },
          { binding: 3, resource: velA.createView() },
          { binding: 4, resource: maskTex.createView() },
        ])
      );
      renderPass.draw(3);
      renderPass.end();
      gpuDevice.queue.submit([encoder.finish()]);
    },

    destroy() {
      if (destroyed) return;
      destroyed = true;
      destroyInstanceResources();
      context.unconfigure?.();
    },
  };
}
