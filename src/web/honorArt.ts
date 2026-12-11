// @ts-nocheck
// Hand-drawn vector art for keeper badges and Kino service ribbons. Everything is SVG so it stays sharp on any screen
// and on the shareable photo card. Built in layers like a real struck medal: polished metal rim, bevel, enamel field,
// raised metal emblem, gloss. Ribbons are woven grosgrain bars with a satin sheen and struck metal devices.
//   badgeSvg(id, { on })      one badge medallion (off = dark, unearned)
//   ribbonSvg(id, n, o)       one ribbon bar (o.legacy for an inherited mark)
//   honorDefs()               shared gradients/patterns; the page gets them once via ensureDefs(),
//                             standalone SVGs (the photo card) inline them.

/* ---------------- metals ---------------- */
const METAL = {
  bronze: ['#FBD3A2', '#C98445', '#7A4220', '#E3A565', '#5A2E12'],
  silver: ['#FFFFFF', '#CDD5DF', '#7E8998', '#EEF2F6', '#57616E'],
  gold: ['#FFF6CC', '#FFCB4D', '#B47408', '#FFE28F', '#7E4D05'],
  dark: ['#59606B', '#343A43', '#20242A', '#424953', '#191C21'],
};
const metalGrad = (id, c, rev = false) => {
  const s = rev ? [...c].reverse() : c;
  return `<linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1">${s.map((x, i) => `<stop offset="${[0, 0.3, 0.52, 0.74, 1][i]}" stop-color="${x}"/>`).join('')}</linearGradient>`;
};

/* ---------------- badges ---------------- */
// tier sets the metal and frame: bronze = round medal, silver = hexagonal plaque, gold = round with laurel wreath,
// founder = star burst. enamel = [light, dark] field colour. num = numeral on the scroll under the emblem.
export const BADGE_ART = {
  founder: { tier: 'founder', enamel: ['#3B2A5C', '#0E0A18'], glyph: 'anvil' },
  hatch: { tier: 'bronze', enamel: ['#33B3A6', '#06302E'], glyph: 'egg' },
  firstwin: { tier: 'bronze', enamel: ['#E0474C', '#5A0E14'], glyph: 'swords' },
  streak7: { tier: 'silver', enamel: ['#FF8A3D', '#6E1E05'], glyph: 'flame', num: '7' },
  breeder: { tier: 'bronze', enamel: ['#F0679A', '#5E1030'], glyph: 'hearts' },
  bloodline: { tier: 'silver', enamel: ['#2FC3B4', '#073D3B'], glyph: 'helix' },
  lvl10: { tier: 'bronze', enamel: ['#5FD68F', '#0D4A28'], glyph: 'sprout', num: '10' },
  found: { tier: 'bronze', enamel: ['#3C6FD8', '#0A1A45'], glyph: 'lantern' },
  arena25: { tier: 'silver', enamel: ['#3E9BEA', '#082A52'], glyph: 'arena', num: '25' },
  tourney: { tier: 'bronze', enamel: ['#9B6BFF', '#2A0F66'], glyph: 'ticket' },
  streak30: { tier: 'gold', enamel: ['#FF6A3D', '#5A1004'], glyph: 'rings', num: '30' },
  lvl25: { tier: 'silver', enamel: ['#3FC47A', '#08391D'], glyph: 'branch', num: '25' },
  crowned: { tier: 'gold', enamel: ['#8A3FE0', '#22073F'], glyph: 'crown' },
  lvl50: { tier: 'gold', enamel: ['#2EAF6A', '#062A16'], glyph: 'tree', num: '50' },
  legend: { tier: 'gold', enamel: ['#2C3E78', '#070B1C'], glyph: 'star' },
  mourner: { tier: 'silver', enamel: ['#5B6A8C', '#12162A'], glyph: 'candle' },
};
const TIER_METAL = { bronze: 'bronze', silver: 'silver', gold: 'gold', founder: 'gold' };

