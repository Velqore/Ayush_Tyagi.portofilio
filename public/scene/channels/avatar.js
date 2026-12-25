// CHANNEL · AVATAR — Ayush Tyagi intro screen (readability redesign)
//
// Design rules for this version:
// 1. Every word is large, bold and high-contrast. The smallest nominal text
//    is 28px on a 1024-wide canvas and everything scales from the W/H passed
//    to mount(), so a 2048x1536 TV canvas simply renders it all at 2x.
// 2. All text sits on one opaque dark panel on the left. The portrait is
//    clipped to the right-hand zone and can never slide under the text.
// 3. No micro-text: the old telemetry HUD, status strip and scanlines over
//    the words are gone.
// 4. The intro reveals once (gentle per-line typewriter, ~5s), then holds
//    the complete text forever — it never loops back to a blank screen.
//    A click/tap/key skips straight to the full text. Reduced-motion
//    visitors get the full text immediately and no parallax/breathing.
// 5. Lamp off = sleep mode: dimmed portrait, big Zzz, two large lines.

"use strict";

// ── Portrait asset ────────────────────────────────────────────────────────────
// Swap this ONE path if the asset moves (e.g. back to .png).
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

// ── Helpers ───────────────────────────────────────────────────────────────────
const clamp = (x, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, x));
const FONT = 'Arial, Helvetica, "Liberation Sans", sans-serif';

// ── Portrait image (loaded once, shared across mounts) ───────────────────────
let portraitImg = null, portraitReady = false, portraitFailed = false;
if (typeof Image !== "undefined") {
  const img = new Image();
  img.decoding = "async";
  img.onload = () => { portraitImg = img; portraitReady = true; };
  img.onerror = () => { portraitFailed = true; };
  img.src = PORTRAIT_SRC;
}

// Crop of the source portrait that frames head + shoulders, as fractions of
// the natural size, so it survives the asset being re-exported at another
// resolution. Face centre in the source is at about x=0.50, y=0.42.
const CROP = { x0: 0.27, y0: 0.03, x1: 0.75, y1: 1.0 };
const FACE_X = 0.50; // fraction of natural width

// ── Intro copy ────────────────────────────────────────────────────────────────
// size = nominal px on a 1024-wide canvas (scaled by u at draw time).
// gap  = extra space above the line, same units. Nothing here is below 28.
const LINES = [
  { text: "Hey, I'm Ayush Tyagi.",                    size: 52, color: "#ffffff", gap: 0  },
  { text: "@Velqore",                                 size: 36, color: "#5eead4", gap: 10 },
  { text: "Cyber Forensics & Developer",              size: 34, color: "#dbeafe", gap: 8  },
  { rule: true,                                         size: 28, color: "#38bdf8", gap: 16 },
  { text: "B.Sc. (Hons) Cyber Forensics",             size: 32, color: "#ffffff", gap: 16 },
  { text: "K.R. Mangalam University · Semester 5",    size: 30, color: "#dbeafe", gap: 6  },
  { text: "Internships:",                             size: 28, color: "#7dd3fc", gap: 22 },
  { text: "SIFS Lab · Beyond Evidence",               size: 32, color: "#ffffff", gap: 2  },
  { text: "Projects:",                                size: 28, color: "#7dd3fc", gap: 18 },
  { text: "Pratyaksh-AI · Aurex · CyberRepo",         size: 32, color: "#ffffff", gap: 2  },
  { text: "Observation is everything.",               size: 34, color: "#fde68a", gap: 26, italic: true },
];

// Reveal timing: one line every 520ms, typed over 420ms, then held forever.
const LINE_START_MS = 350;
const LINE_STEP_MS = 520;
const LINE_TYPE_MS = 420;
const REVEAL_DONE_MS = LINE_START_MS + (LINES.length - 1) * LINE_STEP_MS + LINE_TYPE_MS;

// ── Background ────────────────────────────────────────────────────────────────
function drawBackground(g, W, H, sleeping, u) {
  const bg = g.createLinearGradient(0, 0, W * 0.4, H);
  if (sleeping) {
    bg.addColorStop(0, "#02050d");
    bg.addColorStop(1, "#010208");
  } else {
    bg.addColorStop(0, "#06182e");
    bg.addColorStop(0.55, "#04101f");
    bg.addColorStop(1, "#020914");
  }
  g.fillStyle = bg;
  g.fillRect(0, 0, W, H);

  // Soft glow behind the portrait zone only (never behind the text panel).
  if (!sleeping) {
    const glow = g.createRadialGradient(W * 0.83, H * 0.42, 10 * u, W * 0.83, H * 0.42, W * 0.34);
    glow.addColorStop(0, "rgba(56, 150, 240, 0.20)");
    glow.addColorStop(1, "rgba(56, 150, 240, 0)");
    g.fillStyle = glow;
    g.fillRect(W * 0.6, 0, W * 0.4, H);
  }
}

