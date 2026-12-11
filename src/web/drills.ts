// @ts-nocheck
// Training mini games. Each drill is a few seconds of play with the Kino on screen; the result is 0-3 stars
// and the server pays by stars (0 = failed: no stat, a little XP, a little energy). Strike = timing,
// Guard = react left/right, Agility = tap the targets. Built for thumbs: big hit areas, pointerdown, no hover.
import { ic } from './icons';
import { kinoStill } from './art';
import { audio } from './audio';

export type Drill = 'off' | 'def' | 'agi';
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const DRILL_INFO: Record<Drill, { name: string; stat: string; icon: string; how: string; pass: string }> = {
  off: { name: 'Strike drill', stat: 'Offense', icon: 'heavy', how: 'Tap when the marker is in the gold zone', pass: 'Land 1 of 3 to pass' },
  def: { name: 'Guard drill', stat: 'Defense', icon: 'guard', how: 'Tap the side the shot comes from', pass: 'Block 4 of 8 to pass' },
  agi: { name: 'Agility run', stat: 'Agility', icon: 'dodge', how: 'Tap the targets before they vanish', pass: 'Catch 5 of 10 to pass' },
};
const buzz = (p: number | number[]) => { try { if (audio.hapticsOn?.() !== false && navigator.vibrate) navigator.vibrate(p); } catch { /* no haptics */ } };

let RUN = null;
export const running = () => !!RUN;

/** Play one drill. Resolves with stars 0-3, or null if the keeper backed out before it started. */
export function play(drill: Drill, pet): Promise<number | null> {
  if (RUN) return Promise.resolve(null);
  const I = DRILL_INFO[drill];
  const root = document.createElement('div');
  root.className = 'drill'; root.dataset.drill = drill;
  root.innerHTML = `<div class="dr-top"><button class="dr-x" aria-label="Stop">${ic('close')}</button><div class="dr-title">${ic(I.icon)}<b>${I.name}</b><small>${I.stat}</small></div><div class="dr-score" aria-live="polite"></div></div>
    <div class="dr-arena"><img class="dr-kino" src="${kinoStill(pet)}" alt="${esc(pet.name)}" draggable="false"><div class="dr-layer"></div><div class="dr-pop"></div>
      <div class="dr-intro"><b>${I.how}</b><small>${I.pass}. 3 stars pays double.</small><div class="dr-count">3</div></div></div>
    <div class="dr-ctrl"></div>`;
  document.body.appendChild(root);
  requestAnimationFrame(() => root.classList.add('on'));
  const Q = s => root.querySelector(s);
  return new Promise(resolve => {
    const R = RUN = { root, drill, dead: false, raf: 0, timers: [], end: null };
    const later = (fn, ms) => { const t = setTimeout(() => !R.dead && fn(), ms); R.timers.push(t); return t; };
    const close = (v) => {
      if (R.dead) return; R.dead = true; cancelAnimationFrame(R.raf); R.timers.forEach(clearTimeout);
      root.classList.remove('on'); setTimeout(() => root.remove(), 250); RUN = null; resolve(v);
    };
    let started = false;
    Q('.dr-x').addEventListener('click', () => close(started ? 0 : null));
    // Countdown 3-2-1 (about 1.8s), then go.
    let n = 3; audio.drillSfx?.('tick');
    const step = () => { n--; if (n > 0) { Q('.dr-count').textContent = String(n); audio.drillSfx?.('tick'); later(step, 600); } else { Q('.dr-intro').remove(); started = true; audio.drillSfx?.('go'); GAMES[drill](R, Q, later, finish); } };
    later(step, 650);
    function finish(stars: number, line: string) {
      cancelAnimationFrame(R.raf);
      const pass = stars > 0;
      audio.drillSfx?.(pass ? (stars === 3 ? 'perfect' : 'pass') : 'fail');
      buzz(pass ? [20, 40, 20, 40, 60] : [60]);
      const res = document.createElement('div'); res.className = 'dr-result ' + (pass ? 'pass' : 'fail');
      res.innerHTML = `<div class="dr-stars">${[1, 2, 3].map(i => `<i class="${i <= stars ? 'on' : ''}" style="animation-delay:${i * 0.14}s">${ic('star')}</i>`).join('')}</div><b>${stars === 3 ? 'Perfect!' : pass ? 'Passed!' : 'So close!'}</b><small>${esc(line)}</small>`;
      Q('.dr-arena').appendChild(res);
      later(() => close(stars), pass ? 1500 : 1700);
    }
  });
}

