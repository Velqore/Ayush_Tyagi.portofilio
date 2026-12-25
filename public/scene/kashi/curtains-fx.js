/**
 * curtains-fx.js — curtainsjs effects rendered offscreen for use as
 * THREE.CanvasTexture sources inside the portfolio's Three.js room scene.
 *
 * Why offscreen: the Kashi window view and the window curtain live inside
 * the 3D room, so they must move with the Three.js camera. curtainsjs
 * therefore renders into hidden DOM containers and Three.js uploads those
 * canvases as textures. The shader work (Ganga ripple, diya flicker,
 * curtain sway/fold shading) is real curtainsjs; only the final composite
 * happens in Three.js.
 *
 * Two separate Curtains instances are used because one instance owns one
 * canvas at one size, and the two effects want different resolutions
 * (Kashi 1280x640, curtain 512x512). That is two extra WebGL contexts on
 * top of Three.js — well inside browser limits, and both are tiny,
 * manually rendered at ~30 fps (autoRender is off; update() drives them).
 *
 * Usage:
 *   import { createCurtainsFX } from './curtains-fx.js';
 *   const fx = createCurtainsFX({ kashiImageSrc: '/scene/tex/kashi.jpg' });
 *   // fx.kashiCanvas / fx.curtainCanvas are usable immediately (static
 *   // 2D fallback paintings). When fx.ready settles, rebind the textures:
 *   fx.ready.then(() => {
 *     kashiTex.image = fx.kashiCanvas;   kashiTex.needsUpdate = true;
 *     curtainTex.image = fx.curtainCanvas; curtainTex.needsUpdate = true;
 *   });
 *   // In the Three.js render loop, BEFORE renderer.render():
 *   if (fx.update(clockTimeSeconds)) {
 *     if (fx.dirty.kashi) kashiTex.needsUpdate = true;
 *     if (fx.dirty.curtain) curtainTex.needsUpdate = true;
 *   }
 *
 * Requires an importmap entry for the bare specifier "curtainsjs"
 * (see NOTES.md). If the import, WebGL, or the image fails, `ready`
 * resolves false and the canvases stay as static 2D paintings, so the
 * Three.js side never breaks.
 */

// ---------------------------------------------------------------------------
// Constants / defaults
// ---------------------------------------------------------------------------

// Round 5 sharpness: full texture resolution on desktop (2560x1280),
// 1600x800 on phone. The old 1280x640 canvas downscaled the texture and
// made the window soft/grainy at zoom.
const KASHI_W = (typeof window !== 'undefined' && window.innerWidth < 760) ? 1600 : 2560;
const KASHI_H = KASHI_W / 2;
const CURTAIN_W = 512;
const CURTAIN_H = 512;

// Existing curtain material colour in the scene (desktop.js). The curtain
// texture is painted in this colour, so the Three.js material colour must
// be white when this map is applied (see NOTES.md).
const CURTAIN_BASE = [0xb7 / 255, 0xab / 255, 0x98 / 255];

const DEFAULT_FPS = 30;
const INTRO_SECONDS = 2.5; // motion eases in over this long; no pop on swap
const IMAGE_TIMEOUT_MS = 10000;

// ---------------------------------------------------------------------------
// Shaders (GLSL ES 1.00 — curtainsjs prepends nothing; precision, attributes
// and varyings must be declared here, matching its default plane shaders).
// UV convention (verified in curtainsjs Geometry): vTextureCoord (0,0) is
// the BOTTOM-left of the displayed image, (1,1) the top-right.
// ---------------------------------------------------------------------------

const KASHI_VS = /* glsl */ `
precision mediump float;
attribute vec3 aVertexPosition;
attribute vec2 aTextureCoord;
varying vec3 vVertexPosition;
varying vec2 vTextureCoord;
uniform mat4 uMVMatrix;
uniform mat4 uPMatrix;
void main() {
  vTextureCoord = aTextureCoord;
  vVertexPosition = aVertexPosition;
  gl_Position = uPMatrix * uMVMatrix * vec4(aVertexPosition, 1.0);
}
`;

