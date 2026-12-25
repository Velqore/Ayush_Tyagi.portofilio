# Ayush Tyagi — Personal Workstation Portfolio

A fully interactive 3D retro workstation portfolio. A late-90s production
desk at night, by a window overlooking the **Kashi ghats and the Ganga**:
golden diya and lamp light, moored boats, and reflections rippling on the
river. The room concept was inspired by
[felixrieseberg.com](https://felixrieseberg.com/); the Kashi window, content
and identity are Ayush's own.

Ayush Tyagi — B.Sc. (Hons) Cyber Forensics, Semester 5, K.R. Mangalam
University. Developer. Observer.

## Highlights

- **Kashi window** (`public/scene/kashi/`): ghat night backdrop on the room's
  parallax cylinder, diya/lamp flicker, a slow lantern boat, and the sound of
  the Ganga (procedural WebAudio: flowing water + a distant temple bell,
  silent until sound is turned on).
- **curtainsjs** powers the Ganga reflection ripple and the window-curtain
  fabric animation, rendered offscreen and used as textures inside the
  Three.js room so both track the moving camera exactly, with a static
  fallback if WebGL/curtainsjs is unavailable. Motion is slow, eased and
  subtle; `prefers-reduced-motion` freezes it.
- **Readable TV**: the CRT picture is rendered on a 2048×1536 canvas with
  large, high-contrast text and a clean-text mode (near-zero VHS grain /
  aberration / jitter on text pages; video tapes keep the VHS look). On
  phones, About/Work also open as a full-width readable card.
- **CRT monitor + VCR tapes** for Work (Pratyaksh-AI, Aurex, CyberRepo Hub,
  internships, education), teletext Posts, an IBM PC with GW-BASIC for
  About/Online, CD player, calculator, coffee, wall clock and lamps.
- **Resume notebook**: the binder next to the radio opens Ayush's resume
  (menu RESUME / `R` key / BASIC `RESUME` too). Drop his PDF at
  `public/resume.pdf` and it is shown/downloaded automatically; until then a
  placeholder `public/resume.html` is served.
- **Indian radio**: the desk player is a retro radio — Ganga Aarti ambience,
  Retro Hindi Classics, Hindi Lo-Fi and Focus Ambient stations, all
  synthesized live (no hosted recordings), tuned with soft static.
- Accessible fallback navigation and reader content for search engines and
  devices without WebGL.

## Keyboard shortcuts

- `C` use the IBM PC · `M` radio · `Z` zoom TV · `R` resume · `1`–`6` monitor buttons
- `N` show/hide Work card · `Esc` back to the desk

## Running locally

```bash
npm install
npm run dev
```

Open `http://localhost:5173`.

## Verification

```bash
npm test            # Vitest suite
npm run build       # production build to dist/
npm run check:build # asset budget + Vercel config validation
```

## Notes / known limitation

The room geometry, baked lighting and some room sounds still load from an
external asset host (`data-assets` in `index.html`); they are not in this
repo. The Kashi window, TV channels, Ganga audio, loading still and share
image are local/self-contained. Self-hosting the room assets is the remaining
step to make the repo fully reproducible.
