// @ts-nocheck
// Display pieces for keeper badges and Kino ribbons. Self-contained: brings its own CSS and only reads state.
// The server decides every award (src/game/honors.ts); this file just draws them.
import { BADGES, RIBBONS, stars, topRibbons } from '../game/honors';

const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const CSS = `
.rack{display:flex;flex-wrap:wrap;gap:3px;align-items:center;margin:6px 0 2px}
.rib{position:relative;display:inline-block;width:30px;height:10px;border-radius:2px;box-shadow:0 0 0 1px rgba(0,0,0,.35) inset,0 1px 0 rgba(0,0,0,.2)}
.rack.big .rib{width:40px;height:13px}
.rib i{position:absolute;right:2px;top:50%;transform:translateY(-50%);font-style:normal;font-size:8px;line-height:1;color:#ffd54a;text-shadow:0 0 2px #000}
.rack.big .rib i{font-size:10px}
.rib.legacy{opacity:.55;outline:1px dashed rgba(0,0,0,.4);outline-offset:1px}
.ribs-list{list-style:none;padding:0;margin:6px 0 0;display:grid;gap:6px}
.ribs-list li{display:flex;gap:8px;align-items:center;font-size:13px}
.ribs-list li small{opacity:.75}
.badges{display:grid;grid-template-columns:repeat(auto-fill,minmax(92px,1fr));gap:8px;margin-top:8px}
.bdg{display:flex;flex-direction:column;align-items:center;text-align:center;gap:2px;padding:8px 4px;border-radius:12px;background:rgba(255,200,61,.12);border:1px solid rgba(255,200,61,.45);font-size:12px;line-height:1.2;cursor:help}
.bdg b{font-size:12px}
.bdg .d{display:none;font-size:11px;opacity:.85}.bdg.open .d{display:block}
.bdg .ic{font-size:26px;line-height:1}
.bdg.off{background:transparent;border:1px dashed rgba(127,127,127,.4);opacity:.45;filter:grayscale(1)}
.bdg.bdg-founder:not(.off){background:linear-gradient(135deg,rgba(123,44,191,.25),rgba(255,200,61,.25));border-color:#ffc83d}
.fribs{display:flex;justify-content:space-between;gap:8px;margin:6px 0 0;font-size:12px}
.fribs>div{flex:1;min-width:0}.fribs>div:last-child{text-align:right}.fribs>div:last-child .rack{justify-content:flex-end}
`;
let cssOn = false;
function css() { if (cssOn || typeof document === 'undefined') return; cssOn = true; const s = document.createElement('style'); s.id = 'honors-css'; s.textContent = CSS; document.head.appendChild(s);
  document.addEventListener('click', e => { const b = e.target.closest?.('.bdg'); if (b) b.classList.toggle('open'); }); }

const stripes = c => `linear-gradient(90deg,${c[0]} 0 30%,${c[1]} 30% 42%,${c[0]} 42% 58%,${c[1]} 58% 70%,${c[2]} 70% 100%)`;
const tip = (id, n) => { const r = RIBBONS[id]; return `${r.name}${r.tiers ? ` (${n})` : ''}: ${r.desc}`; };

/** A row of ribbon bars. list: [{id, n}] (a Kino's ribbons, a fighter's rib, or a grave's ribbons). */
export function rackHtml(list, o = {}) {
  css();
  const items = (list || []).filter(r => RIBBONS[r.id]);
  const marks = (o.legacy || []).filter(m => RIBBONS[m.id] && !items.some(r => r.id === m.id));
  if (!items.length && !marks.length) return o.empty || '';
  return `<div class="rack${o.big ? ' big' : ''}" role="list" aria-label="Ribbons">${items.map(r => { const s = stars(r.id, r.n); return `<span class="rib" role="listitem" style="background:${stripes(RIBBONS[r.id].colors)}" title="${esc(tip(r.id, r.n))}" aria-label="${esc(tip(r.id, r.n))}">${s > 0 ? `<i>${'★'.repeat(s)}</i>` : ''}</span>`; }).join('')}${marks.map(m => `<span class="rib legacy" role="listitem" style="background:${stripes(RIBBONS[m.id].colors)}" title="${esc(`Legacy mark: ${RIBBONS[m.id].name}, inherited from ${m.from}`)}" aria-label="${esc(`Legacy mark from ${m.from}`)}"></span>`).join('')}</div>`;
}
/** The Kino's full ribbon rack. */
export const ribbonRack = (p, o = {}) => rackHtml(topRibbons(p, 20), { legacy: p?.legacy, ...o });

