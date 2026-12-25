// Resume viewer for Ayush's portfolio room.
//
// PLACEHOLDER PLUMBING: the content shown today is /resume.html, a drafted
// stand-in. When Ayush's own resume arrives it drops in as /resume.pdf
// (public/resume.pdf) and this viewer picks it up on its own — the sheet
// shows the PDF and the Download button downloads it. No code change.
//
//   import { createResumeViewer, openResume } from "./resume/resume.js";
//   const viewer = createResumeViewer({ onOpen, onClose });
//   viewer.open(); viewer.close(); viewer.isOpen;
//   openResume();            // shared default viewer, for menu/key/BASIC
//
import { RESUME_PDF_DATA_URI } from "./resume-pdf.js";

// Motion is slow and eased (fade + a short rise), never a teleport, and
// prefers-reduced-motion turns it off entirely. No external dependencies.

const STYLE_ID = "resume-viewer-style";
const CSS = `
.resume-overlay{position:fixed;inset:0;z-index:60;display:flex;align-items:center;justify-content:center;
  padding:28px;background:rgba(5,4,2,.72);backdrop-filter:blur(3px);-webkit-backdrop-filter:blur(3px);
  opacity:0;transition:opacity .65s cubic-bezier(.22,.61,.21,1)}
.resume-overlay[hidden]{display:none}
.resume-overlay.is-open{opacity:1}
.resume-sheet{display:flex;flex-direction:column;width:min(880px,100%);height:min(92dvh,1180px);
  background:#171208;border:1px solid rgba(232,179,75,.45);border-radius:12px;overflow:hidden;
  box-shadow:0 32px 90px rgba(0,0,0,.7),0 6px 24px rgba(0,0,0,.55);
  opacity:0;transform:translateY(22px) scale(.985);
  transition:opacity .65s cubic-bezier(.22,.61,.21,1),transform .65s cubic-bezier(.22,.61,.21,1)}
.resume-overlay.is-open .resume-sheet{opacity:1;transform:none}
.resume-bar{display:flex;align-items:center;gap:10px;flex-wrap:wrap;
  padding:12px 16px;background:linear-gradient(160deg,#221a0d,#171208);
  border-bottom:2px solid #b8862b;color:#f3ead6;
  font:600 15px/1.3 "Segoe UI",system-ui,-apple-system,Roboto,Arial,sans-serif}
.resume-bar .resume-title{margin-right:auto;font-size:16px;font-weight:800;letter-spacing:.14em}
.resume-bar .resume-title span{color:#e8b34b}
.resume-btn{appearance:none;cursor:pointer;border:1px solid rgba(232,179,75,.55);border-radius:8px;
  background:rgba(232,179,75,.1);color:#f3ead6;padding:9px 16px;min-height:42px;
  font:inherit;font-weight:700;letter-spacing:.03em;text-decoration:none;white-space:nowrap;
  transition:background .25s ease,color .25s ease}
.resume-btn:hover{background:rgba(232,179,75,.28)}
.resume-btn:focus-visible{outline:2px solid #e8b34b;outline-offset:2px}
.resume-btn[disabled]{opacity:.55;cursor:wait}
.resume-frame{flex:1;width:100%;border:0;background:#0b0906}
@media (max-width:640px){
  .resume-overlay{padding:0}
  .resume-sheet{width:100%;height:100dvh;border:0;border-radius:0}
  .resume-bar{padding:calc(10px + env(safe-area-inset-top,0px)) 12px 10px;gap:8px}
  .resume-bar .resume-title{width:100%;margin-right:0}
  .resume-btn{flex:1;padding:10px 8px;text-align:center}
}
.resume-overlay.resume-reduced,.resume-overlay.resume-reduced .resume-sheet,
.resume-overlay.resume-reduced .resume-btn{transition:none}
@media (prefers-reduced-motion:reduce){
  .resume-overlay,.resume-sheet,.resume-btn{transition:none}
}
`;

function ensureStyle(doc) {
  if (doc.getElementById(STYLE_ID)) return;
  const style = doc.createElement("style");
  style.id = STYLE_ID;
  style.textContent = CSS;
  doc.head.appendChild(style);
}

// Is Ayush's own PDF there yet? HEAD it and insist on a PDF content type:
// static hosts with an SPA fallback answer 200 text/html for missing files,
// and that must not be mistaken for the resume.
async function probePdf(pdfUrl) {
  try {
    const res = await fetch(pdfUrl, { method: "HEAD" });
    return res.ok && /pdf/i.test(res.headers.get("content-type") || "");
  } catch {
    return false;
  }
}

