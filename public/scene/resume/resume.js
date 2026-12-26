// Resume notebook viewer for Ayush's portfolio room.
//
// The binder on the desk lifts (desktop.js), then this opens: the same
// leather notebook rises over the dimmed room, its cover swings open, and
// Ayush's resume sits on the notebook's own pages — page 1 on the right
// leaf, flip the leaf for page 2, flip back for page 1. No PDF viewer,
// no browser chrome. The page images are renders of his exact PDF
// (resume-pages.js); Download still hands over that exact PDF
// (resume-pdf.js, or /resume.pdf when deployed).
//
//   import { createResumeViewer, openResume } from "./resume/resume.js";
//   const viewer = createResumeViewer({ onOpen, onClose, reduce });
//   viewer.open(); viewer.close(); viewer.isOpen;
//   openResume();            // shared default viewer, for menu/key/BASIC
//
// Flip: click/tap a bottom corner, drag or swipe sideways, or use the
// arrow keys. Click the page itself to zoom in (drag to pan, click
// again to zoom out). Esc closes. prefers-reduced-motion (or the room's
// reduce flag) drops the rise, the cover swing and the flip animation.
// Round 8: page renders + PDF (~400 KB gzip) load lazily on first open/download,
// not upfront with the room. Same exact files, just later.
const loadPages = () => import("./resume-pages.js?v=20261226r8b").then(m => m.RESUME_PAGES);
const loadPdf = () => import("./resume-pdf.js?v=20261226r8b").then(m => m.RESUME_PDF_DATA_URI);

