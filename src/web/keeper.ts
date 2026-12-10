// @ts-nocheck
// The keeper's own progress: HUD level ring, keeper level-up ceremony, the Keeper Path sheet
// (rank, road ahead, season track, titles, lifetime numbers) and the compact panel on the More tab.
// The server decides every reward (src/game/engine.ts gainP / seasonClaim); this file only reads state.
import { keeperProgress, rankOf, rankIndex, RANKS, roadAhead, unlocksAt, levelReward, isRankUp, MAX_KEEPER_LVL } from '../game/path';
import { BADGES } from '../game/honors';
import { seasonAt, tierRewards, rewardText, tierOf, SEASON_TIERS, PTS_PER_TIER, PREMIUM_COST, trackCoins } from '../game/season';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
let H = { act: (_k, _a) => {}, now: () => Date.now(), sound: (_k) => {}, fx: (_b) => {}, get: async (_id) => null, still: (_p) => '', kind: (_p) => '', myId: () => '' };

const CSS = `
.kchip{display:inline-flex;align-items:center;gap:6px;padding:0 9px 0 3px;cursor:pointer;position:relative}
.kchip .kring{width:26px;height:26px;flex:none}
.kchip .kring circle{fill:none;stroke-width:3}
.kchip .kring .bg{stroke:rgba(255,255,255,.1)}
.kchip .kring .fg{stroke:var(--sun);stroke-linecap:round;transform:rotate(-90deg);transform-origin:50% 50%;transition:stroke-dashoffset .6s cubic-bezier(.2,.8,.2,1)}
.kchip .kring text{font:800 10px var(--disp);fill:var(--ink);text-anchor:middle;dominant-baseline:central}
.kchip .kdot{position:absolute;top:-3px;right:-3px;width:9px;height:9px;border-radius:50%;background:var(--red);box-shadow:0 0 0 2px var(--bg)}
.kchip.pulse{animation:kpulse .6s ease-out}
@keyframes kpulse{0%{transform:scale(1)}35%{transform:scale(1.14);box-shadow:0 0 18px rgba(255,178,63,.55)}100%{transform:scale(1)}}
.kplus{position:fixed;z-index:30;font:800 13px var(--disp);color:var(--sun);text-shadow:0 0 8px rgba(255,138,31,.6);pointer-events:none;animation:kplus 1.3s ease-out forwards}
@keyframes kplus{0%{opacity:0;transform:translate(-50%,6px)}20%{opacity:1}100%{opacity:0;transform:translate(-50%,-26px)}}
.kemb{display:block}
.kbar{height:10px;border-radius:6px;background:rgba(255,255,255,.08);overflow:hidden;position:relative}
.kbar i{position:absolute;inset:0 auto 0 0;border-radius:6px;background:linear-gradient(90deg,var(--gold2),var(--gold1));box-shadow:0 0 12px rgba(255,178,63,.45)}
.kbar.season i{background:linear-gradient(90deg,var(--st),#fff8);box-shadow:0 0 12px var(--st)}
.kp-head{display:flex;gap:14px;align-items:center}
.kp-head .who{min-width:0;flex:1}
.kp-head .who b{display:block;font:800 20px/1.15 var(--disp);letter-spacing:.02em;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.kp-head .who .ttl{font:700 12px var(--disp);letter-spacing:.14em;text-transform:uppercase}
.kp-head .who small{color:var(--muted);font-size:12px}
.kp-xp{display:flex;justify-content:space-between;font-size:12px;color:var(--muted);margin:10px 0 5px}
.kp-xp b{font:700 13px var(--disp);color:var(--ink)}
.kp-panel .row2{display:flex;gap:8px;margin-top:12px}
.kp-panel .row2 .btn{flex:1}
.kseason-mini{margin-top:14px;padding:12px;border-radius:14px;background:linear-gradient(135deg,color-mix(in srgb,var(--st) 16%,transparent),transparent 70%);border:1px solid color-mix(in srgb,var(--st) 40%,transparent)}
.kseason-mini .top{display:flex;justify-content:space-between;align-items:baseline;margin-bottom:6px;font-size:12px;color:var(--muted)}
.kseason-mini .top b{font:800 14px var(--disp);color:var(--ink);letter-spacing:.04em}

.ksheet{position:fixed;inset:0;z-index:22;background:radial-gradient(circle at 50% 0%,#1C2026,#0B0D10 60%);overflow-y:auto;-webkit-overflow-scrolling:touch;padding:calc(12px + env(safe-area-inset-top)) 14px calc(24px + env(safe-area-inset-bottom));animation:kin .25s ease-out}
@keyframes kin{from{opacity:0;transform:translateY(16px)}to{opacity:1;transform:none}}
.ksheet .khd{position:sticky;top:calc(-12px - env(safe-area-inset-top));z-index:3;display:flex;align-items:center;justify-content:space-between;margin:calc(-12px - env(safe-area-inset-top)) -14px 0;padding:calc(10px + env(safe-area-inset-top)) 14px 10px;background:rgba(11,13,16,.92);-webkit-backdrop-filter:blur(12px);backdrop-filter:blur(12px);border-bottom:1px solid var(--line)}
.ksheet .khd h2{margin:0}
.ksheet .kx{width:40px;height:40px;border-radius:12px;background:rgba(255,255,255,.05);border:1px solid var(--line2);color:var(--ink);font-size:16px}
.ksheet .kcard{margin-top:14px!important}
.ksheet h2{margin:22px 0 10px}
.ksheet .kcard{position:relative;margin-top:6px;padding:18px 16px;border-radius:20px;background:linear-gradient(160deg,#1A1E25,#111419);border:1px solid var(--line2);overflow:hidden}
.ksheet .kcard.framed{border:2px solid transparent;background:linear-gradient(160deg,#1A1E25,#111419) padding-box,linear-gradient(135deg,var(--ft),#fff5,var(--ft)) border-box;box-shadow:0 0 28px color-mix(in srgb,var(--ft) 35%,transparent)}
.ksheet .kcard::after{content:'';position:absolute;right:-40px;top:-40px;width:180px;height:180px;border-radius:50%;background:radial-gradient(circle,color-mix(in srgb,var(--rt) 28%,transparent),transparent 70%);pointer-events:none}
.kranks{display:flex;gap:4px;margin-top:14px}
.kranks span{flex:1;height:6px;border-radius:3px;background:rgba(255,255,255,.08)}
.kranks span.on{background:var(--c)}
.kranks span.cur{box-shadow:0 0 8px var(--c)}
.kroad{list-style:none;margin:0;padding:0 0 0 18px;position:relative}
.kroad::before{content:'';position:absolute;left:6px;top:8px;bottom:8px;width:2px;background:linear-gradient(var(--sun),rgba(255,255,255,.08))}
.kroad li{position:relative;padding:8px 0 10px}
.kroad li::before{content:'';position:absolute;left:-17px;top:13px;width:10px;height:10px;border-radius:50%;background:var(--bg);border:2px solid var(--line2)}
.kroad li.next::before{border-color:var(--sun);background:var(--sun);box-shadow:0 0 10px var(--sun)}
.kroad li b{font:800 13px var(--disp);letter-spacing:.06em;color:var(--sun)}
.kroad li div{font-size:13px;color:var(--ink);margin-top:2px}
.kroad li small{display:block;color:var(--muted);font-size:12px}
.kstats{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}
.kstats div{background:var(--raised);border:1px solid var(--line);border-radius:12px;padding:10px 8px;text-align:center}
.kstats b{display:block;font:800 20px var(--disp)}
.kstats small{color:var(--muted);font-size:11px}
.ktitles{display:flex;flex-wrap:wrap;gap:6px}
.ktitles button{min-height:34px;padding:0 12px;border-radius:10px;border:1px solid var(--line2);background:transparent;color:var(--muted);font:700 12px var(--disp);letter-spacing:.06em}
.ktitles button[aria-pressed=true]{color:#1a1206;background:var(--sun);border-color:var(--sun)}
.kseason{border-radius:18px;padding:14px;background:linear-gradient(160deg,color-mix(in srgb,var(--st) 18%,#15181D),#15181D 60%);border:1px solid color-mix(in srgb,var(--st) 45%,transparent)}
.kseason .sh{display:flex;justify-content:space-between;align-items:baseline;gap:8px}
.kseason .sh b{font:800 18px var(--disp);letter-spacing:.03em}
.kseason .sh small{color:var(--muted);font-size:12px;white-space:nowrap}
.kseason .sp{display:flex;justify-content:space-between;font-size:12px;color:var(--muted);margin:10px 0 5px}
.kseason .sp b{color:var(--ink);font:700 13px var(--disp)}
.ktrack{mask:linear-gradient(90deg,#000 88%,transparent);-webkit-mask:linear-gradient(90deg,#000 88%,transparent);display:grid;grid-auto-flow:column;grid-auto-columns:86px;gap:6px;overflow-x:auto;padding:12px 2px 6px;scroll-snap-type:x proximity;-webkit-overflow-scrolling:touch}
.ktier{scroll-snap-align:start;display:grid;grid-template-rows:auto 1fr 1fr;gap:6px}
.ktier .tn{text-align:center;font:800 12px var(--disp);color:var(--muted)}
.ktier.reached .tn{color:var(--ink)}
.krw{position:relative;border-radius:12px;padding:8px 6px;min-height:84px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;text-align:center;font-size:11px;line-height:1.2;background:var(--raised);border:1px solid var(--line);color:var(--muted)}
.krw svg{width:26px;height:26px}
.krw.prem{background:linear-gradient(160deg,rgba(255,194,92,.12),var(--raised));border-color:rgba(255,194,92,.3)}
.krw.ready{color:var(--ink);border-color:var(--sun);box-shadow:0 0 0 1px var(--sun) inset,0 0 14px rgba(255,178,63,.35);cursor:pointer;animation:kready 1.6s ease-in-out infinite}
@keyframes kready{50%{box-shadow:0 0 0 1px var(--sun) inset,0 0 22px rgba(255,178,63,.6)}}
.krw.done{opacity:.45}
.krw.done::after{content:'';position:absolute;inset:auto 6px 6px auto;width:14px;height:14px;border-radius:50%;background:var(--leaf) url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'%3E%3Cpath d='M5 12l5 5 9-10' fill='none' stroke='%23062' stroke-width='4'/%3E%3C/svg%3E") center/10px no-repeat}
.krw.lock{opacity:.6}
.krw .lk{position:absolute;top:5px;right:5px;width:12px;height:12px;opacity:.7}
.ktrack-l{display:flex;gap:6px;font:700 10px var(--disp);letter-spacing:.14em;text-transform:uppercase;color:var(--muted);margin-top:8px}
.kbuy{margin-top:12px;padding:12px;border-radius:14px;background:rgba(255,194,92,.08);border:1px dashed rgba(255,194,92,.4);display:flex;gap:10px;align-items:center}
.kbuy p{flex:1;margin:0;font-size:12px;color:var(--muted)}
.kbuy p b{color:var(--ink)}

.kcere{position:fixed;inset:0;z-index:40;display:flex;align-items:center;justify-content:center;background:radial-gradient(circle at 50% 40%,color-mix(in srgb,var(--rt) 34%,#07080A),#07080A 70%);animation:kfade .3s ease-out;padding:24px}
@keyframes kfade{from{opacity:0}}
.kcere .rays{position:absolute;inset:-40%;background:repeating-conic-gradient(color-mix(in srgb,var(--rt) 22%,transparent) 0 6deg,transparent 6deg 18deg);animation:kspin 18s linear infinite;pointer-events:none;mask:radial-gradient(circle,#000 10%,transparent 60%);-webkit-mask:radial-gradient(circle,#000 10%,transparent 60%)}
@keyframes kspin{to{transform:rotate(360deg)}}
.kcere .in{position:relative;text-align:center;max-width:340px;width:100%}
.kcere .emb{display:flex;justify-content:center;animation:kpop .7s cubic-bezier(.2,1.6,.4,1) both;filter:drop-shadow(0 0 24px var(--rt))}
@keyframes kpop{from{transform:scale(.3) rotate(-20deg);opacity:0}}
.kcere small{display:block;font:700 12px var(--disp);letter-spacing:.24em;text-transform:uppercase;color:var(--muted);margin-top:14px}
.kcere h3{font:800 44px/1.05 var(--disp);margin:4px 0 2px;color:#fff;text-shadow:0 0 26px var(--rt)}
.kcere .rk{font:800 16px var(--disp);letter-spacing:.12em;text-transform:uppercase;color:var(--rt)}
.kcere ul{list-style:none;padding:0;margin:16px 0 0;display:grid;gap:6px}
.kcere li{display:flex;gap:10px;align-items:center;text-align:left;padding:10px 12px;border-radius:12px;background:rgba(255,255,255,.06);border:1px solid var(--line2);font-size:14px;animation:kslide .4s ease-out both}
.kcere li svg{width:20px;height:20px;flex:none}
@keyframes kslide{from{opacity:0;transform:translateY(10px)}}
.kcere .nx{margin-top:14px;font-size:13px;color:var(--muted)}
.kcere .nx b{color:var(--ink)}
.kcere .btn{margin-top:18px;min-width:160px}
.kbtn-ghost{width:100%;margin-top:12px}
.kpro-chips{display:flex;flex-wrap:wrap;gap:6px;margin-top:12px}
.kpro-chips span{display:inline-flex;align-items:center;gap:6px;height:28px;padding:0 10px;border-radius:9px;background:rgba(255,255,255,.06);border:1px solid var(--line2);font:700 11px var(--disp);letter-spacing:.06em;color:var(--muted)}
.kpro-chips span.gold{color:#1a1206;background:linear-gradient(90deg,var(--gold1),var(--gold2));border-color:transparent}
.kpro-chips span.st{color:var(--ink);border-color:color-mix(in srgb,var(--st) 60%,transparent);background:color-mix(in srgb,var(--st) 14%,transparent)}
.kkinos{display:grid;grid-template-columns:repeat(2,1fr);gap:10px}
.kkino{border-radius:16px;overflow:hidden;background:var(--raised);border:1px solid var(--line)}
.kkino img{display:block;width:100%;aspect-ratio:1;object-fit:cover;background:#0F1216}
.kkino div{padding:8px 10px 10px}
.kkino b{display:block;font:800 14px var(--disp)}
.kkino small{color:var(--muted);font-size:11px;display:block}
.kkino.legend{border-color:var(--sun);box-shadow:0 0 14px rgba(255,178,63,.3)}
.kbadges{display:flex;flex-wrap:wrap;gap:6px}
.kbadges span{padding:6px 10px;border-radius:10px;background:rgba(255,194,92,.1);border:1px solid rgba(255,194,92,.35);font-size:12px;color:var(--ink)}
.kmem{font-size:13px;color:var(--muted)}
.kload{padding:60px 0;text-align:center;color:var(--muted)}
@media (prefers-reduced-motion:reduce){.kcere .rays,.krw.ready{animation:none}}
`;
let cssOn = false;
function css() { if (cssOn) return; cssOn = true; const s = document.createElement('style'); s.id = 'keeper-css'; s.textContent = CSS; document.head.appendChild(s); }

