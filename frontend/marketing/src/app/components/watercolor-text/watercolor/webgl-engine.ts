import { FluidBackend, WatercolorEngine, WatercolorSplat } from './watercolor-types';

const PRESSURE_ITERATIONS = 14;

interface FboTarget {
  readonly texture: WebGLTexture;
  readonly fbo: WebGLFramebuffer;
}

interface DoubleFbo {
  read: FboTarget;
  write: FboTarget;
  swap(): void;
}

interface ShaderProgram {
  readonly program: WebGLProgram;
  readonly uniforms: Record<string, WebGLUniformLocation | null>;
}

const VERTEX_SHADER = /* glsl */ `
precision highp float;
attribute vec2 aPosition;
varying vec2 vUv;
void main() {
  vUv = aPosition * 0.5 + 0.5;
  gl_Position = vec4(aPosition, 0.0, 1.0);
}
`;

const SPLAT_VEL_FRAG = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform sampler2D uVelocity;
uniform vec2 uPoint;
uniform vec2 uForce;
uniform float uRadius;
uniform float uAspect;
uniform float uStrength;
void main() {
  vec2 vel = texture2D(uVelocity, vUv).xy;
  vec2 diff = vUv - uPoint;
  diff.x *= uAspect;
  float falloff = exp(-dot(diff, diff) / max(uRadius * uRadius, 0.00001));
  vec2 perp = vec2(-diff.y, diff.x);
  vel += uForce * falloff + perp * (falloff * uStrength * 1.35);
  float speed = length(vel);
  if (speed > 18.0) {
    vel *= 18.0 / speed;
  }
  gl_FragColor = vec4(vel, 0.0, 1.0);
}
`;

const SPLAT_DYE_FRAG = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform sampler2D uDye;
uniform vec2 uPoint;
uniform vec3 uAbsorb;
uniform float uRadius;
uniform float uAspect;
uniform float uStrength;
void main() {
  vec4 dye = texture2D(uDye, vUv);
  vec2 diff = vUv - uPoint;
  diff.x *= uAspect;
  float r2 = max(uRadius * uRadius, 0.00001);
  float dist2 = dot(diff, diff);
  float core = exp(-dist2 / r2);
  float halo = exp(-dist2 / (r2 * 2.6)) * 0.28;
  float drop = (core + halo) * uStrength;
  vec3 nextRgb = dye.rgb + uAbsorb * drop;
  nextRgb = nextRgb / (vec3(1.0) + max(nextRgb - vec3(1.6), vec3(0.0)) * 0.35);
  gl_FragColor = vec4(min(nextRgb, vec3(3.0)), min(dye.a + drop * 0.75, 1.5));
}
`;

const CURL_FRAG = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform sampler2D uVelocity;
uniform vec2 uTexelSize;
void main() {
  float vL = texture2D(uVelocity, vUv - vec2(uTexelSize.x, 0.0)).y;
  float vR = texture2D(uVelocity, vUv + vec2(uTexelSize.x, 0.0)).y;
  float vB = texture2D(uVelocity, vUv - vec2(0.0, uTexelSize.y)).x;
  float vT = texture2D(uVelocity, vUv + vec2(0.0, uTexelSize.y)).x;
  float c = 0.5 * ((vR - vL) - (vT - vB));
  gl_FragColor = vec4(c, 0.0, 0.0, 1.0);
}
`;

const VORTICITY_FRAG = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform sampler2D uVelocity;
uniform sampler2D uCurl;
uniform vec2 uTexelSize;
uniform float uVorticity;
uniform float uDt;
void main() {
  float cL = abs(texture2D(uCurl, vUv - vec2(uTexelSize.x, 0.0)).x);
  float cR = abs(texture2D(uCurl, vUv + vec2(uTexelSize.x, 0.0)).x);
  float cB = abs(texture2D(uCurl, vUv - vec2(0.0, uTexelSize.y)).x);
  float cT = abs(texture2D(uCurl, vUv + vec2(0.0, uTexelSize.y)).x);
  float cC = texture2D(uCurl, vUv).x;
  vec2 grad = vec2(cT - cB, cL - cR);
  grad /= (length(grad) + 0.0001);
  vec2 vel = texture2D(uVelocity, vUv).xy + grad * (cC * uVorticity * uDt);
  gl_FragColor = vec4(vel, 0.0, 1.0);
}
`;

