// @ts-nocheck
// Display pieces for keeper badges and Kino ribbons. Self-contained: brings its own CSS and only reads state.
// The server decides every award (src/game/honors.ts); this file just draws them. The art itself is in honorArt.ts.
import { BADGES, RIBBONS, stars, topRibbons } from '../game/honors';
import { badgeSvg, ribbonSvg, ribbonBody, medalSvg, honorDefs, ensureDefs, BADGE_ART } from './honorArt';
import { audio } from './audio';

const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const TIER_NAME = { bronze: 'Bronze', silver: 'Silver', gold: 'Gold', founder: 'Founders' };
const TIER_ORDER = { founder: 0, gold: 1, silver: 2, bronze: 3 };

const CSS = `
/* ribbon racks: woven bars mounted edge to edge in rows, like a service rack */
.rack{display:flex;flex-wrap:wrap;gap:2px;align-items:center;margin:6px 0 2px}
.kx-rib{display:block;width:32px;height:9.2px;filter:drop-shadow(0 1px 1px rgba(0,0,0,.6))}
.kx-rib.legacy{opacity:.8}
.rack.big{flex-direction:column;align-items:center;gap:2px;margin:10px auto 4px;padding:12px 14px;width:max-content;max-width:100%;border-radius:14px;
  background:radial-gradient(120% 140% at 50% 0%,#1D2128,#111317 70%);box-shadow:inset 0 0 0 1px var(--line,rgba(255,255,255,.08)),inset 0 1px 0 rgba(255,255,255,.05),0 10px 24px rgba(0,0,0,.35)}
.rack.big .rrow{display:flex;gap:2px;justify-content:center}
.rack.big .kx-rib{width:58px;height:16.6px}
.ribs-list{list-style:none;padding:0;margin:12px 0 0;display:grid;gap:8px}
.ribs-list li{display:grid;grid-template-columns:auto 1fr;gap:12px;align-items:center;padding:10px 12px;border-radius:12px;background:var(--raised,#181C22);box-shadow:inset 0 0 0 1px var(--line,rgba(255,255,255,.08));cursor:pointer;transition:transform .12s}
.ribs-list li:active{transform:scale(.98)}
.ribs-list li .kx-rib{width:54px;height:15.4px}
.ribs-list b{font:700 14px var(--disp,Oxanium,sans-serif);letter-spacing:.02em}
.ribs-list .n{margin-left:6px;font:700 12px var(--disp,Oxanium,sans-serif);color:var(--sun,#FFB23F)}
.ribs-list small{display:block;color:var(--muted,#9AA3AE);font-size:12.5px;line-height:1.35;margin-top:1px}
.ribs-list li.legacy{background:transparent;box-shadow:inset 0 0 0 1px rgba(255,255,255,.08),inset 0 0 0 1px rgba(201,138,18,.0)}
.fribs{display:flex;justify-content:space-between;gap:8px;margin:6px 0 0;font-size:12px}
.fribs>div{flex:1;min-width:0}.fribs>div:last-child .rack{justify-content:flex-end}
.fribs .kx-rib{width:28px;height:8px}

/* badge shelf */
.bshelf-head{display:flex;align-items:center;gap:12px;margin:6px 0 4px}
.bshelf-head .bar{flex:1;height:6px;border-radius:3px;background:#20242B;overflow:hidden}
.bshelf-head .bar b{display:block;height:100%;border-radius:3px;background:linear-gradient(90deg,#C97A12,#FFB23F,#FFE28F)}
.bshelf-head span{font:700 13px var(--disp,Oxanium,sans-serif);color:var(--ink,#EDEFF2);white-space:nowrap}
.badges{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-top:10px}
.bdg{position:relative;display:flex;flex-direction:column;align-items:center;text-align:center;gap:4px;padding:12px 4px 10px;border-radius:14px;background:radial-gradient(90% 70% at 50% 28%,rgba(255,178,63,.10),transparent 70%),var(--raised,#181C22);box-shadow:inset 0 0 0 1px var(--line,rgba(255,255,255,.08));cursor:pointer;transition:transform .12s;overflow:visible;border:0}
.bdg:active{transform:scale(.96)}
.bdg .art{position:relative;width:76px;height:76px;display:grid;place-items:center}
.bdg .kx-badge{width:76px;height:76px;filter:drop-shadow(0 6px 8px rgba(0,0,0,.55))}
.bdg .art::after{content:'';position:absolute;inset:6px;border-radius:50%;pointer-events:none;background:linear-gradient(115deg,transparent 38%,rgba(255,255,255,.55) 50%,transparent 62%);background-size:300% 100%;background-position:120% 0;mix-blend-mode:overlay;animation:kxsheen 6s ease-in-out infinite;animation-delay:var(--d,0s)}
.bdg.off .art::after{display:none}
@keyframes kxsheen{0%,70%{background-position:120% 0}100%{background-position:-20% 0}}
.bdg b{font:700 12.5px/1.2 var(--disp,Oxanium,sans-serif);letter-spacing:.02em;color:var(--ink,#EDEFF2)}
.bdg small{font-size:11px;color:var(--muted,#9AA3AE)}
.bdg .tier{font:700 9.5px var(--disp,Oxanium,sans-serif);letter-spacing:.14em;text-transform:uppercase}
.bdg .t-off{color:#5A616C}.bdg .t-bronze{color:#E3A565}.bdg .t-silver{color:#CDD5DF}.bdg .t-gold,.bdg .t-founder{color:#FFCB4D}
.bdg.off{background:var(--panel,#15181D);box-shadow:inset 0 0 0 1px rgba(255,255,255,.05)}
.bdg.off b{color:#6B7380}.bdg.off .kx-badge{filter:none;opacity:.9}
.bdg-founder:not(.off){background:radial-gradient(90% 70% at 50% 28%,rgba(155,107,255,.22),transparent 70%),var(--raised,#181C22);box-shadow:inset 0 0 0 1px rgba(255,203,77,.35)}
.bdg.t-gold-cell:not(.off){box-shadow:inset 0 0 0 1px rgba(255,203,77,.22)}

/* the showcase: a full-screen moment for a new honor, and the detail view when you tap one */
.kx-show{position:fixed;inset:0;z-index:40;display:grid;place-items:center;background:radial-gradient(circle at 50% 42%,rgba(40,30,12,.82),rgba(5,6,8,.94) 70%);animation:kxfade .35s ease both;-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px);cursor:pointer}
.kx-show.out{animation:kxfadeout .3s ease both}
.kx-show .rays{position:absolute;left:50%;top:42%;width:150vmax;height:150vmax;transform:translate(-50%,-50%);background:repeating-conic-gradient(from 0deg,rgba(255,200,90,.13) 0 7deg,transparent 7deg 18deg);-webkit-mask-image:radial-gradient(circle,#000 8%,transparent 42%);mask-image:radial-gradient(circle,#000 8%,transparent 42%);animation:kxspin 30s linear infinite;pointer-events:none}
.kx-show.t-silver .rays,.kx-show.t-rib-silver .rays{background:repeating-conic-gradient(rgba(210,225,240,.12) 0 7deg,transparent 7deg 18deg)}
.kx-show.t-bronze .rays,.kx-show.t-rib-bronze .rays{background:repeating-conic-gradient(rgba(230,160,100,.12) 0 7deg,transparent 7deg 18deg)}
.kx-show .box{position:relative;display:flex;flex-direction:column;align-items:center;text-align:center;gap:6px;padding:0 28px;max-width:360px}
.kx-show .hero{position:relative;width:200px;height:200px;display:grid;place-items:center;animation:kxdrop .9s cubic-bezier(.2,1.4,.35,1) both}
.kx-show .hero.medal{height:220px}
.kx-show .hero svg{width:100%;height:100%;filter:drop-shadow(0 18px 24px rgba(0,0,0,.6)) drop-shadow(0 0 30px rgba(255,190,80,.25))}
.kx-show .hero::after{content:'';position:absolute;inset:14% 14%;border-radius:50%;pointer-events:none;background:linear-gradient(115deg,transparent 40%,rgba(255,255,255,.7) 50%,transparent 60%);background-size:300% 100%;background-position:120% 0;mix-blend-mode:overlay;animation:kxsheenonce 1.6s ease-out .7s both}
.kx-show .hero.medal::after{inset:52% 22% 2% 22%}
.kx-show .kick{font:700 11px var(--disp,Oxanium,sans-serif);letter-spacing:.28em;text-transform:uppercase;color:#FFCB4D;margin-top:8px;animation:kxup .5s ease .45s both}
.kx-show h3{margin:0;font:800 26px/1.1 var(--disp,Oxanium,sans-serif);letter-spacing:.04em;color:#fff;text-shadow:0 2px 12px rgba(0,0,0,.6);animation:kxup .5s ease .55s both}
.kx-show p{margin:0;color:#C9D0D8;font-size:14.5px;line-height:1.45;animation:kxup .5s ease .65s both}
.kx-show .meta{font:600 12px var(--disp,Oxanium,sans-serif);letter-spacing:.06em;color:var(--muted,#9AA3AE);animation:kxup .5s ease .75s both}
.kx-show .tap{position:absolute;bottom:calc(28px + env(safe-area-inset-bottom));left:0;right:0;text-align:center;font-size:12px;color:#6B7380;animation:kxup .5s ease 1.4s both}
.kx-show .spark{position:absolute;left:50%;top:42%;width:6px;height:6px;margin:-3px;border-radius:50%;background:#FFF1C9;box-shadow:0 0 10px 2px rgba(255,200,90,.9);opacity:0;animation:kxspark 1.3s ease-out both}
@keyframes kxfade{from{opacity:0}}@keyframes kxfadeout{to{opacity:0}}
@keyframes kxspin{to{transform:translate(-50%,-50%) rotate(360deg)}}
@keyframes kxdrop{0%{transform:scale(.2) rotate(-25deg);opacity:0}60%{opacity:1}100%{transform:none}}
@keyframes kxsheenonce{to{background-position:-20% 0}}
@keyframes kxup{from{opacity:0;transform:translateY(10px)}}
@keyframes kxspark{0%{opacity:1;transform:translate(0,0) scale(1)}100%{opacity:0;transform:translate(var(--x),var(--y)) scale(.3)}}
@media(prefers-reduced-motion:reduce){.kx-show,.kx-show *,.bdg .art::after{animation:none!important}.kx-show .spark{display:none}}
`;
let cssOn = false;
function css() {
  if (cssOn || typeof document === 'undefined') return; cssOn = true;
  const s = document.createElement('style'); s.id = 'honors-css'; s.textContent = CSS; document.head.appendChild(s);
  ensureDefs();
  document.addEventListener('click', e => {
    const b = e.target.closest?.('[data-honor]'); if (!b) return;
    const [kind, id, pid] = b.dataset.honor.split(':');
    showHonor({ kind, id, pid, reveal: false });
  });
}