/* ---------- art ---------- */
/** Rank emblem: a faceted shield in the rank's colour, one chevron per rank step, laurels from Highwarden, a crown at Master. */
export function emblem(lvl, size = 56) {
  const r = rankOf(lvl), i = rankIndex(lvl), c = r.tint, id = 'e' + Math.random().toString(36).slice(2, 7);
  const chev = Math.min(4, i), laurel = i >= 5, crown = lvl >= MAX_KEEPER_LVL;
  const chevs = Array.from({ length: chev }, (_, k) => `<path d="M21 ${41 - k * 5}l11 -5 11 5" fill="none" stroke="#fff" stroke-opacity=".9" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>`).join('');
  const leaves = laurel ? [0, 1, 2, 3].map(k => `<ellipse cx="${10 - k * 0.6}" cy="${44 - k * 8}" rx="2.6" ry="5.5" transform="rotate(${-30 + k * 12} ${10 - k * 0.6} ${44 - k * 8})" fill="${c}"/><ellipse cx="${54 + k * 0.6}" cy="${44 - k * 8}" rx="2.6" ry="5.5" transform="rotate(${30 - k * 12} ${54 + k * 0.6} ${44 - k * 8})" fill="${c}"/>`).join('') : '';
  return `<svg class="kemb" width="${size}" height="${size}" viewBox="0 0 64 64" aria-hidden="true"><defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${c}"/><stop offset="1" stop-color="${c}" stop-opacity=".55"/></linearGradient><linearGradient id="${id}s" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".45"/><stop offset=".5" stop-color="#fff" stop-opacity="0"/></linearGradient></defs>${leaves}<path d="M32 4l20 8v18c0 13-9 23-20 29C21 53 12 43 12 30V12z" fill="#0F1216" stroke="url(#${id})" stroke-width="3"/><path d="M32 9l15 6v15c0 10-7 18-15 23-8-5-15-13-15-23V15z" fill="url(#${id})" opacity=".9"/><path d="M32 9l15 6v15c0 3-.6 5.8-1.8 8.3L17 15z" fill="url(#${id}s)"/>${chevs}${i === 0 ? `<circle cx="32" cy="30" r="5" fill="#fff" fill-opacity=".9"/>` : ''}${crown ? `<path d="M22 6l4 5 6-7 6 7 4-5 -2 9H24z" fill="#FFE08A" stroke="#7a4b00" stroke-width="1"/>` : ''}</svg>`;
}
const IC = {
  coins: c => `<svg viewBox="0 0 24 24" fill="none" stroke="${c}" stroke-width="2"><circle cx="12" cy="12" r="9"/><path d="M12 7v10M9 9.5h4.5a1.75 1.75 0 010 3.5h-3a1.75 1.75 0 000 3.5H15"/></svg>`,
  supplies: c => `<svg viewBox="0 0 24 24" fill="none" stroke="${c}" stroke-width="2" stroke-linejoin="round"><path d="M3 8l9-4 9 4v9l-9 4-9-4z"/><path d="M3 8l9 4 9-4M12 12v9"/></svg>`,
  boost: c => `<svg viewBox="0 0 24 24" fill="none" stroke="${c}" stroke-width="2" stroke-linejoin="round"><path d="M13 2L4 14h7l-1 8 9-12h-7z"/></svg>`,
  drink: c => `<svg viewBox="0 0 24 24" fill="none" stroke="${c}" stroke-width="2" stroke-linejoin="round"><path d="M8 3h8M9 3v4l-3 5v8a1 1 0 001 1h10a1 1 0 001-1v-8l-3-5V3"/><path d="M6 14h12"/></svg>`,
  title: c => `<svg viewBox="0 0 24 24" fill="none" stroke="${c}" stroke-width="2" stroke-linejoin="round"><path d="M4 4h16v10l-8 6-8-6z"/><path d="M8 9h8M8 12h5"/></svg>`,
  frame: c => `<svg viewBox="0 0 24 24" fill="none" stroke="${c}" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="3"/><rect x="7" y="7" width="10" height="10" rx="1.5"/></svg>`,
  rank: c => `<svg viewBox="0 0 24 24" fill="none" stroke="${c}" stroke-width="2" stroke-linejoin="round"><path d="M12 2l8 3v7c0 5-3.5 8.5-8 10-4.5-1.5-8-5-8-10V5z"/><path d="M8 12l4-2 4 2"/></svg>`,
  slot: c => `<svg viewBox="0 0 24 24" fill="none" stroke="${c}" stroke-width="2"><circle cx="12" cy="12" r="9"/><path d="M12 8v8M8 12h8"/></svg>`,
  region: c => `<svg viewBox="0 0 24 24" fill="none" stroke="${c}" stroke-width="2" stroke-linejoin="round"><path d="M3 20l6-11 4 6 3-4 5 9z"/></svg>`,
  badge: c => `<svg viewBox="0 0 24 24" fill="none" stroke="${c}" stroke-width="2"><circle cx="12" cy="9" r="6"/><path d="M8.5 14L7 22l5-3 5 3-1.5-8"/></svg>`,
  reward: c => IC.coins(c),
  lock: `<svg class="lk" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 018 0v3"/></svg>`,
};