// Emblems, drawn on a 100 x 100 medal centred at (50, 48). Filled shapes take the metal; d = dark detail lines.
const G = {
  egg: { f: 'M50 27c-9.5 0-17 13.5-17 24.5a17 17 0 0 0 34 0C67 40.5 59.5 27 50 27z', d: 'M34.5 48l6 4 5-6 5 6 5-6 5 6 5.5-4' },
  swords: { f: [-38, 38].map(a => `<g transform="rotate(${a} 50 50)"><path d="M46.6 33L50 22.5l3.4 10.5v26h-6.8z"/><path d="M39 58.5h22a2 2 0 0 1 0 4H39a2 2 0 0 1 0-4z"/><rect x="47.9" y="62.5" width="4.2" height="9.5" rx="1.2"/><circle cx="50" cy="74.6" r="3.3"/></g>`).join(''), raw: true, d: '' },
  flame: { f: 'M50 24c2.5 8.5 15 13 15 27a15 15 0 0 1-30 0c0-7 4.5-10.5 7-15 2 3.5 4.5 5 7 5.5 0-6-1.5-11 1-17.5z', d: 'M50 71a7.5 7.5 0 0 1-7.5-7.5c0-4.5 3.5-6.5 5-10 1 2.6 3 3.8 4.6 4.1.2-2.6 1-4.6 2.4-6.1 1.4 3.2 3 5.8 3 10.2A7.5 7.5 0 0 1 50 71z' },
  hearts: { f: 'M42 62s-13-7.5-13-16.5a7 7 0 0 1 13-3.5 7 7 0 0 1 13 3.5C55 54.5 42 62 42 62zM58 70s-13-7.5-13-16.5a7 7 0 0 1 13-3.5 7 7 0 0 1 13 3.5C71 62.5 58 70 58 70z', d: 'M33 44.5a4 4 0 0 1 4-4' },
  helix: { stroke: 'M40 26c0 8 20 12 20 22S40 62 40 70M60 26c0 8-20 12-20 22s20 14 20 22', d: 'M42.5 31.5h15M45 37.5h10M45 58.5h10M42.5 64.5h15', w: 4.4 },
  sprout: { f: 'M48.5 72V52h3v20zM50 54c-1-9-8-15-18-15 0 10 7 16 18 15zM51 50c0-10 7-17 17-17 0 11-7 17-17 17z', d: 'M50 53c-5-3-9-7-12-10M51.5 49c4-3 8-7 11-11' },
  lantern: { f: 'M44 30h12l2 4H42zM40 35h20v3H40zM40 62h20v3H40zM42 66h16l-1.5 5h-13z', glow: 'M42.5 38.5h15v23h-15z', ring: 'M45 30a5 5 0 0 1 10 0', d: 'M50 38.5v23M42.5 50h15' },
  arena: { f: 'M28 70V44c0-6 10-11 22-11s22 5 22 11v26zm6-5h6v-8a3 3 0 0 0-6 0zm13 0h6v-8a3 3 0 0 0-6 0zm13 0h6v-8a3 3 0 0 0-6 0zM34 49h6v-3a3 3 0 0 0-6 0zm13 0h6v-3a3 3 0 0 0-6 0zm13 0h6v-3a3 3 0 0 0-6 0z', evenodd: true, d: 'M28 52.5h44M30 40.5c6 3 34 3 40 0' },
  ticket: { f: 'M27 37h46v8a5 5 0 0 0 0 10v8H27v-8a5 5 0 0 0 0-10zM50 41.5l2.5 5.2 5.7.8-4.1 4 1 5.6-5.1-2.7-5.1 2.7 1-5.6-4.1-4 5.7-.8z', evenodd: true, d: 'M38 39v22' },
  rings: { stroke: 'M53 50a11 11 0 1 1-22 0 11 11 0 0 1 22 0zM69 50a11 11 0 1 1-22 0 11 11 0 0 1 22 0z', w: 5, d: '' },
  branch: { f: 'M49 74c1-14 0-28-1-44h3c1 16 2 30 1 44zM49 62c-8 1-14-3-17-10 8-1 14 3 17 10zM51 55c8 0 14-5 16-12-8 0-14 5-16 12zM49 48c-7 0-12-4-14-11 7 0 12 4 14 11zM51 41c6-1 10-6 11-12-7 1-11 6-11 12zM49.5 34c-3-3-4-7-3-11 4 2 5 6 3 11z', d: '' },
  crown: { f: 'M28 40l11 9 11-17 11 17 11-9-5 26H33zM33 68h34v5H33z', gems: [[50, 29, 3.2], [28, 39, 2.6], [72, 39, 2.6]], d: 'M36 58h28' },
  tree: { f: 'M47.5 74V58h5v16zM50 24c9 0 15 6 15 12 5 2 8 6 8 11 0 7-6 12-13 12H40c-7 0-13-5-13-12 0-5 3-9 8-11 0-6 6-12 15-12z', d: 'M50 59v-8l-6-5M50 54l6-6M38 74h24' },
  star: { f: 'M50 22l7.6 17.4 18.9 1.8-14.3 12.6 4.2 18.6L50 62.6l-16.4 9.8 4.2-18.6-14.3-12.6 18.9-1.8z', d: 'M50 22v40.6M23.5 41.2L50 52M76.5 41.2L50 52M33.6 72.4L50 52M66.4 72.4L50 52' },
  candle: { f: 'M43 46h14v24H43zM38 70h24v4H38z', flame: 'M50 27c2 5 6 7.5 6 12a6 6 0 0 1-12 0c0-4.5 4-7 6-12z', d: 'M47 46v24' },
  anvil: { f: 'M27 40h40c0 5-4 8-11 9v6h7v6H37v-6h7v-6c-9-1-14-4-17-9zM67 40h6c0 3-2 5-6 5z', spark: 'M66 22l2 6 6 2-6 2-2 6-2-6-6-2 6-2z M38 26l1.2 3.4 3.4 1.2-3.4 1.2L38 35.2l-1.2-3.4-3.4-1.2 3.4-1.2z', d: 'M33 44h28' },
};