// Prefer the real /resume.pdf when deployed; otherwise decode the
// data-URI copy of Ayush's exact PDF into a blob URL so viewing and
// downloading still work on text-only pushes.
let pdfBlobUrl = null;
async function resolvePdf(pdfUrl) {
  if (await probePdf(pdfUrl)) return pdfUrl;
  if (!pdfBlobUrl) {
    const b64 = RESUME_PDF_DATA_URI.split(",", 2)[1];
    const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
    pdfBlobUrl = URL.createObjectURL(new Blob([bytes], { type: "application/pdf" }));
  }
  return pdfBlobUrl;
}

export function createResumeViewer(options = {}) {
  const {
    onOpen = null,
    onClose = null,
    htmlUrl = "/resume.html",
    pdfUrl = "/resume.pdf",
    reduce = null, // null: ask matchMedia each open; boolean: the room's flag
  } = options;

  let overlay = null;
  let frame = null;
  let downloadBtn = null;
  let open = false;
  let closeTimer = 0;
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
    ensureStyle(document);
    overlay = document.createElement("div");
    overlay.className = "resume-overlay";
    overlay.hidden = true;
    overlay.innerHTML = `
      <div class="resume-sheet" role="dialog" aria-modal="true" aria-label="Resume of Ayush Tyagi">
        <div class="resume-bar">
          <div class="resume-title">RESUME <span>· AYUSH TYAGI</span></div>
          <button type="button" class="resume-btn" data-resume-download>Download</button>
          <button type="button" class="resume-btn" data-resume-print>Print</button>
          <a class="resume-btn" data-resume-full target="_blank" rel="noopener">Full page</a>
          <button type="button" class="resume-btn" data-resume-close aria-label="Close resume">Close ✕</button>
        </div>
        <iframe class="resume-frame" title="Resume of Ayush Tyagi"></iframe>
      </div>`;
    document.body.appendChild(overlay);
    frame = overlay.querySelector(".resume-frame");
    downloadBtn = overlay.querySelector("[data-resume-download]");
    overlay.querySelector("[data-resume-full]").href = htmlUrl;

    overlay.addEventListener("pointerdown", (e) => {
      if (e.target === overlay) close(); // a press on the dim room, not the sheet
    });
    overlay.querySelector("[data-resume-close]").addEventListener("click", close);
    downloadBtn.addEventListener("click", download);
    overlay.querySelector("[data-resume-print]").addEventListener("click", print);
    // Capture phase, so Esc closes the resume and nothing behind it (the
    // room's own Esc-to-desk handler never sees the key while this is up).
    document.addEventListener("keydown", onKey, true);
  }

  function focusables() {
    return [...overlay.querySelectorAll("button, a[href], iframe")].filter(
      (el) => !el.disabled && el.offsetParent !== null || el === frame
    );
  }

  function onKey(e) {
    if (!open) return;
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      close();
    } else if (e.key === "Tab") {
      // Focus trap, lite: keep Tab cycling inside the sheet. (Once focus is
      // inside the iframe the resume document owns its own Tab order; Esc
      // still reaches us only from the sheet chrome — the Close button is
      // the way out from there, as with any embedded document.)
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

  function print() {
    try {
      frame.contentWindow.focus();
      frame.contentWindow.print();
    } catch {
      window.open(htmlUrl, "_blank", "noopener");
    }
  }

  function show() {
    if (open) return;
    build();
    open = true;
    clearTimeout(closeTimer);
    lastFocus = document.activeElement;
    prevBodyOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    overlay.classList.toggle("resume-reduced", reduced());
    overlay.hidden = false;
    // The placeholder page straight away; swap to Ayush's PDF the moment
    // the probe confirms it is really there (usually before first paint).
    if (!frame.getAttribute("src")) frame.src = htmlUrl;
    (pdfReady ??= resolvePdf(pdfUrl)).then((resolved) => {
      if (frame.getAttribute("src") !== resolved) frame.src = resolved;
      const full = overlay.querySelector("[data-resume-full]");
      if (full) full.href = resolved;
    }).catch(() => {});
    // Two frames so the sheet starts from its lowered, faded state and the
    // transition carries it up — no teleport. Reduced motion skips the wait.
    if (reduced()) {
      overlay.classList.add("is-open");
    } else {
      requestAnimationFrame(() =>
        requestAnimationFrame(() => {
          if (open) overlay.classList.add("is-open");
        })
      );
    }
    overlay.querySelector("[data-resume-close]").focus({ preventScroll: true });
    if (onOpen) onOpen();
  }

  function close() {
    if (!open) return;
    open = false;
    overlay.classList.remove("is-open");
    document.body.style.overflow = prevBodyOverflow;
    const finish = () => {
      if (!open) overlay.hidden = true;
    };
    if (reduced()) finish();
    else closeTimer = setTimeout(finish, 680); // let the fade/slide settle
    if (lastFocus && typeof lastFocus.focus === "function") {
      lastFocus.focus({ preventScroll: true });
    }
    if (onClose) onClose();
  }

  function destroy() {
    close();
    document.removeEventListener("keydown", onKey, true);
    overlay?.remove();
    overlay = null;
    frame = null;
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