/* ---------- small helpers ---------- */
const frameTint = f => { if (!f) return null; const [y, m] = f.split('-').map(Number); return seasonAt(Date.UTC(y, m - 1, 2)).tint; };
export function titleOf(S) { const lvl = keeperProgress(S.pxp).lvl; return S.title && (S.titles || []).includes(S.title) ? S.title : rankOf(lvl).name; }
export function claimable(S, now = H.now()) {
  const s = seasonAt(now), ss = S.season?.id === s.id ? S.season : { pts: 0, fc: [], pc: [], prem: false };
  const t = tierOf(ss.pts); let n = 0;
  for (let i = 1; i <= t; i++) { if (!ss.fc.includes(i)) n++; if (ss.prem && !ss.pc.includes(i)) n++; }
  return n;
}
const seasonOf = (S, now) => { const s = seasonAt(now); return { s, ss: S.season?.id === s.id ? S.season : { pts: 0, fc: [], pc: [], prem: false } }; };

/* ---------- HUD chip ---------- */
let lastPxp = null;
export function hud(S) {
  css();
  const el = document.getElementById('hudKeeper'); if (!el || !S) return;
  const k = keeperProgress(S.pxp), C = 2 * Math.PI * 11, off = C * (1 - k.pct), c = rankOf(k.lvl).tint, dot = claimable(S) > 0;
  const key = [k.lvl, Math.round(k.pct * 100), dot].join();
  if (el.dataset.k !== key) {
    el.dataset.k = key;
    el.innerHTML = `<svg class="kring" viewBox="0 0 26 26"><circle class="bg" cx="13" cy="13" r="11"/><circle class="fg" cx="13" cy="13" r="11" style="stroke:${c}" stroke-dasharray="${C.toFixed(2)}" stroke-dashoffset="${off.toFixed(2)}"/><text x="13" y="13.5">${k.lvl}</text></svg><span>${esc(rankOf(k.lvl).name.split(' ')[0])}</span>${dot ? '<i class="kdot"></i>' : ''}`;
    el.setAttribute('aria-label', `Keeper level ${k.lvl}, ${rankOf(k.lvl).name}. ${k.into} of ${k.need} XP. Open Keeper Path.`);
  }
  const p = S.pxp || 0;
  if (lastPxp != null && p > lastPxp) {
    el.classList.remove('pulse'); void el.offsetWidth; el.classList.add('pulse');
    const r = el.getBoundingClientRect(), f = document.createElement('b'); f.className = 'kplus'; f.textContent = `+${p - lastPxp} keeper XP`;
    f.style.left = r.left + r.width / 2 + 'px'; f.style.top = r.bottom + 4 + 'px'; document.body.appendChild(f); setTimeout(() => f.remove(), 1400);
  }
  lastPxp = p;
}

