import { MEDIA_V } from './art';
// Visual effects layer for the Home studio: one small 2D canvas on top of the Kino screen.
// Ambient: dust motes drifting in the spotlight and a few element particles rising off the Kino.
// Bursts: care actions (crumbs, splash, bubbles, hearts), level-up / evolution (charge, flash, element burst).
// Rewards: coins fly into the HUD counter, which ticks up.
// Cheap on phones: capped particle count, DPR capped at 2, the loop sleeps when the tab is hidden
// or nothing is on screen, and everything is off with Reduce Motion.

type Kind = 'mote' | 'ember' | 'leaf' | 'drop' | 'wisp' | 'crumb' | 'bubble' | 'heart' | 'spark' | 'ring' | 'flash';
interface P { k: Kind; x: number; y: number; vx: number; vy: number; g: number; life: number; age: number; s: number; r: number; vr: number; c: string; a: number; amb?: boolean }

const RM = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
const EL_KIND: Record<string, Kind> = { ember: 'ember', moss: 'leaf', pud: 'drop', air: 'wisp' };
const EL_COL: Record<string, string[]> = {
  ember: ['#FFB23F', '#FF7A1F', '#FFD48A'], moss: ['#7BE08F', '#4FD18B', '#B8F06A'],
  pud: ['#7FD6FF', '#56C8F5', '#D8F3FF'], air: ['#E6ECF5', '#B9C8E6', '#FFFFFF'],
};
const MAX = 220;

let host: HTMLElement | null = null, cv: HTMLCanvasElement | null = null, ctx: CanvasRenderingContext2D | null = null;
let W = 0, H = 0, dpr = 1, raf = 0, last = 0, el = 'ember', ambient = false, motesT = 0, elT = 0;
const ps: P[] = [];

function ensure(): boolean {
  const scr = document.getElementById('screen');
  if (!scr) return false;
  if (host !== scr || !cv || cv.parentNode !== scr) {
    host = scr; cv = document.createElement('canvas'); cv.className = 'fx-layer'; cv.setAttribute('aria-hidden', 'true');
    scr.appendChild(cv); ctx = cv.getContext('2d'); W = 0;
  }
  if (activeClip && activeClip.parentNode !== scr) { scr.insertBefore(activeClip, cv); activeClip.play().catch(() => {}); }
  const w = scr.clientWidth, h = scr.clientHeight;
  if (w !== W || h !== H) { W = w; H = h; dpr = Math.min(2, devicePixelRatio || 1); cv!.width = Math.round(w * dpr); cv!.height = Math.round(h * dpr); }
  return W > 0 && H > 0;
}

const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const pick = <T,>(a: T[]) => a[(Math.random() * a.length) | 0];
function add(p: Partial<P> & { k: Kind; x: number; y: number }) {
  if (ps.length >= MAX) ps.shift();
  ps.push({ vx: 0, vy: 0, g: 0, life: 1, age: 0, s: 4, r: 0, vr: 0, c: '#fff', a: 1, ...p });
}

/** Where the Kino stands on screen (centre of the stage, a little below middle). */
const kx = () => W * 0.5, ky = () => H * 0.62;

function spawnAmbient(dt: number) {
  const home = !!host && host.classList.contains('home');
  if (!ambient || !home) { for (let i = ps.length - 1; i >= 0; i--) if (ps[i].amb) ps.splice(i, 1); return; }
  motesT -= dt; elT -= dt;
  if (motesT <= 0) { motesT = 0.35; add({ amb: true, k: 'mote', x: rnd(W * 0.15, W * 0.85), y: rnd(H * 0.1, H * 0.9), vx: rnd(-4, 4), vy: rnd(-6, -2), life: rnd(5, 8), s: rnd(0.8, 1.8), c: '#FFF4DE', a: rnd(0.25, 0.5) }); }
  if (elT <= 0) {
    elT = el === 'ember' ? 0.18 : 0.4;
    const k = EL_KIND[el] || 'ember', c = pick(EL_COL[el] || EL_COL.ember);
    const x = kx() + rnd(-W * 0.22, W * 0.22), y = ky() + rnd(-H * 0.1, H * 0.15);
    if (k === 'ember') add({ amb: true, k, x, y, vx: rnd(-10, 10), vy: rnd(-40, -22), life: rnd(1.2, 2.2), s: rnd(1, 2.2), c, a: 0.9 });
    else if (k === 'leaf') add({ amb: true, k, x, y: y - H * 0.2, vx: rnd(-14, 14), vy: rnd(6, 14), life: rnd(2.5, 3.5), s: rnd(2.5, 4), r: rnd(0, 6), vr: rnd(-2, 2), c, a: 0.75 });
    else if (k === 'drop') add({ amb: true, k, x, y, vx: rnd(-6, 6), vy: rnd(-24, -12), life: rnd(1.6, 2.4), s: rnd(1.2, 2.2), c, a: 0.7 });
    else add({ amb: true, k, x, y, vx: rnd(-18, 18), vy: rnd(-16, -6), life: rnd(2, 3), s: rnd(6, 12), c, a: 0.18 });
  }
}