const KASHI_FS = /* glsl */ `
precision mediump float;
varying vec3 vVertexPosition;
varying vec2 vTextureCoord;
uniform sampler2D uSampler0;
uniform mat4 uTextureMatrix0;
uniform float uTime;   // seconds, internally integrated (pause-safe)
uniform float uMotion; // 0..1 eased intro / reduced-motion gate
// River mask tuning: x = mask starts, y = mask full (uv.x),
// z = shoreline height at uv.x=0, w = shoreline drop across the width.
uniform vec4 uRiverMask;

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}

void main() {
  vec2 uv = vTextureCoord;

  // --- River mask: right / lower area only, with a soft diagonal shore.
  float shore = uRiverMask.z - uRiverMask.w * uv.x;
  float mask = smoothstep(uRiverMask.x, uRiverMask.y, uv.x)
             * (1.0 - smoothstep(shore - 0.10, shore + 0.10, uv.y));
  mask *= uMotion;

  float t = uTime;

  // --- Slow ripple displacement, confined to the river.
  // Two long, slow wave trains; amplitude ~2px at 1280 wide. Nothing in
  // the architecture / sky / ghat steps moves.
  float waveA = sin(uv.y * 95.0 - t * 0.85 + sin(uv.x * 22.0 + t * 0.32) * 1.8);
  float waveB = sin(uv.y * 57.0 + uv.x * 34.0 - t * 0.55);
  vec2 ripple = vec2(
    waveA * 0.0016 + waveB * 0.0007,
    cos(uv.x * 70.0 - t * 0.62 + waveB * 1.4) * 0.0011
  ) * mask;

  vec2 texUv = (uTextureMatrix0 * vec4(uv + ripple, 0.0, 1.0)).xy;
  vec4 color = texture2D(uSampler0, texUv);
  float lum = dot(color.rgb, vec3(0.299, 0.587, 0.114));

  // --- Light shimmer on the water: warm sparkle riding the wave crests,
  // stronger where the painting is already bright (lamp reflections).
  float crest = pow(0.5 + 0.5 * waveA, 6.0);
  float shimmer = crest * mask * (0.30 + 0.70 * lum);
  color.rgb += vec3(1.0, 0.72, 0.42) * shimmer * 0.055;

  // --- Diya / lamp flicker: only warm bright spots breathe, very gently.
  float warm = smoothstep(0.02, 0.22, color.r - color.b);
  float bright = smoothstep(0.52, 0.92, lum) * warm;
  float cell = hash(floor(uv * vec2(90.0, 60.0)));
  float flicker = sin(t * 1.35 + cell * 39.0) * 0.6
                + sin(t * 2.17 + cell * 71.0) * 0.4;
  color.rgb *= 1.0 + bright * flicker * 0.055 * uMotion;

  // --- One slow boat-lantern reflection drifting on the river.
  // Elongated horizontally like a reflection streak; barely-there warm
  // glow, period ~90 s, so it reads as life, not as an object.
  vec2 lantern = vec2(0.74 + 0.055 * sin(t * 0.07),
                      0.145 + 0.016 * sin(t * 0.11 + 1.7));
  vec2 d = vec2((uv.x - lantern.x) * 2.0, (uv.y - lantern.y) * 6.5);
  float glow = exp(-dot(d, d) * 90.0);
  color.rgb += vec3(1.0, 0.66, 0.34) * glow * mask * 0.045;

  gl_FragColor = vec4(color.rgb, 1.0);
}
`;

