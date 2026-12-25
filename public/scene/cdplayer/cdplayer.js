// The radio on the desk: the room's music, and a close-up of it. A click on the radio (or M) brings the camera down to
// it. There its four buttons work (◀◀ previous station, ▶‖ play/pause, ■ stop, ▶▶ next station; keys 1-4 are station
// presets), its warm backlit dial shows the frequency and station, and a thumbwheel in the lid, right of the dial, turns
// the volume up or down: drag it, roll the mouse wheel over the radio, or ↑ ↓. Esc goes back.
//
// This replaces the CD player module at the same path, with the same exports and call signatures, so desktop.js only
// needs its labels/hints reworded (see INTEGRATION.md). The old discman's shell, buttons, wheel, camera shot and orbit
// limits are kept exactly; a telescopic antenna, a speaker grille and printed button labels dress it as a retro radio,
// and the LCD canvas becomes a warm amber tuning dial with an eased needle.
//
// createMusic(o): the radio itself, from the page's first lines on (it doesn't need the scene):
//   o.audio()   {ctx, bus} once the page has its sound graph (bus: the music's own gain node), else null
//   o.level     the bus's gain at the wheel's middle step (the page's level for its music)
//   o.reduce    prefers-reduced-motion: shorter, quieter tuning static (optional)
//   o.stations  optional station list override; o.tracks / o.url from the CD era are accepted and ignored —
//               no audio files are fetched or hosted, every station is synthesized live with WebAudio.
// Nothing sounds until the page's existing flow starts it (sound on / first interaction: start(), play(), a button).
// Tuning crossfades slowly between stations under a soft, brief burst of static; yieldTo(true) holds the radio while
// something else has music playing (the TV's film), and yieldTo(false, fade) brings it back. dispose() stops and
// disconnects everything the module created.
//
// Stations (all original procedural synthesis, gentle levels, no copyrighted recordings):
//   88.1 Ganga Aarti       river water, distant temple bells, tanpura-like drone
//   92.7 Retro Hindi       harmonium-ish chords + tabla-like rhythm, an original instrumental bed in a retro style
//                          (real classics are not hosted; an external playlist is linked from Credits, see below)
//   98.3 Hindi Lo-Fi       mellow Rhodes-ish chords, soft beat, vinyl warmth, sparse pentatonic line
//  104.6 Focus Ambient     slow breathing pad drone and soft air
//
// createCDPlayer(THREE, c): the radio in the room, or null if the scene has none:
//   c.root, c.interact (the page's pick map), c.view() (the camera as drawn), c.canvas, c.music (createMusic's),
//   c.reduce, c.audio() ({ctx, out} for its own clicks while the room has sound, else null), c.soundOn(), c.live(text),
//   c.claim(how) (the radio used: how is "play" ▶‖ that plays, "skip" ◀◀ ▶▶ or a preset, "turn" the wheel or "look"
//   the dial; the page may give the radio the music, from the TV's), c.give() (■: the radio gives it back, if it took it)
// The controller: near / setNear(v) (the close-up), shot() (the close-up's {tgt, pos}), limits(controls), act(hit, heard),
// grab(hit, e) / drag(e) / release(e) for the wheel, scroll(hit, deltaY), key(k), tip(hit), frame(dt, t) once a frame,
// busy, title(), press(i), turn(d), preset(i), dispose().

export const RADIO_STATIONS=[
  {id:"ganga-aarti",kind:"ganga",freq:88.1,title:"Ganga Aarti",short:"GANGA AARTI",tag:"RIVER AMBIENCE",loop:[0,86400]},
  {id:"retro-hindi",kind:"retro",freq:92.7,title:"Retro Hindi Classics",short:"RETRO HINDI",tag:"ORIGINAL BED",loop:[0,86400],
    external:{label:"Retro Hindi classics playlist (external, on YouTube)",url:"https://www.youtube.com/watch?v=3e9VINcT0l0"}},
  {id:"hindi-lofi",kind:"lofi",freq:98.3,title:"Hindi Lo-Fi",short:"HINDI LO-FI",tag:"INSTRUMENTAL",loop:[0,86400]},
  {id:"focus-ambient",kind:"focus",freq:104.6,title:"Focus Ambient",short:"FOCUS",tag:"AMBIENT PAD",loop:[0,86400]},
];

