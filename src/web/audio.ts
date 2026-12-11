// @ts-nocheck
// Kinorix sound. Recorded/produced files listed in /audio/index.json play when they exist
// (licensed assets, see src/web/public/audio/LICENSES.md). Anything without a file falls back to the
// Web Audio synth below, so the game always has sound even before assets ship or if a download fails.
// main.ts only calls the small `audio` API at the bottom of this file.

type Scene = 'none' | 'home' | 'battle' | 'tourney' | 'grave';
const KEY = 'kinorix-audio';
const PREFS = { on: true, music: 0.6, sfx: 0.85, buzz: true, ...(() => { try { return JSON.parse(localStorage.getItem(KEY) || '{}'); } catch { return {}; } })() };
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(PREFS)); } catch { /* private mode */ } };

let ctx: AudioContext | null = null, meter, musicVerb, master, sfxBus, voiceBus, musicBus, verb, verbIn, noiseBuf;
const rnd = (a = 0, b = 1) => a + Math.random() * (b - a);
const pick = a => a[Math.floor(Math.random() * a.length)];
const mtof = m => 440 * Math.pow(2, (m - 69) / 12);

function init() {
  if (ctx) return ctx;
  const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return null;
  try { if (navigator.audioSession) navigator.audioSession.type = 'ambient'; } catch { /* Safari only */ }
  ctx = new AC({ latencyHint: 'interactive' });
  const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4; comp.attack.value = 0.004; comp.release.value = 0.2;
  master = ctx.createGain(); master.gain.value = PREFS.on ? 1 : 0; master.connect(comp); comp.connect(ctx.destination);
  meter = ctx.createAnalyser(); meter.fftSize = 2048; comp.connect(meter);
  sfxBus = ctx.createGain(); sfxBus.gain.value = PREFS.sfx; sfxBus.connect(master);
  voiceBus = ctx.createGain(); voiceBus.gain.value = 0.9; voiceBus.connect(sfxBus);
  musicBus = ctx.createGain(); musicBus.gain.value = PREFS.music * 0.42; musicBus.connect(master);
  // Small generated room reverb shared by music, bells and big moments.
  verb = ctx.createConvolver(); const len = ctx.sampleRate * 2.6, ir = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.2); }
  verb.buffer = ir; verbIn = ctx.createGain(); verbIn.gain.value = 0.35; verbIn.connect(verb); verb.connect(master);
  musicVerb = ctx.createGain(); musicVerb.gain.value = PREFS.music * 0.42; musicVerb.connect(verbIn);
  noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate); const nd = noiseBuf.getChannelData(0); for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
  return ctx;
}
function unlock() {
  if (!init()) return;
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  loadBank();
  if (!music.timer) music.start();
}
for (const ev of ['pointerdown', 'keydown', 'touchend']) window.addEventListener(ev, unlock, { capture: true, passive: true });
document.addEventListener('visibilitychange', () => { if (!ctx) return; if (document.hidden) ctx.suspend().catch(() => {}); else if (PREFS.on) ctx.resume().catch(() => {}); });
const ready = () => !!ctx && ctx.state === 'running' && PREFS.on;

/* ---------------- building blocks ---------------- */
function out(bus = sfxBus, pan = 0, wet = 0) {
  const g = ctx.createGain(); let node = g;
  if (pan && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = pan; g.connect(p); node = p; }
  node.connect(bus); if (wet) { const w = ctx.createGain(); w.gain.value = wet; node.connect(w); w.connect(verbIn); }
  return g;
}
// Pitch variation: repeated sounds (hits, blocks, taps) shift a little each time so they never sound machine-gunned.
let VARY = 0;
const cents = c => Math.pow(2, c / 1200);
// One enveloped oscillator. f may be a number or [from, to] for a glide.
function tone(t, f, dur, { type = 'sine', vol = 0.3, a = 0.005, bus = sfxBus, pan = 0, wet = 0, glide = 'exp', filter = 0, q = 1, detune = 0 } = {}) {
  const o = ctx.createOscillator(), g = out(bus, pan, wet), e = ctx.createGain();
  o.type = type; o.detune.value = detune + VARY;
  const [f0, f1] = Array.isArray(f) ? f : [f, f];
  o.frequency.setValueAtTime(f0, t); if (f1 !== f0) (glide === 'exp' ? o.frequency.exponentialRampToValueAtTime(f1, t + dur) : o.frequency.linearRampToValueAtTime(f1, t + dur));
  e.gain.setValueAtTime(0.0001, t); e.gain.exponentialRampToValueAtTime(vol, t + a); e.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  let n = o; if (filter) { const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = filter; lp.Q.value = q; o.connect(lp); n = lp; }
  n.connect(e); e.connect(g); o.start(t); o.stop(t + dur + 0.05);
  return o;
}
function noise(t, dur, { type = 'bandpass', f = 1000, f2 = 0, q = 1, vol = 0.3, a = 0.004, bus = sfxBus, pan = 0, wet = 0 } = {}) {
  const s = ctx.createBufferSource(), bp = ctx.createBiquadFilter(), e = ctx.createGain(), g = out(bus, pan, wet);
  s.buffer = noiseBuf; bp.type = type; bp.Q.value = q; const k = cents(VARY); bp.frequency.setValueAtTime(f * k, t); if (f2) bp.frequency.exponentialRampToValueAtTime(f2 * k, t + dur);
  e.gain.setValueAtTime(0.0001, t); e.gain.exponentialRampToValueAtTime(vol, t + a); e.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(bp); bp.connect(e); e.connect(g); s.start(t, rnd(0, 1.5)); s.stop(t + dur + 0.05);
}
const T = (d = 0) => ctx.currentTime + 0.01 + d;