const CURTAIN_VS = /* glsl */ `
precision mediump float;
attribute vec3 aVertexPosition;
attribute vec2 aTextureCoord;
varying vec3 vVertexPosition;
varying vec2 vTextureCoord;
varying float vFold; // -1..1 fold slope, for fragment shading
varying float vHang; // 0 at the rod (top), 1 at the hem (bottom)
uniform mat4 uMVMatrix;
uniform mat4 uPMatrix;
uniform float uTime;
uniform float uMotion;
uniform float uFolds; // number of vertical folds across the width

void main() {
  vec2 uv = aTextureCoord;
  float hangRaw = 1.0 - uv.y;                    // top pinned, hem free
  float hang = hangRaw * hangRaw * (3.0 - 2.0 * hangRaw); // smoothstep
  vHang = hang;

  float t = uTime;
  // Slow breeze: a gust envelope with a ~30 s swell, never a snap.
  float breeze = 0.55 + 0.45 * sin(t * 0.21 + sin(t * 0.073) * 2.0);

  // Fold wave travels very slowly sideways as the breeze passes.
  float phase = uv.x * 6.2831853 * uFolds
              + sin(t * 0.30 + uv.y * 1.6) * 0.55 * uMotion * breeze;
  float fold = sin(phase);
  vFold = cos(phase);

  vec3 pos = aVertexPosition;
  // Keep side edges sealed (no transparent gaps at the texture border).
  float edge = smoothstep(0.0, 0.09, uv.x) * (1.0 - smoothstep(0.91, 1.0, uv.x));

  // Depth of the folds: present even at the rod (gathered fabric),
  // deeper toward the hem. Static part remains under reduced motion.
  pos.z += fold * 0.030 * (0.35 + 0.65 * hang) * edge;

  // Gentle sway of the hanging cloth, growing toward the hem.
  pos.x += sin(t * 0.45 + uv.y * 2.3 + uv.x * 3.1)
         * 0.011 * hang * edge * breeze * uMotion;
  pos.z += sin(t * 0.36 + uv.x * 4.2)
         * 0.010 * hang * edge * breeze * uMotion;

  vTextureCoord = uv;
  vVertexPosition = pos;
  gl_Position = uPMatrix * uMVMatrix * vec4(pos, 1.0);
}
`;

const CURTAIN_FS = /* glsl */ `
precision mediump float;
varying vec3 vVertexPosition;
varying vec2 vTextureCoord;
varying float vFold;
varying float vHang;
uniform vec3 uBaseColor;
uniform float uFoldShade; // fold shading strength, keep gentle (see NOTES)

void main() {
  vec2 uv = vTextureCoord;
  vec3 base = uBaseColor;

  // Fold shading: crests catch warm window light, troughs fall off.
  // Deliberately gentle so it layers over the 3D curtain geometry
  // without fighting its own modelled folds.
  float shade = 1.0 + vFold * uFoldShade;
  vec3 color = base * shade;
  color += vec3(0.93, 0.87, 0.78) * pow(max(vFold, 0.0), 3.0) * 0.07;

  // Soft vertical falloff: slightly darker, cooler toward the hem.
  color *= mix(1.03, 0.92, vHang);
  color = mix(color, color * vec3(0.97, 0.98, 1.03), vHang * 0.5);

  // Faint woven texture. Low frequency + tiny amplitude so it cannot
  // shimmer/alias when the texture is minified in the 3D scene.
  float weave = sin(uv.x * 640.0) * sin(uv.y * 640.0);
  color *= 1.0 + weave * 0.012;

  gl_FragColor = vec4(color, 1.0);
}
`;

// ---------------------------------------------------------------------------
// 2D fallback paintings (also what shows for the first frames, before
// curtainsjs has loaded — so the window is never blank or black).
// ---------------------------------------------------------------------------

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function paintKashiPlaceholder(ctx, w, h) {
  // Night gradient: deep indigo sky, warm ghat band, darker river.
  const sky = ctx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0.0, '#101a33');
  sky.addColorStop(0.42, '#2a2c44');
  sky.addColorStop(0.58, '#6b4a33');
  sky.addColorStop(0.72, '#2c2f3d');
  sky.addColorStop(1.0, '#141b2a');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);
  // Deterministic diya dots along the ghat band / river edge.
  let seed = 7;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 260; i++) {
    const x = rand() * w;
    const y = h * (0.5 + rand() * 0.34);
    const r = 0.8 + rand() * 1.9;
    ctx.fillStyle = `rgba(255,${170 + (rand() * 60) | 0},90,${0.35 + rand() * 0.6})`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
}

function paintKashiImage(ctx, img, w, h) {
  // Cover-crop, matching the curtainsjs texture-matrix behaviour so the
  // fallback and the animated version frame the image identically.
  const scale = Math.max(w / img.naturalWidth, h / img.naturalHeight);
  const dw = img.naturalWidth * scale;
  const dh = img.naturalHeight * scale;
  ctx.drawImage(img, (w - dw) / 2, (h - dh) / 2, dw, dh);
}

