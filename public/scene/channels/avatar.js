// CHANNEL · AVATAR — Ayush Tyagi intro screen ("Kashi broadcast" redesign,
// approved mockup 25 Dec 2026)
//
// Design rules for this version:
// 1. Warm charcoal-brown background, cream text, one amber accent — the same
//    light as the desk lamp and the Kashi window, no cold blue UI.
// 2. Editorial hierarchy: small amber label, AYUSH TYAGI huge (readable from
//    the desk view), degree, university, three proof lines, footer. Every
//    word is large; nothing below 28 nominal px on a 1024-wide canvas, and
//    everything scales from the W/H passed to mount() (2048x1536 = 2x).
// 3. Portrait full-height on the right, warm duotone grade, soft gradient
//    fade into the background (no hard rectangular crop), face brightest,
//    shirt held down so it never blows out.
// 4. The intro reveals once (gentle per-line fade, ~3.5s), then holds the
//    complete text forever. A click/tap/key skips to the full text.
//    Reduced-motion visitors get the full text immediately, no parallax.
// 5. Lamp off = sleep mode: dimmed portrait, big Zzz, two large lines.

"use strict";

// ── Portrait asset ────────────────────────────────────────────────────────────
import { AYUSH_NOBG_DATA_URI } from "../tex/ayush-nobg.js";
const PORTRAIT_SRC = AYUSH_NOBG_DATA_URI;

// ── Global cursor tracking (unchanged from the original) ─────────────────────
if (typeof window !== "undefined" && !window.__cursorTrackerAttached) {
  window.__cursorTrackerAttached = true;
  window.__cursor = { x: 0.5, y: 0.5 };
  const update = (cx, cy) => {
    window.__cursor.x = Math.max(0, Math.min(1, cx / (window.innerWidth || 1)));
    window.__cursor.y = Math.max(0, Math.min(1, cy / (window.innerHeight || 1)));
  };
  window.addEventListener("pointermove", e => update(e.clientX, e.clientY), { passive: true, capture: true });
  window.addEventListener("mousemove", e => update(e.clientX, e.clientY), { passive: true, capture: true });
  window.addEventListener("touchmove", e => {
    if (e.touches && e.touches[0]) update(e.touches[0].clientX, e.touches[0].clientY);
  }, { passive: true, capture: true });
}

// ── Helpers / palette ─────────────────────────────────────────────────────────
const clamp = (x, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, x));
const FONT = 'Archivo, Arial, Helvetica, "Liberation Sans", sans-serif';
const SERIF = 'Georgia, "Times New Roman", "Liberation Serif", serif';
const CREAM = "#f3e9d2";
const CREAM_DIM = "#cdbfa4";
const AMBER = "#e8a94e";
const BG_DEEP = "#120c07";

// ── Portrait image (loaded once, shared across mounts) ───────────────────────
let portraitImg = null, portraitReady = false, portraitFailed = false;
if (typeof Image !== "undefined") {
  const img = new Image();
  img.decoding = "async";
  img.onload = () => { portraitImg = img; portraitReady = true; };
  img.onerror = () => { portraitFailed = true; };
  img.src = PORTRAIT_SRC;
}

// Crop framing head + shoulders, as fractions of the natural size.
// Face centre in the source is at about x=0.50, y=0.42.
const CROP = { x0: 0.27, y0: 0.03, x1: 0.75, y1: 1.0 };
const FACE_X = 0.50;

// ── Intro copy (approved mockup wording) ──────────────────────────────────────
// kind drives size/colour/font; reveal order is top to bottom.
const LINES = [
  { kind: "label",  text: "CYBER FORENSICS · DEVELOPER" },
  { kind: "name",   text: "AYUSH" },
  { kind: "name",   text: "TYAGI" },
  { kind: "degree", text: "B.Sc. (Hons) Cyber Forensics" },
  { kind: "uni",    text: "K.R. Mangalam University · Semester 5" },
  { kind: "proof",  text: "Patent filed · Pratyaksh-AI" },
  { kind: "proof",  text: "SIFS Lab · Beyond Evidence" },
  { kind: "proof",  text: "Aurex · CyberRepo" },
  { kind: "footer", text: "@Velqore · Observation is everything." },
];
const STYLE = {
  label:  { size: 28, color: AMBER,     weight: 700, font: FONT,  gap: 0,  spacing: 4 },
  name:   { size: 96, color: CREAM,     weight: 700, font: SERIF, gap: 14, spacing: 1 },
  degree: { size: 35, color: CREAM,     weight: 700, font: FONT,  gap: 26 },
  uni:    { size: 30, color: CREAM_DIM, weight: 600, font: FONT,  gap: 8 },
  proof:  { size: 31, color: CREAM,     weight: 600, font: FONT,  gap: 14, marker: true },
  footer: { size: 28, color: AMBER,     weight: 600, font: FONT,  gap: 30 },
};
// second name line sits tight under the first
const gapOf = (line, i) => (i === 2 ? 2 : STYLE[line.kind].gap);

