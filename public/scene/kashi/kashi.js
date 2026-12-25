// Kashi ghat night backdrop: replaces the Berlin living-city window entirely.
// The photo sits on the same 30 m cylinder the room was built around, so camera
// parallax, window framing and baked room light behave exactly as before.
// Motion is slow and eased by construction: diya/lamp flicker is a gentle
// amplitude wobble, the Ganga reflection shimmer comes from the curtainsjs
// ripple pass (curtains-fx.js), and three lantern boats drift slowly across
// the river (photographic cutouts from the approved mockup, bobbing/rolling).
// prefers-reduced-motion freezes all of it (boats hold still, in view).
//
// Round 3 light balance (approved mockup, 25 Dec 2026): the harsh blue-white
// reflection above the desk lamp is switched OFF (blue-dominant bright spots
// are pulled down and warmed), diya mid-tones are lifted a little so the
// ghats/temples/boats/Ganga reflections stay recognisable, highlights stay
// soft-kneed below the desk lamp/TV, and the whole outside is graded a bit
// less warm to match the room's calmer night balance.
import { cylinderGeometry, placeCylinder } from "../city/lib/common.js";
import { KASHI_TEXTURE_DATA_URI } from "./kashi-texture.js";
import { createCurtainsFX } from "./curtains-fx.js";
import { BOAT_MAIN_DATA_URI, BOAT_SMALL_DATA_URI } from "./boat-sprites.js";

export const KASHI_ASPECT = 2.0; // width / height of kashi-texture.js image