const hexPts = r => Array.from({ length: 6 }, (_, i) => { const a = Math.PI / 3 * i - Math.PI / 2; return `${(50 + r * Math.cos(a)).toFixed(2)},${(48 + r * Math.sin(a)).toFixed(2)}`; }).join(' ');
const shape = (tier, r, fill, extra = '') => tier === 'silver'
  ? `<polygon points="${hexPts(r * 1.1)}" fill="${fill}" stroke-linejoin="round" ${extra}/>`
  : `<circle cx="50" cy="48" r="${r}" fill="${fill}" ${extra}/>`;

function laurel(m) {
  let out = '';
  for (const sd of [-1, 1]) for (let i = 0; i < 7; i++) {
    const th = (28 + i * 19) * Math.PI / 180, R = 43.5, x = 50 + sd * R * Math.sin(th), y = 48 + R * Math.cos(th);
    const ang = Math.atan2(-Math.sin(th), sd * Math.cos(th)) * 180 / Math.PI + sd * 22;
    out += `<ellipse cx="${x.toFixed(2)}" cy="${y.toFixed(2)}" rx="6" ry="2.5" transform="rotate(${ang.toFixed(1)} ${x.toFixed(2)} ${y.toFixed(2)})" fill="url(#kxm-${m})" stroke="#000" stroke-opacity=".4" stroke-width=".6"/>`;
  }
  return out + `<path d="M44 89.5l6-3 6 3" fill="none" stroke="url(#kxm-${m})" stroke-width="2.4" stroke-linecap="round"/>`;
}
const burst = (m, n = 16) => `<polygon points="${Array.from({ length: n * 2 }, (_, i) => { const a = i * Math.PI / n, R = i % 2 ? 37 : (i % 4 ? 47 : 49.5); return `${(50 + R * Math.sin(a)).toFixed(2)},${(48 - R * Math.cos(a)).toFixed(2)}`; }).join(' ')}" fill="url(#kxm-${m})" stroke="#000" stroke-opacity=".45" stroke-width=".6" stroke-linejoin="round"/>`;