/* ---------- level-up ceremony ---------- */
let seenLvl = null, queue = [], showing = false;
/** Watch keeper level; when it rises, queue a ceremony for each new level (big ones for a new rank). */
export function watch(S, blocked) {
  if (!S) return;
  const l = keeperProgress(S.pxp).lvl;
  if (seenLvl == null) { seenLvl = +(localStorage.getItem('kinorix-klvl') || l); if (seenLvl > l) seenLvl = l; }
  if (l > seenLvl) { const from = seenLvl; seenLvl = l; localStorage.setItem('kinorix-klvl', String(l)); queue.push({ from, to: l }); }
  else if (l < seenLvl) { seenLvl = l; localStorage.setItem('kinorix-klvl', String(l)); }
  if (!showing && queue.length && !blocked) { const q = queue.shift(); while (queue.length) q.to = queue.shift().to; ceremony(q.from, q.to); }
}
const ICON_COLOR = { rank: null, slot: '#56C8F5', region: '#4FD18B', badge: '#B98CFF', reward: '#FFC25C' };
function ceremony(from, to) {
  css(); showing = true;
  const r = rankOf(to), ranked = RANKS.some(x => x.lvl > from && x.lvl <= to && x.lvl > 1);
  const items = [];
  let coins = 0, food = 0, water = 0;
  for (let l = from + 1; l <= to; l++) { const rw = levelReward(l); coins += rw.coins; food += rw.food; water += rw.water; for (const u of unlocksAt(l)) if (u.kind !== 'reward') items.push(u); }
  items.push({ kind: 'reward', text: `${coins} coins${food ? `, ${food} of each food and ${water} water` : ''}` });
  const next = roadAhead(to, 1)[0];
  const d = document.createElement('div'); d.className = 'kcere'; d.setAttribute('role', 'dialog'); d.setAttribute('aria-label', `Keeper level ${to}`);
  d.style.setProperty('--rt', r.tint);
  d.innerHTML = `<i class="rays"></i><div class="in"><div class="emb">${emblem(to, ranked ? 120 : 96)}</div><small>${ranked ? 'New keeper rank' : 'Keeper level up'}</small><h3>Level ${to}</h3>${ranked ? `<div class="rk">${esc(r.name)}</div>` : ''}<ul>${items.map((u, i) => `<li style="animation-delay:${0.35 + i * 0.12}s">${IC[u.kind](ICON_COLOR[u.kind] || r.tint)}<span>${esc(u.text)}</span></li>`).join('')}</ul>${next ? `<p class="nx">Next at <b>level ${next.lvl}</b>: ${esc(next.items.filter(u => u.kind !== 'reward').map(u => u.text.replace(/^New rank: /, '')).join(', '))}</p>` : ''}<button class="btn" data-k="cere-ok">Nice!</button></div>`;
  document.body.appendChild(d);
  H.sound(ranked ? 'rank' : 'level'); H.fx(ranked);
  const close = () => { if (!d.isConnected) return; d.remove(); showing = false; };
  d.addEventListener('click', e => { if (e.target.closest('[data-k=cere-ok]') || e.target === d) close(); });
  setTimeout(close, ranked ? 9000 : 6500);
}