/* ---------------- sample files ---------------- */
// index.json shape: { sfx: { hit: ['sfx/hit-1.m4a', ...] }, voice: { ember: { chat: [...], happy: [...] } },
//   music: { home: 'music/home.m4a', ... }, heat: 'music/heat.m4a' }. Paths are relative to /audio/.
const BANK = { sfx: {}, voice: {}, music: {}, heat: null, loaded: false };
const BUF = new Map<string, Promise<AudioBuffer | null> | AudioBuffer | null>();
function loadBuf(path: string) {
  const hit = BUF.get(path); if (hit !== undefined) return hit;
  const pr = fetch('/audio/' + path).then(r => (r.ok ? r.arrayBuffer() : null)).then(a => (a ? new Promise<AudioBuffer>((ok, no) => ctx.decodeAudioData(a, ok, no)) : null)).catch(() => null)
    .then(b => { BUF.set(path, b); return b; });
  BUF.set(path, pr); return pr;
}
// Ready buffer or null (and start loading it so the next play has it).
function bufNow(path: string): AudioBuffer | null { const b = loadBuf(path); return b instanceof AudioBuffer ? b : null; }
function loadBank() {
  if (BANK.loaded) return; BANK.loaded = true;
  fetch('/audio/index.json').then(r => (r.ok ? r.json() : null)).then(j => {
    if (!j) return; Object.assign(BANK, { sfx: j.sfx || {}, voice: j.voice || {}, music: j.music || {}, heat: j.heat || null });
    // Effects and voices are small: warm them all. Music loads when its scene is wanted.
    for (const list of Object.values(BANK.sfx)) (list as string[]).forEach(loadBuf);
    for (const kind of Object.values(BANK.voice)) for (const list of Object.values(kind as any)) (list as string[]).forEach(loadBuf);
  }).catch(() => {});
}
/** Plays one decoded variant from a list. Returns false (so the caller synthesizes) when nothing is ready. */
function sample(list: string[] | undefined, { t = T(), pan = 0, wet = 0, vol = 1, rate = 1, bus = sfxBus } = {}) {
  if (!list || !list.length) return false;
  const ready = list.map(bufNow).filter(Boolean) as AudioBuffer[]; if (!ready.length) return false;
  const s = ctx.createBufferSource(), g = out(bus, pan, wet); s.buffer = pick(ready); s.playbackRate.value = rate * cents(VARY);
  g.gain.value = vol; s.connect(g); s.start(t); return true;
}
function buzz(p) { if (PREFS.on && PREFS.buzz && navigator.vibrate) try { navigator.vibrate(p); } catch { /* ignore */ } }