const DIVERGENCE_FRAG = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform sampler2D uVelocity;
uniform vec2 uTexelSize;
void main() {
  vec2 c = texture2D(uVelocity, vUv).xy;
  vec2 uvL = vUv - vec2(uTexelSize.x, 0.0);
  vec2 uvR = vUv + vec2(uTexelSize.x, 0.0);
  vec2 uvB = vUv - vec2(0.0, uTexelSize.y);
  vec2 uvT = vUv + vec2(0.0, uTexelSize.y);
  float vL = uvL.x < 0.0 ? -c.x : texture2D(uVelocity, uvL).x;
  float vR = uvR.x > 1.0 ? -c.x : texture2D(uVelocity, uvR).x;
  float vB = uvB.y < 0.0 ? -c.y : texture2D(uVelocity, uvB).y;
  float vT = uvT.y > 1.0 ? -c.y : texture2D(uVelocity, uvT).y;
  float div = 0.5 * ((vR - vL) + (vT - vB));
  gl_FragColor = vec4(div, 0.0, 0.0, 1.0);
}
`;

const CLEAR_PRESSURE_FRAG = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform sampler2D uPressure;
uniform float uScale;
void main() {
  gl_FragColor = vec4(texture2D(uPressure, vUv).x * uScale, 0.0, 0.0, 1.0);
}
`;

const PRESSURE_FRAG = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform sampler2D uPressure;
uniform sampler2D uDivergence;
uniform vec2 uTexelSize;
void main() {
  float pL = texture2D(uPressure, vUv - vec2(uTexelSize.x, 0.0)).x;
  float pR = texture2D(uPressure, vUv + vec2(uTexelSize.x, 0.0)).x;
  float pB = texture2D(uPressure, vUv - vec2(0.0, uTexelSize.y)).x;
  float pT = texture2D(uPressure, vUv + vec2(0.0, uTexelSize.y)).x;
  float div = texture2D(uDivergence, vUv).x;
  gl_FragColor = vec4((pL + pR + pB + pT - div) * 0.25, 0.0, 0.0, 1.0);
}
`;

const GRADIENT_SUBTRACT_FRAG = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform sampler2D uVelocity;
uniform sampler2D uPressure;
uniform vec2 uTexelSize;
void main() {
  float pL = texture2D(uPressure, vUv - vec2(uTexelSize.x, 0.0)).x;
  float pR = texture2D(uPressure, vUv + vec2(uTexelSize.x, 0.0)).x;
  float pB = texture2D(uPressure, vUv - vec2(0.0, uTexelSize.y)).x;
  float pT = texture2D(uPressure, vUv + vec2(0.0, uTexelSize.y)).x;
  vec2 vel = texture2D(uVelocity, vUv).xy - 0.5 * vec2(pR - pL, pT - pB);
  gl_FragColor = vec4(vel, 0.0, 1.0);
}
`;

const ADVECT_VEL_FRAG = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform sampler2D uVelocity;
uniform vec2 uTexelSize;
uniform float uDt;
uniform float uDamping;
void main() {
  vec2 vel = texture2D(uVelocity, vUv).xy;
  vec2 backUv = clamp(vUv - vel * uDt * uTexelSize * 26.0, vec2(0.0), vec2(1.0));
  gl_FragColor = vec4(texture2D(uVelocity, backUv).xy * uDamping, 0.0, 1.0);
}
`;

const ADVECT_DYE_FRAG = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform sampler2D uVelocity;
uniform sampler2D uDye;
uniform vec2 uTexelSize;
uniform float uDt;
uniform float uDamping;
uniform float uDiffusion;
void main() {
  vec2 vel = texture2D(uVelocity, vUv).xy;
  vec2 backUv = clamp(vUv - vel * uDt * uTexelSize * 26.0, vec2(0.0), vec2(1.0));
  vec4 center = texture2D(uDye, backUv);
  vec2 dx = vec2(uTexelSize.x, 0.0);
  vec2 dy = vec2(0.0, uTexelSize.y);
  vec4 avg = 0.25 * (
    texture2D(uDye, clamp(backUv - dx, vec2(0.0), vec2(1.0))) +
    texture2D(uDye, clamp(backUv + dx, vec2(0.0), vec2(1.0))) +
    texture2D(uDye, clamp(backUv - dy, vec2(0.0), vec2(1.0))) +
    texture2D(uDye, clamp(backUv + dy, vec2(0.0), vec2(1.0)))
  );
  vec4 diffused = mix(center, avg, uDiffusion);
  gl_FragColor = max(diffused * uDamping - vec4(0.00018), vec4(0.0));
}
`;