function draw(p: P, t: number) {
  const c = ctx!, fade = p.k === 'flash' ? 1 - t : Math.min(1, p.age * 4) * (1 - t * t);
  c.globalAlpha = Math.max(0, p.a * fade);
  switch (p.k) {
    case 'mote': case 'ember': case 'spark': case 'drop': {
      c.fillStyle = p.c; c.shadowColor = p.c; c.shadowBlur = p.k === 'mote' ? 4 : 10;
      c.beginPath(); c.arc(p.x, p.y, p.s * (p.k === 'spark' ? 1 - t * 0.6 : 1), 0, 6.283); c.fill(); c.shadowBlur = 0; break;
    }
    case 'crumb': c.fillStyle = p.c; c.save(); c.translate(p.x, p.y); c.rotate(p.r); c.fillRect(-p.s / 2, -p.s / 2, p.s, p.s * 0.7); c.restore(); break;
    case 'leaf': c.fillStyle = p.c; c.save(); c.translate(p.x, p.y); c.rotate(p.r); c.beginPath(); c.ellipse(0, 0, p.s, p.s * 0.45, 0, 0, 6.283); c.fill(); c.restore(); break;
    case 'wisp': { const g = c.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.s); g.addColorStop(0, p.c); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.beginPath(); c.arc(p.x, p.y, p.s, 0, 6.283); c.fill(); break; }
    case 'bubble': c.strokeStyle = p.c; c.lineWidth = 1.2; c.beginPath(); c.arc(p.x, p.y, p.s, 0, 6.283); c.stroke(); c.globalAlpha *= 0.8; c.fillStyle = '#fff'; c.beginPath(); c.arc(p.x - p.s * 0.35, p.y - p.s * 0.35, p.s * 0.22, 0, 6.283); c.fill(); break;
    case 'heart': { c.fillStyle = p.c; c.save(); c.translate(p.x, p.y); c.scale(p.s / 10, p.s / 10); c.beginPath(); c.moveTo(0, 4); c.bezierCurveTo(-10, -3, -5, -11, 0, -5); c.bezierCurveTo(5, -11, 10, -3, 0, 4); c.fill(); c.restore(); break; }
    case 'ring': { const R = p.s * (0.2 + t * 1.2); c.strokeStyle = p.c; c.lineWidth = 3 * (1 - t) + 0.5; c.shadowColor = p.c; c.shadowBlur = 16; c.beginPath(); c.ellipse(p.x, p.y, R, R * 0.28, 0, 0, 6.283); c.stroke(); c.shadowBlur = 0; break; } // a shockwave on the studio floor
    case 'flash': { const g = c.createRadialGradient(p.x, p.y, 0, p.x, p.y, Math.max(W, H)); g.addColorStop(0, p.c); g.addColorStop(1, 'rgba(255,244,222,0)'); c.fillStyle = g; c.fillRect(0, 0, W, H); break; }
  }
}

function frame(ts: number) {
  raf = 0;
  if (document.hidden || !ensure()) { last = 0; ctx?.clearRect(0, 0, cv!.width, cv!.height); schedule(); return; }
  const dt = last ? Math.min(0.05, (ts - last) / 1000) : 0.016; last = ts;
  spawnAmbient(dt);
  const c = ctx!; c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, W, H);
  c.globalCompositeOperation = 'lighter';
  for (let i = ps.length - 1; i >= 0; i--) {
    const p = ps[i]; p.age += dt; const t = p.age / p.life;
    if (t >= 1) { ps.splice(i, 1); continue; }
    p.vy += p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.r += p.vr * dt;
    if (p.k === 'leaf' || p.k === 'wisp') p.x += Math.sin(p.age * 2 + p.s) * 0.3;
    c.globalCompositeOperation = p.k === 'crumb' || p.k === 'heart' || p.k === 'leaf' ? 'source-over' : 'lighter';
    draw(p, t);
  }
  c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
  schedule();
}
let idle = 0;
function schedule() {
  if (raf || idle || RM) return;
  const live = !document.hidden && !!host && host.clientWidth > 0 && (ps.length > 0 || (ambient && host.classList.contains('home')));
  if (live) raf = requestAnimationFrame(frame);
  else { if (ctx && cv) ctx.clearRect(0, 0, cv.width, cv.height); idle = window.setTimeout(() => { idle = 0; ensure(); schedule(); }, 500); } // nothing to draw: look again shortly without burning frames
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) schedule(); });