/* ---------------- effects ---------------- */
const chime = (t, notes, { gap = 0.07, type = 'triangle', vol = 0.18, dur = 0.5, wet = 0.25 } = {}) => notes.forEach((m, i) => { tone(t + i * gap, mtof(m), dur, { type, vol, wet }); tone(t + i * gap, mtof(m + 12), dur * 0.6, { vol: vol * 0.25, wet }); });
const SFX = {
  tap: () => tone(T(), [1500, 1100], 0.04, { vol: 0.07 }),
  lock: () => { tone(T(), [520, 880], 0.08, { type: 'square', vol: 0.06, filter: 2400 }); tone(T(0.06), 1320, 0.12, { type: 'triangle', vol: 0.1 }); buzz(12); },
  error: () => { tone(T(), 180, 0.14, { type: 'square', vol: 0.06, filter: 900 }); tone(T(0.12), 150, 0.18, { type: 'square', vol: 0.06, filter: 900 }); },
  feed: () => { for (let i = 0; i < 3; i++) { noise(T(i * 0.11), 0.07, { f: rnd(1400, 2400), q: 3, vol: 0.35 }); tone(T(i * 0.11), [260, 160], 0.06, { vol: 0.12 }); } buzz([10, 80, 10, 80, 10]); },
  water: () => { for (let i = 0; i < 2; i++) { tone(T(i * 0.2), [280, 640], 0.12, { vol: 0.22 }); noise(T(i * 0.2 + 0.04), 0.06, { f: 900, q: 6, vol: 0.08 }); } buzz([10, 150, 10]); },
  play: () => { tone(T(), [180, 520], 0.22, { type: 'triangle', vol: 0.18, glide: 'lin' }); tone(T(0.22), [240, 700], 0.2, { type: 'triangle', vol: 0.14, glide: 'lin' }); chime(T(0.4), [79, 84], { gap: 0.06, vol: 0.08 }); buzz([15, 60, 15]); },
  clean: () => { noise(T(), 0.5, { f: 3000, f2: 900, q: 0.8, vol: 0.12 }); for (let i = 0; i < 9; i++) tone(T(rnd(0, 0.6)), [rnd(700, 1400), rnd(1600, 2600)], 0.06, { vol: 0.08, pan: rnd(-0.6, 0.6) }); buzz([8, 40, 8, 40, 8]); },
  train: () => { for (let i = 0; i < 2; i++) { tone(T(i * 0.28), [120, 48], 0.22, { vol: 0.4 }); noise(T(i * 0.28), 0.08, { f: 400, vol: 0.2 }); } buzz([30, 250, 30]); },
  forage: () => { noise(T(), 0.45, { f: 1800, f2: 3500, q: 1.5, vol: 0.12 }); noise(T(0.2), 0.3, { f: 2600, f2: 1400, q: 1.5, vol: 0.1 }); chime(T(0.5), [76, 81, 88], { gap: 0.08, vol: 0.12 }); },
  coin: () => { tone(T(), mtof(83), 0.09, { type: 'square', vol: 0.1, filter: 5000 }); tone(T(0.08), mtof(88), 0.35, { type: 'square', vol: 0.1, filter: 5000, wet: 0.15 }); buzz(15); },
  buy: () => { SFX.coin(); chime(T(0.2), [72, 76, 79], { gap: 0.05, vol: 0.1 }); },
  levelup: () => { chime(T(), [72, 76, 79, 84, 88], { gap: 0.085, vol: 0.2, dur: 0.6, wet: 0.35 }); for (let i = 0; i < 6; i++) tone(T(0.4 + i * 0.05), mtof(96 + pick([0, 4, 7])), 0.3, { vol: 0.04, pan: rnd(-0.7, 0.7), wet: 0.4 }); buzz([20, 50, 20, 50, 60]); },
  evolve: () => {
    const t = T(); noise(t, 2.2, { f: 300, f2: 6000, q: 2, vol: 0.12, a: 1.4, wet: 0.4 });
    tone(t, [110, 880], 2.2, { type: 'sawtooth', vol: 0.06, a: 1.6, filter: 1800, wet: 0.4 });
    for (let i = 0; i < 14; i++) tone(t + 0.8 + i * 0.09, mtof(84 + pick([0, 2, 4, 7, 9, 12])), 0.25, { vol: 0.05, pan: rnd(-0.8, 0.8), wet: 0.5 });
    [60, 64, 67, 72, 76].forEach(m => { tone(t + 2.2, mtof(m), 2.4, { type: 'triangle', vol: 0.1, wet: 0.6 }); tone(t + 2.2, mtof(m), 2.4, { type: 'sawtooth', vol: 0.025, filter: 1500, detune: 8, wet: 0.6 }); });
    buzz([30, 60, 30, 60, 30, 400, 200]);
  },
  hatch: () => { for (let i = 0; i < 3; i++) noise(T(i * 0.22), 0.05, { f: 2500, q: 2, vol: 0.4 }); noise(T(0.75), 0.25, { f: 1200, f2: 400, vol: 0.25 }); chime(T(0.9), [79, 84, 88, 91], { gap: 0.07, vol: 0.16, wet: 0.4 }); buzz([10, 200, 10, 200, 30]); },
  fightStart: kind => {
    const t = T(); noise(t, 0.5, { f: 300, f2: 3000, q: 1, vol: 0.18 });
    if (kind === 'tourney') { bell(t + 0.45, 45, 0.5); tone(t + 0.45, [70, 40], 0.9, { vol: 0.45 }); } else { tone(t + 0.45, mtof(57), 0.5, { type: 'sawtooth', vol: 0.06, filter: 1600 }); tone(t + 0.45, mtof(64), 0.5, { type: 'sawtooth', vol: 0.05, filter: 1600 }); tone(t + 0.45, [100, 45], 0.3, { vol: 0.4 }); }
    buzz([40, 80, 80]);
  },
  tick: last => { tone(T(), last ? 1760 : 1320, 0.05, { type: 'square', vol: last ? 0.05 : 0.03, filter: 4000 }); if (last) buzz(10); },
  // elemental clash: a roaring rumble with impacts bouncing left and right, then a boom as it clears
  brawl: (d = 1.1) => {
    const t = T(); noise(t, d, { type: 'lowpass', f: 500, q: 0.7, vol: 0.22, a: 0.06, wet: 0.2 });
    for (let i = 0; i < 9; i++) { const at = t + 0.05 + (i / 9) * (d - 0.15) + rnd(0, 0.05), pan = rnd(-0.6, 0.6);
      if (i % 3 === 0) tone(at, [rnd(150, 210), 55], 0.16, { vol: 0.35, pan }); else noise(at, 0.09, { f: rnd(900, 2200), q: 1.2, vol: 0.22, pan });
    }
    noise(t + d - 0.12, 0.5, { f: 1200, f2: 180, q: 0.6, vol: 0.32, wet: 0.3 }); tone(t + d - 0.12, [120, 38], 0.5, { vol: 0.45 });
    buzz([20, 60, 25, 60, 30, 60, 20]);
  },
  whoosh: (pan = 0) => noise(T(), 0.22, { f: 500, f2: 2800, q: 1.2, vol: 0.14, pan }),
  hit: (pan, big, mine) => { const t = T(); noise(t, big ? 0.2 : 0.1, { f: big ? 900 : 1500, q: 0.8, vol: big ? 0.45 : 0.3, pan }); tone(t, [big ? 160 : 220, 50], big ? 0.28 : 0.14, { vol: big ? 0.5 : 0.32, pan }); if (big) tone(t, [90, 35], 0.4, { vol: 0.3, pan }); if (mine) buzz(big ? [50, 30, 40] : 25); },
  dodge: pan => { noise(T(), 0.26, { f: 3500, f2: 900, q: 1.2, vol: 0.25, pan }); tone(T(0.05), [900, 1600], 0.12, { vol: 0.04, pan }); },
  block: pan => { tone(T(), 820, 0.25, { type: 'square', vol: 0.05, filter: 3500, pan }); tone(T(), 1230, 0.2, { type: 'triangle', vol: 0.08, pan }); noise(T(), 0.06, { f: 4000, q: 3, vol: 0.15, pan }); },
  shatter: pan => { for (let i = 0; i < 6; i++) tone(T(i * 0.025), rnd(1800, 3800), 0.12, { type: 'triangle', vol: 0.05, pan }); noise(T(), 0.25, { type: 'highpass', f: 3000, vol: 0.15, pan }); },
  heal: pan => chime(T(), [79, 83, 86], { gap: 0.06, vol: 0.08, dur: 0.5, wet: 0.5 }),
  burn: pan => { for (let i = 0; i < 7; i++) noise(T(rnd(0, 0.35)), 0.03, { f: rnd(2000, 5000), q: 4, vol: 0.16, pan }); noise(T(), 0.4, { f: 600, f2: 1400, vol: 0.08, pan }); },
  poison: pan => { for (let i = 0; i < 4; i++) tone(T(i * 0.08), [rnd(200, 300), rnd(500, 700)], 0.07, { vol: 0.1, pan }); },
  zap: pan => { for (let i = 0; i < 4; i++) tone(T(i * 0.04), [rnd(1500, 3000), rnd(200, 400)], 0.05, { type: 'sawtooth', vol: 0.05, filter: 5000, pan }); },
  splash: pan => { noise(T(), 0.35, { f: 2000, f2: 500, q: 0.7, vol: 0.2, pan }); tone(T(0.02), [400, 900], 0.1, { vol: 0.1, pan }); },
  counter: (pan, big, mine) => { tone(T(), [2400, 1800], 0.18, { type: 'triangle', vol: 0.12, pan, wet: 0.3 }); tone(T(), 3600, 0.12, { vol: 0.05, pan }); setTimeout(() => SFX.hit(pan, big, mine), 70); },
  beat: (loud = false) => { tone(T(), [95, 48], 0.16, { vol: loud ? 0.55 : 0.4 }); tone(T(0.17), [80, 42], 0.18, { vol: loud ? 0.4 : 0.28 }); buzz(loud ? [25, 140, 20] : 15); },
  heart: () => { tone(T(), [80, 50], 0.12, { vol: 0.45 }); tone(T(0.18), [70, 45], 0.14, { vol: 0.35 }); buzz([30, 120, 30]); },
  sig: (sp, pan) => {
    if (sp === 'ember') { noise(T(), 0.7, { f: 400, f2: 2500, q: 0.7, vol: 0.25, pan, wet: 0.2 }); SFX.burn(pan); tone(T(), [90, 260], 0.5, { type: 'sawtooth', vol: 0.08, filter: 900, pan }); }
    else if (sp === 'moss') { for (let i = 0; i < 4; i++) { tone(T(i * 0.09), [rnd(140, 200), 70], 0.12, { type: 'triangle', vol: 0.18, pan }); noise(T(i * 0.09), 0.05, { f: 700, q: 4, vol: 0.12, pan }); } }
    else if (sp === 'pud') { SFX.splash(pan); for (let i = 0; i < 6; i++) tone(T(0.1 + rnd(0, 0.4)), [rnd(300, 600), rnd(900, 1500)], 0.07, { vol: 0.08, pan }); }
    else { noise(T(), 0.9, { f: 600, f2: 3000, q: 4, vol: 0.2, pan, wet: 0.3 }); SFX.zap(pan); }
    buzz([20, 30, 20]);
  },
  elder: (sp, pan) => { const t = T(); tone(t, [55, 30], 1.2, { vol: 0.5 }); noise(t, 1.2, { f: 200, f2: 4000, q: 0.6, vol: 0.2, wet: 0.5, pan }); setTimeout(() => SFX.sig(sp, pan), 250); buzz([80, 40, 120]); },
  win: () => { const t = T(); [[67, 0], [72, 0.14], [76, 0.28], [79, 0.42]].forEach(([m, d]) => { tone(t + d, mtof(m), 0.3, { type: 'sawtooth', vol: 0.06, filter: 2800, wet: 0.2 }); tone(t + d, mtof(m), 0.3, { type: 'triangle', vol: 0.12 }); }); [72, 76, 79, 84].forEach(m => { tone(t + 0.6, mtof(m), 1.6, { type: 'sawtooth', vol: 0.04, filter: 2400, detune: rnd(-8, 8), wet: 0.4 }); tone(t + 0.6, mtof(m), 1.6, { type: 'triangle', vol: 0.08, wet: 0.4 }); }); tone(t + 0.6, [100, 45], 0.4, { vol: 0.4 }); buzz([30, 60, 30, 60, 120]); },
  lose: () => { const t = T(); [[67, 0], [66, 0.3], [65, 0.6], [64, 0.9]].forEach(([m, d], i) => tone(t + d, [mtof(m), mtof(m) * (i === 3 ? 0.94 : 1)], i === 3 ? 1.1 : 0.32, { type: 'triangle', vol: 0.14, wet: 0.3, glide: 'lin' })); tone(t + 0.9, [80, 40], 0.6, { vol: 0.35 }); buzz([120, 80, 200]); },
  ko: () => { tone(T(), [500, 90], 0.7, { type: 'triangle', vol: 0.15, glide: 'lin' }); tone(T(0.6), [90, 40], 0.3, { vol: 0.4 }); noise(T(0.6), 0.15, { f: 300, vol: 0.25 }); buzz([100, 50, 150]); },
  ranAway: () => { [76, 72, 69, 64].forEach((m, i) => tone(T(i * 0.28), mtof(m), 0.5, { type: 'triangle', vol: 0.1, wet: 0.4 })); noise(T(0.2), 1.2, { f: 2000, f2: 600, q: 0.5, vol: 0.05 }); },
  legend: () => { SFX.win(); setTimeout(() => bell(T(), 52, 0.35), 900); },
};
// Vibration that each synth effect does itself, kept when a recorded file plays instead.
const HAPTIC = { lock: 12, feed: [10, 80, 10, 80, 10], water: [10, 150, 10], play: [15, 60, 15], clean: [8, 40, 8, 40, 8], train: [30, 250, 30], coin: 15, buy: 15, levelup: [20, 50, 20, 50, 60], evolve: [30, 60, 30, 60, 30, 400, 200], hatch: [10, 200, 10, 200, 30], fightStart: [40, 80, 80], tick: last => last && buzz(10), hit: (p, big, mine) => mine && buzz(big ? [50, 30, 40] : 25), counter: (p, big, mine) => mine && buzz(25), beat: loud => buzz(loud ? [25, 140, 20] : 15), heart: [30, 120, 30], win: [30, 60, 30, 60, 120], lose: [120, 80, 200], ko: [100, 50, 150], legend: [30, 60, 30, 60, 120] };
// Effects whose first argument is a stereo pan (fight sounds). Big hits use their own file list when there is one.
const PANNED = new Set(['whoosh', 'hit', 'dodge', 'block', 'shatter', 'heal', 'burn', 'poison', 'zap', 'splash', 'counter']);
for (const k of Object.keys(SFX)) {
  if (k === 'sig' || k === 'elder') continue; // keyed by kind, handled below
  const f = SFX[k];
  SFX[k] = (...a) => {
    const pan = PANNED.has(k) ? a[0] || 0 : 0, big = (k === 'hit' || k === 'counter') && a[1];
    const list = (big && BANK.sfx[k + 'Big']) || (k === 'tick' && a[0] && BANK.sfx.tickLast) || BANK.sfx[k];
    if (sample(list, { pan, wet: 0.08 })) { const h = HAPTIC[k]; if (typeof h === 'function') h(...a); else if (h) buzz(h); return; }
    return f(...a);
  };
}
for (const k of ['sig', 'elder']) { const f = SFX[k]; SFX[k] = (sp, pan = 0) => (sample(BANK.sfx[`${k}-${sp}`], { pan, wet: 0.2 }) ? buzz([20, 30, 20]) : f(sp, pan)); }
for (const k of ['tap', 'hit', 'block', 'dodge', 'whoosh', 'shatter', 'feed', 'water', 'clean', 'coin', 'burn', 'zap', 'splash', 'counter']) {
  const f = SFX[k]; SFX[k] = (...a) => { const prev = VARY; VARY = prev || rnd(-90, 90); try { return f(...a); } finally { VARY = prev; } };
}
// Struck bell: inharmonic partials, long decay. Used for the grave and tournament gong.
function bell(t, m = 45, vol = 0.4) {
  if (sample(BANK.sfx.bell, { t, vol: vol / 0.4, rate: mtof(m) / mtof(45), wet: 0.5 })) return;
  const f = mtof(m);
  [[1, 1, 6], [2.0, 0.5, 4.5], [2.76, 0.45, 3.5], [5.4, 0.25, 2], [8.93, 0.12, 1.2], [0.5, 0.35, 7]].forEach(([r, v, d]) => tone(t, f * r, d, { vol: vol * v * 0.6, a: 0.003, wet: 0.7, detune: rnd(-4, 4) }));
  noise(t, 0.05, { f: 3000, vol: vol * 0.2 });
}

