// Kashi ghat night backdrop: replaces the Berlin living-city window entirely.
// The photo sits on the same 30 m cylinder the room was built around, so camera
// parallax, window framing and baked room light behave exactly as before.
// Motion is slow and eased by construction: diya/lamp flicker is a gentle
// amplitude wobble, the Ganga reflection shimmer comes from the curtainsjs
// ripple pass (curtains-fx.js), and three lantern boats drift slowly across
// the river (shader silhouettes with bobbing, roll and lantern reflections).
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
  };
  const mat = new THREE.ShaderMaterial({
    uniforms, side: THREE.BackSide, depthWrite: true,
    vertexShader: `varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
    fragmentShader: `
      precision highp float;
      varying vec3 vP;
      uniform sampler2D map;
      uniform float uT, uPhoto, uPan, uBH, uReduce, uLamp, uPhone;
      float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }

      // One lantern boat: dark hull with raised bow/stern, canopy, mast,
      // two seated figures, warm lantern + rippling reflection below.
      // mu: texture space; cx/cy centre; s size (mu.y units); phase bob offset.
      // Returns rgb to ADD for lantern/reflection; silhouette darkening is
      // applied through the alpha channel of the returned vec4.
      vec4 boat(vec2 mu, float cx, float cy, float s, float phase, float fade){
        float bob = sin(uT * .55 + phase) * .0035 + sin(uT * .23 + phase * 1.7) * .002;
        bob *= 1. - uReduce;
        vec2 p = vec2((mu.x - cx) * 2., mu.y - cy - bob) / s;
        // gentle roll around the waterline
        float roll = sin(uT * .42 + phase) * .028 * (1. - uReduce);
        float cr = cos(roll), sr = sin(roll);
        p = mat2(cr, -sr, sr, cr) * p;
        float ax = abs(p.x);
        // hull: keel curve below, gunwale rising at bow/stern
        float keel = -.14 + .16 * ax * ax;
        float gun = .06 + .15 * smoothstep(.55, 1., ax);
        float hull = step(ax, 1.) * smoothstep(keel - .03, keel + .02, p.y)
                   * (1. - smoothstep(gun - .02, gun + .03, p.y));
        // canopy over the middle seats
        vec2 cp = (p - vec2(-.08, .26)) / vec2(.42, .13);
        float canopy = (1. - smoothstep(.85, 1., length(cp))) * smoothstep(.10, .16, p.y);
        // mast + seated figures (heads)
        float mast = step(abs(p.x - .34), .022) * smoothstep(.05, .10, p.y) * (1. - smoothstep(.52, .58, p.y));
        float head1 = 1. - smoothstep(.075, .10, length(p - vec2(-.52, .20)));
        float head2 = 1. - smoothstep(.075, .10, length(p - vec2(.58, .22)));
        float sil = clamp(max(max(hull, canopy), max(mast, max(head1, head2))), 0., 1.) * fade;
        // lantern at the bow: warm core + halo
        vec2 lp = p - vec2(.88, .30);
        float core = exp(-dot(lp, lp) * 230.);
        float halo = exp(-dot(lp, lp) * 42.) * .16;
        vec3 add = vec3(1., .62, .26) * (core * .8 + halo) * fade;
        add += vec3(1., .66, .32) * hull * smoothstep(gun - .07, gun, p.y) * .20 * fade; // lantern rim on gunwale
        // lantern reflection: rippling streak below the waterline,
        // wobbling sideways like the curtainsjs Ganga ripple
        float below = (1. - smoothstep(-.10, .02, p.y)) * smoothstep(-1.15, -.55, p.y);
        float wob = sin(p.y * 22. - uT * 1.4 * (1. - uReduce) + phase) * .05;
        float streak = exp(-pow((p.x - .88 + wob) * 5.5, 2.)) * below;
        add += vec3(1., .58, .24) * streak * .30 * fade;
        // hull reflection: soft dark smudge under the boat
        float hrefl = step(ax, .95) * (1. - smoothstep(-.20, -.10, p.y)) * smoothstep(-.62, -.30, p.y) * .35 * fade;
        return vec4(add, clamp(sil + hrefl, 0., 1.));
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
        // Round 3: kill the blue-white reflection spots (the glare above the
        // desk lamp). Blue-dominant bright pixels are pulled well down and
        // re-warmed to diya colour; warm lights are untouched.
        float blueDom = smoothstep(-.02, .04, c.b - c.r) * smoothstep(.05, .28, l);
        c = mix(c, vec3(l) * vec3(.80, .58, .34), blueDom * .96);
        c *= 1. - blueDom * .58;
        l = dot(c, vec3(.299, .587, .114));
        float pale = smoothstep(.25, .70, l) * (1. - smoothstep(.04, .18, max(c.r, max(c.g, c.b)) - min(c.r, min(c.g, c.b))));
        vec2 glareD = (mu - vec2(.36, .60)) / vec2(.15, .17);
        float glare = exp(-dot(glareD, glareD) * 2.2);
        c *= 1. - pale * (.45 + .45 * glare);
        c = mix(c, vec3(l) * vec3(.85, .62, .38), pale * glare * .7);
        // Diya lift: gentle mid-tone raise so ghats/temples/boats/reflections
        // read clearly, without touching the highlight ceiling.
        float mid = smoothstep(.08, .35, l) * (1. - smoothstep(.60, .95, l));
        float warmPix = smoothstep(0., .15, c.r - c.b);
        c += c * mid * warmPix * .30;
        c = pow(c, vec3(1.55)); // night gamma: mids sit down, diyas keep their points
        // Soft-knee the brightest lamps/reflections: outside stays below
        // the desk lamp and TV. Lamp on: dimmer; lamp off: glows a little.
        float knee = smoothstep(.35, .95, l);
        c *= 1. - mix(.68, .42, uPhone) * knee;
        c = mix(c, vec3(1.) - exp(-c * 1.3), .40); // gentle filmic shoulder
        float exposure = mix(.48, .30, uLamp) + .13 * uPhone;
        // Less-warm grade: near-neutral glass tint, slight desaturation.
        c = mix(vec3(dot(c, vec3(.299, .587, .114))), c, .92);
        c *= vec3(.97, .94, .90) * exposure;
        // Boats on the Ganga: three lantern boats drifting left-to-right at
        // parallax speeds (nearer = lower + larger + faster), bobbing and
        // rolling gently, lantern reflections rippling below. They enter
        // and leave behind the curtains/frame with a soft fade — no pops,
        // no teleporting. Reduced motion: uT is frozen, boats hold still.
        float xFar = mix(.38, .70, fract(uT / 150. + .19));
        float xMain = mix(.36, .72, fract(uT / 105. + .11));
        float xNear = mix(.34, .74, fract(uT / 80. + .65));
        vec4 bFar  = boat(mu, xFar, .368, .034, 2.1,
                          smoothstep(.36, .43, xFar) * (1. - smoothstep(.64, .70, xFar)));
        vec4 bMain = boat(mu, xMain, .338, .055, 0.0,
                          smoothstep(.34, .42, xMain) * (1. - smoothstep(.65, .72, xMain)));
        vec4 bNear = boat(mu, xNear, .304, .068, 4.4,
                          smoothstep(.32, .41, xNear) * (1. - smoothstep(.66, .74, xNear)));
        vec4 boats = bFar + bMain + bNear;
        c = mix(c, vec3(.012, .010, .008), clamp(boats.a, 0., 1.) * .92);
        c += boats.rgb * mix(.75, 1., uPhone);
        // gentle mist over the far bank
        c = mix(c, vec3(.045, .042, .048), smoothstep(.62, .78, mu.y) * .16);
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
  tex.generateMipmaps = false;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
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