/* ---------- the More tab panel ---------- */
export function panel(S) {
  css();
  const el = document.getElementById('keeperP'); if (!el || !S) return;
  const k = keeperProgress(S.pxp), r = rankOf(k.lvl), { s, ss } = seasonOf(S, H.now()), t = tierOf(ss.pts), n = claimable(S);
  const into = ss.pts - t * PTS_PER_TIER, pct = t >= SEASON_TIERS ? 1 : into / PTS_PER_TIER;
  const next = roadAhead(k.lvl, 1)[0];
  const h = `<div class="kp-panel"><div class="kp-head">${emblem(k.lvl, 58)}<div class="who"><span class="ttl" style="color:${r.tint}">${esc(titleOf(S))}</span><b>${esc(S.name || 'Keeper')}</b><small>Keeper level ${k.lvl}${next ? ` · next unlock at ${next.lvl}` : ''}</small></div></div><div class="kp-xp"><span>Keeper XP</span><b>${k.max ? 'Max level' : `${k.into} / ${k.need}`}</b></div><div class="kbar"><i style="width:${(k.pct * 100).toFixed(1)}%"></i></div><div class="kseason-mini" style="--st:${s.tint}"><div class="top"><b>${esc(s.name)}</b><span>Tier ${t} / ${SEASON_TIERS}${n ? ` · <b style="color:var(--sun)">${n} to claim</b>` : ''}</span></div><div class="kbar season"><i style="width:${(pct * 100).toFixed(1)}%"></i></div></div><div class="row2"><button class="btn" data-k="open">${n ? `Claim rewards` : 'Keeper Path'}</button></div></div>`;
  if (el.dataset.h !== h) { el.dataset.h = h; el.innerHTML = h; }
}