/* ---------------- Kino voices ---------------- */
// Each kind has its own voice. Bigger forms sound lower and slower.
const VOICE = {
  ember: { f: 620, type: 'sawtooth', f1: 950, f2: 2300, vib: [8, 0.02], gap: 0.13, dur: 0.11, extra: 'crackle' },
  moss: { f: 320, type: 'triangle', f1: 480, f2: 1150, vib: [5, 0.035], gap: 0.22, dur: 0.2 },
  pud: { f: 440, type: 'triangle', f1: 720, f2: 1600, vib: [17, 0.09], gap: 0.16, dur: 0.15 },
  air: { f: 1050, type: 'sine', f1: 1500, f2: 3300, vib: [9, 0.015], gap: 0.1, dur: 0.09, extra: 'breath' },
};
function voice(sp, stage = 0, mood = 'chat') {
  if (!ready()) return;
  // Recorded voice for this kind and mood: bigger forms play it slower and lower.
  const vs = BANK.voice[sp], rate = [1.08, 0.9, 0.76][stage] || 1;
  if (vs && sample(vs[mood] || vs.chat, { bus: voiceBus, rate: rate * rnd(0.96, 1.04), wet: 0.1 })) return;
  const V = VOICE[sp] || VOICE.ember, sc = [1, 0.74, 0.55][stage] || 1, fs = Math.sqrt(sc);
  const n = mood === 'hurt' ? 1 : mood === 'happy' ? 2 + (Math.random() < 0.4 ? 1 : 0) : 1 + Math.floor(rnd(0, 3));
  let t = T();
  for (let i = 0; i < n; i++) {
    const f0 = V.f * sc * rnd(0.9, 1.15), dur = V.dur * (1 / sc) ** 0.5 * rnd(0.85, 1.2) * (mood === 'sad' ? 1.6 : 1);
    const shape = mood === 'happy' ? [f0, f0 * 1.4] : mood === 'sad' ? [f0 * 1.05, f0 * 0.72] : mood === 'hurt' ? [f0 * 1.6, f0 * 0.7] : mood === 'grr' ? [f0 * 0.6, f0 * 0.5] : pick([[f0, f0 * 1.25], [f0 * 1.2, f0 * 0.9], [f0, f0 * 1.1]]);
    const o = ctx.createOscillator(), lfo = ctx.createOscillator(), lg = ctx.createGain(), e = ctx.createGain(), g = out(voiceBus, 0, 0.12);
    o.type = mood === 'grr' ? 'sawtooth' : V.type;
    o.frequency.setValueAtTime(shape[0], t); o.frequency.exponentialRampToValueAtTime(shape[1], t + dur);
    lfo.frequency.value = V.vib[0] * (mood === 'grr' ? 3 : 1); lg.gain.value = f0 * V.vib[1] * (mood === 'grr' ? 4 : 1); lfo.connect(lg); lg.connect(o.frequency);
    for (const [ff, gv] of [[V.f1 * fs, 0.7], [V.f2 * fs, 0.35]]) { const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = ff; bp.Q.value = 4; const fg = ctx.createGain(); fg.gain.value = gv; o.connect(bp); bp.connect(fg); fg.connect(e); }
    const dry = ctx.createGain(); dry.gain.value = V.type === 'sawtooth' ? 0.08 : 0.35; o.connect(dry); dry.connect(e);
    const pk = mood === 'hurt' ? 0.5 : 0.32;
    e.gain.setValueAtTime(0.0001, t); e.gain.exponentialRampToValueAtTime(pk, t + 0.015); e.gain.setValueAtTime(pk, t + dur * 0.6); e.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    e.connect(g); o.start(t); lfo.start(t); o.stop(t + dur + 0.05); lfo.stop(t + dur + 0.05);
    if (V.extra === 'breath') noise(t, dur, { f: 4000 * fs, q: 2, vol: 0.05, bus: voiceBus });
    if (V.extra === 'crackle' && Math.random() < 0.6) noise(t + dur * 0.5, 0.03, { f: 3500, q: 3, vol: 0.08, bus: voiceBus });
    t += V.gap / sc ** 0.4 * rnd(0.8, 1.25) + (mood === 'sad' ? 0.12 : 0);
  }
}