export function createKashi(THREE, { scene, BH, BZ0, reducedMotion = false }) {
  const uniforms = {
    map: { value: null },
    uT: { value: 0 },
    uPhoto: { value: 0 },
    uPan: { value: -0.04 },
    uBH: { value: BH },
    uReduce: { value: reducedMotion ? 1 : 0 },
    uLamp: { value: 1 }, // desk lamp 0..1: outside sits below inside light
    uPhone: { value: 0 }, // portrait phone: outside lifted so ghats read on small screens
    mapBoatMain: { value: null },
    mapBoatSmall: { value: null },
  };
  const mat = new THREE.ShaderMaterial({
    uniforms, side: THREE.BackSide, depthWrite: true,
    vertexShader: `varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
    fragmentShader: `
      precision highp float;
      varying vec3 vP;
      uniform sampler2D map;
      uniform sampler2D mapBoatMain;
      uniform sampler2D mapBoatSmall;
      uniform float uT, uPhoto, uPan, uBH, uReduce, uLamp, uPhone;
      float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
      // smooth value noise: foam/reflection breakup without blocky cells
      float vnoise(vec2 p){
        vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
        return mix(mix(hash(i), hash(i + vec2(1., 0.)), f.x),
                   mix(hash(i + vec2(0., 1.)), hash(i + vec2(1., 1.)), f.x), f.y);
      }

      // Round 5: photographic boat cutouts from Ayush's approved boats
      // mockup (canopy boat + rowing boat, bow-left, boatman + oar +
      // lanterns), composited over the Ganga with a rippling flipped
      // reflection, lantern streak and wake. cx centre (mu.x), wy
      // waterline (mu.y), w width (mu.x); sprite aspect ~3.4, waterline
      // sits at v=0.12 of the trimmed sprite.
      vec3 spriteBoat(vec3 c, sampler2D tex, vec2 mu, float cx, float wy, float w, float phase, float fade){
        float h = w * 2. / 3.42;
        float bob = (sin(uT * .55 + phase) * .0017 + sin(uT * .23 + phase * 1.7) * .0010) * (1. - uReduce);
        vec2 p = vec2((mu.x - cx) * 2., mu.y - wy - bob);
        float roll = sin(uT * .42 + phase) * .022 * (1. - uReduce);
        float cr = cos(roll), sr = sin(roll);
        vec2 rp = mat2(cr, -sr, sr, cr) * p;
        vec2 buv = vec2(rp.x / (w * 2.) + .5, rp.y / h + .235); // sunk: hull bottom below surface
        if (buv.x > 0. && buv.x < 1. && buv.y > 0. && buv.y < 1.) {
          vec4 b = texture2D(tex, buv);
          // sit in the calm approved exposure: a touch desaturated/dim
          vec3 bc = mix(vec3(dot(b.rgb, vec3(.299, .587, .114))), b.rgb, .94) * .96;
          // waterline cut: hull below the surface (ly < -0.14h) fades and
          // darkens into the water — the boat sits IN the Ganga, not on it
          float sub = smoothstep(-h * .23, -h * .16, mu.y - wy - bob);
          bc *= mix(.38, 1., sub);
          c = mix(c, bc, b.a * mix(.16, 1., sub) * fade);
        }
        // Waterline contact: the sprite hull bottom sits ~0.10h below wy,
        // so shadow/reflection/wake all anchor there (dy = depth below the
        // hull bottom) — this grounds the boat instead of floating it.
        float ly = mu.y - wy - bob;
        float dy = -(ly + h * .165); // >0 below the water surface
        // contact shadow: soft dark ellipse hugging the hull, feathered
        // on every edge, plus a faint warm waterline rim where hull meets
        // water (broken up by noise so it never reads as a drawn line)
        float shX = (mu.x - cx) / (w * .54);
        float shadow = exp(-shX * shX * 1.9) * exp(-pow((dy - h * .02) / (h * .10), 2.));
        c = mix(c, c * vec3(.30, .29, .34), shadow * .78 * fade);
        float rimN = .45 + .55 * vnoise(vec2(mu.x * 620., phase * 7. + uT * .35 * (1. - uReduce)));
        float rim = exp(-pow(dy / (h * .045), 2.)) * exp(-shX * shX * 1.6) * rimN;
        c += vec3(1., .62, .30) * rim * .07 * fade;
        // reflection: flipped sprite squashed below the hull bottom,
        // wobbling sideways, ripple-broken, fading with depth; strongest
        // right at the waterline so hull and reflection touch
        if (dy > 0. && dy < h * .8) {
          float wob = sin(mu.y * 260. - uT * 1.6 * (1. - uReduce) + phase) * .0018 * (dy / h);
          vec2 ruv = vec2((mu.x - cx + wob) / w + .5, .235 + (dy / h) * .58);
          if (ruv.x > 0. && ruv.x < 1. && ruv.y < 1.) {
            vec4 r = texture2D(tex, ruv);
            float fall = pow(1. - smoothstep(0., h * .8, dy), 1.4);
            float ripple = .62 + .38 * vnoise(vec2(mu.x * 480., mu.y * 900. - uT * 1.4 * (1. - uReduce) + phase));
            c = mix(c, r.rgb * vec3(.50, .38, .27), r.a * .27 * fall * ripple * fade);
          }
        }
        // lantern streak below the bow (left end): widens and breaks up
        // with depth, integrated into the reflection rather than a beam
        float depthK = clamp(dy / (h * .9), 0., 1.);
        float streak = exp(-pow((mu.x - (cx - w * .40)) / (w * (.030 + .05 * depthK)), 2.))
                     * (1. - smoothstep(0., h * .9, dy)) * step(0., dy);
        float flick = .9 + .1 * sin(uT * 2.3 + phase * 3.);
        float streakN = .35 + .65 * vnoise(vec2(mu.x * 700., mu.y * 1100. - uT * 2.2 * (1. - uReduce) + phase));
        c += vec3(1., .58, .24) * streak * .11 * flick * streakN * fade;
        // Wake astern (stern right; boats travel bow-left): curved
        // diverging ripple lines + chevron bands inside, every edge
        // feathered by smooth envelopes, foam broken by flowing noise,
        // dim lantern-lit colour — no rectangular patch, no straight
        // bright streaks.
        vec2 wp = vec2((mu.x - cx) * 2., -dy); // wp.y: 0 at hull bottom, - below
        float wt = (wp.x - w * .80) / (w * 2.6); // 0 at stern -> 1 far astern
        if (wt > 0. && wt < 1.) {
          float env = smoothstep(0., .16, wt) * pow(1. - smoothstep(.35, 1., wt), 1.5);
          float spread = .0015 + pow(wt, 1.35) * h * .40; // curved divergence
          float lat = abs(wp.y + h * .02);
          float sigma = .0011 + wt * .0032; // lines soften as they spread
          float lineD = (lat - spread) / sigma;
          float foamLine = exp(-lineD * lineD * .5);
          // chevron bands: phase bends with lateral distance (V ripples)
          float chev = sin(wt * 40. - lat * 260. - uT * 2.0 * (1. - uReduce) + phase);
          float interior = 1. - smoothstep(spread * .45, spread, lat);
          float bands = max(chev, 0.) * interior;
          // flowing foam breakup: noise advected astern, two scales
          float flow = vnoise(vec2(wt * 26. - uT * .55 * (1. - uReduce), wp.y * 420. + phase * 9.));
          float flow2 = vnoise(vec2(wt * 70. - uT * 1.1 * (1. - uReduce), wp.y * 900. + phase * 3.));
          float breakup = smoothstep(.28, .85, flow * .65 + flow2 * .35);
          float foam = (foamLine * .8 + bands * .35) * env * breakup;
          c += vec3(1., .70, .42) * foam * .15 * fade;
          // dark trough just inside the foam lines for depth
          float trough = exp(-pow((lat - spread * .72) / (sigma * 2.4), 2.)) * env * breakup;
          c = mix(c, c * .82, trough * .35 * fade);
        }
        // bow + stern ripple rings at the waterline: two expanding
        // elliptical rings each end, noise-broken, lantern-lit
        float ringN = .35 + .65 * vnoise(vec2(mu.x * 560., mu.y * 800. - uT * 1.8 * (1. - uReduce) + phase));
        float bowR = length(vec2((mu.x - (cx - w * .47)) / (w * .17), dy / (h * .16)));
        float sternR = length(vec2((mu.x - (cx + w * .47)) / (w * .15), dy / (h * .14)));
        float rings = exp(-pow((bowR - .75) * 2.6, 2.)) + .55 * exp(-pow((bowR - 1.35) * 2.2, 2.))
                    + exp(-pow((sternR - .7) * 2.6, 2.)) + .5 * exp(-pow((sternR - 1.3) * 2.2, 2.));
        c += vec3(1., .68, .40) * rings * ringN * step(-h * .02, dy) * .085 * fade;
        return c;
      }

      void main(){
        vec2 uv = vec2(.5 + (atan(vP.x, -vP.z) * 30. / 47.) + uPan, vP.y / uBH + .6);
        vec2 mu = vec2(1. - abs(mod(uv.x, 2.) - 1.), clamp(uv.y, .002, .998));
        vec3 sky = vec3(.010, .013, .026);
        vec3 c = mix(sky, texture2D(map, mu).rgb, uPhoto);
        float l = dot(c, vec3(.299, .587, .114));
        // diya / lamp flicker: only the brightest points breathe, slowly
        float flick = .93 + .07 * sin(uT * 1.7 + hash(floor(mu * vec2(320., 160.))) * 40.);
        flick = mix(flick, 1., uReduce);
        c *= mix(1., flick, smoothstep(.50, .90, l));
        // Round 4 texture is already a true night panorama (dark blue sky,
        // diya rows, dark Ganga) matching the approved mockup, so the old
        // blue-kill/glare grade is gone — it would destroy the sky. Only a
        // whisper of glare suppression remains above the desk lamp.
        float pale = smoothstep(.55, .85, l) * (1. - smoothstep(.04, .18, max(c.r, max(c.g, c.b)) - min(c.r, min(c.g, c.b))));
        vec2 glareD = (mu - vec2(.36, .60)) / vec2(.15, .17);
        float glare = exp(-dot(glareD, glareD) * 2.2);
        c *= 1. - pale * glare * .35;
        // Diya lift: gentle mid-tone raise so ghats/temples/boats/reflections
        // read clearly, without touching the highlight ceiling.
        float mid = smoothstep(.08, .35, l) * (1. - smoothstep(.60, .95, l));
        float warmPix = smoothstep(0., .15, c.r - c.b);
        c += c * mid * warmPix * .18;
        c = pow(c, vec3(1.12)); // texture is already night-graded; keep it faithful
        // Soft-knee the brightest lamps/reflections: outside stays below
        // the desk lamp and TV. Lamp on: dimmer; lamp off: glows a little.
        float knee = smoothstep(.35, .95, l);
        c *= 1. - mix(.34, .20, uPhone) * knee;
        c = mix(c, vec3(1.) - exp(-c * 1.3), .40); // gentle filmic shoulder
        float exposure = mix(1.02, .86, uLamp) + .10 * uPhone;
        // Less-warm grade: near-neutral glass tint, slight desaturation.
        c = mix(vec3(dot(c, vec3(.299, .587, .114))), c, .92);
        c *= vec3(.97, .94, .90) * exposure;
        // Boats on the Ganga: photographic canopy + rowing boats drifting
        // right-to-left (bow-left sprites) at parallax speeds, bobbing and
        // rolling gently, reflections rippling below. Soft fade behind the
        // curtains/frame — no pops. Reduced motion: uT frozen, boats hold.
        float xFar  = mix(.76, .30, fract(uT / 170. + .39));
        float xMain = mix(.78, .28, fract(uT / 125. + .60)); // canopy boat in frame at load
        float xNear = mix(.80, .26, fract(uT / 95. + .33));
        c = spriteBoat(c, mapBoatSmall, mu, xFar, .374, .052, 2.1,
                       smoothstep(.30, .40, xFar) * (1. - smoothstep(.66, .76, xFar)));
        c = spriteBoat(c, mapBoatMain, mu, xMain, .340, .112, 0.0,
                       smoothstep(.28, .40, xMain) * (1. - smoothstep(.66, .78, xMain)));
        c = spriteBoat(c, mapBoatSmall, mu, xNear, .308, .082, 4.4,
                       smoothstep(.26, .38, xNear) * (1. - smoothstep(.68, .80, xNear)));
        // gentle mist over the far bank
        c = mix(c, vec3(.030, .038, .062), smoothstep(.70, .92, mu.y) * .22);
        gl_FragColor = vec4(c, 1.);
      }`,
  });
  const backdrop = new THREE.Mesh(cylinderGeometry(THREE, BH), mat);
  placeCylinder(backdrop, BH, BZ0);
  backdrop.renderOrder = 1;
  backdrop.name = "kashi_backdrop";
  scene.add(backdrop);

  // curtainsjs ripple (Ganga) + curtain fabric, rendered offscreen and used as
  // textures here so they track the moving camera exactly. Static fallback
  // canvases are provided by createCurtainsFX if WebGL/curtainsjs fails.
  const fx = createCurtainsFX({ kashiImageSrc: KASHI_TEXTURE_DATA_URI, reducedMotion, folds: 5, foldShade: 0.06 });
  const tex = new THREE.CanvasTexture(fx.kashiCanvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.generateMipmaps = true; // Round 5: mipmaps stop desk-view shimmer
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = 4;
  uniforms.map.value = tex;
  const curtainTex = new THREE.CanvasTexture(fx.curtainCanvas);
  curtainTex.colorSpace = THREE.SRGBColorSpace;
  curtainTex.generateMipmaps = false;
  curtainTex.minFilter = THREE.LinearFilter;
  curtainTex.wrapS = curtainTex.wrapT = THREE.RepeatWrapping;
  // canvases swap from static fallback to curtainsjs WebGL canvases on settle: rebind
  fx.ready.then(ok => {
    tex.image = fx.kashiCanvas; tex.needsUpdate = true;
    curtainTex.image = fx.curtainCanvas; curtainTex.needsUpdate = true;
    uniforms.uPhoto.value = 1;
    return ok;
  });
  // photographic boat sprites
  for (const [key, src] of [["mapBoatMain", BOAT_MAIN_DATA_URI], ["mapBoatSmall", BOAT_SMALL_DATA_URI]]) {
    const bt = new THREE.Texture();
    bt.colorSpace = THREE.SRGBColorSpace;
    bt.generateMipmaps = true;
    bt.minFilter = THREE.LinearMipmapLinearFilter;
    bt.magFilter = THREE.LinearFilter;
    bt.anisotropy = 4;
    const bi = new Image();
    bi.onload = () => { bt.image = bi; bt.needsUpdate = true; };
    bi.src = src;
    uniforms[key].value = bt;
  }
  // fade the photo in once it is actually drawable
  const img = new Image();
  img.onload = () => { uniforms.uPhoto.value = 1; };
  img.src = KASHI_TEXTURE_DATA_URI;

  // Boat clock: integrated from dt so a hidden tab (no frames) pauses the
  // boats exactly where they were — no jump on return. uT also drives the
  // diya flicker, so the whole outside shares the pause-safe clock.
  let boatT = 0;
  return {
    backdrop, curtainTex, fx,
    rain: null, weather: null,
    update(T, dt, lampK = 1, phoneK = 0) {
      uniforms.uPhone.value = phoneK;
      uniforms.uLamp.value += (Math.max(0, Math.min(1, lampK)) - uniforms.uLamp.value) * Math.min(1, (dt || .016) * 2.2);
      if (!reducedMotion && !(typeof document !== "undefined" && document.hidden)) {
        boatT += Math.min(Math.max(dt || 0, 0), .1); // clamp tab-switch dt
      }
      uniforms.uT.value = reducedMotion ? 0 : boatT;
      if (fx.update(T)) {
        if (fx.dirty?.kashi) tex.needsUpdate = true;
        if (fx.dirty?.curtain) curtainTex.needsUpdate = true;
      }
    },
    dispose() {
      scene.remove(backdrop); backdrop.geometry.dispose(); mat.dispose(); tex.dispose(); curtainTex.dispose(); fx.dispose();
    },
  };
}