/** Ribbons and legacy marks for the Kino close-up: the rack plus a short named list. */
export function closeupRibbons(p) {
  const list = topRibbons(p, 20);
  if (!list.length && !p.legacy?.length) return '<p class="note">No ribbons yet. Kinos earn them by winning fights, surviving close calls and fighting in the weekend tournament.</p>';
  return `${ribbonRack(p, { big: true })}<ul class="ribs-list">${list.map(r => `<li><span class="rib" style="background:${stripes(RIBBONS[r.id].colors)}"></span><span><b>${esc(RIBBONS[r.id].name)}</b>${RIBBONS[r.id].tiers ? ` ×${r.n}` : ''} <small>${esc(RIBBONS[r.id].desc)}</small></span></li>`).join('')}${(p.legacy || []).map(m => `<li><span class="rib legacy" style="background:${stripes(RIBBONS[m.id].colors)}"></span><span><b>Legacy: ${esc(RIBBONS[m.id].name)}</b> <small>Inherited from ${esc(m.from)}</small></span></li>`).join('')}</ul>`;
}

/** SVG ribbon bars for the shareable photo card (drawn right-aligned, ending at x). */
export function rackSvg(p, x, y, max = 6) {
  const list = topRibbons(p, max), w = 26, h = 9, gap = 3;
  return list.map((r, i) => {
    const c = RIBBONS[r.id].colors, rx = x - (list.length - i) * (w + gap) + gap, s = stars(r.id, r.n);
    return `<g transform="translate(${rx} ${y})"><rect width="${w}" height="${h}" rx="1.5" fill="${c[0]}"/><rect x="${w * 0.3}" width="${w * 0.12}" height="${h}" fill="${c[1]}"/><rect x="${w * 0.58}" width="${w * 0.12}" height="${h}" fill="${c[1]}"/><rect x="${w * 0.7}" width="${w * 0.3}" height="${h}" fill="${c[2]}"/><rect width="${w}" height="${h}" rx="1.5" fill="none" stroke="#000" stroke-opacity=".35"/>${s > 0 ? `<text x="${w - 2}" y="${h - 2}" text-anchor="end" font-size="7" fill="#ffd54a">${'★'.repeat(s)}</text>` : ''}</g>`;
  }).join('');
}

/** Ribbons of both Kinos at the start of a fight. */
export function fightRibbons(me, opp) {
  if (!me?.rib?.length && !opp?.rib?.length) return '';
  return `<div class="fribs"><div>${rackHtml(me?.rib)}</div><div>${rackHtml(opp?.rib)}</div></div>`;
}

/** The keeper's badge shelf: earned badges first, then the ones still to earn. */
export function badgeShelf(S) {
  css();
  const got = S.badges || {}, ids = Object.keys(BADGES);
  const earned = ids.filter(k => got[k]).sort((a, b) => got[a].t - got[b].t), rest = ids.filter(k => !got[k] && k !== 'founder');
  const cell = (k, on) => `<div class="bdg bdg-${k}${on ? '' : ' off'}" title="${esc(BADGES[k].desc)}"><span class="ic" aria-hidden="true">${BADGES[k].icon}</span><b>${esc(BADGES[k].name)}</b><small class="d">${esc(BADGES[k].desc)}</small>${on ? `<small>${new Date(got[k].t).toLocaleDateString()}</small>` : ''}</div>`;
  const streak = S.careStreak?.n ? `<p class="note">Care streak: ${S.careStreak.n} day${S.careStreak.n > 1 ? 's' : ''} in a row (best ${S.careStreak.best}).</p>` : '';
  return `<h2>Badges</h2><p class="note">${earned.length} earned. Tap or hover a badge to see how to earn it.</p>${streak}<div class="badges">${earned.map(k => cell(k, true)).join('')}${rest.map(k => cell(k, false)).join('')}</div>`;
}

/** Names of badges and ribbons that are new since this device last looked. First visit gives one summary. */
export function newHonors(S) {
  if (typeof localStorage === 'undefined' || !S) return [];
  const key = 'kinorix-honors-seen', seen = JSON.parse(localStorage.getItem(key) || 'null');
  const cur = [...Object.keys(S.badges || {}).map(k => 'b:' + k)];
  for (const p of [S.pet, ...(S.roster || [])].filter(Boolean)) for (const k of Object.keys(p.ribbons || {})) cur.push(`r:${p.id}:${k}`);
  localStorage.setItem(key, JSON.stringify(cur));
  if (!seen) return cur.length ? [`You have ${Object.keys(S.badges || {}).length} badge${Object.keys(S.badges || {}).length === 1 ? '' : 's'}. See them in the Kinos tab.`] : [];
  const out = [];
  for (const c of cur) {
    if (seen.includes(c)) continue;
    const [t, a, b] = c.split(':');
    if (t === 'b') out.push(`${BADGES[a].icon} Badge earned: ${BADGES[a].name}`);
    else { const p = [S.pet, ...(S.roster || [])].find(x => x && x.id === a); if (p && RIBBONS[b]) out.push(`🎖️ ${p.name} earned the ${RIBBONS[b].name} ribbon`); }
  }
  return out;
}