const tip = (id, n) => { const r = RIBBONS[id]; return `${r.name}${r.tiers ? ` (${n})` : ''}: ${r.desc}`; };
let LAST_S = null;

/** A row of ribbon bars. list: [{id, n}] (a Kino's ribbons, a fighter's rib, or a grave's ribbons). */
export function rackHtml(list, o = {}) {
  css();
  const items = (list || []).filter(r => RIBBONS[r.id]);
  const marks = (o.legacy || []).filter(m => RIBBONS[m.id] && !items.some(r => r.id === m.id));
  if (!items.length && !marks.length) return o.empty || '';
  const bars = [
    ...items.map(r => `<span role="listitem" title="${esc(tip(r.id, r.n))}" aria-label="${esc(tip(r.id, r.n))}">${ribbonSvg(r.id, stars(r.id, r.n))}</span>`),
    ...marks.map(m => `<span role="listitem" title="${esc(`Legacy mark: ${RIBBONS[m.id].name}, inherited from ${m.from}`)}" aria-label="${esc(`Legacy mark from ${m.from}`)}">${ribbonSvg(m.id, 0, { legacy: true })}</span>`),
  ];
  if (!o.big) return `<div class="rack" role="list" aria-label="Ribbons">${bars.join('')}</div>`;
  // a service rack: full rows of 4, the short row on top and centred, highest honours top left
  const per = 4, rows = [], first = bars.length % per || per;
  rows.push(bars.slice(0, first)); for (let i = first; i < bars.length; i += per) rows.push(bars.slice(i, i + per));
  return `<div class="rack big" role="list" aria-label="Ribbons">${rows.map(r => `<div class="rrow">${r.join('')}</div>`).join('')}</div>`;
}
/** The Kino's full ribbon rack. */
export const ribbonRack = (p, o = {}) => rackHtml(topRibbons(p, 20), { legacy: p?.legacy, ...o });