const DISPLAY_FRAG = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform sampler2D uDye;
uniform sampler2D uVelocity;
uniform sampler2D uMask;
uniform vec2 uTexelSize;
void main() {
  float maskAlpha = texture2D(uMask, vUv).a;
  if (maskAlpha <= 0.002) {
    gl_FragColor = vec4(0.0);
    return;
  }

  vec3 dye = max(texture2D(uDye, vUv).rgb, vec3(0.0));
  vec2 dx = vec2(uTexelSize.x, 0.0);
  vec2 dy = vec2(0.0, uTexelSize.y);
  vec3 dL = texture2D(uDye, clamp(vUv - dx, vec2(0.0), vec2(1.0))).rgb;
  vec3 dR = texture2D(uDye, clamp(vUv + dx, vec2(0.0), vec2(1.0))).rgb;
  vec3 dB = texture2D(uDye, clamp(vUv - dy, vec2(0.0), vec2(1.0))).rgb;
  vec3 dT = texture2D(uDye, clamp(vUv + dy, vec2(0.0), vec2(1.0))).rgb;

  float gradMag = length(dR - dL) + length(dT - dB);
  float edgePool = 1.0 + clamp(gradMag * 0.58, 0.0, 0.42);

  vec3 baseWhite = vec3(0.965, 0.973, 0.984);
  vec3 optical = (dye * edgePool) / (vec3(1.0) + dye * 0.22);
  vec3 color = baseWhite * exp(-optical * 1.45);
  color = max(color, vec3(0.18, 0.21, 0.27));

  vec2 vel = texture2D(uVelocity, vUv).xy;
  float sheen = clamp(length(vel) * 0.018, 0.0, 0.08);
  color = min(color + vec3(sheen), vec3(1.0));

  gl_FragColor = vec4(color * maskAlpha, maskAlpha);
}
`;

export function createWebGLEngine(
  canvas: HTMLCanvasElement,
  simWidth: number,
  simHeight: number
): WatercolorEngine | null {
  const attrs: WebGLContextAttributes = {
    alpha: true,
    premultipliedAlpha: true,
    antialias: false,
    depth: false,
    stencil: false,
    preserveDrawingBuffer: false,
  };

  let backend = FluidBackend.WebGL2;
  let gl: WebGLRenderingContext | WebGL2RenderingContext | null = canvas.getContext('webgl2', attrs);
  let internalFormat = 0;
  let texType = 0;

  if (gl && 'RGBA16F' in gl) {
    const gl2 = gl as WebGL2RenderingContext;
    const floatFboExt = gl2.getExtension('EXT_color_buffer_float');
    gl2.getExtension('OES_texture_float_linear');
    if (floatFboExt) {
      internalFormat = gl2.RGBA16F;
      texType = gl2.HALF_FLOAT;
    } else {
      const halfFloatFboExt = gl2.getExtension('EXT_color_buffer_half_float');
      if (halfFloatFboExt) {
        internalFormat = gl2.RGBA16F;
        texType = gl2.HALF_FLOAT;
      }
    }
  }

  if (!gl) {
    backend = FluidBackend.WebGL1;
    gl = canvas.getContext('webgl', attrs);
    if (!gl) {
      return null;
    }
    const halfFloat = gl.getExtension('OES_texture_half_float');
    const linear = gl.getExtension('OES_texture_half_float_linear');
    if (!halfFloat || !linear) {
      return null;
    }
    internalFormat = gl.RGBA;
    texType = halfFloat.HALF_FLOAT_OES;
  } else if (!internalFormat) {
    return null;
  }

  const ctx = gl;
  const createdPrograms: WebGLProgram[] = [];
  const createdTextures: WebGLTexture[] = [];
  const createdFbos: WebGLFramebuffer[] = [];

  function compileShader(type: number, source: string): WebGLShader | null {
    const shader = ctx.createShader(type);
    if (!shader) return null;
    ctx.shaderSource(shader, source);
    ctx.compileShader(shader);
    if (!ctx.getShaderParameter(shader, ctx.COMPILE_STATUS)) {
      ctx.deleteShader(shader);
      return null;
    }
    return shader;
  }

  function createProgram(fragmentSource: string, uniformNames: readonly string[]): ShaderProgram | null {
    const vs = compileShader(ctx.VERTEX_SHADER, VERTEX_SHADER);
    const fs = compileShader(ctx.FRAGMENT_SHADER, fragmentSource);
    if (!vs || !fs) {
      if (vs) ctx.deleteShader(vs);
      if (fs) ctx.deleteShader(fs);
      return null;
    }

    const program = ctx.createProgram();
    if (!program) {
      ctx.deleteShader(vs);
      ctx.deleteShader(fs);
      return null;
    }
    ctx.attachShader(program, vs);
    ctx.attachShader(program, fs);
    ctx.bindAttribLocation(program, 0, 'aPosition');
    ctx.linkProgram(program);
    ctx.deleteShader(vs);
    ctx.deleteShader(fs);

    if (!ctx.getProgramParameter(program, ctx.LINK_STATUS)) {
      ctx.deleteProgram(program);
      return null;
    }

    createdPrograms.push(program);
    const uniforms: Record<string, WebGLUniformLocation | null> = {};
    for (const name of uniformNames) {
      uniforms[name] = ctx.getUniformLocation(program, name);
    }
    return { program, uniforms };
  }

  function createFbo(): FboTarget | null {
    const texture = ctx.createTexture();
    const fbo = ctx.createFramebuffer();
    if (!texture || !fbo) {
      if (texture) ctx.deleteTexture(texture);
      if (fbo) ctx.deleteFramebuffer(fbo);
      return null;
    }

    ctx.bindTexture(ctx.TEXTURE_2D, texture);
    ctx.texParameteri(ctx.TEXTURE_2D, ctx.TEXTURE_MIN_FILTER, ctx.LINEAR);
    ctx.texParameteri(ctx.TEXTURE_2D, ctx.TEXTURE_MAG_FILTER, ctx.LINEAR);
    ctx.texParameteri(ctx.TEXTURE_2D, ctx.TEXTURE_WRAP_S, ctx.CLAMP_TO_EDGE);
    ctx.texParameteri(ctx.TEXTURE_2D, ctx.TEXTURE_WRAP_T, ctx.CLAMP_TO_EDGE);
    ctx.texImage2D(ctx.TEXTURE_2D, 0, internalFormat, simWidth, simHeight, 0, ctx.RGBA, texType, null);

    ctx.bindFramebuffer(ctx.FRAMEBUFFER, fbo);
    ctx.framebufferTexture2D(ctx.FRAMEBUFFER, ctx.COLOR_ATTACHMENT0, ctx.TEXTURE_2D, texture, 0);
    const status = ctx.checkFramebufferStatus(ctx.FRAMEBUFFER);
    if (status !== ctx.FRAMEBUFFER_COMPLETE) {
      ctx.deleteTexture(texture);
      ctx.deleteFramebuffer(fbo);
      return null;
    }

    ctx.viewport(0, 0, simWidth, simHeight);
    ctx.clearColor(0, 0, 0, 0);
    ctx.clear(ctx.COLOR_BUFFER_BIT);

    createdTextures.push(texture);
    createdFbos.push(fbo);
    return { texture, fbo };
  }

  function createDoubleFbo(): DoubleFbo | null {
    const a = createFbo();
    const b = createFbo();
    if (!a || !b) return null;
    return {
      read: a,
      write: b,
      swap() {
        const tmp = this.read;
        this.read = this.write;
        this.write = tmp;
      },
    };
  }

  function cleanup() {
    for (const fbo of createdFbos) ctx.deleteFramebuffer(fbo);
    for (const tex of createdTextures) ctx.deleteTexture(tex);
    for (const prog of createdPrograms) ctx.deleteProgram(prog);
  }

  const splatVelProg = createProgram(SPLAT_VEL_FRAG, [
    'uVelocity',
    'uPoint',
    'uForce',
    'uRadius',
    'uAspect',
    'uStrength',
  ]);
  const splatDyeProg = createProgram(SPLAT_DYE_FRAG, [
    'uDye',
    'uPoint',
    'uAbsorb',
    'uRadius',
    'uAspect',
    'uStrength',
  ]);
  const curlProg = createProgram(CURL_FRAG, ['uVelocity', 'uTexelSize']);
  const vorticityProg = createProgram(VORTICITY_FRAG, [
    'uVelocity',
    'uCurl',
    'uTexelSize',
    'uVorticity',
    'uDt',
  ]);
  const divergenceProg = createProgram(DIVERGENCE_FRAG, ['uVelocity', 'uTexelSize']);
  const clearPressureProg = createProgram(CLEAR_PRESSURE_FRAG, ['uPressure', 'uScale']);
  const pressureProg = createProgram(PRESSURE_FRAG, ['uPressure', 'uDivergence', 'uTexelSize']);
  const gradientSubtractProg = createProgram(GRADIENT_SUBTRACT_FRAG, [
    'uVelocity',
    'uPressure',
    'uTexelSize',
  ]);
  const advectVelProg = createProgram(ADVECT_VEL_FRAG, [
    'uVelocity',
    'uTexelSize',
    'uDt',
    'uDamping',
  ]);
  const advectDyeProg = createProgram(ADVECT_DYE_FRAG, [
    'uVelocity',
    'uDye',
    'uTexelSize',
    'uDt',
    'uDamping',
    'uDiffusion',
  ]);
  const displayProg = createProgram(DISPLAY_FRAG, ['uDye', 'uVelocity', 'uMask', 'uTexelSize']);

  const velocity = createDoubleFbo();
  const dye = createDoubleFbo();
  const pressure = createDoubleFbo();
  const curl = createFbo();
  const divergence = createFbo();

  const maskTex = ctx.createTexture();
  const quadBuffer = ctx.createBuffer();

  if (
    !splatVelProg ||
    !splatDyeProg ||
    !curlProg ||
    !vorticityProg ||
    !divergenceProg ||
    !clearPressureProg ||
    !pressureProg ||
    !gradientSubtractProg ||
    !advectVelProg ||
    !advectDyeProg ||
    !displayProg ||
    !velocity ||
    !dye ||
    !pressure ||
    !curl ||
    !divergence ||
    !maskTex ||
    !quadBuffer
  ) {
    if (maskTex) ctx.deleteTexture(maskTex);
    if (quadBuffer) ctx.deleteBuffer(quadBuffer);
    cleanup();
    return null;
  }

  createdTextures.push(maskTex);
  ctx.bindTexture(ctx.TEXTURE_2D, maskTex);
  ctx.texParameteri(ctx.TEXTURE_2D, ctx.TEXTURE_MIN_FILTER, ctx.LINEAR);
  ctx.texParameteri(ctx.TEXTURE_2D, ctx.TEXTURE_MAG_FILTER, ctx.LINEAR);
  ctx.texParameteri(ctx.TEXTURE_2D, ctx.TEXTURE_WRAP_S, ctx.CLAMP_TO_EDGE);
  ctx.texParameteri(ctx.TEXTURE_2D, ctx.TEXTURE_WRAP_T, ctx.CLAMP_TO_EDGE);
  ctx.texImage2D(ctx.TEXTURE_2D, 0, ctx.RGBA, 1, 1, 0, ctx.RGBA, ctx.UNSIGNED_BYTE, new Uint8Array(4));

  ctx.bindBuffer(ctx.ARRAY_BUFFER, quadBuffer);
  ctx.bufferData(ctx.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), ctx.STATIC_DRAW);
  ctx.enableVertexAttribArray(0);
  ctx.vertexAttribPointer(0, 2, ctx.FLOAT, false, 0, 0);

  const invW = 1 / simWidth;
  const invH = 1 / simHeight;
  let aspect = simWidth / simHeight;
  let destroyed = false;

  function bindTexture(unit: number, texture: WebGLTexture) {
    ctx.activeTexture(ctx.TEXTURE0 + unit);
    ctx.bindTexture(ctx.TEXTURE_2D, texture);
  }

  function blit(target: FboTarget | null) {
    if (target) {
      ctx.bindFramebuffer(ctx.FRAMEBUFFER, target.fbo);
      ctx.viewport(0, 0, simWidth, simHeight);
    } else {
      ctx.bindFramebuffer(ctx.FRAMEBUFFER, null);
      ctx.viewport(0, 0, canvas.width, canvas.height);
    }
    ctx.drawArrays(ctx.TRIANGLE_STRIP, 0, 4);
  }

  return {
    backend,

    updateMask(maskCanvas: HTMLCanvasElement, pixelWidth: number, pixelHeight: number) {
      if (destroyed) return;
      canvas.width = Math.max(1, pixelWidth);
      canvas.height = Math.max(1, pixelHeight);
      aspect = canvas.width / canvas.height;

      ctx.bindTexture(ctx.TEXTURE_2D, maskTex);
      ctx.pixelStorei(ctx.UNPACK_FLIP_Y_WEBGL, 1);
      ctx.texImage2D(ctx.TEXTURE_2D, 0, ctx.RGBA, ctx.RGBA, ctx.UNSIGNED_BYTE, maskCanvas);
      ctx.pixelStorei(ctx.UNPACK_FLIP_Y_WEBGL, 0);
    },

    step(dt: number, splats: readonly WatercolorSplat[], isHovering: boolean) {
      if (destroyed) return;
      const velDamping = Math.pow(0.984, dt * 60);
      const dyeDamping = Math.pow(isHovering ? 0.9978 : 0.9942, dt * 60);
      const diffusion = isHovering ? 0.045 : 0.065;

      for (const s of splats) {
        // Flip Y from DOM top-down [0..1] to WebGL bottom-up [0..1]
        const glY = 1 - s.y;
        const glDy = -s.dy;

        ctx.useProgram(splatVelProg.program);
        bindTexture(0, velocity.read.texture);
        ctx.uniform1i(splatVelProg.uniforms['uVelocity'], 0);
        ctx.uniform2f(splatVelProg.uniforms['uPoint'], s.x, glY);
        ctx.uniform2f(splatVelProg.uniforms['uForce'], s.dx, glDy);
        ctx.uniform1f(splatVelProg.uniforms['uRadius'], s.radius);
        ctx.uniform1f(splatVelProg.uniforms['uAspect'], aspect);
        ctx.uniform1f(splatVelProg.uniforms['uStrength'], s.strength);
        blit(velocity.write);
        velocity.swap();

        ctx.useProgram(splatDyeProg.program);
        bindTexture(0, dye.read.texture);
        ctx.uniform1i(splatDyeProg.uniforms['uDye'], 0);
        ctx.uniform2f(splatDyeProg.uniforms['uPoint'], s.x, glY);
        ctx.uniform3f(splatDyeProg.uniforms['uAbsorb'], s.absorbR, s.absorbG, s.absorbB);
        ctx.uniform1f(splatDyeProg.uniforms['uRadius'], s.radius);
        ctx.uniform1f(splatDyeProg.uniforms['uAspect'], aspect);
        ctx.uniform1f(splatDyeProg.uniforms['uStrength'], s.strength);
        blit(dye.write);
        dye.swap();
      }

      // Curl
      ctx.useProgram(curlProg.program);
      bindTexture(0, velocity.read.texture);
      ctx.uniform1i(curlProg.uniforms['uVelocity'], 0);
      ctx.uniform2f(curlProg.uniforms['uTexelSize'], invW, invH);
      blit(curl);

      // Vorticity confinement
      ctx.useProgram(vorticityProg.program);
      bindTexture(0, velocity.read.texture);
      bindTexture(1, curl.texture);
      ctx.uniform1i(vorticityProg.uniforms['uVelocity'], 0);
      ctx.uniform1i(vorticityProg.uniforms['uCurl'], 1);
      ctx.uniform2f(vorticityProg.uniforms['uTexelSize'], invW, invH);
      ctx.uniform1f(vorticityProg.uniforms['uVorticity'], 18.0);
      ctx.uniform1f(vorticityProg.uniforms['uDt'], dt);
      blit(velocity.write);
      velocity.swap();

      // Divergence
      ctx.useProgram(divergenceProg.program);
      bindTexture(0, velocity.read.texture);
      ctx.uniform1i(divergenceProg.uniforms['uVelocity'], 0);
      ctx.uniform2f(divergenceProg.uniforms['uTexelSize'], invW, invH);
      blit(divergence);

      // Warm-start pressure damping
      ctx.useProgram(clearPressureProg.program);
      bindTexture(0, pressure.read.texture);
      ctx.uniform1i(clearPressureProg.uniforms['uPressure'], 0);
      ctx.uniform1f(clearPressureProg.uniforms['uScale'], 0.8);
      blit(pressure.write);
      pressure.swap();

      // Jacobi pressure solve
      ctx.useProgram(pressureProg.program);
      bindTexture(1, divergence.texture);
      ctx.uniform1i(pressureProg.uniforms['uDivergence'], 1);
      ctx.uniform2f(pressureProg.uniforms['uTexelSize'], invW, invH);
      for (let i = 0; i < PRESSURE_ITERATIONS; i++) {
        bindTexture(0, pressure.read.texture);
        ctx.uniform1i(pressureProg.uniforms['uPressure'], 0);
        blit(pressure.write);
        pressure.swap();
      }

      // Subtract pressure gradient
      ctx.useProgram(gradientSubtractProg.program);
      bindTexture(0, velocity.read.texture);
      bindTexture(1, pressure.read.texture);
      ctx.uniform1i(gradientSubtractProg.uniforms['uVelocity'], 0);
      ctx.uniform1i(gradientSubtractProg.uniforms['uPressure'], 1);
      ctx.uniform2f(gradientSubtractProg.uniforms['uTexelSize'], invW, invH);
      blit(velocity.write);
      velocity.swap();

      // Advect velocity
      ctx.useProgram(advectVelProg.program);
      bindTexture(0, velocity.read.texture);
      ctx.uniform1i(advectVelProg.uniforms['uVelocity'], 0);
      ctx.uniform2f(advectVelProg.uniforms['uTexelSize'], invW, invH);
      ctx.uniform1f(advectVelProg.uniforms['uDt'], dt);
      ctx.uniform1f(advectVelProg.uniforms['uDamping'], velDamping);
      blit(velocity.write);
      velocity.swap();

      // Advect & diffuse watercolor pigment
      ctx.useProgram(advectDyeProg.program);
      bindTexture(0, velocity.read.texture);
      bindTexture(1, dye.read.texture);
      ctx.uniform1i(advectDyeProg.uniforms['uVelocity'], 0);
      ctx.uniform1i(advectDyeProg.uniforms['uDye'], 1);
      ctx.uniform2f(advectDyeProg.uniforms['uTexelSize'], invW, invH);
      ctx.uniform1f(advectDyeProg.uniforms['uDt'], dt);
      ctx.uniform1f(advectDyeProg.uniforms['uDamping'], dyeDamping);
      ctx.uniform1f(advectDyeProg.uniforms['uDiffusion'], diffusion);
      blit(dye.write);
      dye.swap();
    },

    render() {
      if (destroyed) return;
      ctx.useProgram(displayProg.program);
      bindTexture(0, dye.read.texture);
      bindTexture(1, velocity.read.texture);
      bindTexture(2, maskTex);
      ctx.uniform1i(displayProg.uniforms['uDye'], 0);
      ctx.uniform1i(displayProg.uniforms['uVelocity'], 1);
      ctx.uniform1i(displayProg.uniforms['uMask'], 2);
      ctx.uniform2f(displayProg.uniforms['uTexelSize'], invW, invH);
      blit(null);
    },

    destroy() {
      if (destroyed) return;
      destroyed = true;
      ctx.deleteBuffer(quadBuffer);
      cleanup();
      ctx.getExtension('WEBGL_lose_context')?.loseContext();
    },
  };
}