export function createMusic(o={}){
  const T=(o.stations&&o.stations.length?o.stations:RADIO_STATIONS).map(s=>({loop:[0,86400],...s}));
  const N=T.length, STEPS=10, MID=7;
  let cur=0, mode="play", voice=null, step=MID, started=false, bus=null, seekT=-1e9, volT=-1e9, yielded=false;
  let offset=0, voiceStart=0, disposed=false, noiseCache=null;   // offset: seconds this station has sounded, across pauses
  const fading=new Set();
  // the wheel's taper: its middle step is the page's level, the top one about 5 dB over it, the bottom one silence
  const factor=k=>k<=0?0:Math.pow(k/MID,1.7);
  function graph(){ const a=o.audio&&o.audio(); if(!a||!a.ctx||!a.bus) return null;
    if(a.bus!==bus){ bus=a.bus; bus.gain.value=(o.level??.42)*factor(step); } return a; }
  function noiseBuf(ctx){ if(noiseCache&&noiseCache.ctx===ctx) return noiseCache.buf;
    const buf=ctx.createBuffer(1,ctx.sampleRate*2,ctx.sampleRate), d=buf.getChannelData(0);
    let last=0; for(let i=0;i<d.length;i++){ const w=Math.random()*2-1; last=(last+.02*w)/1.02; d[i]=w*.72+last*1.4; }   // softened white noise
    noiseCache={ctx,buf}; return buf; }
  const semi=(root,s)=>root*Math.pow(2,s/12);

  // ---- one station sounding: a warm low-passed input feeding its own crossfade gain on the music bus. Every node it
  // creates is registered, so fading it out and disposing it leaves nothing running.
  function makeVoice(i,a){
    const ctx=a.ctx, out=ctx.createGain(); out.gain.value=0; out.connect(a.bus);
    const warmth=ctx.createBiquadFilter(); warmth.type="lowpass"; warmth.Q.value=.4;
    warmth.frequency.value={ganga:7000,retro:4200,lofi:5200,focus:6000}[T[i].kind]??6000; warmth.connect(out);
    const v={i,ctx,out,input:warmth,nodes:new Set(),layers:[],timer:0,dead:false};
    const reg=n=>{ v.nodes.add(n); return n; };
    const panNode=pan=>{ if(pan==null||!ctx.createStereoPanner) return null;
      const p=reg(ctx.createStereoPanner()); p.pan.value=Math.max(-1,Math.min(1,pan)); p.connect(v.input); return p; };
    // a tone with a slow, click-free envelope; dest may be a node or a list of nodes (dry + delay send)
    function tone({type="sine",freq,t,dur,gain=.03,attack=.05,release=.3,detune=0,glideTo=null,vibrato=0,pan=null,dest=null}){
      const osc=reg(ctx.createOscillator()), g=reg(ctx.createGain());
      osc.type=type; osc.frequency.setValueAtTime(freq,t); osc.detune.value=detune;
      if(glideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20,glideTo),t+Math.min(dur,.35));
      if(vibrato){ const lfo=reg(ctx.createOscillator()), lg=reg(ctx.createGain());
        lfo.frequency.value=5; lg.gain.value=vibrato; lfo.connect(lg).connect(osc.detune); lfo.start(t); lfo.stop(t+dur+.1); }
      g.gain.setValueAtTime(0,t); g.gain.linearRampToValueAtTime(gain,t+attack);
      g.gain.setTargetAtTime(0,t+Math.max(attack,dur-release),Math.max(.02,release/3));
      osc.connect(g);
      const targets=dest?(Array.isArray(dest)?dest:[dest]):[panNode(pan)||v.input];
      for(const d of targets) g.connect(d);
      osc.start(t); osc.stop(t+dur+.15); return osc; }
    function noiseHit({t,dur,gain=.02,type="bandpass",freq=2000,q=.8,pan=null,attack=.004}){
      const s=reg(ctx.createBufferSource()), f=reg(ctx.createBiquadFilter()), g=reg(ctx.createGain());
      s.buffer=noiseBuf(ctx); s.loop=true; f.type=type; f.frequency.value=freq; f.Q.value=q;
      g.gain.setValueAtTime(0,t); g.gain.linearRampToValueAtTime(gain,t+attack);
      g.gain.setTargetAtTime(0,t+attack,Math.max(.01,dur/3));
      s.connect(f).connect(g).connect(panNode(pan)||v.input);
      s.start(t,Math.random()*1.5); s.stop(t+dur+.1); }
    // a continuous filtered-noise bed (river, vinyl, air) breathing very slowly
    function loopNoise({gain=.02,type="lowpass",freq=600,q=.5,lfoRate=.07,lfoDepth=0}){
      const s=reg(ctx.createBufferSource()), f=reg(ctx.createBiquadFilter()), g=reg(ctx.createGain());
      s.buffer=noiseBuf(ctx); s.loop=true; f.type=type; f.frequency.value=freq; f.Q.value=q; g.gain.value=gain;
      if(lfoDepth){ const lfo=reg(ctx.createOscillator()), lg=reg(ctx.createGain());
        lfo.frequency.value=lfoRate; lg.gain.value=lfoDepth; lfo.connect(lg).connect(g.gain); lfo.start(); }
      s.connect(f).connect(g).connect(v.input); s.start(Math.random()*1.5); return g; }
    function drone(freq,gain,type="sine",detune=0,pan=null){
      const osc=reg(ctx.createOscillator()), g=reg(ctx.createGain());
      osc.type=type; osc.frequency.value=freq; osc.detune.value=detune; g.gain.value=gain;
      osc.connect(g).connect(panNode(pan)||v.input); osc.start(); return g; }
    function bell(t,freq,gain,pan){   // distant temple bell: inharmonic partials, long soft decay
      for(const [m,gm] of [[1,1],[2.76,.45],[5.4,.16],[8.9,.05]])
        tone({freq:freq*m,t,dur:4.5,gain:gain*gm,attack:.004,release:4.2,pan}); }
    // a repeating musical layer, scheduled a little ahead of the clock (no drift, no clicks at the joins)
    const layer=(firstDelay,stepFn,fn)=>v.layers.push({next:ctx.currentTime+firstDelay,stepFn,fn});
    const H={tone,noiseHit,loopNoise,drone,bell,layer,semi,reg};
    ({ganga:buildGanga,retro:buildRetro,lofi:buildLofi,focus:buildFocus}[T[i].kind]||buildFocus)(v,H);
    const tick=()=>{ if(v.dead) return; const until=ctx.currentTime+.8;
      for(const L of v.layers){ let guard=0;
        while(L.next<until&&guard++<64){ const at=Math.max(L.next,ctx.currentTime+.01); L.fn(at); L.next+=Math.max(.05,L.stepFn()); } } };
    tick(); v.timer=setInterval(tick,220);
    v.dispose=(delayMs=0)=>{ if(v.dead) return; v.dead=true; clearInterval(v.timer);
      const stopAt=ctx.currentTime+delayMs/1000+.05;
      setTimeout(()=>{ for(const n of v.nodes){ try{ n.stop&&n.stop(stopAt); }catch{} try{ n.disconnect(); }catch{} }
        try{ warmth.disconnect(); out.disconnect(); }catch{} fading.delete(v); },Math.max(0,delayMs)); };
    return v;
  }

  // 88.1 — the river at the ghats: water over stone, a tanpura-like drone, bells far off
  function buildGanga(v,H){
    H.loopNoise({gain:.15,type:"lowpass",freq:420,lfoRate:.06,lfoDepth:.045});
    H.loopNoise({gain:.022,type:"bandpass",freq:1150,q:.6,lfoRate:.11,lfoDepth:.01});
    H.drone(130.81,.026); H.drone(196,.015); H.drone(261.63,.009);   // Sa, Pa, Sa
    const cycle=[196,261.63,261.63,130.81]; let k=0;
    H.layer(.4,()=>1.7,t=>{ const f=cycle[k++%cycle.length];
      H.tone({type:"triangle",freq:f,t,dur:1.9,gain:.045,attack:.012,release:1.7});
      H.tone({freq:f*2,t,dur:1.4,gain:.012,attack:.01,release:1.2}); });
    const bells=[523.25,587.33,659.25,783.99];
    H.layer(3.5,()=>6+Math.random()*7,t=>H.bell(t,bells[Math.floor(Math.random()*bells.length)],.016,Math.random()*1.2-.6));
  }
  // 92.7 — an original retro-Hindi-style instrumental bed: harmonium chords, tabla-like rhythm, a simple sung-like line.
  // No existing song is quoted; the real classics live at the external playlist linked in Credits.
  function buildRetro(v,H){
    const ctx=v.ctx, root=146.83, beat=60/92, bar=beat*4;   // Sa = D3
    const harm=ctx.createBiquadFilter(); harm.type="lowpass"; harm.frequency.value=1150; harm.Q.value=.5;
    harm.connect(v.input); v.nodes.add(harm);
    const chords=[[0,4,7,12],[5,9,12],[0,4,7,12],[7,11,14]]; let barI=0;
    H.layer(.05,()=>bar,t=>{ const ch=chords[barI++%chords.length];
      for(const s of ch) for(const d of [-4,4])
        H.tone({type:"sawtooth",freq:H.semi(root,s),t,dur:bar+.15,gain:.011,attack:.4,release:.55,detune:d,dest:harm});
      H.tone({type:"triangle",freq:H.semi(root/2,ch[0]),t,dur:bar*.92,gain:.05,attack:.03,release:.6}); });
    const pat=["ge","na","na","tin","na","ge","na","na"]; let stepI=0;
    H.layer(.05,()=>beat/2,t=>{ const kind=pat[stepI++%pat.length];
      if(kind==="ge"){ H.tone({freq:152,t,dur:.3,gain:.085,attack:.006,release:.26,glideTo:84});
        H.noiseHit({t,dur:.09,gain:.014,type:"lowpass",freq:700}); }
      else if(kind==="tin"){ H.tone({freq:524,t,dur:.34,gain:.032,attack:.004,release:.3,glideTo:392});
        H.noiseHit({t,dur:.05,gain:.01,freq:3200}); }
      else { H.tone({freq:343,t,dur:.18,gain:.042,attack:.004,release:.15,glideTo:214});
        H.noiseHit({t,dur:.04,gain:.011,freq:2600}); } });
    const line=[12,null,16,19,16,null,14,12,9,null,12,14,12,null,null,null]; let noteI=0;
    H.layer(beat,()=>beat,t=>{ const s=line[noteI++%line.length]; if(s==null) return;
      H.tone({type:"triangle",freq:H.semi(root,s),t,dur:beat*1.05,gain:.034,attack:.07,release:.4,vibrato:4,dest:harm});
      H.tone({type:"sawtooth",freq:H.semi(root,s),t,dur:beat*1.05,gain:.008,attack:.09,release:.4,vibrato:4,dest:harm}); });
    H.loopNoise({gain:.0035,type:"lowpass",freq:2400});   // faint vinyl warmth
  }
  // 98.3 — Hindi lo-fi instrumental: soft chords, a lazy beat, vinyl, a sparse pentatonic line with a little echo
  function buildLofi(v,H){
    const ctx=v.ctx, root=110, beat=60/72, bar=beat*4;   // A2
    const keys=ctx.createBiquadFilter(); keys.type="lowpass"; keys.frequency.value=1600; keys.connect(v.input); v.nodes.add(keys);
    const delay=ctx.createDelay(1), fb=ctx.createGain(), wet=ctx.createGain();
    delay.delayTime.value=beat*.75; fb.gain.value=.24; wet.gain.value=.16;
    delay.connect(fb).connect(delay); delay.connect(wet).connect(v.input);
    for(const n of [delay,fb,wet]) v.nodes.add(n);
    const chords=[[0,3,7,10],[-4,0,3,7],[3,7,10,14],[-5,-2,2,5]]; let barI=0;
    H.layer(.05,()=>bar,t=>{ const ch=chords[barI++%chords.length];
      for(const s of ch){ H.tone({freq:H.semi(root*2,s),t,dur:bar,gain:.026,attack:.03,release:1.6,dest:keys});
        H.tone({type:"triangle",freq:H.semi(root*2,s),t,dur:bar*.8,gain:.01,attack:.02,release:1.2,dest:keys}); }
      H.tone({freq:H.semi(root,ch[0]),t,dur:bar*.9,gain:.04,attack:.03,release:1.2}); });
    let beatI=0;
    H.layer(.05,()=>beat,t=>{ const b=beatI++%4;
      if(b===0||b===2) H.tone({freq:118,t,dur:.24,gain:.065,attack:.004,release:.2,glideTo:46});
      if(b===1||b===3) H.noiseHit({t,dur:.14,gain:.018,freq:1800,q:.7});
      H.noiseHit({t:t+beat/2,dur:.05,gain:.007,type:"highpass",freq:6200}); });
    const line=[12,null,null,15,null,19,null,17,null,null,15,null,12,null,null,null]; let noteI=0;
    H.layer(beat*2,()=>beat,t=>{ const s=line[noteI++%line.length]; if(s==null) return;
      H.tone({freq:H.semi(root*2,s),t,dur:beat*1.4,gain:.024,attack:.02,release:1,dest:[v.input,delay]}); });
    H.loopNoise({gain:.0045,type:"lowpass",freq:1800});
  }
  // 104.6 — focus ambient: a slow breathing pad over a deep drone, soft air, a rare far chime
  function buildFocus(v,H){
    const ctx=v.ctx;
    const pad=ctx.createBiquadFilter(); pad.type="lowpass"; pad.frequency.value=850; pad.Q.value=.4;
    const padGain=ctx.createGain(); padGain.gain.value=.8; pad.connect(padGain).connect(v.input);
    for(const n of [pad,padGain]) v.nodes.add(n);
    const lfo=H.reg(ctx.createOscillator()), lg=H.reg(ctx.createGain());
    lfo.frequency.value=.05; lg.gain.value=260; lfo.connect(lg).connect(pad.frequency); lfo.start();
    const breath=H.reg(ctx.createOscillator()), bg=H.reg(ctx.createGain());
    breath.frequency.value=.07; bg.gain.value=.18; breath.connect(bg).connect(padGain.gain); breath.start();
    for(const [f,g] of [[98,.05],[146.83,.032],[196,.026],[246.94,.014]])
      for(const d of [-3,3]){ const osc=H.reg(ctx.createOscillator()), og=H.reg(ctx.createGain());
        osc.type="triangle"; osc.frequency.value=f; osc.detune.value=d; og.gain.value=g/2;
        osc.connect(og).connect(pad); osc.start(); }
    H.loopNoise({gain:.011,type:"lowpass",freq:320,lfoRate:.045,lfoDepth:.004});
    H.layer(6,()=>11+Math.random()*6,t=>H.tone({freq:587.33,t,dur:5,gain:.007,attack:.4,release:4.4,pan:Math.random()*.8-.4}));
  }

  // a soft burst of tuning static: filtered noise swelling and settling, never a click or a blast
  function staticBurst(a){
    const ctx=a.ctx, t=ctx.currentTime+.01, dur=o.reduce?.32:.58, peak=o.reduce?.018:.042;
    const s=ctx.createBufferSource(), f=ctx.createBiquadFilter(), g=ctx.createGain();
    s.buffer=noiseBuf(ctx); s.loop=true; f.type="bandpass"; f.Q.value=.8;
    f.frequency.setValueAtTime(750,t); f.frequency.exponentialRampToValueAtTime(2600,t+dur*.45);
    f.frequency.exponentialRampToValueAtTime(950,t+dur);
    g.gain.setValueAtTime(0,t); g.gain.linearRampToValueAtTime(peak,t+dur*.3);
    g.gain.setTargetAtTime(0,t+dur*.45,dur/6);
    s.connect(f).connect(g).connect(a.bus); s.start(t,Math.random()*1.5); s.stop(t+dur+.15);
    s.onended=()=>{ try{ s.disconnect(); f.disconnect(); g.disconnect(); }catch{} };
  }
  function begin(i,fade,withStatic=false){
    const a=graph(); if(!a||yielded||disposed) return false;
    const old=voice, v=makeVoice(i,a), t=a.ctx.currentTime;
    voice=v; voiceStart=t;
    v.out.gain.setTargetAtTime(1,t+(withStatic?.16:0),Math.max(.03,fade/3));   // eased in, under the static
    if(old){ fading.add(old); old.out.gain.cancelScheduledValues(t);
      old.out.gain.setTargetAtTime(0,t,Math.max(.03,fade/3)); old.dispose(fade*1000+700); }
    if(withStatic) staticBurst(a);
    return true;
  }
  function cut(fade){ const v=voice; if(!v) return; voice=null;
    offset+=Math.max(0,v.ctx.currentTime-voiceStart);
    const t=v.ctx.currentTime; v.out.gain.cancelScheduledValues(t); v.out.gain.setTargetAtTime(0,t,Math.max(.02,fade/3));
    fading.add(v); v.dispose(fade*1000+700); }
  function pos(){ if(voice) return offset+Math.max(0,voice.ctx.currentTime-voiceStart);
    return started?offset:null; }
  // the room's sound coming up for the first time: the radio is already tuned, so it fades in gently
  function start(){ started=true; if(mode==="play"&&!voice&&!yielded) begin(cur,1.6); }
  function play(){ started=true; if(mode==="play"&&voice) return; mode="play"; if(yielded) return;
    begin(cur,.55); }
  function pause(){ started=true; if(mode!=="play") return; mode="pause"; cut(.2); }
  function stop(){ started=true; mode="stop"; cut(.24); offset=0; }
  function toggle(){ if(mode==="play") pause(); else play(); }
  // something else's music (the TV's film): the radio holds, and comes back once that ends
  function yieldTo(on,fade=1.2){ on=!!on; if(on===yielded) return; yielded=on;
    if(on) cut(.5);
    else if(mode==="play"&&started&&!voice) begin(cur,Math.max(.45,fade)); }
  // tuning: the new station crossfades in under soft static; paused or stopped it stays silent there, and while the
  // TV's music holds the radio it tunes silently and comes in on the new station when released
  function select(i){ started=true; cur=((i%N)+N)%N; seekT=performance.now(); offset=0;
    if(mode==="play"&&!yielded) begin(cur,voice?1.5:.55,!!voice); }
  function vol(k){ k=Math.max(0,Math.min(STEPS,Math.round(k))); volT=performance.now(); if(k===step) return false; step=k;
    const a=graph(); if(a) a.bus.gain.setTargetAtTime((o.level??.42)*factor(step),a.ctx.currentTime,.05); return true; }
  function dispose(){ disposed=true; cut(.08); for(const v of [...fading]) v.dispose(120); bus=null; }
  return {tracks:T,stations:T,start,play,pause,stop,toggle,select,next:()=>select(cur+1),prev:()=>select(cur-1),vol,pos,yieldTo,dispose,
    get yielded(){ return yielded; },
    fetch(){ /* nothing to fetch: every station is synthesized */ },
    get track(){ return cur; }, get station(){ return cur; }, get mode(){ return mode; },
    get playing(){ return mode==="play"; }, get step(){ return step; }, get steps(){ return STEPS; },
    get loading(){ return false; }, get sounding(){ return !!voice; }, get started(){ return started; },
    get seekT(){ return seekT; }, get volT(){ return volT; },
    gain:()=>factor(step),
    held(){ return {pieces:0,bytes:0,voices:(voice?1:0)+fading.size}; },
    state(){ return {want:T[cur].id,paused:mode!=="play",bed:!!voice,pos:pos(),track:cur,station:cur,
      freq:T[cur].freq,title:T[cur].title,mode,step,loading:false}; }};
}