/* ---------------- music ---------------- */
// Generative loops on a 16-step grid. Each scene is a tempo plus a function that plays one step.
const ins = {
  pad(t, notes, dur, vol, cut = 900) { for (const m of notes) for (const d of [-7, 7]) { const o = ctx.createOscillator(), lp = ctx.createBiquadFilter(), e = ctx.createGain(); o.type = 'sawtooth'; o.frequency.value = mtof(m); o.detune.value = d; lp.type = 'lowpass'; lp.frequency.value = cut; e.gain.setValueAtTime(0.0001, t); e.gain.linearRampToValueAtTime(vol, t + dur * 0.3); e.gain.setValueAtTime(vol, t + dur * 0.7); e.gain.linearRampToValueAtTime(0.0001, t + dur); o.connect(lp); lp.connect(e); e.connect(music.bus); e.connect(music.wet); o.start(t); o.stop(t + dur + 0.05); } },
  pluck(t, m, vol = 0.12, dur = 0.9) { tone(t, mtof(m), dur, { type: 'triangle', vol, bus: music.bus, wet: 0 }); tone(t, mtof(m + 12), dur * 0.4, { vol: vol * 0.3, bus: music.bus }); },
  bass(t, m, dur, vol = 0.2, cut = 500) { tone(t, mtof(m), dur, { type: 'sawtooth', vol, bus: music.bus, filter: cut, q: 3, a: 0.01 }); },
  sub(t, m, dur, vol = 0.22) { tone(t, mtof(m), dur, { vol, bus: music.bus, a: 0.02 }); },
  kick(t, vol = 0.6) { tone(t, [150, 42], 0.32, { vol, bus: music.bus }); },
  snare(t, vol = 0.22) { noise(t, 0.16, { type: 'highpass', f: 1500, vol, bus: music.bus }); tone(t, [220, 160], 0.08, { type: 'triangle', vol: vol * 0.6, bus: music.bus }); },
  hat(t, vol = 0.06) { noise(t, 0.035, { type: 'highpass', f: 7500, vol, bus: music.bus }); },
  tom(t, m, vol = 0.4) { tone(t, [mtof(m), mtof(m) * 0.62], 0.45, { vol, bus: music.bus }); noise(t, 0.05, { f: 500, vol: vol * 0.3, bus: music.bus }); },
  brass(t, m, dur, vol = 0.07) { for (const d of [-6, 6]) { const o = ctx.createOscillator(), lp = ctx.createBiquadFilter(), e = ctx.createGain(); o.type = 'sawtooth'; o.frequency.value = mtof(m); o.detune.value = d; lp.type = 'lowpass'; lp.Q.value = 2; lp.frequency.setValueAtTime(300, t); lp.frequency.exponentialRampToValueAtTime(2600, t + 0.06); lp.frequency.exponentialRampToValueAtTime(900, t + dur); e.gain.setValueAtTime(0.0001, t); e.gain.exponentialRampToValueAtTime(vol, t + 0.03); e.gain.setValueAtTime(vol, t + dur * 0.8); e.gain.exponentialRampToValueAtTime(0.0001, t + dur); o.connect(lp); lp.connect(e); e.connect(music.bus); e.connect(music.wet); o.start(t); o.stop(t + dur + 0.05); } },
};
const triad = (r, minor) => [r, r + (minor ? 3 : 4), r + 7];
let homeMel = [];
const TRACKS: Record<string, { bpm: number; bars: number; step: (s: number, bar: number, t: number, spb: number) => void }> = {
  // Calm meadow: C  Am  F  G, music box over a soft pad.
  home: { bpm: 78, bars: 8, step(s, bar, t, spb) {
    const P = [[48, 0], [45, 1], [41, 0], [43, 0]][bar % 4], ch = triad(P[0], P[1]);
    if (s === 0) { ins.pad(t, ch.map(m => m + 12), spb * 16, 0.018, 750); ins.sub(t, P[0] - 12, spb * 7, 0.12); if (bar === 0 || !homeMel.length) homeMel = Array.from({ length: 8 }, () => Array.from({ length: 16 }, (_, i) => (i % 2 === 0 && Math.random() < 0.38) || i === 0 ? pick([0, 2, 4, 7, 9, 12, 14, 16]) : null)); }
    if (s === 8) ins.sub(t, P[0] - 12 + 7, spb * 7, 0.08);
    const n = homeMel[bar % 8]?.[s]; if (n != null) ins.pluck(t, s === 0 ? ch[0] + 24 : 72 + n, 0.075, 1.1);
    if (s % 4 === 2 && bar % 2 === 1) ins.hat(t, 0.015);
  } },
  // Ranked fight: Am  F  G  E, driving bass and drums.
  battle: { bpm: 132, bars: 4, step(s, bar, t, spb) {
    const R = [45, 41, 43, 40][bar], minor = bar === 0, ch = triad(R, minor && true);
    ins.bass(t, R - 12 + (s % 4 === 2 ? 12 : 0), spb * 0.9, 0.13, 420 + (s % 4 === 0 ? 300 : 0));
    if ([0, 6, 8, 11].includes(s)) ins.kick(t, 0.5); if (s === 4 || s === 12) ins.snare(t, 0.18); if (s % 2 === 0) ins.hat(t, s % 4 === 2 ? 0.06 : 0.035);
    if (s === 0 || s === 10) ins.brass(t, ch[0] + 12, spb * (s === 0 ? 3 : 2), 0.045), ins.brass(t, ch[2] + 12, spb * (s === 0 ? 3 : 2), 0.035);
    if (bar >= 2) ins.pluck(t, ch[s % 3] + 24 + (s % 8 >= 4 ? 12 : 0), 0.035, 0.18);
    if (s === 0) ins.pad(t, ch.map(m => m + 12), spb * 16, 0.01, 1200);
    heatDrums(s, t);
  } },
  // Weekend tournament: Dm  Bb  Gm  A, war drums, brass theme and choir.
  tourney: { bpm: 112, bars: 4, step(s, bar, t, spb) {
    const R = [50, 46, 43, 45][bar], ch = triad(R, bar !== 1 && bar !== 3);
    if (s === 0) { ins.pad(t, [ch[0] + 12, ch[1] + 12, ch[2] + 12, ch[0] + 24], spb * 16, 0.016, 1400); ins.sub(t, R - 24, spb * 14, 0.2); }
    if ([0, 3, 6, 8, 10, 11, 14].includes(s)) ins.tom(t, s % 8 === 0 ? 38 : s === 14 ? 50 : 43, s % 8 === 0 ? 0.42 : 0.24);
    if (s === 0 || s === 8) ins.kick(t, 0.55); if (s === 12) ins.snare(t, 0.2);
    ins.bass(t, R - 12, spb * 0.8, s % 2 ? 0.05 : 0.09, 380);
    const THEME = [[74, null, null, null, 77, null, 81, null, null, null, 79, null, 77, null, 76, null], [74, null, null, null, null, null, 70, null, 72, null, 74, null, null, null, null, null], [70, null, null, null, 74, null, 79, null, null, null, 77, null, 74, null, 70, null], [73, null, null, null, 76, null, 81, null, null, null, 79, null, 76, null, 73, null]];
    const m = THEME[bar][s]; if (m && music.loops % 2 === 1) ins.brass(t, m - 12, spb * (THEME[bar][s + 2] === null && THEME[bar][s + 1] === null ? 3.5 : 1.8), 0.05);
    if (s % 4 === 0) ins.hat(t, 0.03);
    heatDrums(s, t);
  } },
  // Grave: a slow, quiet drone.
  grave: { bpm: 50, bars: 2, step(s, bar, t, spb) { if (s === 0) ins.pad(t, bar ? [41, 48, 57] : [45, 52, 60], spb * 16, 0.016, 600); if (s === 0 && bar === 0) ins.pluck(t, 69, 0.04, 2.5); } },
};
/** Sudden heat (turn 6 on): an extra layer of toms and double kicks over the fight music. */
function heatDrums(s, t) {
  if (!music.heat) return;
  if (s % 4 === 0) ins.kick(t, 0.45);
  if (s % 4 === 3) ins.kick(t, 0.25);
  if (s >= 12) ins.tom(t, [43, 45, 47, 50][s - 12], 0.22);
}
const music = {
  heat: false, scene: 'none' as Scene, want: 'none' as Scene, timer: 0, next: 0, step: 0, bar: 0, loops: 0, bus: null, wet: null, fading: false,
  start() { if (this.timer) return; this.timer = setInterval(() => this.pump(), 30); },
  file: null, heatSrc: null, heatGain: null,
  loop(b, bus, vol = 1) { const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = b; s.loop = true; g.gain.value = vol; s.connect(g); g.connect(bus); s.start(ctx.currentTime + 0.05); return { s, g }; },
  // Sudden Heat with a produced fight track: crossfade to a more intense version of the fight music.
  heatLayer() {
    if (!BANK.heat || (this.scene !== 'battle' && this.scene !== 'tourney')) return;
    if (this.heat && !this.heatSrc) { const b = bufNow(BANK.heat); if (b) { this.heatSrc = this.loop(b, this.bus, 0.0001); this.heatSrc.g.gain.setTargetAtTime(1, ctx.currentTime, 0.5); this.file.g.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.5); } }
    else if (!this.heat && this.heatSrc) { const h = this.heatSrc; this.heatSrc = null; h.g.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.5); this.file.g.gain.setTargetAtTime(1, ctx.currentTime, 0.5); setTimeout(() => { try { h.s.stop(); } catch { /* done */ } }, 3000); }
  },
  newBus() { const g = ctx.createGain(); g.gain.value = 0.0001; g.connect(musicBus); const w = ctx.createGain(); w.gain.value = 0.6; g.connect(w); w.connect(musicVerb); const wet = ctx.createGain(); wet.gain.value = 0.0001; wet.connect(musicVerb); this.bus = g; this.wet = wet; return [g, wet]; },
  pump() {
    if (!ctx || ctx.state !== 'running') return;
    const target = PREFS.on && PREFS.music > 0 ? this.want : 'none';
    if (target !== this.scene && !this.fading) {
      const old = this.bus, oldW = this.wet; this.fading = true;
      const f = this.file, h = this.heatSrc; this.file = null; this.heatSrc = null;
      if (f || h) setTimeout(() => { for (const x of [f, h]) try { x?.s.stop(); } catch { /* done */ } }, 2500);
      if (old) for (const n of [old, oldW]) { n.gain.cancelScheduledValues(ctx.currentTime); n.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.35); setTimeout(() => { try { n.disconnect(); } catch { /* gone */ } }, 2500); }
      setTimeout(() => {
        this.fading = false; this.scene = target; this.step = 0; this.bar = 0; this.loops = 0; this.bus = null;
        if (target === 'none') return;
        const [g, w] = this.newBus(); this.next = ctx.currentTime + 0.1; g.gain.setTargetAtTime(1, ctx.currentTime, 0.6); w.gain.setTargetAtTime(0.5, ctx.currentTime, 0.6);
      }, old ? 900 : 0);
      return;
    }
    if (this.scene === 'none' || !this.bus || this.fading) return;
    // A produced track for this scene: it loops on its own. The synth only fills in until it has downloaded.
    if (this.file) { this.heatLayer(); return; }
    const path = BANK.music[this.scene];
    if (path) { const b = loadBuf(path); if (b instanceof AudioBuffer) { this.file = this.loop(b, this.bus); return; } if (b) return; } // loading: stay quiet briefly
    const tr = TRACKS[this.scene], spb = 60 / tr.bpm / 4;
    if (this.next < ctx.currentTime - 0.3) this.next = ctx.currentTime + 0.05; // came back from a pause
    while (this.next < ctx.currentTime + 0.15) {
      try { tr.step(this.step, this.bar, this.next, spb); } catch (e) { console.warn(e); }
      this.next += spb; if (++this.step === 16) { this.step = 0; if (++this.bar === tr.bars) { this.bar = 0; this.loops++; } }
    }
  },
};