/** Ribbons and legacy marks for the Kino close-up: the mounted rack plus a list you can tap for the full medal. */
export function closeupRibbons(p) {
  css();
  const list = topRibbons(p, 20);
  if (!list.length && !p.legacy?.length) return '<p class="note">No ribbons yet. Kinos earn them by winning fights, surviving close calls and fighting in the weekend tournament.</p>';
  const row = r => { const R = RIBBONS[r.id], s = stars(r.id, r.n); return `<li data-honor="r:${r.id}:${esc(p.id)}">${ribbonSvg(r.id, s)}<span><b>${esc(R.name)}</b>${R.tiers ? `<span class="n">×${r.n}</span>` : ''}<small>${esc(R.desc)}</small></span></li>`; };
  return `${ribbonRack(p, { big: true })}<ul class="ribs-list">${list.map(row).join('')}${(p.legacy || []).map(m => `<li class="legacy">${ribbonSvg(m.id, 0, { legacy: true })}<span><b>Legacy: ${esc(RIBBONS[m.id].name)}</b><small>Inherited from ${esc(m.from)}. Worn in honour of its line.</small></span></li>`).join('')}</ul>`;
}

/** The ribbon rack for the shareable photo card: rows of 4, right-aligned so the rack ends at x, top at y.
 *  Carries its own defs so the exported SVG stands alone. */