/* ---------- the full Keeper Path sheet ---------- */
let open = false;
export function openSheet(S) { open = true; renderSheet(S, true); }
export function renderSheet(S, first = false) {
  if (!open || !S) return;
  css();
  let d = document.getElementById('ksheet');
  const scroll = d ? d.scrollTop : 0, tscroll = d?.querySelector('.ktrack')?.scrollLeft;
  const k = keeperProgress(S.pxp), r = rankOf(k.lvl), ri = rankIndex(k.lvl), { s, ss } = seasonOf(S, H.now()), t = tierOf(ss.pts);
  const into = ss.pts - t * PTS_PER_TIER, spct = t >= SEASON_TIERS ? 1 : into / PTS_PER_TIER, left = Math.max(0, Math.ceil((s.end - H.now()) / 864e5));
  const nextRank = RANKS[ri + 1], ft = frameTint(S.frame);
  const pets = [S.pet, ...(S.roster || [])].filter(Boolean);
  const wins = pets.reduce((a, p) => a + (p.wins || 0), 0), raised = pets.length + (S.graves || []).length;
  const days = S.ageOk ? Math.max(1, Math.ceil((H.now() - S.ageOk) / 864e5)) : 1;
  const rw = (tr, tier) => {
    const x = tierRewards(tier, s)[tr], got = (tr === 'free' ? ss.fc : ss.pc).includes(tier), reach = tier <= t, locked = tr === 'prem' && !ss.prem;
    const cls = got ? 'done' : reach && !locked ? 'ready' : locked ? 'lock' : '';
    return `<div class="krw ${tr}${cls ? ' ' + cls : ''}" ${cls === 'ready' ? `data-k="claim" data-tr="${tr}" data-tier="${tier}" role="button" aria-label="Claim ${esc(rewardText(x))}"` : ''}>${locked ? IC.lock : ''}${IC[x.k](tr === 'prem' ? '#FFC25C' : s.tint)}<span>${esc(rewardText(x))}</span></div>`;
  };
  const n = claimable(S);
  const titles = [r.name, ...(S.titles || [])];
  const html = `<div class="khd"><h2>Keeper Path</h2><button class="kx" data-k="close" aria-label="Close">✕</button></div>
<div class="kcard${ft ? ' framed' : ''}" style="--rt:${r.tint};${ft ? `--ft:${ft}` : ''}"><div class="kp-head">${emblem(k.lvl, 76)}<div class="who"><span class="ttl" style="color:${r.tint}">${esc(titleOf(S))}</span><b>${esc(S.name || 'Keeper')}</b><small>${esc(r.name)} · keeper level ${k.lvl}</small></div></div>
<div class="kp-xp"><span>${k.max ? 'Top of the Keeper Path' : `Level ${k.lvl + 1} in ${k.need - k.into} XP`}</span><b>${k.max ? 'Max' : `${k.into} / ${k.need}`}</b></div><div class="kbar"><i style="width:${(k.pct * 100).toFixed(1)}%"></i></div>
<div class="kranks" aria-label="Rank ${ri + 1} of ${RANKS.length}">${RANKS.map((x, i) => `<span class="${i <= ri ? 'on' : ''}${i === ri ? ' cur' : ''}" style="--c:${x.tint}" title="${esc(x.name)} (level ${x.lvl})"></span>`).join('')}</div>
<p class="note" style="margin:8px 0 0">${nextRank ? `Next rank: <b>${esc(nextRank.name)}</b> at level ${nextRank.lvl}.` : 'Highest rank reached.'} You earn keeper XP by caring for, training and fighting with any of your Kinos.</p><button class="btn alt kbtn-ghost" data-k="me">See your profile as others do</button></div>

<h2>Season</h2>
<div class="kseason" style="--st:${s.tint}"><div class="sh"><b>${esc(s.name)}</b><small>${left} day${left === 1 ? '' : 's'} left</small></div>
<div class="sp"><span>Tier <b>${t}</b> of ${SEASON_TIERS}</span><span>${t >= SEASON_TIERS ? 'Track complete' : `${into} / ${PTS_PER_TIER} to tier ${t + 1}`}</span></div><div class="kbar season"><i style="width:${(spct * 100).toFixed(1)}%"></i></div>
<div class="ktrack">${Array.from({ length: SEASON_TIERS }, (_, i) => i + 1).map(i => `<div class="ktier${i <= t ? ' reached' : ''}"><span class="tn">${i}</span>${rw('free', i)}${rw('prem', i)}</div>`).join('')}</div>
<div class="ktrack-l"><span>Top free · bottom premium · swipe for all 30</span></div>
${n > 1 ? `<div class="row2" style="display:flex;margin-top:10px"><button class="btn" style="flex:1" data-k="claimall">Claim all (${n})</button></div>` : ''}
${ss.prem ? `<p class="note" style="margin-top:10px">Premium track unlocked. Unclaimed rewards expire when the season ends.</p>` : `<div class="kbuy"><p><b>Premium track</b> · ${PREMIUM_COST} coins. Adds the bottom row: ${trackCoins('prem', s)} coins back, XP boosts, supply crates, two season titles and a card frame. Earned tiers pay out right away.</p><button class="btn" data-k="buy" ${S.coins < PREMIUM_COST ? 'disabled' : ''}>${S.coins < PREMIUM_COST ? `Need ${PREMIUM_COST - S.coins}` : 'Unlock'}</button></div>`}
</div>

<h2>Road ahead</h2>
<ul class="kroad">${roadAhead(k.lvl, 5).map((x, i) => `<li class="${i === 0 ? 'next' : ''}"><b>Level ${x.lvl}</b>${x.items.filter(u => u.kind !== 'reward').map(u => `<div>${esc(u.text)}</div>`).join('')}<small>${esc(x.items.find(u => u.kind === 'reward')?.text || '')}</small></li>`).join('') || '<li class="next"><b>All unlocked</b><div>You have walked the whole Keeper Path.</div></li>'}</ul>
<p class="note">Every level pays coins. Every fifth level and every new rank add a supply crate.</p>

<h2>Your story so far</h2>
<div class="kstats"><div><b>${days}</b><small>days as keeper</small></div><div><b>${raised}</b><small>Kinos raised</small></div><div><b>${wins}</b><small>fights won</small></div><div><b>${Object.keys(S.badges || {}).length}</b><small>badges</small></div><div><b>${S.careStreak?.best || 0}</b><small>best care streak</small></div><div><b>${S.pxp || 0}</b><small>keeper XP</small></div></div>

<h2>Title</h2>
<p class="note" style="margin-top:-4px">Shown on your keeper card. Earn more on the season track.</p>
<div class="ktitles">${titles.map(x => `<button data-k="title" data-t="${esc(x)}" aria-pressed="${titleOf(S) === x}">${esc(x)}</button>`).join('')}</div>`;
  if (!d) { d = document.createElement('div'); d.id = 'ksheet'; d.className = 'ksheet'; d.setAttribute('role', 'dialog'); d.setAttribute('aria-label', 'Keeper Path'); document.body.appendChild(d); }
  if (d.dataset.h === html) return;
  d.dataset.h = html; d.innerHTML = html;
  if (!first) { d.scrollTop = scroll; if (tscroll != null) d.querySelector('.ktrack').scrollLeft = tscroll; }
  else { const tr = d.querySelector('.ktrack'), firstReady = tr.querySelector('.ready') || tr.children[Math.max(0, t - 1)]; if (firstReady) tr.scrollLeft = Math.max(0, (firstReady.closest('.ktier') || firstReady).offsetLeft - 8); }
}
export function closeSheet() { open = false; document.getElementById('ksheet')?.remove(); }