const STYLE_ID = "resume-viewer-style";
const CSS = `
.resume-overlay{position:fixed;inset:0;z-index:60;display:flex;flex-direction:column;
  align-items:center;justify-content:center;gap:14px;padding:18px;
  background:radial-gradient(120% 90% at 50% 38%,rgba(46,32,14,.55),rgba(5,4,2,.82) 70%);
  backdrop-filter:blur(3px);-webkit-backdrop-filter:blur(3px);
  opacity:0;transition:opacity .55s cubic-bezier(.22,.61,.21,1);
  font:600 15px/1.3 "Segoe UI",system-ui,-apple-system,Roboto,Arial,sans-serif;color:#f3ead6}
.resume-overlay[hidden]{display:none}
.resume-overlay.is-open{opacity:1}

/* ---- stage: perspective for the cover swing and the leaf flip ---- */
.resume-stage{perspective:2400px;perspective-origin:50% 42%}
.resume-zoom{transform-style:preserve-3d;transition:transform .45s cubic-bezier(.22,.61,.21,1);will-change:transform}
.resume-overlay.is-zoomed .resume-zoom{transition:none}
.resume-overlay.is-zoomed .resume-notebook{cursor:grab}
.resume-overlay.is-panning .resume-notebook{cursor:grabbing}

/* ---- the notebook: closed it sits centred on its cover (shifted left
   by a quarter of the spread), then slides to centre as the cover opens */
.resume-notebook{--closed-x:-25%;position:relative;cursor:zoom-in;touch-action:none;
  user-select:none;-webkit-user-select:none;-webkit-tap-highlight-color:transparent;
  width:min(1100px,96vw,calc((100dvh - 128px)*1.4142));
  aspect-ratio:1.4142;transform-style:preserve-3d;
  opacity:0;transform:translateX(var(--closed-x)) translateY(52px) rotateX(9deg) scale(.955);
  transition:opacity .6s cubic-bezier(.22,.61,.21,1),transform .85s cubic-bezier(.22,.61,.21,1)}
.resume-overlay.is-open .resume-notebook{opacity:1;
  transform:translateX(var(--closed-x)) translateY(0) rotateX(0deg) scale(1)}
.resume-overlay.cover-open .resume-notebook{transform:translateX(0) translateY(0) rotateX(0deg) scale(1)}
.resume-notebook img{-webkit-user-drag:none;pointer-events:none}

/* soft shadow the notebook casts on the desk below it */
.resume-shadow{position:absolute;left:4%;right:4%;bottom:-34px;height:44px;border-radius:50%;
  background:radial-gradient(50% 50% at 50% 50%,rgba(0,0,0,.62),rgba(0,0,0,0) 70%);
  filter:blur(6px);opacity:.35;transform:scaleX(.82);
  transition:opacity .85s ease,transform .85s ease;pointer-events:none}
.resume-overlay.is-open .resume-shadow{opacity:1;transform:scaleX(1)}

/* leather board showing around the spread, and the spine */
.resume-board{position:absolute;inset:-9px -11px;border-radius:14px 18px 18px 14px;
  background:
    radial-gradient(130% 100% at 30% 0%,rgba(255,196,110,.16),rgba(0,0,0,0) 55%),
    repeating-linear-gradient(37deg,rgba(255,255,255,.025) 0 2px,rgba(0,0,0,.05) 2px 4px),
    repeating-linear-gradient(-53deg,rgba(255,255,255,.02) 0 3px,rgba(0,0,0,.045) 3px 6px),
    linear-gradient(155deg,#4a2f18,#33200f 55%,#241608);
  box-shadow:0 38px 90px rgba(0,0,0,.75),0 8px 26px rgba(0,0,0,.6),
    inset 0 1px 0 rgba(255,214,150,.28),inset 0 0 0 1px rgba(0,0,0,.55)}
.resume-board::after{content:"";position:absolute;inset:7px;border-radius:10px 14px 14px 10px;
  border:1.5px dashed rgba(232,179,75,.4);pointer-events:none}
.resume-spine{position:absolute;top:-4px;bottom:-4px;left:50%;width:34px;transform:translateX(-50%);
  z-index:6;pointer-events:none;
  background:linear-gradient(90deg,rgba(0,0,0,0),rgba(60,38,16,.34) 38%,rgba(30,18,6,.55) 50%,
    rgba(60,38,16,.34) 62%,rgba(0,0,0,0))}
.resume-spine::after{content:"";position:absolute;top:10px;bottom:10px;left:50%;width:0;
  border-left:2px dashed rgba(120,84,40,.55)}

/* ---- paper ---- */
.resume-paper{background:
  radial-gradient(120% 90% at 50% 0%,rgba(255,214,150,.14),rgba(0,0,0,0) 60%),
  repeating-linear-gradient(0deg,rgba(120,90,40,.022) 0 1px,rgba(0,0,0,0) 1px 3px),
  linear-gradient(100deg,#f7efdb,#fdfaf1 18%,#fffdf6 55%,#f6edd8)}
.resume-page-img{position:absolute;inset:0;width:100%;height:100%;object-fit:fill}

/* right-hand base page (page 2, revealed by the flip) + its page edges */
.resume-base-right{position:absolute;top:0;bottom:0;left:50%;right:0;z-index:2;
  border-radius:3px 10px 10px 3px;overflow:hidden;
  box-shadow:inset 18px 0 28px -14px rgba(70,45,15,.5)}
.resume-edges-r{position:absolute;top:3px;bottom:3px;right:-5px;width:5px;z-index:1;border-radius:0 3px 3px 0;
  background:repeating-linear-gradient(90deg,#f3ead2 0 1px,#c9b384 1px 2px)}
.resume-edges-b{position:absolute;left:50%;right:3px;bottom:-5px;height:5px;z-index:1;border-radius:0 0 3px 3px;
  background:repeating-linear-gradient(0deg,#f3ead2 0 1px,#c9b384 1px 2px)}

/* cast shadows the turning leaf throws on the pages beneath */
.resume-cast{position:absolute;top:0;bottom:0;width:50%;z-index:4;pointer-events:none;opacity:0}
.resume-cast-r{left:50%;background:linear-gradient(90deg,rgba(40,24,6,.55),rgba(40,24,6,0) 72%)}
.resume-cast-l{left:0;background:linear-gradient(-90deg,rgba(40,24,6,.55),rgba(40,24,6,0) 72%)}

/* ---- the turning leaf: front is page 1, back is its show-through ---- */
.resume-leaf{position:absolute;top:0;bottom:0;left:50%;right:0;z-index:20;
  transform-origin:left center;transform-style:preserve-3d;will-change:transform}
.resume-leaf-face{position:absolute;inset:0;overflow:hidden;backface-visibility:hidden;
  -webkit-backface-visibility:hidden;border-radius:3px 10px 10px 3px;
  box-shadow:inset 18px 0 28px -14px rgba(70,45,15,.45)}
.resume-leaf-back{transform:rotateY(180deg);border-radius:10px 3px 3px 10px;
  box-shadow:inset -18px 0 28px -14px rgba(70,45,15,.45)}
.resume-leaf-back img{transform:scaleX(-1);opacity:.07;filter:blur(1px)}
.resume-shade{position:absolute;inset:0;pointer-events:none;opacity:0}
.resume-leaf-front .resume-shade{background:linear-gradient(90deg,rgba(50,30,8,.15),
  rgba(50,30,8,.75) 88%,rgba(20,10,2,.9))}
.resume-leaf-back .resume-shade{background:linear-gradient(-90deg,rgba(50,30,8,.15),
  rgba(50,30,8,.75) 88%,rgba(20,10,2,.9))}
/* dog-ear curl hinting the bottom corner turns */
.resume-curl{position:absolute;right:0;bottom:0;width:44px;height:44px;z-index:5;pointer-events:none;
  background:linear-gradient(315deg,rgba(0,0,0,0) 49%,rgba(90,60,20,.28) 50%,#fff8e6 56%,#e9dcbc 100%);
  clip-path:polygon(100% 0,100% 100%,0 100%);transition:width .3s ease,height .3s ease}
.resume-overlay:has(.resume-corner-next:hover) .resume-curl,
.resume-overlay:has(.resume-corner-next:focus-visible) .resume-curl{width:76px;height:76px}

/* ---- the cover: leather outside, endpaper title page inside ---- */
.resume-cover{position:absolute;top:0;bottom:0;left:50%;right:0;z-index:30;
  transform-origin:left center;transform-style:preserve-3d;will-change:transform;
  transform:rotateY(0deg) translateZ(2px);
  transition:transform 1s cubic-bezier(.3,.62,.24,1)}
.resume-overlay.cover-open .resume-cover{transform:rotateY(-180deg) translateZ(2px)}
.resume-overlay.cover-settled .resume-cover{z-index:10}
.resume-cover-face{position:absolute;inset:-6px -8px;overflow:hidden;backface-visibility:hidden;
  -webkit-backface-visibility:hidden;border-radius:4px 14px 14px 4px}
.resume-cover-front{display:flex;align-items:center;justify-content:center;
  background:
    radial-gradient(120% 90% at 32% 0%,rgba(255,196,110,.2),rgba(0,0,0,0) 55%),
    repeating-linear-gradient(37deg,rgba(255,255,255,.03) 0 2px,rgba(0,0,0,.055) 2px 4px),
    repeating-linear-gradient(-53deg,rgba(255,255,255,.022) 0 3px,rgba(0,0,0,.05) 3px 6px),
    linear-gradient(155deg,#52341b,#38220f 55%,#271809);
  box-shadow:inset 14px 0 26px -12px rgba(0,0,0,.75),inset 0 1px 0 rgba(255,214,150,.3)}
.resume-cover-front::after{content:"";position:absolute;inset:12px;border-radius:8px;
  border:1.5px dashed rgba(232,179,75,.45);pointer-events:none}
.resume-plate{padding:26px 34px;text-align:center;border-radius:6px;
  background:linear-gradient(160deg,#e9c46a,#b8862b 45%,#8a5f16 70%,#d9ab45);
  box-shadow:0 3px 10px rgba(0,0,0,.55),inset 0 1px 0 rgba(255,246,214,.85),
    inset 0 -1px 0 rgba(60,38,4,.7);color:#2e1e05}
.resume-plate .resume-plate-kicker{font-size:13px;font-weight:800;letter-spacing:.42em;text-indent:.42em}
.resume-plate .resume-plate-name{margin-top:6px;font-size:clamp(20px,3.4vw,30px);font-weight:800;
  letter-spacing:.14em;text-indent:.14em}
.resume-cover-back{transform:rotateY(180deg) translateZ(1.5px);border-radius:14px 4px 4px 14px;
  display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;
  text-align:center;padding:8% 10%;
  box-shadow:inset -18px 0 28px -14px rgba(70,45,15,.5)}
.resume-cover-back .resume-endpaper-kicker{font-size:12px;font-weight:800;letter-spacing:.44em;
  text-indent:.44em;color:#8a5f16}
.resume-cover-back h2{margin:0;font-size:clamp(24px,4vw,40px);letter-spacing:.1em;color:#33220f;
  font-family:Georgia,"Times New Roman",serif;font-weight:700}
.resume-cover-back .resume-rule{width:56%;height:2px;border-radius:2px;
  background:linear-gradient(90deg,rgba(184,134,43,0),#b8862b,rgba(184,134,43,0))}
.resume-cover-back p{margin:0;font-size:clamp(12px,1.6vw,15px);font-weight:600;color:#6b5226}
.resume-cover-back .resume-turn{margin-top:26px;font-size:13px;font-weight:700;letter-spacing:.08em;color:#8a5f16}

/* warm lamp light pooling over the open spread */
.resume-lamp{position:absolute;inset:-9px -11px;z-index:25;border-radius:14px;pointer-events:none;
  background:radial-gradient(75% 65% at 50% 12%,rgba(255,205,120,.16),rgba(0,0,0,0) 62%),
    linear-gradient(180deg,rgba(255,220,160,.05),rgba(60,35,8,.1))}

/* invisible corner buttons: the physical way to turn the page */
.resume-corner{position:absolute;bottom:0;width:24%;height:30%;z-index:40;appearance:none;
  border:0;background:transparent;cursor:pointer;padding:0}
.resume-corner-next{right:0}
.resume-corner-prev{left:0}
.resume-corner[disabled]{cursor:default}
.resume-corner:focus-visible{outline:2px solid #e8b34b;outline-offset:-6px;border-radius:10px}

/* ---- brass toolbar under the notebook ---- */
.resume-bar{display:flex;align-items:center;justify-content:center;gap:10px;flex-wrap:wrap;
  max-width:96vw}
.resume-btn{appearance:none;cursor:pointer;border:1px solid rgba(232,179,75,.65);border-radius:9px;
  background:linear-gradient(160deg,rgba(232,179,75,.24),rgba(138,95,22,.3));color:#f7ecd2;
  padding:10px 18px;min-height:44px;font:inherit;font-weight:700;letter-spacing:.03em;
  box-shadow:0 4px 14px rgba(0,0,0,.45),inset 0 1px 0 rgba(255,246,214,.35);
  transition:background .25s ease}
.resume-btn:hover{background:linear-gradient(160deg,rgba(232,179,75,.42),rgba(138,95,22,.45))}
.resume-btn:focus-visible{outline:2px solid #e8b34b;outline-offset:2px}
.resume-btn[disabled]{opacity:.55;cursor:wait}
.resume-count{padding:10px 16px;min-height:44px;display:flex;align-items:center;border-radius:9px;
  border:1px solid rgba(232,179,75,.35);background:rgba(20,14,5,.55);font-weight:800;letter-spacing:.12em}
.resume-hint{width:100%;text-align:center;font-size:12.5px;font-weight:600;color:rgba(243,234,214,.72)}
.resume-live{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}

/* ---- phone / narrow portrait: one page fills the screen ---- */
@media (max-width:820px){
  .resume-overlay{padding:10px 0 12px;gap:10px}
  .resume-notebook{--closed-x:0%;width:100vw;height:calc(100dvh - 88px);aspect-ratio:auto}
  .resume-board{inset:-6px 0;border-radius:0}
  .resume-board::after{display:none}
  .resume-spine{display:none}
  .resume-base-right,.resume-leaf,.resume-cover{left:0}
  .resume-base-right,.resume-leaf-face{border-radius:0;box-shadow:none}
  .resume-cover-face{inset:-4px 0;border-radius:0}
  .resume-cover-back{display:none}
  .resume-page-img{object-fit:contain;background:#fffdf6}
  .resume-edges-r,.resume-edges-b{display:none}
  .resume-cast{width:100%}
  .resume-cast-l{display:none}
  .resume-corner{width:32%;height:34%}
  .resume-hint{display:none}
}
@media (max-height:520px){.resume-hint{display:none}}

/* ---- reduced motion: no rise, no swing, no flip ---- */
.resume-overlay.resume-reduced,.resume-overlay.resume-reduced *{transition:none !important}
@media (prefers-reduced-motion:reduce){
  .resume-overlay,.resume-notebook,.resume-cover,.resume-shadow,.resume-zoom,.resume-btn{transition:none}
}
`;