function emblem(gl, m, on) {
  const fill = on ? `url(#kxm-${m})` : '#2A2F37', edge = on ? '#000' : '#000', dark = on ? 'rgba(20,10,0,.55)' : 'rgba(0,0,0,.5)';
  let s = '';
  // the emblem is raised: a dark shadow copy offset down-right, then the metal, then a thin highlight
  const body = (f, extra = '') => gl.raw ? `<g ${extra}>${f}</g>` : `<path d="${f}" ${gl.evenodd ? 'fill-rule="evenodd"' : ''} ${extra}/>`;
  if (gl.stroke) {
    s += `<path d="${gl.stroke}" fill="none" stroke="#000" stroke-opacity=".5" stroke-width="${gl.w}" stroke-linecap="round" transform="translate(.9 1.4)"/>`;
    s += `<path d="${gl.stroke}" fill="none" stroke="${on ? `url(#kxm-${m})` : '#353B45'}" stroke-width="${gl.w}" stroke-linecap="round"/>`;
    s += `<path d="${gl.stroke}" fill="none" stroke="#fff" stroke-opacity="${on ? '.35' : '.06'}" stroke-width=".8" stroke-linecap="round" transform="translate(-.5 -.6)"/>`;
  }
  if (gl.f) {
    s += body(gl.f, `fill="#000" fill-opacity=".5" transform="translate(.9 1.4)"`);
    if (gl.glow) s += `<path d="${gl.glow}" fill="${on ? 'url(#kx-glow)' : '#1A1D22'}"/>`;
    s += body(gl.f, `fill="${fill}" stroke="${edge}" stroke-opacity=".45" stroke-width=".7"`);
  }
  if (gl.ring) s += `<path d="${gl.ring}" fill="none" stroke="${on ? `url(#kxm-${m})` : '#353B45'}" stroke-width="2.4"/>`;
  if (gl.flame) s += `<path d="${gl.flame}" fill="${on ? 'url(#kx-fire)' : '#2A2F37'}" stroke="#000" stroke-opacity=".35" stroke-width=".6"/>`;
  if (gl.spark) s += `<path d="${gl.spark}" fill="${on ? '#FFF6CC' : '#2A2F37'}" ${on ? 'filter="url(#kx-bloom)"' : ''}/>`;
  if (gl.gems) s += gl.gems.map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${on ? 'url(#kx-ruby)' : '#23272E'}" stroke="#000" stroke-opacity=".5" stroke-width=".5"/><circle cx="${x - r * 0.35}" cy="${y - r * 0.35}" r="${r * 0.3}" fill="#fff" opacity="${on ? '.8' : '.08'}"/>`).join('');
  if (gl.d) s += `<path d="${gl.d}" fill="none" stroke="${dark}" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"/>`;
  return s;
}

/** One badge medallion as an <svg>. on = earned. */
export function badgeSvg(id, { on = true, size = 64, cls = '' } = {}) {
  const a = BADGE_ART[id]; if (!a) return '';
  const tier = a.tier, m = on ? TIER_METAL[tier] : 'dark', T = tier === 'founder' ? 'bronze' : tier;
  let s = '';
  if (tier === 'gold') s += on ? laurel(m) : laurel('dark');
  if (tier === 'founder') s += burst(m);
  // rim, bevel, enamel field
  s += shape(T, 36, `url(#kxm-${m})`, 'stroke="#000" stroke-opacity=".55" stroke-width=".8"');
  s += shape(T, 32.6, `url(#kxm-${m}-r)`);
  s += shape(T, 29.4, on ? `url(#kxe-${id})` : 'url(#kxe-off)', 'stroke="#000" stroke-opacity=".6" stroke-width="1"');
  // fine guilloche rings in the enamel
  s += `<g clip-path="url(#kxc-${T === 'silver' ? 'hex' : 'circ'})" opacity="${on ? '.16' : '.07'}" fill="none" stroke="#fff" stroke-width=".35">${[8, 12, 16, 20, 24, 28].map(r => `<circle cx="50" cy="48" r="${r}"/>`).join('')}</g>`;
  s += emblem(G[a.glyph], m, on);
  if (a.num) s += `<g><path d="M33 72h34l-3 5 3 5H33l3-5z" fill="url(#kxm-${m})" stroke="#000" stroke-opacity=".5" stroke-width=".7"/><text x="50" y="80.3" text-anchor="middle" font-family="Oxanium,Inter,sans-serif" font-weight="800" font-size="9.5" fill="${on ? '#2A1600' : '#4A505A'}" letter-spacing=".5">${a.num}</text></g>`;
  // gloss across the top of the field
  if (on) s += `<g clip-path="url(#kxc-${T === 'silver' ? 'hex' : 'circ'})"><ellipse cx="44" cy="28" rx="30" ry="15" fill="url(#kx-gloss)"/></g>`;
  return `<svg class="kx-badge ${cls}" viewBox="0 0 100 100" width="${size}" height="${size}" aria-hidden="true">${s}</svg>`;
}

/* ---------------- ribbons ---------------- */
// Stripes from the left edge to the centre (mirrored), as [colour, width] on a 70 wide bar. Centre is the last item.
export const RIBBON_ART = {
  legend: { s: [['#FFF1C4', 3], ['#E9B43A', 12], ['#FFF6D8', 2], ['#C98A12', 4], ['#F7CF5C', 6], ['#FFFFFF', 2]], device: 'laurel' },
  champion: { s: [['#FFC83D', 4], ['#4B1F8C', 11], ['#FFC83D', 3], ['#6A32B8', 9], ['#FFD86B', 4]], device: 'crown' },
  defender: { s: [['#4B1F8C', 3], ['#F2B632', 13], ['#FFFFFF', 2], ['#F2B632', 5], ['#4B1F8C', 6], ['#FFFFFF', 2]] },
  conqueror: { s: [['#14090A', 3], ['#A3161E', 12], ['#E8B33A', 1.5], ['#A3161E', 6], ['#14090A', 6.5], ['#E8B33A', 2]] },
  deathsdoor: { s: [['#E8E2D6', 2], ['#0E0E10', 15], ['#E8E2D6', 1.5], ['#0E0E10', 8], ['#D11F2A', 4]] },
  laststand: { s: [['#120809', 2], ['#D9262F', 10], ['#FFFFFF', 4], ['#D9262F', 6], ['#FFFFFF', 3], ['#D9262F', 5]] },
  ironwill: { s: [['#2B3138', 3], ['#59636F', 12], ['#C8D0D9', 3], ['#59636F', 5], ['#2B3138', 3], ['#E3E8EE', 2]] },
  contender: { s: [['#FFC83D', 2], ['#1650C8', 14], ['#FFFFFF', 2], ['#1650C8', 6], ['#FFC83D', 6]] },
  underdog: { s: [['#FFFFFF', 2], ['#1E8C47', 12], ['#FFFFFF', 3], ['#1E8C47', 4], ['#0E4A26', 7], ['#FFFFFF', 2]] },
  grudge: { s: [['#2B1030', 3], ['#B52E83', 13], ['#2B1030', 2], ['#B52E83', 6], ['#F3A6D2', 3], ['#2B1030', 3]] },
  arena: { s: [['#0B3E8A', 3], ['#2A86E8', 12], ['#FFFFFF', 3], ['#2A86E8', 5], ['#0B3E8A', 4], ['#FFFFFF', 3]] },
  veteran: { s: [['#3A2C18', 3], ['#7A6040', 11], ['#D6B887', 4], ['#7A6040', 5], ['#3A2C18', 3], ['#D6B887', 4]] },
  elder: { s: [['#1C1440', 3], ['#4A3A9A', 12], ['#B9A7FF', 3], ['#4A3A9A', 6], ['#E6DEFF', 2], ['#4A3A9A', 4]] },
  homecoming: { s: [['#5A3600', 3], ['#C98A12', 11], ['#FFE6A8', 4], ['#C98A12', 6], ['#5A3600', 2], ['#FFE6A8', 4]] },
  victory: { s: [['#0B3E8A', 2], ['#4FA3F7', 14], ['#FFFFFF', 3], ['#4FA3F7', 9], ['#FFFFFF', 2]] },
};

const STAR = 'M0-4.2l1.2 2.6 2.8.3-2.1 1.9.6 2.8L0 2l-2.5 1.4.6-2.8L-4-1.3l2.8-.3z';
function stripesOf(id) {
  const a = RIBBON_ART[id]; if (!a) return [];
  const half = a.s, total = half.reduce((t, x) => t + x[1], 0) * 2 - half[half.length - 1][1];
  const k = 70 / total, out = []; let x = 0;
  const seq = [...half, ...half.slice(0, -1).reverse()];
  for (const [c, w] of seq) { out.push([c, x, w * k]); x += w * k; }
  return out;
}

/** One ribbon bar as SVG markup (no outer <svg>), drawn at 70 x 20 from (0, 0). stars = tier devices. */
export function ribbonBody(id, stars = 0, { legacy = false } = {}) {
  const a = RIBBON_ART[id]; if (!a) return '';
  let s = `<g clip-path="url(#kxc-rib)">`;
  s += stripesOf(id).map(([c, x, w]) => `<rect x="${x.toFixed(2)}" y="0" width="${(w + 0.05).toFixed(2)}" height="20" fill="${c}"/>`).join('');
  s += `<rect width="70" height="20" fill="url(#kx-weave)"/><rect width="70" height="20" fill="url(#kx-satin)"/>`;
  if (legacy) s += `<rect width="70" height="20" fill="#0B0D10" opacity=".45"/>`;
  s += `</g><rect x=".4" y=".4" width="69.2" height="19.2" rx="1.6" fill="none" stroke="#000" stroke-opacity=".7" stroke-width=".8"/><rect x="1.2" y="1.2" width="67.6" height="17.6" rx="1" fill="none" stroke="#fff" stroke-opacity=".18" stroke-width=".6"/>`;
  // devices: crown for the champion, laurel for legends and legacy marks, struck stars for tiers
  const dev = legacy ? 'oak' : a.device;
  if (dev === 'crown') s += `<g transform="translate(35 10.3)"><path d="M-6.5-3.2l3.2 2.6L0-5l3.3 4.4 3.2-2.6-1.5 7.4h-10z" fill="url(#kxm-gold)" stroke="#3A2200" stroke-width=".6"/><circle cy="-5" r="1" fill="#E03A4A"/></g>`;
  if (dev === 'laurel' || dev === 'oak') {
    const m = dev === 'oak' ? 'bronze' : 'gold';
    s += `<g transform="translate(35 10)" fill="url(#kxm-${m})" stroke="#2A1600" stroke-width=".4">${[-1, 1].map(d => [0, 1, 2].map(i => `<ellipse cx="${d * (2.6 + i * 2.2)}" cy="${1.6 - i * 1.4}" rx="2" ry=".9" transform="rotate(${d * (35 + i * 18)} ${d * (2.6 + i * 2.2)} ${1.6 - i * 1.4})"/>`).join('')).join('')}<circle r="1.4"/></g>`;
  }
  if (stars > 0 && !legacy) {
    const n = Math.min(stars, 3), gap = 13, x0 = 35 - ((n - 1) * gap) / 2, m = stars >= 2 ? 'gold' : 'silver';
    const shift = dev ? 14 : 0;
    s += Array.from({ length: n }, (_, i) => `<path d="${STAR}" transform="translate(${dev ? 35 + shift * (i % 2 ? 1 : -1) * (1 + Math.floor(i / 2)) : x0 + i * gap} 10.2) scale(1.2)" fill="url(#kxm-${m})" stroke="#1A1000" stroke-width=".55"/>`).join('');
  }
  return s;
}

/** One ribbon bar as an <svg> element. */
export function ribbonSvg(id, stars = 0, { legacy = false, cls = '' } = {}) {
  return `<svg class="kx-rib ${cls}${legacy ? ' legacy' : ''}" viewBox="0 0 70 20" preserveAspectRatio="none" aria-hidden="true">${ribbonBody(id, stars, { legacy })}</svg>`;
}

/* ---------------- shared defs ---------------- */
export function honorDefs() {
  let d = '';
  for (const [k, c] of Object.entries(METAL)) d += metalGrad(`kxm-${k}`, c) + metalGrad(`kxm-${k}-r`, c, true);
  for (const [k, a] of Object.entries(BADGE_ART)) d += `<radialGradient id="kxe-${k}" cx=".38" cy=".3" r=".85"><stop offset="0" stop-color="${a.enamel[0]}"/><stop offset=".55" stop-color="${mix(a.enamel[0], a.enamel[1], 0.5)}"/><stop offset="1" stop-color="${a.enamel[1]}"/></radialGradient>`;
  d += `<radialGradient id="kxe-off" cx=".38" cy=".3" r=".85"><stop offset="0" stop-color="#1F232A"/><stop offset="1" stop-color="#0E1013"/></radialGradient>`;
  d += `<linearGradient id="kx-gloss" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".42"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>`;
  d += `<linearGradient id="kx-fire" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#FF4A10"/><stop offset=".55" stop-color="#FFB23F"/><stop offset="1" stop-color="#FFF6CC"/></linearGradient>`;
  d += `<radialGradient id="kx-glow" cx=".5" cy=".5" r=".6"><stop offset="0" stop-color="#FFF6CC"/><stop offset=".5" stop-color="#FFC24A"/><stop offset="1" stop-color="#C96A08"/></radialGradient>`;
  d += `<radialGradient id="kx-ruby" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#FF8A95"/><stop offset=".5" stop-color="#D3172B"/><stop offset="1" stop-color="#5A0410"/></radialGradient>`;
  d += `<filter id="kx-bloom" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="1.2" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>`;
  d += `<clipPath id="kxc-circ"><circle cx="50" cy="48" r="29.4"/></clipPath><clipPath id="kxc-hex"><polygon points="${hexPts(29.4 * 1.1)}"/></clipPath><clipPath id="kxc-rib"><rect width="70" height="20" rx="1.8"/></clipPath>`;
  // grosgrain: fine vertical ribs with a faint cross weave
  d += `<pattern id="kx-weave" width="1.4" height="1.4" patternUnits="userSpaceOnUse"><rect width=".7" height="1.4" fill="#000" opacity=".16"/><rect y=".7" width="1.4" height=".35" fill="#fff" opacity=".05"/></pattern>`;
  d += `<linearGradient id="kx-satin" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".38"/><stop offset=".22" stop-color="#fff" stop-opacity=".08"/><stop offset=".5" stop-color="#fff" stop-opacity="0"/><stop offset=".8" stop-color="#000" stop-opacity=".12"/><stop offset="1" stop-color="#000" stop-opacity=".42"/></linearGradient>`;
  d += `<linearGradient id="kx-drape" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#000" stop-opacity=".35"/><stop offset=".25" stop-color="#fff" stop-opacity=".22"/><stop offset=".5" stop-color="#fff" stop-opacity=".04"/><stop offset=".8" stop-color="#000" stop-opacity=".12"/><stop offset="1" stop-color="#000" stop-opacity=".4"/></linearGradient>`;
  return d;
}
function mix(a, b, t) { const p = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)); const x = p(a), y = p(b); return '#' + x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join(''); }

