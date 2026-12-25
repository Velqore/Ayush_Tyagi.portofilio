// Kashi ghat night backdrop: replaces the Berlin living-city window entirely.
// The photo sits on the same 30 m cylinder the room was built around, so camera
// parallax, window framing and baked room light behave exactly as before.
// Motion is slow and eased by construction: diya/lamp flicker is a gentle
// amplitude wobble, the Ganga reflection shimmer comes from the curtainsjs
// ripple pass (curtains-fx.js), and a single lantern boat drifts across the
// river over ~90 s. prefers-reduced-motion freezes all of it.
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
      void main(){
        vec2 uv = vec2(.5 + (atan(vP.x, -vP.z) * 30. / 47.) + uPan, vP.y / uBH + .6);
        vec2 mu = vec2(1. - abs(mod(uv.x, 2.) - 1.), clamp(uv.y, .002, .998));
        vec3 sky = vec3(.012, .014, .03);
        vec3 c = mix(sky, texture2D(map, mu).rgb, uPhoto);
        float l = dot(c, vec3(.299, .587, .114));
        // diya / lamp flicker: only the brightest points breathe, slowly
        float flick = .92 + .08 * sin(uT * 1.7 + hash(floor(mu * vec2(320., 160.))) * 40.);
        flick = mix(flick, 1., uReduce);
        c *= mix(1., flick, smoothstep(.55, .95, l));
        // Window tone-map (round 2): the old highlight lift made ghat lamps
        // flash against the desk lamp. Soft-knee only the brightest lamps and
        // reflections, warm-dim the whole outside, faint glass tint. Lamp on:
        // outside clearly dimmer than inside; lamp off: it glows a little more.
        float knee = smoothstep(.42, 1., l);
        c *= 1. - mix(.55, .30, uPhone) * knee;
        c = mix(c, vec3(1.) - exp(-c * 1.25), .38); // gentle filmic shoulder
        float exposure = mix(.88, .56, uLamp) + .34 * uPhone;
        c *= vec3(.94, .87, .78) * exposure; // warm glass tint
        // lantern boat: one warm glow drifting slowly across the river band
        if (uReduce < .5) {
          float cycle = fract(uT / 110.);
          vec2 boat = vec2(mix(.58, .97, cycle), .40 + .012 * sin(uT * .25));
          float d = length((mu - boat) * vec2(2.2, 6.));
          float fade = smoothstep(0., .08, cycle) * (1. - smoothstep(.92, 1., cycle));
          c += vec3(1., .62, .25) * exp(-d * d * 260.) * .30 * fade;
          c += vec3(1., .55, .2) * exp(-pow((mu.x - boat.x) * 90., 2.)) * smoothstep(.40, .30, mu.y) * step(mu.y, .40) * .10 * fade;
        }
        // gentle mist over the far bank
        c = mix(c, vec3(.05, .045, .05), smoothstep(.62, .78, mu.y) * .18);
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

  return {
    backdrop, curtainTex, fx,
    rain: null, weather: null,
    update(T, dt, lampK = 1, phoneK = 0) {
      uniforms.uPhone.value = phoneK;
      uniforms.uLamp.value += (Math.max(0, Math.min(1, lampK)) - uniforms.uLamp.value) * Math.min(1, (dt || .016) * 2.2);
      uniforms.uT.value = reducedMotion ? 0 : T;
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