function paintCurtainFallback(ctx, w, h) {
  const [r, g, b] = CURTAIN_BASE.map((v) => Math.round(v * 255));
  ctx.fillStyle = `rgb(${r},${g},${b})`;
  ctx.fillRect(0, 0, w, h);
  // Static vertical fold stripes, same fold count as the shader default.
  const folds = 7;
  for (let x = 0; x < w; x++) {
    const s = Math.cos((x / w) * Math.PI * 2 * folds);
    const a = Math.abs(s) * 0.13;
    ctx.fillStyle = s > 0 ? `rgba(255,246,230,${a})` : `rgba(60,48,36,${a})`;
    ctx.fillRect(x, 0, 1, h);
  }
  const v = ctx.createLinearGradient(0, 0, 0, h);
  v.addColorStop(0, 'rgba(255,250,238,0.06)');
  v.addColorStop(1, 'rgba(40,32,24,0.12)');
  ctx.fillStyle = v;
  ctx.fillRect(0, 0, w, h);
}

// ---------------------------------------------------------------------------
// DOM helpers
// ---------------------------------------------------------------------------

/**
 * Hidden-but-laid-out container. curtainsjs sizes planes from
 * getBoundingClientRect, so display:none (0x0) would break it. The
 * container is fixed, parked far offscreen, inert, and aria-hidden.
 * Plane position is computed relative to the container centre (verified
 * in curtainsjs Plane._setWorldPosition), so absolute page position does
 * not affect the rendered frame.
 */
function makeStage(w, h) {
  const container = document.createElement('div');
  container.setAttribute('aria-hidden', 'true');
  container.style.cssText =
    `position:fixed;left:-10000px;top:0;width:${w}px;height:${h}px;` +
    'overflow:hidden;pointer-events:none;visibility:hidden;';
  document.body.appendChild(container);
  return container;
}

function makePlaneEl(container, w, h, overscan = 0) {
  const el = document.createElement('div');
  el.style.cssText =
    `position:absolute;left:${-overscan}px;top:${-overscan}px;` +
    `width:${w + overscan * 2}px;height:${h + overscan * 2}px;`;
  container.appendChild(el);
  return el;
}

function loadImage(src) {
  return new Promise((resolve, reject) => {
    if (!src) return reject(new Error('no kashiImageSrc'));
    const img = new Image();
    // Required for WebGL texture upload of cross-origin images; harmless
    // same-origin. If the host sends no CORS headers this rejects and we
    // fall back to the painted placeholder (never a tainted canvas).
    img.crossOrigin = 'anonymous';
    const timer = setTimeout(() => reject(new Error('kashi image timeout')), IMAGE_TIMEOUT_MS);
    img.onload = () => { clearTimeout(timer); resolve(img); };
    img.onerror = () => { clearTimeout(timer); reject(new Error('kashi image failed to load')); };
    img.src = src;
  });
}

const clamp01 = (v) => Math.min(1, Math.max(0, v));
const smootherstep = (v) => { v = clamp01(v); return v * v * v * (v * (v * 6 - 15) + 10); };

// ---------------------------------------------------------------------------
// Main entry
// ---------------------------------------------------------------------------

/**
 * @param {object} options
 * @param {string} options.kashiImageSrc  URL of the Kashi ghat image.
 * @param {boolean} [options.reducedMotion]  Defaults to the
 *   prefers-reduced-motion media query. When true, one static frame is
 *   rendered (fold shading / image intact) and update() becomes a no-op.
 * @param {number} [options.fps=30]  Render throttle for both effects.
 * @param {number[]} [options.riverMask]  [xStart, xFull, shoreAtLeft,
 *   shoreDrop] in uv space; tune if the final image composition differs.
 * @param {number} [options.folds=7]  Curtain fold count.
 * @param {number} [options.foldShade=0.14]  Curtain fold shading strength.
 * @param {function} [options.onFallback]  Called with a reason string if
 *   an effect falls back to its static 2D canvas (also after ready, e.g.
 *   on WebGL context loss).
 * @returns {{kashiCanvas: HTMLCanvasElement, curtainCanvas: HTMLCanvasElement,
 *   update: function(number): boolean, dispose: function(),
 *   ready: Promise<boolean>, dirty: {kashi: boolean, curtain: boolean},
 *   isLive: function(): boolean}}
 *   ready resolves true only if BOTH effects are live curtainsjs planes.
 *   On partial failure the healthy effect keeps animating and the failed
 *   canvas stays/reverts to its 2D painting — always rebind texture.image
 *   from fx.kashiCanvas / fx.curtainCanvas when ready settles.
 */