export function rackSvg(p, x, y, max = 8) {
  const list = topRibbons(p, max), w = 38, h = w * 20 / 70, gap = 1.2, per = 4;
  if (!list.length) return '';
  const rows = [], first = list.length % per || per;
  rows.push(list.slice(0, first)); for (let i = first; i < list.length; i += per) rows.push(list.slice(i, i + per));
  const full = per * (w + gap) - gap;
  return `<defs>${honorDefs()}</defs>` + rows.map((row, ri) => {
    const rw = row.length * (w + gap) - gap, x0 = x - full + (full - rw) / 2;
    return row.map((r, i) => `<g transform="translate(${(x0 + i * (w + gap)).toFixed(2)} ${(y + ri * (h + gap)).toFixed(2)}) scale(${w / 70})">${ribbonBody(r.id, stars(r.id, r.n))}</g>`).join('');
  }).join('');
}

/** Ribbons of both Kinos at the start of a fight. */
export function fightRibbons(me, opp) {
  if (!me?.rib?.length && !opp?.rib?.length) return '';
  return `<div class="fribs"><div>${rackHtml(me?.rib)}</div><div>${rackHtml(opp?.rib)}</div></div>`;
}

/** The keeper's badge shelf: earned badges first (rarest first), then the ones still to earn. */
export function badgeShelf(S) {
  css(); LAST_S = S;
  const got = S.badges || {}, ids = Object.keys(BADGES);
  const tierOf = k => BADGE_ART[k]?.tier || 'bronze';
  const earned = ids.filter(k => got[k]).sort((a, b) => TIER_ORDER[tierOf(a)] - TIER_ORDER[tierOf(b)] || got[a].t - got[b].t);
  const rest = ids.filter(k => !got[k] && k !== 'founder');
  const total = ids.length - (got.founder ? 0 : 1);
  const cell = (k, on, i) => { const t = tierOf(k); return `<button type="button" class="bdg bdg-${k}${on ? '' : ' off'}${t === 'gold' ? ' t-gold-cell' : ''}" data-honor="b:${k}" aria-label="${esc(`${BADGES[k].name}${on ? '' : ' (not earned yet)'}: ${BADGES[k].desc}`)}"><span class="art" style="--d:${(i * 0.45).toFixed(2)}s">${badgeSvg(k, { on, size: 76 })}</span><span class="tier ${on ? `t-${t}` : 't-off'}">${on ? TIER_NAME[t] : 'Locked'}</span><b>${esc(BADGES[k].name)}</b>${on ? `<small>${new Date(got[k].t).toLocaleDateString()}</small>` : ''}</button>`; };
  const streak = S.careStreak?.n ? `<p class="note">Care streak: ${S.careStreak.n} day${S.careStreak.n > 1 ? 's' : ''} in a row (best ${S.careStreak.best}).</p>` : '';
  const pct = Math.round((earned.length / Math.max(1, total)) * 100);
  return `<h2>Badges</h2><div class="bshelf-head"><div class="bar"><b style="width:${pct}%"></b></div><span>${earned.length} / ${total}</span></div><p class="note">Tap a badge to see it up close and how to earn it.</p>${streak}<div class="badges">${earned.map((k, i) => cell(k, true, i)).join('')}${rest.map((k, i) => cell(k, false, i)).join('')}</div>`;
}