/* ---------- public keeper profile (anyone's, opened from leaderboards) ---------- */
export async function openProfile(id) {
  css(); closeSheet();
  const d = document.createElement('div'); d.id = 'kprofile'; d.className = 'ksheet'; d.setAttribute('role', 'dialog'); d.setAttribute('aria-label', 'Keeper profile');
  d.innerHTML = `<div class="khd"><h2>Keeper</h2><button class="kx" data-k="pclose" aria-label="Close">✕</button></div><p class="kload">Loading…</p>`;
  document.getElementById('kprofile')?.remove(); document.body.appendChild(d);
  let r = null; try { r = await H.get(id); } catch { /* toast shown */ }
  if (!d.isConnected) return;
  if (!r?.keeper) { d.querySelector('.kload').textContent = 'That keeper could not be found.'; return; }
  d.innerHTML = profileHtml(r.keeper, r.mine);
}
export function profileHtml(P, mine = false) {
  const r = RANKS.find(x => x.name === P.rank) || rankOf(P.lvl), ft = frameTint(P.frame), st = seasonAt(H.now()).tint;
  const days = P.since ? Math.max(1, Math.ceil((H.now() - P.since) / 864e5)) : 1;
  const badges = (P.badges || []).filter(b => BADGES[b.id]);
  return `<div class="khd"><h2>${mine ? 'Your profile' : 'Keeper'}</h2><button class="kx" data-k="pclose" aria-label="Close">✕</button></div>
${mine ? '<p class="note" style="margin:10px 0 0">This is what other keepers see when they tap your name.</p>' : ''}
<div class="kcard${ft ? ' framed' : ''}" style="--rt:${r.tint};${ft ? `--ft:${ft}` : ''}"><div class="kp-head">${emblem(P.lvl, 76)}<div class="who"><span class="ttl" style="color:${r.tint}">${esc(P.title)}</span><b>${esc(P.name)}</b><small>${esc(P.rank)} · keeper level ${P.lvl}</small></div></div>
<div class="kpro-chips">${P.stats.champion ? '<span class="gold">Champion of Kinorix</span>' : ''}${P.season.tier ? `<span class="st" style="--st:${st}">${esc(P.season.name)} · tier ${P.season.tier}${P.season.prem ? ' · premium' : ''}</span>` : ''}<span>${days} day${days === 1 ? '' : 's'} as keeper</span></div></div>
<h2>Kinos</h2>
${P.kinos.length ? `<div class="kkinos">${P.kinos.map(k => `<div class="kkino${k.status === 'legend' ? ' legend' : ''}"><img src="${esc(H.still(k))}" alt="${esc(k.name)}" loading="lazy"><div><b>${esc(k.name)}</b><small>${esc(H.kind(k))} · Lv ${k.lvl}${k.status === 'legend' ? ' · Legend' : ''}</small><small>${k.wins || 0}–${k.losses || 0} record${k.gen > 1 ? ` · gen ${k.gen}` : ''}</small></div></div>`).join('')}</div>` : '<p class="note">No Kinos right now.</p>'}
<h2>Their story</h2>
<div class="kstats"><div><b>${P.stats.raised}</b><small>Kinos raised</small></div><div><b>${P.stats.wins}</b><small>fights won</small></div><div><b>${P.stats.streak}</b><small>best care streak</small></div></div>
<h2>Badges</h2>
${badges.length ? `<div class="kbadges">${badges.map(b => `<span title="${esc(BADGES[b.id].desc)}">${esc(BADGES[b.id].name)}</span>`).join('')}</div>` : '<p class="note">No badges yet.</p>'}
${P.memorial?.length ? `<h2>Remembered</h2><p class="kmem">${P.memorial.map(m => `${esc(m.name)}, ${esc(m.kind)} Lv ${m.lvl}${m.cause === 'legend' ? ' (legend)' : ''}`).join(' · ')}</p>` : ''}`;
}

/** Wire clicks. hooks: act(k, a), now(), sound(kind), fx(big). */
export function init(hooks) {
  H = { ...H, ...hooks }; css();
  document.addEventListener('click', e => {
    const t = e.target.closest?.('#hudKeeper,[data-k],[data-keeper]'); if (!t) return;
    if (t.dataset.keeper) { openProfile(t.dataset.keeper); return; }
    if (t.id === 'hudKeeper') { const S = H.state(); if (S) openSheet(S); return; }
    const k = t.dataset.k;
    if (k === 'open') { const S = H.state(); if (S) openSheet(S); }
    else if (k === 'close') closeSheet();
    else if (k === 'pclose') document.getElementById('kprofile')?.remove();
    else if (k === 'me') { const id = H.myId(); if (id) openProfile(id); }
    else if (k === 'claim') H.act('seasonClaim', { track: t.dataset.tr, tier: +t.dataset.tier });
    else if (k === 'claimall') H.act('seasonClaim', { track: 'all', tier: 0 });
    else if (k === 'buy') H.act('seasonBuy', {});
    else if (k === 'title') H.act('title', { t: t.dataset.t });
  });
}
export const isOpen = () => open;