// Is Ayush's own PDF deployed at /resume.pdf yet? HEAD it and insist on a
// PDF content type: static hosts with an SPA fallback answer 200 text/html
// for missing files, and that must not be mistaken for the resume.
async function probePdf(pdfUrl) {
  try {
    const res = await fetch(pdfUrl, { method: "HEAD" });
    return res.ok && /pdf/i.test(res.headers.get("content-type") || "");
  } catch {
    return false;
  }
}

// Prefer the real /resume.pdf when deployed; otherwise decode the
// data-URI copy of Ayush's exact PDF into a blob URL so Download still
// works on text-only pushes.
let pdfBlobUrl = null;
async function resolvePdf(pdfUrl) {
  if (await probePdf(pdfUrl)) return pdfUrl;
  if (!pdfBlobUrl) {
    const b64 = (await loadPdf()).split(",", 2)[1];
    const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
    pdfBlobUrl = URL.createObjectURL(new Blob([bytes], { type: "application/pdf" }));
  }
  return pdfBlobUrl;
}

const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

export function createResumeViewer(options = {}) {
  const {
    onOpen = null,
    onClose = null,
    pdfUrl = "/resume.pdf",
    reduce = null, // null: ask matchMedia each open; boolean: the room's flag
  } = options;

  let overlay = null;
  let notebook = null;
  let zoomWrap = null;
  let leaf = null;
  let shadeFront = null;
  let shadeBack = null;
  let castR = null;
  let castL = null;
  let downloadBtn = null;
  let countEl = null;
  let liveEl = null;
  let cornerNext = null;
  let cornerPrev = null;

  let open = false;
  let page = 1; // 1 | 2 — which resume page faces the reader
  let angle = 0; // leaf rotateY: 0 = page 1 up, -180 = page 2 up
  let flipping = false;
  let flipRaf = 0;
  let coverReady = false; // cover has swung open; flipping makes sense now
  let zoomed = false;
  let panX = 0;
  let panY = 0;
  let closeTimer = 0;
  let coverTimer = 0;
  let lastFocus = null;
  let prevBodyOverflow = "";
  let pdfReady = null; // cached probe promise, resolved once per viewer

  const reduced = () =>
    reduce != null
      ? !!reduce
      : typeof matchMedia === "function" &&
        matchMedia("(prefers-reduced-motion: reduce)").matches;

  function build() {
    if (overlay) return;
    if (!document.getElementById(STYLE_ID)) {
      const style = document.createElement("style");
      style.id = STYLE_ID;
      style.textContent = CSS;
      document.head.appendChild(style);
    }
    overlay = document.createElement("div");
    overlay.className = "resume-overlay";
    overlay.hidden = true;
    overlay.innerHTML = `
      <div class="resume-stage" role="dialog" aria-modal="true" aria-label="Resume of Ayush Tyagi, notebook">
        <div class="resume-zoom">
          <div class="resume-notebook">
            <div class="resume-shadow"></div>
            <div class="resume-board"></div>
            <div class="resume-edges-r"></div>
            <div class="resume-edges-b"></div>
            <div class="resume-base-right resume-paper">
              <img class="resume-page-img" alt="Resume page 2 of 2" draggable="false">
            </div>
            <div class="resume-cast resume-cast-r"></div>
            <div class="resume-cast resume-cast-l"></div>
            <div class="resume-spine"></div>
            <div class="resume-leaf">
              <div class="resume-leaf-face resume-leaf-front resume-paper">
                <img class="resume-page-img" alt="Resume page 1 of 2" draggable="false">
                <div class="resume-shade"></div>
                <div class="resume-curl"></div>
              </div>
              <div class="resume-leaf-face resume-leaf-back resume-paper">
                <img class="resume-page-img" alt="" aria-hidden="true" draggable="false">
                <div class="resume-shade"></div>
              </div>
            </div>
            <div class="resume-cover">
              <div class="resume-cover-face resume-cover-front">
                <div class="resume-plate">
                  <div class="resume-plate-kicker">RESUME</div>
                  <div class="resume-plate-name">AYUSH TYAGI</div>
                </div>
              </div>
              <div class="resume-cover-face resume-cover-back resume-paper">
                <div class="resume-endpaper-kicker">RESUME</div>
                <h2>Ayush Tyagi</h2>
                <div class="resume-rule"></div>
                <p>Cyber Forensic Specialist · Full Stack Developer</p>
                <div class="resume-turn">Page 1 is opposite — turn the leaf for page 2 →</div>
              </div>
            </div>
            <div class="resume-lamp"></div>
            <button type="button" class="resume-corner resume-corner-prev"
              aria-label="Previous page"></button>
            <button type="button" class="resume-corner resume-corner-next"
              aria-label="Next page"></button>
          </div>
        </div>
      </div>
      <div class="resume-bar">
        <button type="button" class="resume-btn" data-resume-download>⬇ Download PDF</button>
        <div class="resume-count" aria-hidden="true">1 / 2</div>
        <button type="button" class="resume-btn" data-resume-close aria-label="Close resume">Close ✕</button>
        <div class="resume-hint">Turn the page: corner, drag, swipe or ← → keys · click the page to zoom · Esc closes</div>
      </div>
      <div class="resume-live" aria-live="polite"></div>`;
    document.body.appendChild(overlay);

    notebook = overlay.querySelector(".resume-notebook");
    zoomWrap = overlay.querySelector(".resume-zoom");
    leaf = overlay.querySelector(".resume-leaf");
    shadeFront = overlay.querySelector(".resume-leaf-front .resume-shade");
    shadeBack = overlay.querySelector(".resume-leaf-back .resume-shade");
    castR = overlay.querySelector(".resume-cast-r");
    castL = overlay.querySelector(".resume-cast-l");
    downloadBtn = overlay.querySelector("[data-resume-download]");
    countEl = overlay.querySelector(".resume-count");
    liveEl = overlay.querySelector(".resume-live");
    cornerNext = overlay.querySelector(".resume-corner-next");
    cornerPrev = overlay.querySelector(".resume-corner-prev");

    // Page 1 on the leaf's front (and faintly showing through its back),
    // page 2 on the base page underneath.
    loadPages().then(pages => {
      overlay.querySelector(".resume-leaf-front img").src = pages[0];
      overlay.querySelector(".resume-leaf-back img").src = pages[0];
      overlay.querySelector(".resume-base-right img").src = pages[1];
    }).catch(e => console.warn("resume pages", e));

    overlay.addEventListener("pointerdown", (e) => {
      if (e.target === overlay) close(); // a press on the dim room, not the notebook
    });
    overlay.querySelector("[data-resume-close]").addEventListener("click", close);
    downloadBtn.addEventListener("click", download);
    cornerNext.addEventListener("click", () => flipTo(2));
    cornerPrev.addEventListener("click", () => flipTo(1));
    notebook.addEventListener("pointerdown", onPointerDown);
    // Capture phase, so Esc/arrows drive the notebook and nothing behind
    // it (the room's own key handlers never see them while this is up).
    document.addEventListener("keydown", onKey, true);
  }

  /* ---- leaf rendering: angle, bend shading, cast shadow ---- */
  function applyLeaf() {
    leaf.style.transform = `rotateY(${angle}deg) translateZ(1px)`;
    const bend = Math.abs(Math.sin((angle * Math.PI) / 180)); // 0 flat, 1 edge-on
    shadeFront.style.opacity = String(bend * 0.5);
    shadeBack.style.opacity = String(bend * 0.5);
    castR.style.opacity = angle > -90 ? String(bend * 0.85) : "0";
    castL.style.opacity = angle <= -90 ? String(bend * 0.85) : "0";
  }

  function setPage(next) {
    page = next;
    countEl.textContent = `${page} / 2`;
    cornerNext.disabled = page === 2;
    cornerPrev.disabled = page === 1;
    // A corner that just disabled itself under focus would drop focus to
    // the page behind; hand it to the other corner instead.
    if (document.activeElement === cornerNext && cornerNext.disabled) cornerPrev.focus();
    if (document.activeElement === cornerPrev && cornerPrev.disabled) cornerNext.focus();
    liveEl.textContent = `Resume page ${page} of 2`;
  }

  function animateLeafTo(targetAngle, done) {
    cancelAnimationFrame(flipRaf);
    if (reduced()) {
      angle = targetAngle;
      applyLeaf();
      flipping = false;
      done?.();
      return;
    }
    flipping = true;
    const from = angle;
    const dist = Math.abs(targetAngle - from);
    const dur = 380 + (dist / 180) * 520; // a full turn takes ~0.9s
    const t0 = performance.now();
    const step = () => {
      const t = clamp((performance.now() - t0) / dur, 0, 1);
      angle = from + (targetAngle - from) * easeInOut(t);
      applyLeaf();
      if (t < 1) {
        flipRaf = requestAnimationFrame(step);
      } else {
        flipping = false;
        done?.();
      }
    };
    flipRaf = requestAnimationFrame(step);
  }

  function flipTo(next) {
    if (!open || !coverReady || flipping || next === page) return;
    setZoom(false);
    animateLeafTo(next === 2 ? -180 : 0, () => setPage(next));
  }

  /* ---- zoom: click the page to lean in, drag to pan ---- */
  function applyZoom() {
    zoomWrap.style.transform = zoomed
      ? `translate(${panX}px, ${panY}px) scale(1.6)`
      : "";
    overlay.classList.toggle("is-zoomed", zoomed);
  }
  function setZoom(on, cx = 0, cy = 0) {
    zoomed = on;
    if (on) {
      // Lean toward where the reader clicked, within sane pan limits.
      const r = notebook.getBoundingClientRect();
      panX = clamp((r.left + r.width / 2 - cx) * 0.6, -r.width * 0.32, r.width * 0.32);
      panY = clamp((r.top + r.height / 2 - cy) * 0.6, -r.height * 0.32, r.height * 0.32);
    } else {
      panX = 0;
      panY = 0;
    }
    applyZoom();
  }

  /* ---- pointer: corner tap flips, sideways drag turns the leaf,
         centre click zooms, drag while zoomed pans ---- */
  function onPointerDown(e) {
    if (!open || e.button > 0 || e.target.closest("button")) return;
    const startX = e.clientX;
    const startY = e.clientY;
    const startAngle = angle;
    const startPanX = panX;
    const startPanY = panY;
    const width = notebook.getBoundingClientRect().width || 1;
    let mode = null; // null | "flip" | "pan"
    notebook.setPointerCapture?.(e.pointerId);

    const move = (ev) => {
      const dx = ev.clientX - startX;
      const dy = ev.clientY - startY;
      if (!mode && Math.hypot(dx, dy) > 9) {
        if (zoomed) mode = "pan";
        else if (coverReady && !flipping && Math.abs(dx) > Math.abs(dy)) mode = "flip";
        else mode = "none";
        if (mode === "pan") overlay.classList.add("is-panning");
      }
      if (mode === "pan") {
        panX = clamp(startPanX + dx, -width * 0.42, width * 0.42);
        panY = clamp(startPanY + dy, -width * 0.42, width * 0.42);
        applyZoom();
      } else if (mode === "flip") {
        // Dragging the leaf across the spread: a full turn over ~60% of
        // the notebook's width, clamped to the two resting positions.
        angle = clamp(startAngle + (dx / (width * 0.6)) * 180, -180, 0);
        applyLeaf();
      }
    };
    const up = (ev) => {
      notebook.removeEventListener("pointermove", move);
      notebook.removeEventListener("pointerup", up);
      notebook.removeEventListener("pointercancel", up);
      overlay.classList.remove("is-panning");
      if (mode === "flip") {
        // Let go past the point of no return and the page turns;
        // otherwise it settles back where it was.
        const target = angle < -90 ? 2 : 1;
        animateLeafTo(target === 2 ? -180 : 0, () => setPage(target));
      } else if (!mode) {
        // A plain click/tap: bottom corners turn, anywhere else zooms.
        const r = notebook.getBoundingClientRect();
        const rx = (ev.clientX - r.left) / r.width;
        const ry = (ev.clientY - r.top) / r.height;
        if (!zoomed && coverReady && ry > 0.68 && rx > 0.76) flipTo(2);
        else if (!zoomed && coverReady && ry > 0.68 && rx < 0.24) flipTo(1);
        else setZoom(!zoomed, ev.clientX, ev.clientY);
      }
    };
    notebook.addEventListener("pointermove", move);
    notebook.addEventListener("pointerup", up);
    notebook.addEventListener("pointercancel", up);
  }

  function focusables() {
    return [...overlay.querySelectorAll("button")].filter(
      (el) => !el.disabled && el.offsetParent !== null
    );
  }

  function onKey(e) {
    if (!open) return;
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      close();
    } else if (e.key === "ArrowRight" || e.key === "PageDown") {
      e.preventDefault();
      e.stopPropagation();
      flipTo(2);
    } else if (e.key === "ArrowLeft" || e.key === "PageUp") {
      e.preventDefault();
      e.stopPropagation();
      flipTo(1);
    } else if (e.key === "Tab") {
      // Focus trap, lite: keep Tab cycling inside the notebook dialog.
      const items = focusables();
      if (!items.length) return;
      const first = items[0];
      const last = items[items.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    }
  }

  async function download() {
    downloadBtn.disabled = true;
    try {
      const resolved = await (pdfReady ??= resolvePdf(pdfUrl));
      const a = document.createElement("a");
      a.href = resolved;
      a.download = "Ayush-Tyagi-Resume.pdf";
      document.body.appendChild(a);
      a.click();
      a.remove();
    } finally {
      downloadBtn.disabled = false;
    }
  }

  function show() {
    if (open) return;
    build();
    open = true;
    clearTimeout(closeTimer);
    clearTimeout(coverTimer);
    cancelAnimationFrame(flipRaf);
    flipping = false;
    coverReady = false;
    angle = 0;
    applyLeaf();
    setPage(1);
    setZoom(false);
    lastFocus = document.activeElement;
    prevBodyOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    overlay.classList.toggle("resume-reduced", reduced());
    overlay.classList.remove("cover-open", "cover-settled");
    overlay.hidden = false;
    // Warm the download probe now so the button answers instantly.
    (pdfReady ??= resolvePdf(pdfUrl)).catch(() => {});
    if (reduced()) {
      overlay.classList.add("is-open", "cover-open", "cover-settled");
      coverReady = true;
    } else {
      // Rise first, then the cover swings open as the notebook centres.
      requestAnimationFrame(() =>
        requestAnimationFrame(() => {
          if (!open) return;
          overlay.classList.add("is-open");
          coverTimer = setTimeout(() => {
            if (!open) return;
            overlay.classList.add("cover-open");
            coverTimer = setTimeout(() => {
              if (!open) return;
              overlay.classList.add("cover-settled");
              coverReady = true;
            }, 1020);
          }, 380);
        })
      );
    }
    overlay.querySelector("[data-resume-close]").focus({ preventScroll: true });
    if (onOpen) onOpen();
  }

  function close() {
    if (!open) return;
    open = false;
    coverReady = false;
    clearTimeout(coverTimer);
    cancelAnimationFrame(flipRaf);
    flipping = false;
    setZoom(false);
    // The cover swings shut as the notebook sinks back to the desk.
    overlay.classList.remove("is-open", "cover-open", "cover-settled");
    document.body.style.overflow = prevBodyOverflow;
    const finish = () => {
      if (!open) overlay.hidden = true;
    };
    if (reduced()) finish();
    else closeTimer = setTimeout(finish, 760);
    if (lastFocus && typeof lastFocus.focus === "function") {
      lastFocus.focus({ preventScroll: true });
    }
    if (onClose) onClose();
  }

  function destroy() {
    close();
    clearTimeout(closeTimer);
    clearTimeout(coverTimer);
    cancelAnimationFrame(flipRaf);
    document.removeEventListener("keydown", onKey, true);
    overlay?.remove();
    overlay = null;
    notebook = null;
    leaf = null;
  }

  return {
    open: show,
    close,
    toggle: () => (open ? close() : show()),
    get isOpen() {
      return open;
    },
    get el() {
      build();
      return overlay;
    },
    destroy,
  };
}

// Shared default viewer for the top menu, the R key, and BASIC's RESUME —
// callers that need onOpen/onClose (the binder lift) make their own.
let shared = null;
export function openResume(options) {
  if (!shared) shared = createResumeViewer(options);
  shared.open();
  return shared;
}
export function closeResume() {
  shared?.close();
}
