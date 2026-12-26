import { describe, it, expect } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'

const rootDir = path.resolve(__dirname, '..')
const read = p => fs.readFileSync(path.join(rootDir, p), 'utf-8')
const indexHtml = read('index.html')
const desktopJs = read('public/scene/desktop.js')
const basicJs = read('public/scene/pc/basic.js')
const avatarJs = read('public/scene/channels/avatar.js')
const kashiJs = read('public/scene/kashi/kashi.js')
const curtainsFx = read('public/scene/kashi/curtains-fx.js')
const pkg = JSON.parse(read('package.json'))

describe('Ayush Tyagi Kashi Workstation Portfolio', () => {
  it('has the scene DOM structure and Ayush identity', () => {
    for (const id of ['bm-root', 'bm-desktop', 'still', 'osd', 'gl']) expect(indexHtml).toContain(`id="${id}"`)
    expect(indexHtml).toContain('Ayush Tyagi — Cyber Forensics')
    expect(indexHtml).toContain('https://github.com/Velqore')
    expect(indexHtml).toContain('property="og:image"')
    expect(indexHtml).toContain('application/ld+json')
  })

  it('states the correct degree everywhere', () => {
    for (const src of [indexHtml, desktopJs, basicJs, avatarJs]) {
      expect(src).toContain('Cyber Forensics')
      expect(src).not.toContain('B.Sc. (Hons) Forensic Science')
      expect(src).not.toContain('B.Sc. Forensic Science (Hons)')
    }
    expect(indexHtml).toContain('Semester 5')
  })

  it('window is Kashi, with no Berlin/train/traffic path', () => {
    expect(desktopJs).toContain('createKashi')
    expect(kashiJs).toContain('KASHI_TEXTURE_DATA_URI')
    for (const banned of ['berlin.jpg', 'createCityLiving', 'nightLife', 'playTrain', 'sbahn', 'Europe/Berlin']) {
      expect(desktopJs).not.toContain(banned)
    }
    expect(fs.existsSync(path.join(rootDir, 'public/scene/tex/berlin.jpg'))).toBe(false)
    expect(fs.existsSync(path.join(rootDir, 'public/scene/kashi/still.svg'))).toBe(true)
  })

  it('uses curtainsjs for Ganga ripple and window curtain animation', () => {
    expect(pkg.dependencies).toHaveProperty('curtainsjs')
    expect(indexHtml).toContain('"curtainsjs"')
    expect(curtainsFx).toContain('curtainsjs')
    expect(desktopJs).toContain('curtainMeshes')
    expect(desktopJs).toContain('startGanga')
  })

  it('TV text is rendered large and clean', () => {
    expect(desktopJs).toContain('SRC_W=IS_PHONE_SRC?1536:2048')
    expect(desktopJs).toContain('clean')
    // avatar minimum font must scale with canvas width, no fixed micro-text
    expect(avatarJs).not.toMatch(/font\s*=\s*["'][^"']*\b1[0-5]px/)
  })

  it('keeps core projects and tapes, without TRACE/XGBoost', () => {
    for (const t of ['Pratyaksh-AI', 'Aurex', 'CyberRepo Hub', 'SIFS Forensics', 'Beyond Evidence', 'OSINT Research']) {
      expect(desktopJs).toContain(t)
    }
    expect(indexHtml).toContain('2024/0103322A')
    for (const src of [indexHtml, desktopJs]) {
      expect(src).not.toContain('XGBoost')
    }
  })

  it('resume notebook and radio are wired', () => {
    expect(desktopJs).toContain('RESUME · OPEN')
    expect(indexHtml).toContain('data-resume')
    expect(fs.existsSync(path.join(rootDir, 'public/resume.html'))).toBe(true)
    expect(fs.existsSync(path.join(rootDir, 'public/scene/resume/resume.js'))).toBe(true)
    const radio = read('public/scene/cdplayer/cdplayer.js')
    expect(radio).toContain('Ganga Aarti')
    expect(radio).toContain('Retro Hindi')
  })

  it('round 2: dim outside, notebook flip, real radio, no loading flash', () => {
    expect(kashiJs).toContain('uLamp')
    expect(kashiJs).not.toContain('smoothstep(.35, 1., l) * 1.15')
    const still = read('public/scene/kashi/still.svg')
    expect(still).toContain('visioncortex VTracer') // round 6: Ayush's own still
    expect(still).not.toContain('data:image/jpeg')
    const resume = read('public/scene/resume/resume.js')
    expect(resume).not.toContain('<iframe')
    expect(fs.existsSync(path.join(rootDir, 'public/scene/resume/resume-pages.js'))).toBe(true)
    const radio = read('public/scene/cdplayer/cdplayer.js')
    expect(radio).toContain('KASHI RADIO')
    expect(desktopJs).toContain('cdClaim("play")')
  })

  it('has no unused heavy dependencies', () => {
    for (const dep of ['react', 'react-dom', 'framer-motion', 'lucide-react']) {
      expect(pkg.dependencies).not.toHaveProperty(dep)
    }
    expect(pkg.dependencies).toHaveProperty('three')
  })

  it('required scene modules exist', () => {
    const required = [
      'desktop.js', 'boot.js', 'desktop.css', 'kashi/kashi.js', 'kashi/curtains-fx.js',
      'kashi/kashi-texture.js', 'kashi/still.svg', 'city/lib/common.js',
      'notepad/notepad.js', 'winframe/winframe.js', 'credits/credits.js',
      'pccase/case.js', 'vcrdoor/vcrdoor.js', 'cdplayer/cdplayer.js', 'calc/calc.js',
      'pckeys/pckeys.js', 'coffee/coffee.js', 'clock/clock.js', 'touch/touch.js', 'pc/basic.js',
      'channels/avatar.js', 'channels/pratyaksh.js', 'channels/aurex.js',
    ]
    for (const f of required) expect(fs.existsSync(path.join(rootDir, 'public/scene', f)), f).toBe(true)
  })

  it('round 3: warm TV broadcast, reflection off, boats, less-warm room, phone retry', () => {
    // TV/avatar: approved mockup hierarchy, warm palette, no cold blue
    for (const t of ['CYBER FORENSICS · DEVELOPER', 'AYUSH', 'TYAGI',
      'B.Sc. (Hons) Cyber Forensics', 'K.R. Mangalam University · Semester 5',
      'Patent filed · Pratyaksh-AI', 'SIFS Lab · Beyond Evidence',
      'Aurex · CyberRepo', '@Velqore · Observation is everything.']) {
      expect(avatarJs).toContain(t)
    }
    expect(avatarJs).not.toContain('#38bdf8')
    expect(avatarJs).not.toContain('#5eead4')
    // window: blue reflection killed, diya lift, three moving boats
    expect(kashiJs).not.toContain('blueDom') // round4 night texture: sky must stay blue
    expect(kashiJs).toContain('spriteBoat')
    expect(kashiJs).toContain('BOAT_MAIN_DATA_URI')
    expect(kashiJs).toContain('mapBoatMain')
    expect(kashiJs).toContain('boatT')
    // room less warm + warm TV glow
    expect(desktopJs).toContain('c*=vec3(.93,.985,1.07)')
    expect(desktopJs).toContain('RectAreaLight("#e8a94e"')
    // phone scene-load: fetch retry, error card with retry, cache-bust version
    expect(desktopJs).toContain('fetchRetry')
    expect(desktopJs).toContain('err-retry')
    expect(indexHtml).toContain('20261226r8b')
    expect(desktopJs).toContain('SCENE_V') // channel modules cache-busted
    expect(indexHtml).toContain('sceneFailed')
  })

  it('round 8: lazy resume, chapters, contact, text mode, SW, jyotirlinga wall', () => {
    const resume = read('public/scene/resume/resume.js')
    expect(resume).not.toContain('from "./resume-pages.js"')
    expect(resume).toContain('import("./resume-pages.js')
    expect(indexHtml).toContain('curtainsjs@8.1.3/+esm')
    expect(indexHtml).toContain('serviceWorker')
    expect(fs.existsSync(path.join(rootDir, 'public/sw.js'))).toBe(true)
    expect(read('public/sw.js')).toContain('20261226r8b')
    expect(indexHtml).toContain('text=1')
    expect(indexHtml).toContain('Skills, with proof')
    const chapters = read('public/scene/work/chapters.js')
    for (const t of ['Problem', 'Built', 'Transcript', 'ayushtyagi5544@gmail.com']) {
      expect(chapters + desktopJs).toContain(t)
    }
    expect(desktopJs).toContain('renderChapters')
    expect(desktopJs).toContain('PHONE · CONTACT')
    expect(fs.existsSync(path.join(rootDir, 'public/scene/wall/jyotirlinga-atlas.js'))).toBe(true)
    expect(desktopJs).toContain('jyotirlinga')
    expect(fs.existsSync(path.join(rootDir, 'public/og.svg'))).toBe(true)
  })
})