// Reveal: one line every 340ms, fading over 420ms, then held forever.
const LINE_START_MS = 300;
const LINE_STEP_MS = 340;
const LINE_FADE_MS = 420;
const REVEAL_DONE_MS = LINE_START_MS + (LINES.length - 1) * LINE_STEP_MS + LINE_FADE_MS;

// ── Background ────────────────────────────────────────────────────────────────
function drawBackground(g, W, H, sleeping, u) {
  const bg = g.createLinearGradient(0, 0, W * 0.55, H);
  if (sleeping) {
    bg.addColorStop(0, "#0a0705");
    bg.addColorStop(1, "#050302");
  } else {
    bg.addColorStop(0, "#1d130b");
    bg.addColorStop(0.55, "#150e08");
    bg.addColorStop(1, BG_DEEP);
  }
  g.fillStyle = bg;
  g.fillRect(0, 0, W, H);

  // Warm amber halo behind the portrait — lamp light, not blue glow.
  if (!sleeping) {
    const glow = g.createRadialGradient(W * 0.80, H * 0.38, 10 * u, W * 0.80, H * 0.38, W * 0.36);
    glow.addColorStop(0, "rgba(232, 169, 78, 0.20)");
    glow.addColorStop(0.6, "rgba(190, 120, 50, 0.07)");
    glow.addColorStop(1, "rgba(190, 120, 50, 0)");
    g.fillStyle = glow;
    g.fillRect(W * 0.45, 0, W * 0.55, H);
  }
}

// ── Portrait: full-height right, duotone, soft fades ─────────────────────────
function drawPortrait(g, W, H, zoneX, curX, curY, sleeping, clock, reduced, u) {
  g.save();
  g.beginPath();
  g.rect(zoneX, 0, W - zoneX, H);
  g.clip();

  if (!portraitReady || !portraitImg) {
    if (portraitFailed) {
      const cx = zoneX + (W - zoneX) / 2, cy = H * 0.44, r = 92 * u;
      g.beginPath();
      g.arc(cx, cy, r, 0, Math.PI * 2);
      g.fillStyle = "rgba(45, 30, 16, 0.9)";
      g.fill();
      g.lineWidth = 4 * u;
      g.strokeStyle = "rgba(232, 169, 78, 0.65)";
      g.stroke();
      g.font = `700 ${76 * u}px ${SERIF}`;
      g.fillStyle = CREAM;
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.fillText("AT", cx, cy + 4 * u);
    }
    g.restore();
    return;
  }

  const nw = portraitImg.naturalWidth || 1024;
  const nh = portraitImg.naturalHeight || 588;
  const sx = CROP.x0 * nw, sy = CROP.y0 * nh;
  const sw = (CROP.x1 - CROP.x0) * nw, sh = (CROP.y1 - CROP.y0) * nh;

  // Full height of the tube; sides trimmed by the clip, face centred.
  const destH = H * (sleeping ? 0.94 : 1.0);
  const destW = destH * (sw / sh);
  const faceDestX = zoneX + (W - zoneX) / 2;
  const destX = faceDestX - ((FACE_X * nw - sx) / sw) * destW;
  const destY = H - destH;

  let shiftX = 0, shiftY = 0, tilt = 0;
  if (!reduced) {
    const amp = sleeping ? 0.35 : 1;
    shiftX = (curX - 0.5) * 16 * u * amp;
    shiftY = (curY - 0.5) * 10 * u * amp
      + Math.sin(clock / (sleeping ? 3200 : 2100)) * 1.8 * u;
    tilt = (curX - 0.5) * 0.018 * amp;
  }
  if (sleeping) { shiftY += 14 * u; tilt += 0.03; }

  const pivotX = faceDestX, pivotY = destY + destH * 0.78;
  g.translate(pivotX + shiftX, pivotY + shiftY);
  g.rotate(tilt);
  g.translate(-pivotX, -pivotY);

  // Warm duotone: sepia-leaning grade + slightly held highlights so the
  // white shirt sits below the face. ctx.filter is best-effort (Safari
  // older versions ignore it; the amber overlay below still warms it).
  if (sleeping) g.globalAlpha = 0.5;
  try { g.filter = "sepia(0.38) saturate(0.82) contrast(1.04) brightness(0.96)"; } catch (e) {}
  g.drawImage(portraitImg, sx, sy, sw, sh, destX, destY, destW, destH);
  try { g.filter = "none"; } catch (e) {}
  g.globalAlpha = 1;

  // Amber wash, stronger low down (shirt) than at the face.
  const wash = g.createLinearGradient(0, destY, 0, H);
  wash.addColorStop(0, "rgba(232, 169, 78, 0.05)");
  wash.addColorStop(0.55, "rgba(200, 130, 55, 0.10)");
  wash.addColorStop(1, "rgba(120, 70, 25, 0.28)");
  g.fillStyle = wash;
  g.fillRect(destX, destY, destW, destH);

  g.restore();

  // Soft fades into the background: left edge (into the text side) and
  // bottom (torso into the tube). Painted over, in background colour, so
  // there is never a hard rectangular crop.
  g.save();
  const fadeL = g.createLinearGradient(zoneX, 0, zoneX + (W - zoneX) * 0.42, 0);
  fadeL.addColorStop(0, sleeping ? "rgba(8,5,3,1)" : "rgba(21,14,8,1)");
  fadeL.addColorStop(1, "rgba(21,14,8,0)");
  g.fillStyle = fadeL;
  g.fillRect(zoneX, 0, (W - zoneX) * 0.42, H);

  const fadeB = g.createLinearGradient(0, H * 0.78, 0, H);
  fadeB.addColorStop(0, "rgba(18,12,7,0)");
  fadeB.addColorStop(1, sleeping ? "rgba(5,3,2,0.98)" : "rgba(18,12,7,0.98)");
  g.fillStyle = fadeB;
  g.fillRect(zoneX, H * 0.78, W - zoneX, H * 0.22);
  g.restore();
}

