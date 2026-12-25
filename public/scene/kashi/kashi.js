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

      // Round 5: photographic boat cutouts from Ayush's approved boats
      // mockup (canopy boat + rowing boat, bow-left, boatman + oar +
      // lanterns), composited over the Ganga with a rippling flipped
      // reflection, lantern streak and wake. cx centre (mu.x), wy
      // waterline (mu.y), w width (mu.x); sprite aspect ~3.4, waterline
      // sits at v=0.12 of the trimmed sprite.
      vec3 spriteBoat(vec3 c, sampler2D tex, vec2 mu, float cx, float wy, float w, float phase, float fade){
        float h = w * 2. / 3.42;
        float bob = (sin(uT * .55 + phase) * .0028 + sin(uT * .23 + phase * 1.7) * .0016) * (1. - uReduce);
        vec2 p = vec2((mu.x - cx) * 2., mu.y - wy - bob);
        float roll = sin(uT * .42 + phase) * .022 * (1. - uReduce);
        float cr = cos(roll), sr = sin(roll);
        vec2 rp = mat2(cr, -sr, sr, cr) * p;
        vec2 buv = vec2(rp.x / (w * 2.) + .5, rp.y / h + .12);
        if (buv.x > 0. && buv.x < 1. && buv.y > 0. && buv.y < 1.) {
          vec4 b = texture2D(tex, buv);
          // sit in the calm approved exposure: a touch desaturated/dim
          vec3 bc = mix(vec3(dot(b.rgb, vec3(.299, .587, .114))), b.rgb, .94) * .96;
          c = mix(c, bc, b.a * fade);
        }
        // reflection: flipped sprite squashed below the waterline,
        // wobbling sideways with the ripple, fading with depth
        float ly = mu.y - wy - bob;
        if (ly < 0. && ly > -h * .85) {
          float wob = sin(mu.y * 240. - uT * 1.6 * (1. - uReduce) + phase) * .0016 * (-ly / h);
          vec2 ruv = vec2((mu.x - cx + wob) / w + .5, .12 + (-ly / h) * .62);
          if (ruv.x > 0. && ruv.x < 1. && ruv.y < 1.) {
            vec4 r = texture2D(tex, ruv);
            float fall = 1. - smoothstep(0., h * .85, -ly);
            c = mix(c, r.rgb * vec3(.55, .42, .30), r.a * .30 * fall * fade);
          }
        }
        // lantern streak below the bow (left end) + gentle wake astern
        float streak = exp(-pow((mu.x - (cx - w * .40)) / (w * .045), 2.))
                     * (1. - smoothstep(0., h * .9, -ly)) * step(ly, 0.);
        float flick = .9 + .1 * sin(uT * 2.3 + phase * 3.) ;
        c += vec3(1., .58, .24) * streak * .16 * flick * fade
           * (.72 + .28 * sin(mu.y * 320. - uT * 3. * (1. - uReduce) + phase)); // wake-disturbed reflection
        // V-shaped wake astern (stern is right; boats travel bow-left):
        // two diverging foam lines spreading and fading, ripple bands
        // between them, lantern-lit foam colour.
        vec2 wp = vec2((mu.x - cx) * 2., mu.y - wy - bob);
        float wt = (wp.x - w * .86) / (w * 2.4); // 0 at stern -> 1 far astern
        if (wt > 0. && wt < 1.) {
          float spread = .004 + wt * h * .62;
          float lineD = abs(abs(wp.y + .002) - spread);
          float foamLine = exp(-lineD * lineD / .000035) * (1. - wt);
          float bands = sin(wt * 46. - uT * 2.2 * (1. - uReduce) + phase)
                      * (1. - smoothstep(0., spread, abs(wp.y + .002)));
          float foam = foamLine * .55 + max(bands, 0.) * .10 * (1. - wt);
          // foam sparkle breakup so it reads as water, not a drawn line
          foam *= smoothstep(0., .12, wt) * (1. - smoothstep(.65, 1., wt));
          foam *= .7 + .3 * hash(floor(mu * vec2(900., 450.)) + floor(uT * 2.));
          c += vec3(1., .72, .45) * foam * .30 * fade;
          c = mix(c, vec3(.05, .045, .04), foamLine * .10 * fade);
        }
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