let defsOn = false;
/** Put the shared defs in the page once (a zero-size SVG, not display:none, so every browser paints the gradients). */
export function ensureDefs() {
  if (defsOn || typeof document === 'undefined') return; defsOn = true;
  const d = document.createElement('div');
  d.innerHTML = `<svg width="0" height="0" style="position:absolute;width:0;height:0;overflow:hidden" aria-hidden="true" focusable="false"><defs>${honorDefs()}</defs></svg>`;
  document.body.prepend(d.firstChild);
}

/** A full medal for a ribbon: the ribbon draped and folded to a point, with a struck medallion hanging below.
 *  Used when a Kino earns a ribbon and in the ribbon detail card. rank sets the metal. */
export function medalSvg(id, rank = 0, stars = 0, { size = 120 } = {}) {
  const a = RIBBON_ART[id]; if (!a) return '';
  const m = rank >= 85 ? 'gold' : rank >= 55 ? 'silver' : 'bronze', dev = a.device;
  const drape = 'M15 0h40v34L35 46 15 34z';
  const main = [...a.s].sort((x, y) => y[1] - x[1])[0][0];
  let s = `<defs><radialGradient id="kxme-${id}" cx=".38" cy=".3" r=".9"><stop offset="0" stop-color="${mix(main, '#ffffff', 0.15)}"/><stop offset=".6" stop-color="${main}"/><stop offset="1" stop-color="${mix(main, '#000000', 0.6)}"/></radialGradient><clipPath id="kxmc-${id}"><circle r="14.4"/></clipPath></defs><clipPath id="kxd-${id}"><path d="${drape}"/></clipPath><g clip-path="url(#kxd-${id})"><g transform="translate(15 0) scale(${40 / 70} 2.4)">${stripesOf(id).map(([c, x, w]) => `<rect x="${x.toFixed(2)}" width="${(w + 0.05).toFixed(2)}" height="20" fill="${c}"/>`).join('')}<rect width="70" height="20" fill="url(#kx-weave)"/></g>`;
  s += `<rect x="15" width="40" height="48" fill="url(#kx-drape)"/><path d="M15 34l20 12 20-12" fill="none" stroke="#000" stroke-opacity=".35" stroke-width="2"/></g>`;
  s += `<path d="${drape}" fill="none" stroke="#000" stroke-opacity=".6" stroke-width=".7"/>`;
  // jump ring and medallion
  s += `<circle cx="35" cy="48.5" r="3.2" fill="none" stroke="url(#kxm-${m})" stroke-width="1.8"/>`;
  s += `<g transform="translate(35 70)"><circle r="19" fill="url(#kxm-${m})" stroke="#000" stroke-opacity=".55" stroke-width=".7"/><circle r="16.6" fill="url(#kxm-${m}-r)"/><circle r="14.4" fill="url(#kxme-${id})" stroke="#000" stroke-opacity=".5" stroke-width=".7"/>`;
  s += `<g fill="none" stroke="#fff" stroke-opacity=".14" stroke-width=".35">${[5, 8, 11].map(r => `<circle r="${r}"/>`).join('')}</g>`;
  if (dev === 'crown') s += `<g transform="scale(1.7) translate(0 1)"><path d="M-6.5-3.2l3.2 2.6L0-5l3.3 4.4 3.2-2.6-1.5 7.4h-10z" fill="url(#kxm-${m})" stroke="#2A1600" stroke-width=".5"/><circle cy="-5" r="1" fill="url(#kx-ruby)"/></g>`;
  else if (dev === 'laurel') s += `<g transform="scale(1.6)"><path d="${STAR}" transform="scale(1.1)" fill="url(#kxm-${m})" stroke="#2A1600" stroke-width=".4"/>${[-1, 1].map(d => [0, 1, 2].map(i => `<ellipse cx="${d * (5.2 + i * 0.8)}" cy="${3 - i * 2.6}" rx="1.8" ry=".8" transform="rotate(${d * (70 - i * 25)} ${d * (5.2 + i * 0.8)} ${3 - i * 2.6})" fill="url(#kxm-${m})"/>`).join('')).join('')}</g>`;
  else s += `<path d="${STAR}" transform="scale(2.5)" fill="url(#kxm-${m})" stroke="#2A1600" stroke-width=".35"/>`;
  s += `<ellipse cx="-5" cy="-9" rx="11" ry="6" fill="url(#kx-gloss)" clip-path="url(#kxmc-${id})"/></g>`;
  if (stars > 0) { const L = Math.min(stars, 3); s += Array.from({ length: L }, (_, i) => `<path d="${STAR}" transform="translate(${35 + (i - (L - 1) / 2) * 10} 22) scale(1.15)" fill="url(#kxm-gold)" stroke="#1A1000" stroke-width=".5"/>`).join(''); }
  return `<svg class="kx-medal" viewBox="0 0 70 92" width="${size * 70 / 92}" height="${size}" aria-hidden="true">${s}</svg>`;
}