/** Keep the studio alive for this Kino's element. Call on every render; cheap. */
export function studio(sp: string | undefined, on: boolean) {
  if (sp) el = sp; ambient = on;
  const scr = document.getElementById('screen'); if (scr) scr.dataset.el = el;
  if (!RM) { ensure(); schedule(); }
}

/** A care action landed: a burst that shows what happened. */
export function care(k: string) {
  if (RM || !ensure()) return;
  const x = kx(), y = ky() - H * 0.08;
  if (k === 'feed') for (let i = 0; i < 18; i++) add({ k: 'crumb', x: x + rnd(-20, 20), y: y - H * 0.25, vx: rnd(-60, 60), vy: rnd(-40, 20), g: 420, life: rnd(0.7, 1.1), s: rnd(2.5, 4.5), r: rnd(0, 6), vr: rnd(-8, 8), c: pick(['#C98A4A', '#E0A35F', '#9A6432', '#FF8A3D']) });
  else if (k === 'water') { for (let i = 0; i < 26; i++) { const a = rnd(-2.6, -0.5); add({ k: 'drop', x, y: y + 10, vx: Math.cos(a) * rnd(60, 160), vy: Math.sin(a) * rnd(80, 200), g: 520, life: rnd(0.6, 1), s: rnd(1.4, 2.8), c: pick(EL_COL.pud), a: 0.9 }); } add({ k: 'ring', x, y: ky() + H * 0.2, life: 0.7, s: 80, c: '#7FD6FF', a: 0.7 }); }
  else if (k === 'clean') for (let i = 0; i < 16; i++) add({ k: 'bubble', x: x + rnd(-W * 0.2, W * 0.2), y: y + rnd(-10, 30), vx: rnd(-12, 12), vy: rnd(-70, -30), life: rnd(1.2, 2), s: rnd(3, 9), c: '#BFEFFF', a: 0.85 });
  else if (k === 'play') { for (let i = 0; i < 7; i++) add({ k: 'heart', x: x + rnd(-40, 40), y, vx: rnd(-25, 25), vy: rnd(-90, -55), life: rnd(1.1, 1.6), s: rnd(9, 14), c: pick(['#FF6FAE', '#FF8FC0', '#FF5A8A']) }); for (let i = 0; i < 10; i++) add({ k: 'spark', x: x + rnd(-50, 50), y: y + rnd(-40, 10), vx: rnd(-20, 20), vy: rnd(-40, -10), life: rnd(0.5, 0.9), s: rnd(1, 2), c: '#FFE3B5' }); }
  else if (k === 'train') { add({ k: 'ring', x, y: ky() + H * 0.2, life: 0.6, s: 90, c: '#FFB23F', a: 0.8 }); for (let i = 0; i < 14; i++) { const a = rnd(0, 6.283); add({ k: 'spark', x, y: y + 10, vx: Math.cos(a) * rnd(60, 140), vy: Math.sin(a) * rnd(40, 100) - 30, g: 200, life: rnd(0.4, 0.7), s: rnd(1, 2), c: '#FFD48A' }); } }
  schedule();
}

/** Pre-rendered Flow effect clips (black background, screen-blended over the Kino). List a clip here once its file is in public/art/fx/. */
const FX_CLIPS = new Set<string>(['evolve-fire', 'evolve-water', 'evolve-nature', 'evolve-storm', 'levelup']);
const FX_EL: Record<string, string> = { ember: 'fire', pud: 'water', moss: 'nature', air: 'storm' };
let activeClip: HTMLVideoElement | null = null;
function clip(name: string): boolean {
  if (!FX_CLIPS.has(name) || !host) return false;
  const v = document.createElement('video'); v.className = 'fx-clip'; v.src = `/art/fx/${name}.mp4?v=${MEDIA_V}`;
  v.muted = true; v.playsInline = true; v.setAttribute('playsinline', ''); v.setAttribute('aria-hidden', 'true');
  v.onended = v.onerror = () => { v.remove(); if (activeClip === v) activeClip = null; };
  activeClip = v; host.appendChild(v); v.play().catch(() => v.onerror?.(new Event('error')));
  return true;
}