/* ---------------- fight reveal ---------------- */
// Reads the turn log and plays it as a short sequence: my Kino on the left, the rival on the right.
function playTurn(last, me, opp) {
  if (!ready() || !last) return;
  const ev = [], who = line => (line.startsWith(me.name) ? 'me' : line.startsWith(opp.name) ? 'opp' : null);
  const panOf = side => (side === 'me' ? -0.45 : 0.45);
  for (const l of last.log || []) {
    const actor = who(l), target = actor === 'me' ? 'opp' : 'me';
    let m;
    if ((m = l.match(/ hits (.+) for (\d+)/))) { const tgt = m[1].startsWith(me.name) ? 'me' : 'opp', F = tgt === 'me' ? me : opp; ev.push(() => { SFX.hit(panOf(tgt), +m[2] >= F.max * 0.16, tgt === 'me'); if (tgt === 'me' ? true : Math.random() < 0.5) voice(F.sp, F.stage, 'hurt'); }); }
    else if ((m = l.match(/ counters for (\d+)/))) { const tgt = target, F = tgt === 'me' ? me : opp; ev.push(() => SFX.counter(panOf(tgt), +m[1] >= F.max * 0.16, tgt === 'me')); }
    else if (/finisher is ready/.test(l)) { if (actor === 'me') ev.push(() => SFX.levelup()); }
    else if (/ wins the turn/.test(l)) { if (actor === 'me') ev.push(() => SFX.coin()); }
    else if (/ dodges | out of reach| misses /.test(l)) ev.push(() => SFX.dodge(panOf(/ dodges /.test(l) ? (actor || target) : (actor || 'me'))));
    else if (/ blocks /.test(l)) ev.push(() => SFX.block(panOf(actor || 'me')));
    else if (/feint breaks/.test(l)) ev.push(() => SFX.shatter(panOf(target)));
    else if (/ unleashes /.test(l)) { const F = actor === 'me' ? me : opp; ev.push(() => SFX.elder(F.sp, panOf(actor))); }
    else if (/ uses /.test(l)) { const F = actor === 'me' ? me : opp; ev.push(() => SFX.sig(F.sp, panOf(actor))); }
    else if (/burn|flames/.test(l)) ev.push(() => SFX.burn(panOf(actor || 'opp')));
    else if (/[Pp]oison/.test(l)) ev.push(() => SFX.poison(panOf(actor || 'opp')));
    else if (/stunned|static|off its feet/.test(l)) ev.push(() => SFX.zap(panOf(actor || 'opp')));
    else if (/heals|regrows|calmer|sunlight/.test(l)) ev.push(() => SFX.heal());
    else if (/splashes|wall of water|can barely see/.test(l)) ev.push(() => SFX.splash(panOf(actor || 'opp')));
    else if (/hangs on/.test(l)) ev.push(() => SFX.heart());
    else if (/ignores|sulks/.test(l)) { const F = actor === 'me' ? me : opp; ev.push(() => voice(F.sp, F.stage, 'grr')); }
    else if (/brace and circle/.test(l)) ev.push(() => SFX.block(0));
  }
  SFX.whoosh(-0.3); setTimeout(() => SFX.whoosh(0.3), 70);
  ev.slice(0, 7).forEach((f, i) => setTimeout(() => { if (ready()) f(); }, 260 + i * 300));
}