export function createCDPlayer(THREE, c){
  const V3=THREE.Vector3;
  const g=c.root.getObjectByName("gear_discman"); if(!g) return null;
  const M=c.music, parts=g.children.filter(o=>o.isMesh&&o.geometry?.attributes?.position);
  g.updateWorldMatrix(true,true);
  const bbox=o=>{ o.geometry.computeBoundingBox(); return o.geometry.boundingBox; };
  // The player as gear90s.py builds it, in its own frame (x right, y up, z toward the room): a rounded-square shell
  // (superellipse, 13.2 by 13.6 cm, exponent 2.7) under a silver lid whose top is 2.65 cm up; on the lid's front third
  // the LCD (22 by 6.5 mm) and under it the four buttons (11 by 5.5 mm, 17 mm apart), their glyphs printed above them.
  // The shell and lid are untouched; the radio dressing (antenna, speaker grille, labels, dial) is added on top.
  const A=.066, B=.068, P=2.7, TOP=.0265;
  const BTN_X=[-.0255,-.0085,.0085,.0255], BTN_Z=.0535;
  const glass=parts.find(o=>{ const b=bbox(o); return Math.abs(b.max.x-.011)<.0015&&Math.abs(b.min.x+.011)<.0015&&Math.abs((b.min.z+b.max.z)/2-.0385)<.002&&b.max.y-b.min.y<.001; });
  const digits=parts.find(o=>o!==glass&&(()=>{ const b=bbox(o); return b.max.y-b.min.y<.0002&&b.min.y>.0268&&Math.abs((b.min.z+b.max.z)/2-.039)<.003&&b.max.x-b.min.x<.02; })());
  if(!glass) return null;
  const added=[];   // everything this module adds to the group, for dispose()

  // ---- the buttons: their triangles come out of the shell's mesh into four of their own, so they can go down when pressed
  const btns=[];
  { const src=parts.find(o=>{ const p=o.geometry.attributes.position; for(let i=0;i<p.count;i++) if(Math.abs(p.getX(i)-BTN_X[0])<.006&&Math.abs(p.getZ(i)-BTN_Z)<.003&&p.getY(i)>TOP+.0005) return true; return false; });
    if(src){ const geo=src.geometry, p=geo.attributes.position, ix=geo.index?Array.from(geo.index.array):[...Array(p.count).keys()];
      const inBtn=v=>{ const x=p.getX(v), y=p.getY(v), z=p.getZ(v); if(y<.0253||y>.0277||Math.abs(z-BTN_Z)>.0031) return -1;
        for(let i=0;i<4;i++) if(Math.abs(x-BTN_X[i])<.0059) return i; return -1; };
      const keep=[], take=[[],[],[],[]];
      for(let t=0;t+2<ix.length;t+=3){ const a=inBtn(ix[t]); if(a>=0&&inBtn(ix[t+1])===a&&inBtn(ix[t+2])===a) take[a].push(ix[t],ix[t+1],ix[t+2]); else keep.push(ix[t],ix[t+1],ix[t+2]); }
      if(take.every(t=>t.length)){
        geo.setIndex(keep);
        take.forEach((tri,i)=>{ const bg=new THREE.BufferGeometry(); for(const [k,a] of Object.entries(geo.attributes)) bg.setAttribute(k,a); bg.setIndex(tri);
          const m=new THREE.Mesh(bg,src.material); m.name="gear_discman_btn"+i; m.position.copy(src.position); m.quaternion.copy(src.quaternion); m.scale.copy(src.scale);
          m.castShadow=src.castShadow; m.receiveShadow=src.receiveShadow; m.renderOrder=src.renderOrder; g.add(m); added.push(m);
          btns.push({mesh:m,y0:m.position.y,press:-1}); }); } } }

  // ---- the volume wheel: a knurled thumbwheel in a slot in the lid, right of the dial, standing 2.2 mm proud of it; you roll
  // it back to turn the radio up. VOL is printed in front of it.
  const WR=.0065, WW=.0046, WX=.046, WZ=.034, WOUT=.0022, CHORD=2*Math.sqrt(WR*WR-(WR-WOUT)**2);
  const wAxis=new V3(1,0,0), wC=new V3(WX,TOP+WOUT-WR,WZ);
  const wheel=new THREE.Group(), spin=new THREE.Group(); wheel.name="gear_discman_wheel"; wheel.add(spin);
  { const sh=new THREE.Shape(), NT=40;
    for(let i=0;i<NT;i++){ const a0=i/NT*Math.PI*2, da=Math.PI*2/NT;
      for(const [f,r] of [[0,WR],[.42,WR],[.55,WR-.00045],[.92,WR-.00045]]){ const a=a0+da*f; if(i===0&&f===0) sh.moveTo(Math.cos(a)*r,Math.sin(a)*r); else sh.lineTo(Math.cos(a)*r,Math.sin(a)*r); } }
    sh.closePath();
    const eg=new THREE.ExtrudeGeometry(sh,{depth:WW-.0006,bevelEnabled:true,bevelThickness:.0003,bevelSize:.00018,bevelSegments:1,curveSegments:1});
    eg.translate(0,0,-(WW-.0006)/2); eg.computeVertexNormals();
    const rim=new THREE.Mesh(eg,new THREE.MeshStandardMaterial({color:"#5a4632",roughness:.42,metalness:0})); rim.name="gear_discman_wheel_rim"; spin.add(rim);
    // its faces: a ring pressed into each, catching a little light on the side you see
    const hub=new THREE.Mesh(new THREE.RingGeometry(.0011,WR-.0011,40),new THREE.MeshStandardMaterial({color:"#33271a",roughness:.42,metalness:0,side:THREE.DoubleSide}));
    hub.position.z=WW/2+.00002; spin.add(hub); const hub2=hub.clone(); hub2.position.z=-hub.position.z; spin.add(hub2);
    // (the extrusion's axis is its z: turned onto the wheel's)
    wheel.quaternion.setFromUnitVectors(new V3(0,0,1),wAxis); wheel.position.copy(wC);
    // the slot in the lid it comes out of, and the print in front of it
    const slot=new THREE.Mesh(new THREE.PlaneGeometry(WW+.0014,CHORD+.0014).rotateX(-Math.PI/2),new THREE.MeshBasicMaterial({color:"#0b0c0e"}));
    slot.position.set(WX,TOP+.00005,WZ); slot.name="gear_discman_slot"; g.add(slot); added.push(slot);
    const pc=document.createElement("canvas"); pc.width=256; pc.height=128; const pg=pc.getContext("2d");
    pg.fillStyle="#fff"; pg.font='700 74px "Helvetica Neue",Arial,sans-serif'; pg.textAlign="center"; pg.textBaseline="middle"; pg.fillText("VOL",128,70);
    const ptex=new THREE.CanvasTexture(pc);
    const print=new THREE.Mesh(new THREE.PlaneGeometry(.008,.004).rotateX(-Math.PI/2),new THREE.MeshStandardMaterial({color:"#3a2c1c",roughness:.6,alphaMap:ptex,transparent:true,depthWrite:false}));
    print.position.set(WX,TOP+.00005,WZ+CHORD/2+.0032); print.name="gear_discman_volprint"; g.add(print); added.push(print); }
  g.add(wheel); added.push(wheel);
  let wAng=0, wAngTo=0;

  // ---- radio dressing: a telescopic antenna at the back-left corner, a speaker grille on the lid's left, and printed
  // labels under the buttons. New meshes only, in their own materials — the baked shell and its lightmaps are untouched.
  const ANT_BASE=new V3(-.052,TOP,-.052), ANT_LEN=.075;
  { const chrome=new THREE.MeshStandardMaterial({color:"#c9ccd1",roughness:.3,metalness:.85});
    const dark=new THREE.MeshStandardMaterial({color:"#33271a",roughness:.45,metalness:.1});
    const ant=new THREE.Group(); ant.name="gear_radio_antenna"; ant.position.copy(ANT_BASE);
    ant.rotation.set(-.36,0,.58);   // leaning up, back and to the left, as a desk radio's does
    const base=new THREE.Mesh(new THREE.CylinderGeometry(.0034,.004,.0045,20),dark); base.position.y=.002; ant.add(base);
    const lower=new THREE.Mesh(new THREE.CylinderGeometry(.0011,.0013,.04,12),chrome); lower.position.y=.024; ant.add(lower);
    const upper=new THREE.Mesh(new THREE.CylinderGeometry(.00065,.00085,.038,10),chrome); upper.position.y=.056; ant.add(upper);
    const tip=new THREE.Mesh(new THREE.SphereGeometry(.002,14,10),chrome); tip.position.y=ANT_LEN+.002; ant.add(tip);
    ant.traverse(o=>{ if(o.isMesh) o.castShadow=true; });
    g.add(ant); added.push(ant); }
  { const gc=document.createElement("canvas"); gc.width=gc.height=256; const gg=gc.getContext("2d");
    gg.strokeStyle="rgba(58,38,20,.75)"; gg.lineWidth=5;
    gg.beginPath(); gg.arc(128,128,118,0,Math.PI*2); gg.stroke();
    gg.fillStyle="rgba(58,38,20,.55)";
    for(let y=22;y<235;y+=17) for(let x=22+((y/17|0)%2)*8;x<235;x+=17){
      if(Math.hypot(x-128,y-128)<108){ gg.beginPath(); gg.arc(x,y,4.4,0,Math.PI*2); gg.fill(); } }
    const gtex=new THREE.CanvasTexture(gc); gtex.colorSpace=THREE.SRGBColorSpace; gtex.anisotropy=8;
    const grille=new THREE.Mesh(new THREE.PlaneGeometry(.036,.036).rotateX(-Math.PI/2),
      new THREE.MeshStandardMaterial({map:gtex,transparent:true,roughness:.6,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1}));
    grille.position.set(-.04,TOP+.00007,0); grille.name="gear_radio_speaker"; grille.renderOrder=1;
    g.add(grille); added.push(grille); }
  { const lc=document.createElement("canvas"); lc.width=1024; lc.height=96; const lg2=lc.getContext("2d");
    lg2.fillStyle="#fff"; lg2.font='700 52px "Helvetica Neue",Arial,sans-serif'; lg2.textAlign="center"; lg2.textBaseline="middle";
    ["PREV","PLAY","STOP","NEXT"].forEach((s,i)=>lg2.fillText(s,128+i*256,52));
    const ltex=new THREE.CanvasTexture(lc); ltex.anisotropy=8;
    const labels=new THREE.Mesh(new THREE.PlaneGeometry(.068,.0064).rotateX(-Math.PI/2),
      new THREE.MeshStandardMaterial({color:"#3a2c1c",roughness:.6,alphaMap:ltex,transparent:true,depthWrite:false}));
    labels.position.set(0,TOP+.00006,.0638); labels.name="gear_radio_labels"; labels.renderOrder=1;
    g.add(labels); added.push(labels); }

  // ---- the dial: a canvas over the glass, lit by the bake like the glass it covers, with a warm amber backlight
  const LW=.022, LH=.0065, LZ=.0385, LY=.027+.00004;
  const CW=704, CH=208, cv=document.createElement("canvas"); cv.width=CW; cv.height=CH; const lg=cv.getContext("2d");
  const tex=new THREE.CanvasTexture(cv); tex.colorSpace=THREE.SRGBColorSpace; tex.anisotropy=8; tex.channel=0;
  const lcdGeo=new THREE.PlaneGeometry(LW,LH).rotateX(-Math.PI/2); lcdGeo.translate(0,LY,LZ);
  { // the glass's light map coordinates, corner by corner, for the canvas's corners
    const gp=glass.geometry.attributes.position, gn=glass.geometry.attributes.normal, gu=glass.geometry.attributes.uv1||glass.geometry.attributes.uv, lp=lcdGeo.attributes.position, u1=new Float32Array(lp.count*2);
    for(let i=0;i<lp.count;i++){ let best=-1, bd=1e9; for(let j=0;j<gp.count;j++){ if(gn&&gn.getY(j)<.9) continue;   // the top face's corners (not the sides' that share them)
        const d=Math.hypot(gp.getX(j)-lp.getX(i),gp.getY(j)-.027,gp.getZ(j)-lp.getZ(i)); if(d<bd){ bd=d; best=j; } }
      u1[i*2]=best>=0?gu.getX(best):0; u1[i*2+1]=best>=0?gu.getY(best):0; }
    lcdGeo.setAttribute("uv1",new THREE.BufferAttribute(u1,2)); }
  const lcdMat=glass.material.clone(); lcdMat.onBeforeCompile=glass.material.onBeforeCompile; lcdMat.customProgramCacheKey=glass.material.customProgramCacheKey;
  Object.assign(lcdMat,{map:tex,emissiveMap:tex,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1});
  lcdMat.color.set("#ffffff"); lcdMat.emissive.set("#ffab4a"); lcdMat.emissiveIntensity=0;
  const lcd=new THREE.Mesh(lcdGeo,lcdMat); lcd.name="gear_discman_lcd"; lcd.position.copy(glass.position); lcd.quaternion.copy(glass.quaternion); g.add(lcd); added.push(lcd);
  if(digits) digits.visible=false;   // the bake's digits ("07 3:41"): the canvas shows the station

  // segments, drawn as a backlit dial's are: all of them faintly there, the lit ones dark brown, leaning a little
  const ON="rgba(62,32,8,.94)", GHOST="rgba(62,32,8,.10)", ACCENT="#b33a00", LEAN=.06;
  let skewY0=0;
  const sk=(x,y)=>[x+(skewY0-y)*LEAN,y];
  function poly(pts,style){ lg.fillStyle=style; lg.beginPath(); pts.forEach(([x,y],i)=>{ const [a,b]=sk(x,y); i?lg.lineTo(a,b):lg.moveTo(a,b); }); lg.closePath(); lg.fill(); }
  function hbar(x0,x1,y,s,st){ poly([[x0,y],[x0+s/2,y-s/2],[x1-s/2,y-s/2],[x1,y],[x1-s/2,y+s/2],[x0+s/2,y+s/2]],st); }
  function vbar(x,y0,y1,s,st){ poly([[x,y0],[x+s/2,y0+s/2],[x+s/2,y1-s/2],[x,y1],[x-s/2,y1-s/2],[x-s/2,y0+s/2]],st); }
  function dbar(x0,y0,x1,y1,s,st){ const dx=x1-x0, dy=y1-y0, l=Math.hypot(dx,dy), nx=-dy/l*s/2, ny=dx/l*s/2; poly([[x0+nx,y0+ny],[x1+nx,y1+ny],[x1-nx,y1-ny],[x0-nx,y0-ny]],st); }
  // a 14-segment cell: a b c d e f (the 7-segment ring), G H (the middle's halves), i j k (upper diagonal, spine, diagonal), l m n (lower)
  const F14={" ":"","0":"abcdef","1":"bc","2":"abdeGH","3":"abcdGH","4":"bcfGH","5":"acdfGH","6":"acdefGH","7":"abc","8":"abcdefGH","9":"abcdfGH","-":"GH",".":"",
    A:"abcefGH",B:"abcdjmH",C:"adef",D:"abcdjm",E:"adefG",F:"aefG",G:"acdefH",H:"bcefGH",I:"adjm",J:"bcde",K:"efGkn",L:"def",M:"bcefik",N:"bcefin",O:"abcdef",
    P:"abefGH",Q:"abcdefn",R:"abefGHn",S:"acdfGH",T:"ajm",U:"bcdef",V:"efkl",W:"bcefln",X:"ikln",Y:"ikm",Z:"adkl"};
  function cell(ch,X,Y,w,h,s){
    const on=F14[ch]??"", all="abcdefGHijklmn", q=s*.16, mx=X+w/2, my=Y+h/2;
    skewY0=Y+h;
    for(const seg of all){ const st=on.includes(seg)?ON:GHOST;
      if(seg==="a") hbar(X+q,X+w-q,Y+s/2,s,st);
      else if(seg==="d") hbar(X+q,X+w-q,Y+h-s/2,s,st);
      else if(seg==="G") hbar(X+q,mx-q*.6,my,s,st);
      else if(seg==="H") hbar(mx+q*.6,X+w-q,my,s,st);
      else if(seg==="f") vbar(X+s/2,Y+q,my-q*.6,s,st);
      else if(seg==="e") vbar(X+s/2,my+q*.6,Y+h-q,s,st);
      else if(seg==="b") vbar(X+w-s/2,Y+q,my-q*.6,s,st);
      else if(seg==="c") vbar(X+w-s/2,my+q*.6,Y+h-q,s,st);
      else if(seg==="j") vbar(mx,Y+s+q,my-s/2-q*.4,s*.8,st);
      else if(seg==="m") vbar(mx,my+s/2+q*.4,Y+h-s-q,s*.8,st);
      else if(seg==="i") dbar(X+s+q*1.5,Y+s+q*1.5,mx-s*.55,my-s*.6,s*.72,st);
      else if(seg==="k") dbar(X+w-s-q*1.5,Y+s+q*1.5,mx+s*.55,my-s*.6,s*.72,st);
      else if(seg==="l") dbar(X+s+q*1.5,Y+h-s-q*1.5,mx-s*.55,my+s*.6,s*.72,st);
      else if(seg==="n") dbar(X+w-s-q*1.5,Y+h-s-q*1.5,mx+s*.55,my+s*.6,s*.72,st); }
  }
  function dot(x,y,r,on){ skewY0=y; const [a,b]=sk(x,y); lg.fillStyle=on?ON:GHOST; lg.beginPath(); lg.arc(a,b,r,0,Math.PI*2); lg.fill(); }
  function icon(kind,x,y,sz,on){   // ▶ ‖ ■ on the strip over the digits
    skewY0=y+sz; const st=on?ON:GHOST;
    if(kind==="play") poly([[x,y],[x+sz*.9,y+sz/2],[x,y+sz]],st);
    else if(kind==="pause"){ poly([[x,y],[x+sz*.3,y],[x+sz*.3,y+sz],[x,y+sz]],st); poly([[x+sz*.55,y],[x+sz*.85,y],[x+sz*.85,y+sz],[x+sz*.55,y+sz]],st); }
    else if(kind==="stop") poly([[x,y],[x+sz*.85,y],[x+sz*.85,y+sz*.85],[x,y+sz*.85]],st);
  }
  function small(text,x,y,px,on,align="left"){ lg.save(); lg.font=`700 ${px}px "Helvetica Neue",Arial,sans-serif`; lg.textAlign=align; lg.textBaseline="alphabetic";
    lg.fillStyle=on?ON:GHOST; lg.fillText(text,x,y); lg.restore(); }

  // what the dial shows: the station's name after tuning, its frequency the rest of the time, or the volume's bars —
  // always over the tuning scale, whose needle glides slowly to the station (at once, with reduced motion)
  let near=false, nameT=-1e9, actT=-1e9, drawn="", light=0;
  let dispFreq=M.tracks[M.track].freq;
  const NAME_MS=2600, VOL_MS=1600, SCROLL_MS=260;   // a name longer than the dial's ten cells scrolls through them, a cell at a time
  const nameMs=()=>NAME_MS+(c.reduce?0:Math.max(0,M.tracks[M.track].title.length-10)*SCROLL_MS);
  const nameOff=now=>{ if(c.reduce) return 0; const over=M.tracks[M.track].title.length-10;
    return over<=0?0:Math.max(0,Math.min(over,Math.floor((now-Math.max(nameT,M.seekT)-700)/SCROLL_MS))); };
  const held=()=>M.mode==="pause"||(M.mode==="play"&&M.yielded);   // (held: while the TV's film plays its music)
  function screen(now){ if(now-M.volT<VOL_MS) return "vol"; if(now-Math.max(nameT,M.seekT)<nameMs()) return "name"; return "time"; }
  function lcdKey(now){ const sc=screen(now);
    const blink=!c.reduce&&held()&&(now%1000)>620;
    return [sc,M.track,M.mode,sc==="name"?nameOff(now):0,blink?1:0,M.step,M.yielded?1:0,Math.round(dispFreq*20)].join("|"); }
  function drawDial(){   // the FM scale along the bottom: ticks, station markers, the needle
    const x0=44, x1=660, y=166, fx=f=>x0+(f-87.5)/(108.5-87.5)*(x1-x0);
    lg.strokeStyle="rgba(62,32,8,.55)"; lg.lineWidth=3;
    lg.beginPath(); lg.moveTo(x0,y); lg.lineTo(x1,y); lg.stroke();
    lg.fillStyle=ON; lg.font='700 21px "Helvetica Neue",Arial,sans-serif'; lg.textAlign="center"; lg.textBaseline="alphabetic";
    for(let f=88;f<=108;f++){ const x=fx(f), major=f%4===0;
      lg.strokeStyle=major?"rgba(62,32,8,.8)":"rgba(62,32,8,.4)"; lg.lineWidth=major?3:2;
      lg.beginPath(); lg.moveTo(x,y); lg.lineTo(x,y-(major?17:10)); lg.stroke();
      if(major) lg.fillText(String(f),x,y+30); }
    for(const s of M.tracks){ const x=fx(s.freq), curS=s===M.tracks[M.track];
      lg.fillStyle=curS?ACCENT:"rgba(62,32,8,.45)";
      lg.beginPath(); lg.arc(x,y-24,curS?6:4,0,Math.PI*2); lg.fill(); }
    const nx=fx(Math.max(87.5,Math.min(108.5,dispFreq)));
    lg.strokeStyle=ACCENT; lg.lineWidth=5; lg.beginPath(); lg.moveTo(nx,y+8); lg.lineTo(nx,y-34); lg.stroke();
    lg.fillStyle=ACCENT; lg.beginPath(); lg.moveTo(nx-9,y-34); lg.lineTo(nx+9,y-34); lg.lineTo(nx,y-20); lg.closePath(); lg.fill();
  }
  function drawLCD(now){
    const sc=screen(now), tr=M.tracks[M.track], playing=M.mode==="play";
    lg.setTransform(1,0,0,1,0,0);
    const grad=lg.createLinearGradient(0,0,0,CH);   // warm backlit amber, brighter at the top like a dial lamp
    grad.addColorStop(0,"#f8e2b0"); grad.addColorStop(.55,"#f2cd85"); grad.addColorStop(1,"#e7b96a");
    lg.fillStyle=grad; lg.fillRect(0,0,CW,CH);
    lg.strokeStyle="rgba(90,50,10,.4)"; lg.lineWidth=4; lg.strokeRect(5,5,CW-10,CH-10);
    // the small print along the top: FM stereo, what the radio is doing, the station's kind
    small("FM STEREO",26,36,23,true);
    icon("play",308,15,23,playing&&!M.yielded); icon("pause",342,15,23,held()); icon("stop",376,16,21,M.mode==="stop");
    small(tr.tag||"",678,36,23,true,"right");
    if(sc==="name"){ const s=tr.title.toUpperCase().slice(nameOff(now)).padEnd(10).slice(0,10);
      for(let i=0;i<10;i++) cell(s[i],26+i*66,50,54,72,10); }
    else if(sc==="vol"){ for(let i=0;i<3;i++) cell("VOL"[i],26+i*66,50,54,72,10);
      for(let i=0;i<10;i++){ const h=22+i*5.4, x=252+i*43; skewY0=122;
        poly([[x,122-h],[x+30,122-h],[x+30,122],[x,122]],i<M.step?ON:GHOST); } }
    else {
      const hide=!c.reduce&&held()&&(now%1000)>620;
      const f=hide?"    ":tr.freq.toFixed(1).padStart(5," ");   // " 88.1" .. "104.6"
      const digitsOnly=f.replace(".","");
      for(let i=0;i<4;i++) cell(digitsOnly[i],26+i*66,46,54,78,11);
      dot(218,116,7,!hide);   // the decimal point, between the third and fourth digit cells
      small("MHz",312,122,26,true);
      small(tr.short||tr.title.toUpperCase(),404,92,37,true);
      small((tr.tag||"")+(M.mode==="stop"?" · OFF":held()?" · PAUSED":""),404,124,22,true);
    }
    drawDial();
    tex.needsUpdate=true;
  }

  // ---- the parts you can press: boxes a little bigger than the buttons (their glyphs included) and than the wheel, never drawn
  const pick=new Map(), hidden=new THREE.MeshBasicMaterial({visible:false});
  const proxy=(geo,part,i)=>{ const m=new THREE.Mesh(geo,hidden); m.name="gear_discman_hit_"+part+(i??""); m.visible=false; g.add(m); added.push(m);
    c.interact.set(m,{kind:"cd",label:"RADIO · TUNE",part,i}); pick.set(m,{part,i}); return m; };
  BTN_X.forEach((x,i)=>{ const m=proxy(new THREE.BoxGeometry(.0145,.0034,.0118),"btn",i); m.position.set(x,TOP+.0012,.0512); });
  { const m=proxy(new THREE.BoxGeometry(.0115,.006,CHORD+.0105),"wheel"); m.position.set(WX,TOP+.0012,WZ+.0022); }
  const partOf=h=>pick.get(h)||(h===glass||h===digits?{part:"lcd"}:{part:"body"});
  g.updateWorldMatrix(true,true);

  // ---- sounds of its own: a small warm plastic click and the wheel's detents (tuning static is the music's)
  let noise=null;
  function snd(kind){
    const a=c.audio&&c.audio(); if(!a) return; const ac=a.ctx, t=ac.currentTime+.005;
    if(!noise){ noise=ac.createBuffer(1,ac.sampleRate,ac.sampleRate); const d=noise.getChannelData(0); for(let i=0;i<d.length;i++) d[i]=Math.random()*2-1; }
    const burst=(dt,f,q,amp,dur,type="bandpass")=>{ const s=ac.createBufferSource(), fl=ac.createBiquadFilter(), gg=ac.createGain();
      s.buffer=noise; fl.type=type; fl.frequency.value=f; fl.Q.value=q; gg.gain.setValueAtTime(.0001,t+dt); gg.gain.exponentialRampToValueAtTime(amp,t+dt+.0008); gg.gain.exponentialRampToValueAtTime(.0001,t+dt+.0008+dur);
      s.connect(fl).connect(gg).connect(a.out); s.start(t+dt,Math.random()*.5); s.stop(t+dt+dur+.03); };
    if(kind==="press"){ burst(0,2400,2.5,.16,.007); burst(0,420,1,.09,.014,"lowpass"); burst(.075,3000,3,.05,.004); }
    else if(kind==="tick") burst(0,4200,6,.05,.003);
    else if(kind==="end") burst(0,1900,4,.05,.004);
  }

  // ---- what the parts do
  function light_(){ actT=performance.now(); }
  const station=()=>M.tracks[M.track];
  const title=()=>station().freq.toFixed(1)+" FM "+station().title;
  function sayStation(prefix=""){ const s=station();
    say(prefix+s.freq.toFixed(1)+" FM, "+s.title+(s.external
      ?" — an original instrumental bed; real classics are linked in Credits.":"")); }
  // heard: the room's sound was on before this press (a press in a silent room brings the sound and the radio)
  // the radio used: the page may give it the music, from the TV's (c.claim); held for it, ▶‖ plays
  const claim=how=>{ if(c.claim) c.claim(how); };
  function press(i,heard=!!(c.audio&&c.audio())){
    const b=btns[i]; if(b) b.press=performance.now(); snd("press"); light_();
    if(i===1){ if(M.yielded||!heard||!M.playing){ claim("play"); c.soundOn&&c.soundOn(); M.play(); } else M.pause(); }
    else if(i===2){ M.stop(); c.give&&c.give(); }   // (and gives the music back, if it took it)
    else { claim("skip"); c.soundOn&&c.soundOn(); if(i===0) M.prev(); else M.next(); }
    if(i===2) say("Radio off");
    else if(i===1) sayStation(M.playing?"Playing ":"Paused, ");
    else sayStation("Tuning to ");
  }
  function preset(i,heard=!!(c.audio&&c.audio())){ if(i<0||i>=M.tracks.length) return false;
    const b=btns[3]; if(b) b.press=performance.now(); snd("press"); light_();
    claim("skip"); c.soundOn&&c.soundOn(); M.select(i); sayStation("Tuning to "); return true; }
  function turn(d){ claim("turn"); const was=M.step; if(!M.vol(M.step+d)){ snd("end"); return false; } wAngTo-=(M.step-was)*Math.PI*2/24; snd("tick"); light_(); say("Volume "+M.step+" of "+M.steps,true); return true; }
  let sayT=0;
  function say(text,soft){ if(!c.live) return; const now=performance.now(); if(soft&&now-sayT<700) return; sayT=now; c.live(text); }
  function act(h,heard){ const p=partOf(h); if(!near) return;
    if(p.part==="btn") press(p.i,heard);
    else if(p.part==="wheel") turn(1);
    else if(p.part==="lcd"){ claim("look"); nameT=performance.now(); light_(); snd("press"); sayStation(); } }
  // the wheel: a drag up turns it up, a tap above its middle a step up, below a step down
  let hold=null, acc=0, accT=0;
  function grab(h,e){ const p=partOf(h); if(!near||p.part!=="wheel") return false; hold={y:e.clientY,x:e.clientX,s:M.step,moved:false}; light_(); return true; }
  function drag(e){ if(!hold) return; const dy=hold.y-e.clientY; if(Math.abs(dy)>4) hold.moved=true; if(!hold.moved) return;
    const want=Math.max(0,Math.min(M.steps,hold.s+Math.round(dy/14))); if(want!==M.step) turn(want-M.step); }
  function release(e){ const h=hold; hold=null; if(!h||h.moved||!e) return;
    const s=wC.clone().applyMatrix4(g.matrixWorld).project(c.view()), cy=(-s.y*.5+.5)*innerHeight; turn(e.clientY<cy?1:-1); }
  // the mouse wheel over the radio: a notch a step (up louder); a trackpad's small deltas add up, 50 px a step
  function wheelIn(h,dy){ if(!near) return false; const now=performance.now(); if(now-accT>350) acc=0; accT=now;
    if(Math.abs(dy)>=50){ acc=0; turn(dy<0?1:-1); return true; }
    acc+=dy; if(Math.abs(acc)>=50){ turn(acc<0?1:-1); acc=0; } return true; }
  function key(k){ if(!near) return false;
    if(k==="arrowleft") press(0); else if(k==="arrowright") press(3); else if(k===" "||k==="spacebar") press(1);
    else if(k==="arrowup") turn(1); else if(k==="arrowdown") turn(-1);
    else if(/^[1-9]$/.test(k)) return preset(+k-1);
    else return false; return true; }
  function tip(h){ const p=partOf(h), s=station(), name=s.title.toUpperCase();
    if(c.canvas) c.canvas.style.cursor=near&&p.part==="wheel"?"ns-resize":"pointer";
    if(!near) return "RADIO · TUNE · "+s.freq.toFixed(1)+" "+name;
    if(p.part==="btn") return ["PREVIOUS STATION",M.playing&&!M.yielded?"PAUSE":"PLAY","STOP","NEXT STATION"][p.i];
    if(p.part==="wheel") return "VOLUME · "+M.step;
    return s.freq.toFixed(1)+" FM · "+name+" · "+(M.mode==="stop"?"OFF":held()?"PAUSED":"PLAYING"); }

  // ---- the close-up: looking down at the lid from its front right, the whole radio (antenna included) in the picture
  const EL=THREE.MathUtils.degToRad(57), AZ=THREE.MathUtils.degToRad(11);
  const LOOK=new V3(.003,.018,.006);
  const outline=[]; for(let k=0;k<48;k++){ const t=k/48*Math.PI*2, cx=Math.cos(t), sz=Math.sin(t);
    const x=A*Math.sign(cx)*Math.pow(Math.abs(cx),2/P), z=B*Math.sign(sz)*Math.pow(Math.abs(sz),2/P); outline.push(new V3(x,0,z),new V3(x,TOP,z)); }
  outline.push(ANT_BASE.clone(),new V3(-.073,.052,-.066),new V3(-.092,.082,-.078));   // the antenna's base, middle and tip
  function shot(){
    g.updateWorldMatrix(true,false);
    const cam=c.view(), tv=Math.tan(THREE.MathUtils.degToRad(cam.fov/2)), asp=innerWidth/innerHeight, th=tv*asp;
    const q=new THREE.Quaternion(); g.getWorldQuaternion(q);
    const dir=new V3(Math.sin(AZ)*Math.cos(EL),Math.sin(EL),Math.cos(AZ)*Math.cos(EL)).applyQuaternion(q).normalize();
    const tgt=LOOK.clone().applyMatrix4(g.matrixWorld);
    // the camera's own axes, looking along -dir with the world's up
    const right=new V3().crossVectors(new V3(0,1,0),dir).normalize(), up=new V3().crossVectors(dir,right).normalize();
    // how far back it stands for every point of the outline to fall inside 84% of the width and 74% of the height (the page's
    // bar along the top and its buttons at the bottom keep clear)
    let d=.12; const w=new V3();
    for(const p of outline){ w.copy(p).applyMatrix4(g.matrixWorld).sub(tgt);
      const f=w.dot(dir), r=Math.abs(w.dot(right)), u=w.dot(up);
      d=Math.max(d,f+r/(th*.84),f+(u>0?u/(tv*.7):-u/(tv*.78))); }
    return {tgt,pos:tgt.clone().addScaledVector(dir,d)};
  }
  function limits(ctl){ const s=shot(), o=s.pos.clone().sub(s.tgt), az=Math.atan2(o.x,o.z), po=Math.acos(o.y/o.length()), d=o.length();
    ctl.minAzimuthAngle=az-.6; ctl.maxAzimuthAngle=az+.6; ctl.minPolarAngle=Math.max(.12,po-.45); ctl.maxPolarAngle=Math.min(1.32,po+.5);
    ctl.minDistance=Math.min(.12,d*.6); ctl.maxDistance=Math.max(.7,d*1.8); }
  function setNear(v){ if(near===v) return; near=v; if(v){ nameT=performance.now(); light_(); } else { hold=null; acc=0; } }
  function dispose(){   // take the dressing, dial and proxies back off; the shell's own meshes stay as the scene made them
    for(const m of added){ c.interact.delete(m); m.traverse?.(o=>{ o.geometry?.dispose?.();
      const mats=Array.isArray(o.material)?o.material:[o.material];
      for(const mt of mats){ if(!mt) continue; mt.map?.dispose?.(); mt.alphaMap?.dispose?.(); if(mt!==hidden) mt.dispose?.(); } });
      m.parent?.remove(m); }
    hidden.dispose(); tex.dispose(); if(digits) digits.visible=true; }

  // ---- once a frame
  const PRESS=.0007;
  function frame(dt){
    const now=performance.now();
    for(const b of btns){ if(b.press<0) continue; const k=(now-b.press)/1000, e=k<.04?k/.04:k<.13?1:Math.max(0,1-(k-.13)/.09);
      b.mesh.position.y=b.y0-e*PRESS; if(k>.25){ b.press=-1; b.mesh.position.y=b.y0; } }
    if(wAng!==wAngTo){ wAng+=(wAngTo-wAng)*Math.min(1,dt*(c.reduce?60:18)); if(Math.abs(wAngTo-wAng)<1e-4) wAng=wAngTo; spin.rotation.z=wAng; }
    // the needle glides slowly and smoothly to the tuned station (at once, with reduced motion)
    const target=station().freq;
    if(dispFreq!==target){ dispFreq=c.reduce?target:dispFreq+(target-dispFreq)*Math.min(1,dt*2.1);
      if(Math.abs(target-dispFreq)<.004) dispFreq=target; }
    // the backlight: on in the close-up, and for a few seconds after a press anywhere; it comes up and fades like a dial lamp
    const want=near||now-actT<5000?1:0; if(light!==want){ light+=(want-light)*Math.min(1,dt*(want>light?5.5:1.8)); if(Math.abs(want-light)<.004) light=want; lcdMat.emissiveIntensity=1.15*light; }
    const k=lcdKey(now); if(k!==drawn){ drawn=k; drawLCD(now); }
  }
  drawLCD(performance.now());

  return {group:g,buttons:btns.map(b=>b.mesh),wheel,lcd,canvas:cv,
    get near(){ return near; }, setNear, shot, limits, act, grab, drag, release, scroll:wheelIn, key, tip, frame, press, turn, preset, title, dispose,
    get screen(){ return screen(performance.now()); }, get light(){ return light; },
    get busy(){ return btns.some(b=>b.press>=0)||wAng!==wAngTo||(light>0&&light<1)||dispFreq!==station().freq; },
    // where a point of the radio (its own frame, metres) is on the screen, for tests
    toScreen(x,y,z){ const v=new V3(x,y,z).applyMatrix4(g.matrixWorld).project(c.view()); return {x:(v.x*.5+.5)*innerWidth,y:(-v.y*.5+.5)*innerHeight}; },
    parts:{btn:BTN_X.map((x,i)=>[x,TOP+.0009,BTN_Z]),wheel:[WX,TOP+WOUT,WZ],lcd:[0,LY,LZ],antenna:[ANT_BASE.x,TOP+.05,ANT_BASE.z]}};
}