export function createCurtainsFX(options = {}) {
  const {
    kashiImageSrc,
    fps = DEFAULT_FPS,
    riverMask = [0.34, 0.58, 0.42, 0.16],
    folds = 7,
    foldShade = 0.14,
    onFallback = null,
  } = options;

  const reducedMotion = options.reducedMotion !== undefined
    ? !!options.reducedMotion
    : (typeof window !== 'undefined' && !!window.matchMedia &&
       window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  // Non-DOM environment (SSR/tests): inert object, ready=false.
  if (typeof document === 'undefined' || !document.body) {
    return {
      kashiCanvas: null,
      curtainCanvas: null,
      dirty: { kashi: false, curtain: false },
      update: () => false,
      dispose: () => {},
      isLive: () => false,
      ready: Promise.resolve(false),
    };
  }

  // Fallback canvases exist synchronously so Three can texture immediately.
  const kashiFallback = makeCanvas(KASHI_W, KASHI_H);
  paintKashiPlaceholder(kashiFallback.getContext('2d'), KASHI_W, KASHI_H);
  const curtainFallback = makeCanvas(CURTAIN_W, CURTAIN_H);
  paintCurtainFallback(curtainFallback.getContext('2d'), CURTAIN_W, CURTAIN_H);

  const state = {
    disposed: false,
    live: { kashi: false, curtain: false },       // curtains plane healthy
    contextLost: { kashi: false, curtain: false },
    instances: { kashi: null, curtain: null },    // {curtains, plane, container}
    canvases: { kashi: kashiFallback, curtain: curtainFallback },
    shaderTime: 0,
    intro: 0,
    lastWallTime: null,
    lastRenderAt: -Infinity,
    staticFrameRendered: false,
  };

  const frameInterval = 1 / Math.max(1, fps);

  function noteFallback(which, reason) {
    if (onFallback) {
      try { onFallback(which, reason); } catch (_) { /* listener errors are not ours */ }
    }
  }

  function teardownInstance(which) {
    const inst = state.instances[which];
    if (!inst) return;
    state.instances[which] = null;
    state.live[which] = false;
    try { inst.plane && inst.plane.remove(); } catch (_) {}
    try {
      inst.curtains && inst.curtains.dispose();
      // autoRender is off, and curtainsjs finishes disposal from its
      // nextRender queue — flush it explicitly or the context leaks.
      inst.curtains && inst.curtains.render();
    } catch (_) {}
    try { inst.container && inst.container.remove(); } catch (_) {}
  }

  function revertToFallback(which, reason) {
    teardownInstance(which);
    state.canvases[which] = which === 'kashi' ? kashiFallback : curtainFallback;
    noteFallback(which, reason);
  }

  function makeCurtains(Curtains, container) {
    return new Curtains({
      container,
      // preserveDrawingBuffer is ESSENTIAL: Three.js uploads this canvas
      // from a different WebGL context, possibly frames after we drew.
      // Without it the buffer may already be cleared and the texture
      // uploads blank. Cost is negligible at these sizes / 30 fps.
      preserveDrawingBuffer: true,
      alpha: false,
      antialias: false, // fullscreen quads; nothing to antialias
      depth: false,
      stencil: false,
      failIfMajorPerformanceCaveat: false, // slow-but-working beats fallback
      autoRender: false,  // update() drives rendering (throttle + pause)
      autoResize: false,  // fixed-size stages; ignore window resizes
      watchScroll: false,
      pixelRatio: 1,      // exact canvas sizes regardless of display DPR
      production: true,   // no console noise in the shipped site
    });
  }

  function wireContextEvents(which, curtains) {
    curtains.onContextLost(() => {
      state.contextLost[which] = true;
      noteFallback(which, 'webgl-context-lost');
    });
    curtains.onContextRestored(() => {
      state.contextLost[which] = false;
      state.staticFrameRendered = false; // force one fresh frame
      renderFrame(0);
    });
  }

  function renderFrame(dt) {
    state.shaderTime += dt;
    state.intro = clamp01(state.intro + dt / INTRO_SECONDS);
    const motion = reducedMotion ? 0 : smootherstep(state.intro);
    let drewKashi = false;
    let drewCurtain = false;

    for (const which of ['kashi', 'curtain']) {
      const inst = state.instances[which];
      if (!inst || !state.live[which] || state.contextLost[which]) continue;
      const u = inst.plane.uniforms;
      if (u && u.uTime) u.uTime.value = state.shaderTime;
      if (u && u.uMotion) u.uMotion.value = motion;
      inst.curtains.render();
      if (which === 'kashi') drewKashi = true; else drewCurtain = true;
    }
    fx.dirty.kashi = drewKashi;
    fx.dirty.curtain = drewCurtain;
    return drewKashi || drewCurtain;
  }

  // --- Async init: image preload + dynamic import in parallel. ----------
  // The image is preloaded BEFORE creating the plane so curtainsjs sees a
  // complete <img> and uploads synchronously; with autoRender off, its
  // onReady queue would otherwise only flush on a render() call, which
  // could deadlock an integrator awaiting `ready` before starting update().
  const ready = (async () => {
    const [imgResult, libResult] = await Promise.allSettled([
      loadImage(kashiImageSrc),
      import('curtainsjs'),
    ]);

    if (state.disposed) return false;

    // Paint the real image into the fallback either way: it is what shows
    // until the swap, and forever if curtainsjs is unavailable.
    if (imgResult.status === 'fulfilled') {
      paintKashiImage(kashiFallback.getContext('2d'), imgResult.value, KASHI_W, KASHI_H);
    }

    if (libResult.status !== 'fulfilled') {
      noteFallback('kashi', 'curtainsjs import failed');
      noteFallback('curtain', 'curtainsjs import failed');
      return false;
    }
    const { Curtains, Plane } = libResult.value;
    if (typeof Curtains !== 'function' || typeof Plane !== 'function') {
      noteFallback('kashi', 'curtainsjs exports missing');
      noteFallback('curtain', 'curtainsjs exports missing');
      return false;
    }

    // ---- Kashi plane ----
    if (imgResult.status === 'fulfilled') {
      try {
        const container = makeStage(KASHI_W, KASHI_H);
        const curtains = makeCurtains(Curtains, container);
        if (!curtains.gl || !curtains.canvas) throw new Error('no WebGL context');
        const planeEl = makePlaneEl(container, KASHI_W, KASHI_H);
        const img = imgResult.value;
        img.style.display = 'none';
        planeEl.appendChild(img);
        const plane = new Plane(curtains, planeEl, {
          vertexShader: KASHI_VS,
          fragmentShader: KASHI_FS,
          widthSegments: 1,
          heightSegments: 1,
          alwaysDraw: true,   // offscreen: never frustum-cull
          watchScroll: false,
          depthTest: false,
          cullFace: 'none',
          uniforms: {
            uTime: { name: 'uTime', type: '1f', value: 0 },
            uMotion: { name: 'uMotion', type: '1f', value: 0 },
            uRiverMask: { name: 'uRiverMask', type: '4f', value: riverMask.slice() },
          },
        });
        state.instances.kashi = { curtains, plane, container };
        state.live.kashi = true;
        state.canvases.kashi = curtains.canvas;
        wireContextEvents('kashi', curtains);
      } catch (err) {
        revertToFallback('kashi', String(err && err.message || err));
      }
    } else {
      noteFallback('kashi', String(imgResult.reason && imgResult.reason.message || imgResult.reason));
    }

    if (state.disposed) { teardownInstance('kashi'); return false; }

    // ---- Curtain plane (no texture source; procedural fabric) ----
    try {
      const container = makeStage(CURTAIN_W, CURTAIN_H);
      const curtains = makeCurtains(Curtains, container);
      if (!curtains.gl || !curtains.canvas) throw new Error('no WebGL context');
      // 16px overscan: vertex sway/fold depth can never expose a
      // transparent edge; the outer ~3% of fabric is simply cropped.
      const planeEl = makePlaneEl(container, CURTAIN_W, CURTAIN_H, 16);
      const plane = new Plane(curtains, planeEl, {
        vertexShader: CURTAIN_VS,
        fragmentShader: CURTAIN_FS,
        widthSegments: 64,
        heightSegments: 32,
        alwaysDraw: true,
        watchScroll: false,
        depthTest: false,
        cullFace: 'none',
        autoloadSources: false,
        uniforms: {
          uTime: { name: 'uTime', type: '1f', value: 0 },
          uMotion: { name: 'uMotion', type: '1f', value: 0 },
          uFolds: { name: 'uFolds', type: '1f', value: folds },
          uFoldShade: { name: 'uFoldShade', type: '1f', value: foldShade },
          uBaseColor: { name: 'uBaseColor', type: '3f', value: CURTAIN_BASE.slice() },
        },
      });
      state.instances.curtain = { curtains, plane, container };
      state.live.curtain = true;
      state.canvases.curtain = curtains.canvas;
      wireContextEvents('curtain', curtains);
    } catch (err) {
      revertToFallback('curtain', String(err && err.message || err));
    }

    if (state.disposed) {
      teardownInstance('kashi');
      teardownInstance('curtain');
      return false;
    }

    // First frame now, so the canvases hold a correct static image the
    // moment `ready` settles and the integrator rebinds the textures.
    if (state.live.kashi || state.live.curtain) {
      renderFrame(0);
      state.staticFrameRendered = true;
    }
    return state.live.kashi && state.live.curtain;
  })();

  const fx = {
    get kashiCanvas() { return state.canvases.kashi; },
    get curtainCanvas() { return state.canvases.curtain; },
    dirty: { kashi: false, curtain: false },
    ready,

    isLive() {
      return !state.disposed && state.live.kashi && state.live.curtain &&
        !state.contextLost.kashi && !state.contextLost.curtain;
    },

    /**
     * Drive the effects. Call once per Three.js frame with a monotonic
     * time in seconds (e.g. THREE.Clock elapsed). Renders at most `fps`
     * times per second, pauses while the tab is hidden, and integrates
     * its own shader clock from clamped deltas so pausing/resuming never
     * makes the water or fabric jump.
     * @returns {boolean} true if a new frame was drawn; check fx.dirty
     *   for which canvas(es) changed and set texture.needsUpdate only
     *   for those.
     */
    update(timeSeconds) {
      fx.dirty.kashi = false;
      fx.dirty.curtain = false;
      if (state.disposed) return false;
      if (!state.live.kashi && !state.live.curtain) return false;
      if (typeof document !== 'undefined' && document.hidden) {
        state.lastWallTime = null; // resume without a time jump
        return false;
      }
      const now = typeof timeSeconds === 'number' && isFinite(timeSeconds)
        ? timeSeconds
        : performance.now() / 1000;

      if (reducedMotion) {
        // One static frame was rendered at init; nothing ever moves.
        if (!state.staticFrameRendered) {
          state.staticFrameRendered = true;
          return renderFrame(0);
        }
        return false;
      }

      if (now - state.lastRenderAt < frameInterval - 0.001) return false;
      const dt = state.lastWallTime === null
        ? 0
        : Math.min(0.1, Math.max(0, now - state.lastWallTime));
      state.lastWallTime = now;
      state.lastRenderAt = now;
      return renderFrame(dt);
    },

    /** Remove planes, lose both WebGL contexts, remove hidden DOM. */
    dispose() {
      if (state.disposed) return;
      state.disposed = true;
      teardownInstance('kashi');
      teardownInstance('curtain');
      state.canvases.kashi = kashiFallback;
      state.canvases.curtain = curtainFallback;
    },
  };

  return fx;
}

export default createCurtainsFX;