/** Score chip row along the top: one pip per try, filled gold on a hit, red on a miss. */
function pips(Q, n: number, marks: string[]) {
  Q('.dr-score').innerHTML = Array.from({ length: n }, (_, i) => `<i class="${marks[i] || ''}"></i>`).join('');
}
/** A word that pops off the Kino: POW, BLOCK, MISS... */
function pop(Q, word: string, cls: string, x = 50, y = 45) {
  const e = document.createElement('b'); e.className = 'dr-word ' + cls; e.textContent = word; e.style.left = x + '%'; e.style.top = y + '%';
  Q('.dr-pop').appendChild(e); setTimeout(() => e.remove(), 700);
}
function kick(Q, cls: string) { const k = Q('.dr-kino'); k.classList.remove('k-hit', 'k-block', 'k-dash', 'k-oops'); void k.offsetWidth; k.classList.add(cls); }

const GAMES = {
  /* Strike: a marker sweeps the power bar; tap while it's inside the gold zone. 3 swings, zone shrinks and the marker speeds up. */
  off(R, Q, later, finish) {
    const ROUNDS = [{ w: 24, per: 1500 }, { w: 17, per: 1150 }, { w: 12, per: 900 }], marks = [];
    Q('.dr-ctrl').innerHTML = `<div class="dr-bar"><div class="dr-zone"></div><div class="dr-mark"></div></div><button class="dr-big">${ic('heavy')}<span>Strike!</span></button>`;
    const bar = Q('.dr-bar'), zone = Q('.dr-zone'), mark = Q('.dr-mark');
    let r = 0, z = 50, t0 = 0, pos = 0, live = false, hits = 0;
    const round = () => {
      if (r >= ROUNDS.length) return finish(hits, hits ? `${hits} of 3 strikes landed` : 'Wait for the marker to reach the gold zone');
      const C = ROUNDS[r]; z = 15 + C.w / 2 + Math.random() * (70 - C.w); zone.style.left = (z - C.w / 2) + '%'; zone.style.width = C.w + '%';
      bar.classList.remove('hit', 'miss'); t0 = performance.now(); live = true; pips(Q, 3, marks);
      later(() => { if (live && r === ROUNDS.indexOf(C)) strike(true); }, C.per * 2.6); // two and a half sweeps, then it counts as a miss
    };
    const tick = (ts) => { if (R.dead) return; if (live) { const C = ROUNDS[r], ph = ((ts - t0) / C.per) % 2; pos = 3 + 94 * (ph < 1 ? ph : 2 - ph); mark.style.left = pos + '%'; } R.raf = requestAnimationFrame(tick); };
    const strike = (late = false) => {
      if (!live) return; live = false;
      const C = ROUNDS[r], ok = !late && Math.abs(pos - z) <= C.w / 2 + 1.5, sweet = ok && Math.abs(pos - z) <= C.w / 6;
      marks[r] = ok ? 'on' : 'x'; pips(Q, 3, marks); bar.classList.add(ok ? 'hit' : 'miss');
      if (ok) { hits++; kick(Q, 'k-hit'); pop(Q, sweet ? 'CRIT!' : 'POW!', sweet ? 'gold big' : 'gold'); audio.drillSfx?.('hit'); buzz(sweet ? [30, 30, 50] : 35); }
      else { kick(Q, 'k-oops'); pop(Q, late ? 'TOO SLOW' : 'MISS', 'bad'); audio.drillSfx?.('miss'); buzz(15); }
      r++; later(round, 650);
    };
    const tap = e => { e.preventDefault(); strike(); };
    Q('.dr-big').addEventListener('pointerdown', tap); Q('.dr-arena').addEventListener('pointerdown', tap);
    R.raf = requestAnimationFrame(tick); round();
  },

  /* Guard: shots fly in from the left or right. Tap that side's shield before it lands. Tapping a side with nothing coming drops that shield for a moment. */
  def(R, Q, later, finish) {
    const N = 8, marks = [], shots = [], lock = { L: 0, R: 0 };
    Q('.dr-ctrl').innerHTML = `<button class="dr-shield" data-s="L">${ic('guard')}<span>Left</span></button><button class="dr-shield" data-s="R">${ic('guard')}<span>Right</span></button>`;
    const layer = Q('.dr-layer'); let spawned = 0, done = 0, blocks = 0;
    pips(Q, N, marks);
    const spawn = () => {
      if (spawned >= N) return;
      const side = Math.random() < 0.5 ? 'L' : 'R', i = spawned++, travel = 1350 - i * 80; // later shots fly faster
      const el = document.createElement('div'); el.className = 'dr-shot ' + side; el.innerHTML = '<i></i>'; layer.appendChild(el);
      shots.push({ i, side, el, t0: performance.now(), travel, done: false });
      if (spawned < N) later(spawn, 820 - i * 45 + Math.random() * 180);
    };
    const settle = (s, ok) => {
      s.done = true; done++; marks[s.i] = ok ? 'on' : 'x'; pips(Q, N, marks); if (ok) blocks++;
      s.el.classList.add(ok ? 'blocked' : 'landed'); setTimeout(() => s.el.remove(), 300);
      if (ok) { kick(Q, 'k-block'); pop(Q, 'BLOCK!', 'cyan', s.side === 'L' ? 32 : 68); audio.drillSfx?.('block'); buzz(25); }
      else { kick(Q, 'k-oops'); pop(Q, 'OUCH', 'bad', s.side === 'L' ? 32 : 68, 55); audio.drillSfx?.('miss'); buzz([40]); }
      if (done >= N) later(() => finish(blocks >= 8 ? 3 : blocks >= 6 ? 2 : blocks >= 4 ? 1 : 0, `${blocks} of ${N} shots blocked`), 450);
    };
    const tick = ts => {
      if (R.dead) return;
      for (const s of shots) if (!s.done) {
        const f = Math.min(1, (ts - s.t0) / s.travel), x = s.side === 'L' ? 4 + 36 * f : 96 - 36 * f;
        s.el.style.left = x + '%';
        if (f >= 1) settle(s, false);
      }
      R.raf = requestAnimationFrame(tick);
    };
    const guard = side => {
      if (performance.now() < lock[side]) return;
      const btn = Q(`.dr-shield[data-s="${side}"]`); btn.classList.remove('flash'); void btn.offsetWidth; btn.classList.add('flash');
      const s = shots.find(x => !x.done && x.side === side && performance.now() - x.t0 > 120); // the oldest shot on that side
      if (s) settle(s, true); else { lock[side] = performance.now() + 450; btn.classList.add('dropped'); setTimeout(() => btn.classList.remove('dropped'), 450); audio.drillSfx?.('whiff'); }
    };
    root(Q).querySelectorAll('.dr-shield').forEach(b => b.addEventListener('pointerdown', e => { e.preventDefault(); guard(b.dataset.s); }));
    // Tapping the arena works too: left half guards left, right half guards right.
    Q('.dr-arena').addEventListener('pointerdown', e => { e.preventDefault(); const r = e.currentTarget.getBoundingClientRect(); guard(e.clientX < r.left + r.width / 2 ? 'L' : 'R'); });
    R.raf = requestAnimationFrame(tick); spawn();
  },

  /* Agility: targets pop up around the Kino one after another and shrink away. Tap them before they're gone. */
  agi(R, Q, later, finish) {
    const N = 10, marks = []; let i = 0, caught = 0;
    Q('.dr-ctrl').innerHTML = `<p class="dr-hint">${ic('dodge')} Tap the glowing targets</p>`;
    const layer = Q('.dr-layer'); pips(Q, N, marks);
    const next = () => {
      if (i >= N) return later(() => finish(caught >= 9 ? 3 : caught >= 7 ? 2 : caught >= 5 ? 1 : 0, `${caught} of ${N} targets caught`), 350);
      const k = i++, life = 1250 - k * 50, x = 12 + Math.random() * 76, y = 14 + Math.random() * 66;
      const t = document.createElement('button'); t.className = 'dr-target'; t.style.left = x + '%'; t.style.top = y + '%'; t.style.animationDuration = life + 'ms'; t.setAttribute('aria-label', 'Target');
      layer.appendChild(t);
      let over = false;
      const end = ok => {
        if (over) return; over = true; marks[k] = ok ? 'on' : 'x'; pips(Q, N, marks);
        t.classList.add(ok ? 'got' : 'gone'); setTimeout(() => t.remove(), 260);
        if (ok) { caught++; const kn = Q('.dr-kino'); kn.style.setProperty('--dx', (x - 50) * 0.5 + '%'); kick(Q, 'k-dash'); pop(Q, k % 3 === 2 ? 'ZOOM!' : 'NICE!', 'cyan', x, y - 6); audio.drillSfx?.('dodge'); buzz(20); }
        else audio.drillSfx?.('whiff');
        later(next, ok ? 140 : 220);
      };
      t.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); end(true); });
      later(() => end(false), life);
    };
    next();
  },
};
const root = Q => Q('.dr-ctrl').parentNode;