/* ---------------- watching game state ---------------- */
let snap = null, lastTick = -1, idleAt = 0, fightSeen = { id: null, turn: 0, over: null };
function petSnap(S) { const p = S && S.pet; return p ? { id: p.id, lvl: p.lvl, stage: p.stage, status: p.status, ko: (p.koUntil || 0) > Date.now(), coins: S.coins, roster: S.roster?.length || 0 } : { id: null, coins: S?.coins || 0 }; }

export const audio = {
  // Called after every render and on the 1 second loop. Plays sounds for changes and picks the music.
  watch(S, FIGHT, QUEUE) {
    if (!S) return;
    const p = S.pet, n = petSnap(S), o = snap; snap = n;
    const live = FIGHT && (!FIGHT.over || FIGHT.over === 'pending');
    music.want = !p ? 'home' : live ? (FIGHT.kind === 'tourney' ? 'tourney' : 'battle') : QUEUE ? 'battle' : ['dead', 'lost', 'gone'].includes(p.status) ? 'grave' : FIGHT ? 'none' : 'home';
    if (!o || !ready()) return;
    if (o.id && o.id === n.id) {
      if (n.stage > o.stage) { SFX.evolve(); setTimeout(() => voice(p.sp, n.stage, 'happy'), 3400); }
      else if (n.lvl > o.lvl) { SFX.levelup(); setTimeout(() => voice(p.sp, n.stage, 'happy'), 600); }
      if (n.status !== o.status) {
        if (n.status === 'dead') { bell(T(), 40, 0.6); setTimeout(() => bell(T(), 40, 0.45), 2600); buzz([300, 200, 500]); }
        else if (n.status === 'gone') SFX.ranAway();
        else if (n.status === 'legend') SFX.legend();
        else if (n.status === 'alive' && o.status === 'gone') { SFX.levelup(); voice(p.sp, n.stage, 'happy'); }
      }
      if (n.ko && !o.ko && !FIGHT) SFX.ko();
    }
    // Idle chirps now and then while you're on the home screen.
    if (p && p.status === 'alive' && !FIGHT && !QUEUE && !n.ko && !document.hidden && document.querySelector('.view.on')?.dataset.view === 'home') {
      const t = Date.now(); if (!idleAt) idleAt = t + rnd(25e3, 50e3);
      if (t > idleAt) { idleAt = t + rnd(35e3, 90e3); voice(p.sp, p.stage, p.mood < 30 ? 'sad' : p.mood > 70 ? 'happy' : 'chat'); }
    }
  },
  // A care or game action the server accepted.
  action(k, S) {
    if (!ready()) return;
    const p = S && S.pet, v = m => p && setTimeout(() => voice(p.sp, p.stage, m), 380);
    const map = { need: () => v('sad'), feed: () => { SFX.feed(); v(p && p.mood < 30 ? 'sad' : 'happy'); }, water: SFX.water, play: () => { SFX.play(); v('happy'); }, clean: () => { SFX.clean(); v('chat'); }, train: () => { SFX.train(); v('grr'); }, forage: SFX.forage, search: SFX.forage, buy: SFX.buy, claimQ: SFX.coin, claimC: SFX.coin, wake: () => { SFX.levelup(); v('chat'); }, hatch: () => { SFX.hatch(); setTimeout(() => p && voice(p.sp, 0, 'happy'), 1300); }, hatchEgg: () => { SFX.hatch(); setTimeout(() => p && voice(p.sp, 0, 'happy'), 1300); }, breed: () => { SFX.heal(); v('happy'); }, warm: SFX.heal, switch: () => v('chat'), comeback: SFX.levelup };
    map[k]?.(); // plain taps already clicked on pointerdown (press.ts)
  },
  // Fight updates from setFight(): start, each revealed turn, and the result.
  fight(v, revealIn = 0, cloud = 0) {
    music.heat = !!v && !v.over && (v.turn || 0) >= 6;
    if (!v) { fightSeen = { id: null, turn: 0, over: null }; return; }
    if (v.id !== fightSeen.id) { const fresh = !v.over; fightSeen = { id: v.id, turn: v.last?.turn || 0, over: v.over || null }; if (fresh && ready()) SFX.fightStart(v.kind); return; }
    if (v.last && v.last.turn > fightSeen.turn) { fightSeen.turn = v.last.turn; const L = v.last; if (cloud) setTimeout(() => { if (ready()) SFX.brawl(cloud / 1000); }, revealIn); setTimeout(() => playTurn(L, v.me, v.opp), revealIn + cloud); }
    if (v.over && v.over !== 'pending' && v.over !== fightSeen.over) {
      fightSeen.over = v.over; const me = v.me;
      setTimeout(() => { if (!ready()) return; if (v.over === 'win') { SFX.win(); setTimeout(() => voice(me.sp, me.stage, 'happy'), 1200); } else if (v.over === 'dead') { SFX.lose(); setTimeout(() => bell(T(), 40, 0.6), 1200); } else { SFX.lose(); setTimeout(() => voice(me.sp, me.stage, 'sad'), 1300); } }, revealIn + cloud + 2300);
    }
  },
  // A badge or ribbon reveal: a short brass-like rise and a sparkle (or the 'honor' sample when the bank has one).
  honor(big = false) {
    if (!ready()) return;
    if (sample(BANK.sfx[big ? 'honorBig' : 'honor'] || BANK.sfx.honor, { wet: 0.3 })) { buzz([20, 60, 20, 60, 80]); return; }
    chime(T(), big ? [60, 67, 72, 76, 79, 84] : [67, 72, 76, 79], { gap: 0.11, type: 'sawtooth', vol: 0.07, dur: 0.9, wet: 0.45 });
    chime(T(0.02), big ? [60, 67, 72, 76, 79, 84] : [67, 72, 76, 79], { gap: 0.11, vol: 0.14, dur: 1.1, wet: 0.45 });
    for (let i = 0; i < 7; i++) tone(T(0.5 + i * 0.06), mtof(96 + pick([0, 4, 7, 12])), 0.35, { vol: 0.035, pan: rnd(-0.8, 0.8), wet: 0.5 });
    buzz([20, 60, 20, 60, 80]);
  },
  keeper(kind) { if (!ready()) return; SFX.levelup(); if (kind === 'rank') { setTimeout(() => SFX.buy(), 500); buzz([40, 60, 40, 60, 120]); } },
  // Training mini games (drills.ts): short reactive sounds for each tap, and a result sting.
  drillSfx(k) {
    if (!ready()) return;
    const m = { tick: () => SFX.tick(false), go: () => SFX.whoosh(0), hit: () => SFX.hit(0, true, true), block: () => SFX.block(0), dodge: () => SFX.dodge(rnd(-0.5, 0.5)), miss: () => SFX.hit(0, false, false), whiff: () => SFX.tap(),
      pass: () => chime(T(), [72, 76, 79], { gap: 0.08, vol: 0.14, dur: 0.5 }), perfect: () => SFX.levelup(), fail: () => SFX.error() };
    m[k]?.();
  },
  press() { if (ready()) SFX.tap(); },
  hapticsOn: () => PREFS.on && PREFS.buzz,
  lock() { if (ready()) SFX.lock(); },
  error() { if (ready()) SFX.error(); },
  // Last five seconds of a move timer.
  tick(sec) { if (sec !== lastTick) { lastTick = sec; if (sec > 0 && sec <= 5 && ready()) { SFX.tick(sec <= 2); if (sec <= 3) SFX.beat(sec === 1); } } },
  voice(p, mood = 'chat') { if (p && p.status === 'alive') voice(p.sp, p.stage, mood); },
  // Sound settings inside More > Settings.
  mountSettings(el) {
    if (!el) return;
    const row = (id, label, val) => `<label class="vol" for="${id}"><span>${label}</span><input type="range" id="${id}" min="0" max="100" value="${Math.round(val * 100)}"></label>`;
    el.innerHTML = `<div class="toggles"><label class="chip" for="snd-on"><input type="checkbox" id="snd-on" ${PREFS.on ? 'checked' : ''}> Sound</label>${navigator.vibrate ? `<label class="chip" for="snd-buzz"><input type="checkbox" id="snd-buzz" ${PREFS.buzz ? 'checked' : ''}> Vibration</label>` : ''}</div>${row('snd-music', 'Music', PREFS.music)}${row('snd-sfx', 'Effects and voices', PREFS.sfx)}`;
    const apply = () => { if (!ctx) return; master.gain.setTargetAtTime(PREFS.on ? 1 : 0, ctx.currentTime, 0.05); sfxBus.gain.setTargetAtTime(PREFS.sfx, ctx.currentTime, 0.05); musicBus.gain.setTargetAtTime(PREFS.music * 0.42, ctx.currentTime, 0.05); musicVerb.gain.setTargetAtTime(PREFS.music * 0.42, ctx.currentTime, 0.05); };
    el.querySelector('#snd-on').onchange = e => { PREFS.on = e.target.checked; save(); unlock(); apply(); if (PREFS.on) SFX.coin(); };
    const bz = el.querySelector('#snd-buzz'); if (bz) bz.onchange = e => { PREFS.buzz = e.target.checked; save(); buzz(30); };
    el.querySelector('#snd-music').oninput = e => { PREFS.music = +e.target.value / 100; save(); apply(); };
    el.querySelector('#snd-sfx').oninput = e => { PREFS.sfx = +e.target.value / 100; save(); apply(); };
    el.querySelector('#snd-sfx').onchange = () => { if (ready()) SFX.coin(); };
  },
};
// Test hook: lets a page script or console play any effect by name.
(window as any).__kinorixAudio = { SFX, BANK, BUF, voice, bell, music, prefs: PREFS, unlock, state: () => ctx?.state, peak: () => { if (!meter) return 0; const a = new Float32Array(meter.fftSize); meter.getFloatTimeDomainData(a); return Math.max(...a.map(Math.abs)); } };