// ── Portrait, clipped to the right-hand zone ─────────────────────────────────
function drawPortrait(g, W, H, zoneX, curX, curY, sleeping, clock, reduced, u) {
  g.save();
  // Hard clip: the portrait (including its parallax) stays right of the panel.
  g.beginPath();
  g.rect(zoneX, 0, W - zoneX, H);
  g.clip();

  if (!portraitReady || !portraitImg) {
    // Asset still loading / missing: a large monogram, no tiny placeholder text.
    if (portraitFailed) {
      const cx = zoneX + (W - zoneX) / 2, cy = H * 0.44, r = 92 * u;
      g.beginPath();
      g.arc(cx, cy, r, 0, Math.PI * 2);
      g.fillStyle = "rgba(14, 42, 74, 0.9)";
      g.fill();
      g.lineWidth = 4 * u;
      g.strokeStyle = "rgba(94, 234, 212, 0.65)";
      g.stroke();
      g.font = `700 ${76 * u}px ${FONT}`;
      g.fillStyle = "#e0f2fe";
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

  // Fill most of the height; the crop is wider than the zone, so the sides
  // are trimmed by the clip and the face stays centred in the zone.
  const destH = H * (sleeping ? 0.84 : 0.88);
  const destW = destH * (sw / sh);
  const faceDestX = zoneX + (W - zoneX) / 2;
  const destX = faceDestX - ((FACE_X * nw - sx) / sw) * destW;
  const destY = H - destH;

  // Subtle, slow parallax + breathing. Fully off for reduced motion.
  let shiftX = 0, shiftY = 0, tilt = 0;
  if (!reduced) {
    const amp = sleeping ? 0.35 : 1;
    shiftX = (curX - 0.5) * 20 * u * amp;
    shiftY = (curY - 0.5) * 13 * u * amp
      + Math.sin(clock / (sleeping ? 3200 : 1900)) * 2.2 * u;
    tilt = (curX - 0.5) * 0.022 * amp;
  }
  if (sleeping) { shiftY += 14 * u; tilt += 0.035; } // head dips in sleep

  const pivotX = faceDestX, pivotY = destY + destH * 0.78;
  g.translate(pivotX + shiftX, pivotY + shiftY);
  g.rotate(tilt);
  g.translate(-pivotX, -pivotY);

  if (sleeping) g.globalAlpha = 0.55;
  g.drawImage(portraitImg, sx, sy, sw, sh, destX, destY, destW, destH);
  g.globalAlpha = 1;

  // Fade the torso into the bottom edge of the tube.
  const fade = g.createLinearGradient(0, H - destH * 0.16, 0, H);
  fade.addColorStop(0, "rgba(2, 9, 20, 0)");
  fade.addColorStop(1, sleeping ? "rgba(1, 2, 8, 0.97)" : "rgba(2, 9, 20, 0.97)");
  g.fillStyle = fade;
  g.fillRect(zoneX, H - destH * 0.16, W - zoneX, destH * 0.16);

  g.restore();
}

// ── Text panel ────────────────────────────────────────────────────────────────
function roundRectPath(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

// Set a bold font at `size` (already scaled), shrinking only if the line
// would overflow maxW with an unusually wide fallback font. Returns the
// size actually used.
function fitFont(g, text, size, maxW, italic) {
  const set = s => { g.font = `${italic ? "italic " : ""}700 ${s}px ${FONT}`; };
  set(size);
  const w = g.measureText(text).width;
  if (w > maxW && w > 0) {
    size = Math.max(size * (maxW / w), 1);
    set(size);
  }
  return size;
}

function drawPanel(g, W, H, u) {
  const x = 26 * u, y = 30 * u;
  const w = W * 0.648 - x;
  const h = H - 60 * u;
  roundRectPath(g, x, y, w, h, 22 * u);
  g.fillStyle = "rgba(3, 11, 22, 0.94)"; // opaque: text contrast never depends on what's behind
  g.fill();
  g.lineWidth = 2.5 * u;
  g.strokeStyle = "rgba(56, 189, 248, 0.45)";
  g.stroke();
  return { x, y, w, h };
}

function drawIntroText(g, panel, u, clock, reduced, revealAll) {
  const padX = 38 * u;
  const textX = panel.x + padX;
  const maxW = panel.w - padX * 2;

  // Total block height, so the text is vertically centred in the panel
  // whatever W/H the host hands us.
  let blockH = 0;
  for (const line of LINES) blockH += (line.gap + line.size * 1.3) * u;
  let y = panel.y + Math.max(30 * u, (panel.h - blockH) / 2);

  g.save();
  g.textAlign = "left";
  g.textBaseline = "alphabetic";

  LINES.forEach((line, i) => {
    y += line.gap * u;
    const size = line.size * u;
    const baseline = y + size; // top of line box -> baseline

    // Reveal state for this line.
    let shown = line.text || "";
    let alpha = 1;
    if (!reduced && !revealAll && clock < REVEAL_DONE_MS) {
      const start = LINE_START_MS + i * LINE_STEP_MS;
      if (clock < start) {
        shown = "";
        alpha = 0;
      } else if (clock < start + LINE_TYPE_MS && line.text) {
        const p = (clock - start) / LINE_TYPE_MS;
        shown = line.text.slice(0, Math.max(1, Math.ceil(line.text.length * p)));
      }
    }

    if (alpha > 0) {
      g.globalAlpha = alpha;
      if (line.rule) {
        g.fillStyle = line.color;
        g.fillRect(textX, y + size * 0.42, maxW * 0.42, Math.max(3 * u, 3));
      } else if (shown) {
        fitFont(g, line.text, size, maxW, line.italic); // fit on the FULL line, so typewriter never reflows
        g.fillStyle = line.color;
        g.fillText(shown, textX, baseline);
      }
    }
    y += line.size * 1.3 * u;
  });

  g.restore();
}

// ── Sleep mode ────────────────────────────────────────────────────────────────
function drawSleep(g, W, H, panel, u, clock, reduced) {
  const padX = 38 * u;
  const textX = panel.x + padX;
  const maxW = panel.w - padX * 2;

  g.save();
  g.textAlign = "left";
  g.textBaseline = "alphabetic";

  let y = panel.y + panel.h * 0.34;
  fitFont(g, "Ayush is sleeping.", 44 * u, maxW, false);
  g.fillStyle = "#e0f2fe";
  g.fillText("Ayush is sleeping.", textX, y);

  y += 58 * u;
  fitFont(g, "Turn on the table lamp", 32 * u, maxW, false);
  g.fillStyle = "#bae6fd";
  g.fillText("Turn on the table lamp", textX, y);
  y += 44 * u;
  g.fillText("to wake him up.", textX, y);
  g.restore();

  // Big floating Zzz over the portrait zone.
  const zoneCx = W * 0.83;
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
    g.font = `700 ${z.size * u}px ${FONT}`;
    g.fillStyle = "#7dd3fc";
    g.fillText("Z", zoneCx + z.dx * u, H * z.dy - rise);
  }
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
    // One scale unit: 1 at 1024x768, 2 at 2048x1536. The min() keeps the
    // block inside the tube if a host ever passes a shorter aspect ratio.
    const u = Math.min(W / 1024, H / 768);

    const mq = typeof window !== "undefined" && window.matchMedia
      ? window.matchMedia("(prefers-reduced-motion: reduce)")
      : null;

    let dead = false;
    let paused = false;
    let clock = 0;          // ms since mount (paused time excluded)
    let revealAll = false;  // click/tap/key skips the typewriter
    let curX = 0.5, curY = 0.5;

    function frame(_t, dt = 16) {
      if (dead || !g) return;
      const dtMs = dt < 1 ? dt * 1000 : dt; // host passes seconds
      const step = paused ? 0 : Math.min(Math.max(dtMs, 0), 80);
      clock += step;

      const reduced = opts.reducedMotion ?? (mq ? mq.matches : false);
      // Sleep mode follows the desk lamp, exactly as the original did.
      const desk = typeof window !== "undefined" ? window.__scene?.DESK : null;
      const sleeping = desk ? !desk.on : false;

      // Slow, frame-rate-independent cursor easing.
      const raw = (typeof window !== "undefined" && window.__cursor) || { x: 0.5, y: 0.5 };
      const k = reduced ? 1 : 1 - Math.exp(-step / 450);
      curX += (clamp(raw.x) - curX) * k;
      curY += (clamp(raw.y) - curY) * k;

      g.save();
      g.setTransform(1, 0, 0, 1, 0, 0);

      drawBackground(g, W, H, sleeping, u);
      // Portrait zone starts clear of the panel's right edge (0.648W).
      drawPortrait(g, W, H, W * 0.662, curX, curY, sleeping, clock, reduced, u);
      const panel = drawPanel(g, W, H, u);
      if (sleeping) drawSleep(g, W, H, panel, u, clock, reduced);
      else drawIntroText(g, panel, u, clock, reduced, revealAll);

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