// ── Text ──────────────────────────────────────────────────────────────────────
function fitFont(g, text, style, size, maxW) {
  const set = s => { g.font = `${style.weight} ${s}px ${style.font}`; };
  set(size);
  const w = g.measureText(text).width + (style.spacing ? style.spacing * text.length : 0);
  if (w > maxW && w > 0) {
    size = Math.max(size * (maxW / w), 1);
    set(size);
  }
  return size;
}

function drawIntroText(g, W, H, u, clock, reduced, revealAll) {
  const textX = 64 * u;
  const maxW = W * 0.575 - textX;

  let blockH = 0;
  LINES.forEach((line, i) => { blockH += (gapOf(line, i) + STYLE[line.kind].size * 1.22) * u; });
  let y = Math.max(44 * u, (H - blockH) / 2);

  g.save();
  g.textAlign = "left";
  g.textBaseline = "alphabetic";
  try { g.letterSpacing = "0px"; } catch (e) {}

  LINES.forEach((line, i) => {
    const style = STYLE[line.kind];
    y += gapOf(line, i) * u;
    const size = style.size * u;
    const baseline = y + size;

    let alpha = 1;
    if (!reduced && !revealAll && clock < REVEAL_DONE_MS) {
      const start = LINE_START_MS + i * LINE_STEP_MS;
      alpha = clamp((clock - start) / LINE_FADE_MS);
    }

    if (alpha > 0) {
      g.globalAlpha = alpha;
      const indent = style.marker ? 30 * u : 0;
      fitFont(g, line.text, style, size, maxW - indent);
      try { g.letterSpacing = style.spacing ? `${style.spacing * u}px` : "0px"; } catch (e) {}
      if (style.marker) {
        // small amber diamond
        const cx = textX + 8 * u, cy = baseline - size * 0.34, r = 7 * u;
        g.fillStyle = AMBER;
        g.beginPath();
        g.moveTo(cx, cy - r); g.lineTo(cx + r, cy); g.lineTo(cx, cy + r); g.lineTo(cx - r, cy);
        g.closePath(); g.fill();
      }
      g.fillStyle = style.color;
      g.fillText(line.text, textX + indent, baseline);
      try { g.letterSpacing = "0px"; } catch (e) {}
    }
    y += style.size * 1.22 * u;
  });

  g.restore();
}