/* ---------------- showcase ---------------- */
const queue = []; let showing = false;
/** Show one honor big. reveal = it was just earned (sound, sparks, "Badge earned"). */
export function showHonor(h) {
  css();
  if (showing) { if (h.reveal) queue.push(h); return; }
  const S = LAST_S || {}, pets = [S.pet, ...(S.roster || [])].filter(Boolean);
  let hero = '', kick = '', title = '', body = '', meta = '', cls = '', big = false;
  if (h.kind === 'b') {
    const B = BADGES[h.id], A = BADGE_ART[h.id]; if (!B || !A) return;
    const on = !!S.badges?.[h.id] || h.reveal;
    hero = `<div class="hero">${badgeSvg(h.id, { on, size: 200 })}</div>`;
    kick = h.reveal ? 'Badge earned' : on ? `${TIER_NAME[A.tier]} badge` : 'Not earned yet';
    title = B.name; body = B.desc;
    meta = on && S.badges?.[h.id] ? `Earned ${new Date(S.badges[h.id].t).toLocaleDateString()}` : '';
    cls = `t-${A.tier === 'founder' ? 'gold' : A.tier}`; big = A.tier === 'gold' || A.tier === 'founder';
  } else {
    const R = RIBBONS[h.id]; if (!R) return;
    const p = pets.find(x => x.id === h.pid), r = p?.ribbons?.[h.id], n = r?.n || 1, st = stars(h.id, n);
    hero = `<div class="hero medal">${medalSvg(h.id, R.rank, st, { size: 220 })}</div>`;
    kick = h.reveal ? (h.star ? 'Ribbon upgraded' : 'Ribbon earned') : 'Service ribbon';
    title = R.name; body = h.reveal && p ? `${esc(p.name)}: ${esc(R.desc)}` : esc(R.desc);
    meta = [R.tiers ? `×${n}${R.tiers[st + 1] ? ` · next star at ${R.tiers[st + 1]}` : ' · fully starred'}` : '', r?.t ? `First earned ${new Date(r.t).toLocaleDateString()}` : ''].filter(Boolean).join(' · ');
    cls = `t-rib-${R.rank >= 85 ? 'gold' : R.rank >= 55 ? 'silver' : 'bronze'}`; big = R.rank >= 85;
  }
  const sparks = h.reveal ? Array.from({ length: 18 }, (_, i) => { const a = (i / 18) * Math.PI * 2, d = 110 + Math.random() * 90; return `<i class="spark" style="--x:${(Math.cos(a) * d).toFixed(0)}px;--y:${(Math.sin(a) * d).toFixed(0)}px;animation-delay:${(0.35 + Math.random() * 0.25).toFixed(2)}s"></i>`; }).join('') : '';
  const d = document.createElement('div');
  d.className = `kx-show ${cls}`; d.setAttribute('role', 'dialog'); d.setAttribute('aria-label', title);
  d.innerHTML = `<div class="rays"></div>${sparks}<div class="box">${hero}<div class="kick">${kick}</div><h3>${esc(title)}</h3><p>${h.kind === 'b' ? esc(body) : body}</p>${meta ? `<div class="meta">${esc(meta)}</div>` : ''}</div><div class="tap">Tap anywhere to close</div>`;
  showing = true; document.body.appendChild(d);
  if (h.reveal) try { audio.honor(big); } catch { /* sound is optional */ }
  let done = false;
  const close = () => { if (done) return; done = true; d.classList.add('out'); setTimeout(() => { d.remove(); showing = false; const nx = queue.shift(); if (nx) setTimeout(() => showHonor(nx), 150); }, 280); };
  d.addEventListener('click', close);
  if (h.reveal) setTimeout(close, 5200);
}