/** Level-up (small) or growth / evolution (big): energy gathers in, flashes, then bursts out in the element's colour. */
export function levelUp(big: boolean) {
  if (RM || !ensure()) return;
  const x = kx(), y = ky() - H * 0.1, cols = EL_COL[el] || EL_COL.ember, n = big ? 46 : 22;
  const withClip = clip(big ? `evolve-${FX_EL[el] || 'fire'}` : 'levelup');
  for (let i = 0; i < n; i++) { const a = rnd(0, 6.283), d = rnd(W * 0.35, W * 0.6), life = rnd(0.5, 0.8); add({ k: 'spark', x: x + Math.cos(a) * d, y: y + Math.sin(a) * d * 0.7, vx: -Math.cos(a) * d / life, vy: -Math.sin(a) * d * 0.7 / life, life, s: rnd(1.2, 2.4), c: pick(cols) }); }
  setTimeout(() => {
    if (!ensure()) return;
    add({ k: 'flash', x, y, life: big ? 0.9 : 0.5, c: 'rgba(255,244,222,.9)', a: big ? 0.95 : 0.6 });
    add({ k: 'ring', x, y: ky() + H * 0.2, life: 0.8, s: W * 0.5, c: cols[0], a: 0.9 });
    if (big) add({ k: 'ring', x, y: ky() + H * 0.2, life: 1.1, s: W * 0.8, c: cols[2], a: 0.6 });
    const k = EL_KIND[el] || 'ember';
    for (let i = 0; i < n * 1.6; i++) { const a = rnd(0, 6.283), v = rnd(80, big ? 300 : 200); add({ k: k === 'wisp' ? 'spark' : k === 'leaf' ? 'leaf' : 'spark', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 40, g: 160, life: rnd(0.8, 1.6), s: k === 'leaf' ? rnd(3, 5) : rnd(1.4, 3), r: rnd(0, 6), vr: rnd(-6, 6), c: pick(cols) }); }
    schedule();
  }, withClip && big ? 1000 : 650); // the Flow clip flashes at ~1s: burst with it
  schedule();
}

/** HUD coin counter: counts up, and coins earned fly from the Kino screen into it. */
let shownCoins: number | null = null, coinRaf = 0;
export function coins(n: number) {
  const out = document.getElementById('hudCoins'); if (!out) return;
  if (shownCoins === null || RM || n < shownCoins) { shownCoins = n; out.textContent = String(n); return; }
  if (n === shownCoins) return;
  const from = shownCoins, gain = n - from; shownCoins = n;
  const chip = out.closest('.hchip') as HTMLElement | null, src = document.getElementById('screen');
  const dst = chip?.getBoundingClientRect(), s = src?.getBoundingClientRect();
  const fly = Math.min(8, Math.max(3, Math.round(gain / 5)));
  if (dst && s && s.width) for (let i = 0; i < fly; i++) {
    const c = document.createElement('i'); c.className = 'fx-coin';
    const x0 = s.left + s.width * rnd(0.35, 0.65), y0 = s.top + s.height * rnd(0.4, 0.6);
    c.style.left = x0 + 'px'; c.style.top = y0 + 'px'; document.body.appendChild(c);
    const dx = dst.left + 14 - x0, dy = dst.top + dst.height / 2 - y0;
    c.animate([{ transform: 'translate(0,0) scale(.4)', opacity: 0 }, { transform: `translate(${rnd(-30, 30)}px,${rnd(-50, -20)}px) scale(1.1)`, opacity: 1, offset: 0.25 }, { transform: `translate(${dx}px,${dy}px) scale(.7)`, opacity: 1 }],
      { duration: 750, delay: i * 70, easing: 'cubic-bezier(.5,0,.6,1)', fill: 'both' }).onfinish = () => { c.remove(); chip?.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.15)' }, { transform: 'scale(1)' }], { duration: 180 }); };
  }
  const t0 = performance.now() + 450, dur = Math.min(1200, 400 + gain * 8);
  cancelAnimationFrame(coinRaf);
  const tick = (t: number) => { const k = Math.max(0, Math.min(1, (t - t0) / dur)); out.textContent = String(Math.round(from + gain * (1 - (1 - k) ** 3))); if (k < 1) coinRaf = requestAnimationFrame(tick); };
  coinRaf = requestAnimationFrame(tick);
}