// ── Sleep mode ────────────────────────────────────────────────────────────────
function drawSleep(g, W, H, u, clock, reduced) {
  const textX = 64 * u;
  const maxW = W * 0.575 - textX;
  g.save();
  g.textAlign = "left";
  g.textBaseline = "alphabetic";
  let y = H * 0.40;
  fitFont(g, "Ayush is sleeping.", STYLE.degree, 46 * u, maxW);
  g.fillStyle = CREAM;
  g.fillText("Ayush is sleeping.", textX, y);
  y += 62 * u;
  fitFont(g, "Turn on the table lamp", STYLE.uni, 33 * u, maxW);
  g.fillStyle = CREAM_DIM;
  g.fillText("Turn on the table lamp", textX, y);
  y += 46 * u;
  g.fillText("to wake him up.", textX, y);
  g.restore();

  const zoneCx = W * 0.80;
  const zs = [
    { dx: -58, dy: 0.30, size: 40, phase: 0 },
    { dx: 6,   dy: 0.21, size: 54, phase: 0.33 },
    { dx: 76,  dy: 0.11, size: 70, phase: 0.66 },
  ];
  g.save();
  g.textAlign = "center";
  g.textBaseline = "middle";
  for (const z of zs) {
    let alpha = 0.95, rise = 0;
    if (!reduced) {
      const t = (((clock / 2600) - z.phase) % 1 + 1) % 1;
      alpha = (t < 0.2 ? t / 0.2 : t > 0.8 ? (1 - t) / 0.2 : 1) * 0.95;
      rise = t * 30 * u;
    }
    g.globalAlpha = alpha;
    g.font = `700 ${z.size * u}px ${SERIF}`;
    g.fillStyle = AMBER;
    g.fillText("Z", zoneCx + z.dx * u, H * z.dy - rise);
  }
  g.restore();
}

// Warm CRT finish: faint scanlines + vignette, never over text contrast.
function drawFinish(g, W, H, u) {
  g.save();
  g.fillStyle = "rgba(0,0,0,0.10)";
  const step = Math.max(3, Math.round(4 * u));
  for (let yy = 0; yy < H; yy += step) g.fillRect(0, yy, W, 1);
  const vg = g.createRadialGradient(W / 2, H / 2, H * 0.42, W / 2, H / 2, W * 0.72);
  vg.addColorStop(0, "rgba(0,0,0,0)");
  vg.addColorStop(1, "rgba(5,3,2,0.42)");
  g.fillStyle = vg;
  g.fillRect(0, 0, W, H);
  g.restore();
}

// ── Channel export (same shape as the original) ───────────────────────────────
export default {
  id: "avatar",
  title: "Ayush Tyagi",
  fill: false,

  mount(opts = {}) {
    const g = opts.ctx;
    const W = opts.width || 1024;
    const H = opts.height || 768;
    const u = Math.min(W / 1024, H / 768);

    const mq = typeof window !== "undefined" && window.matchMedia
      ? window.matchMedia("(prefers-reduced-motion: reduce)")
      : null;

    let dead = false;
    let paused = false;
    let clock = 0;
    let revealAll = false;
    let curX = 0.5, curY = 0.5;

    function frame(_t, dt = 16) {
      if (dead || !g) return;
      const dtMs = dt < 1 ? dt * 1000 : dt;
      const step = paused ? 0 : Math.min(Math.max(dtMs, 0), 80);
      clock += step;

      const reduced = opts.reducedMotion ?? (mq ? mq.matches : false);
      const desk = typeof window !== "undefined" ? window.__scene?.DESK : null;
      const sleeping = desk ? !desk.on : false;

      const raw = (typeof window !== "undefined" && window.__cursor) || { x: 0.5, y: 0.5 };
      const k = reduced ? 1 : 1 - Math.exp(-step / 450);
      curX += (clamp(raw.x) - curX) * k;
      curY += (clamp(raw.y) - curY) * k;

      g.save();
      g.setTransform(1, 0, 0, 1, 0, 0);

      drawBackground(g, W, H, sleeping, u);
      drawPortrait(g, W, H, W * 0.585, curX, curY, sleeping, clock, reduced, u);
      if (sleeping) drawSleep(g, W, H, u, clock, reduced);
      else drawIntroText(g, W, H, u, clock, reduced, revealAll);
      drawFinish(g, W, H, u);

      g.restore();
    }

    return {
      frame,
      stop() { dead = true; },
      input(ev) {
        if (!ev || !ev.type) return false;
        if (ev.type === "stop") { paused = true; return false; }
        if (ev.type === "play") { paused = false; return false; }
        if (ev.type === "click" || ev.type === "pointerdown" || ev.type === "keydown") {
          if (!revealAll && clock < REVEAL_DONE_MS) { revealAll = true; return true; }
        }
        return false;
      },
      get music() { return false; },
      get clock() { return clock / 1000; },
    };
  },
};