/** Look for badges and ribbons that are new since this device last looked, and reveal them (at most 3 in a row;
 *  the rest go in one toast). The first visit on a device gives one summary toast instead. */
export function announceHonors(S, toast) {
  if (typeof localStorage === 'undefined' || !S) return;
  LAST_S = S;
  const key = 'kinorix-honors-seen', seen = JSON.parse(localStorage.getItem(key) || 'null');
  const pets = [S.pet, ...(S.roster || [])].filter(Boolean);
  const cur = [...Object.keys(S.badges || {}).map(k => 'b:' + k)];
  for (const p of pets) for (const [k, r] of Object.entries(p.ribbons || {})) cur.push(`r:${p.id}:${k}:${stars(k, r.n)}`);
  localStorage.setItem(key, JSON.stringify(cur));
  if (!seen) { const n = Object.keys(S.badges || {}).length; if (n) toast(`You have ${n} badge${n === 1 ? '' : 's'}. See them in the Kinos tab.`); return; }
  const fresh = [];
  for (const c of cur) {
    if (seen.includes(c)) continue;
    const [t, a, b, s] = c.split(':');
    if (t === 'b') { if (BADGES[a]) fresh.push({ kind: 'b', id: a, reveal: true }); continue; }
    if (!RIBBONS[b]) continue;
    const had = seen.find(x => x.startsWith(`r:${a}:${b}:`) || x === `r:${a}:${b}`);
    if (had && (had.split(':').length < 4 || +had.split(':')[3] >= +s)) continue; // no new star: nothing to show
    fresh.push({ kind: 'r', id: b, pid: a, reveal: true, star: !!had });
  }
  // gold first so the biggest moment leads
  fresh.sort((x, y) => (x.kind === 'r' ? 1 : 0) - (y.kind === 'r' ? 1 : 0));
  fresh.slice(0, 3).forEach(h => showHonor(h));
  if (fresh.length > 3) toast(`And ${fresh.length - 3} more honor${fresh.length - 3 === 1 ? '' : 's'}. See the Kinos tab.`);
}

/** Kept for callers that want text only. */
export function newHonors(S) { const out = []; announceHonors(S, t => out.push(t)); return out; }
