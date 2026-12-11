// @ts-nocheck
// Layered 2D creature art. Today each layer is vector art (body, pattern, tail, wings, horns, crest,
// breath, battle scars, care state). When the matching-pose Flow cutouts are ready, list them in CUTOUTS
// and they replace the vector body layer while the gene and state layers keep drawing on top.
import { SP } from '../game/data';
import { expr, eggPct } from '../game/engine';
import { kinoColor } from '../game/color';
import MODELS3D_LIST from './public/art/kino3d/index.json';

/** Realistic Kino art from Google Flow: one transparent WebP per kind and age (0 hatchling, 1 young, 2 elder),
 *  each a square with the feet at the bottom edge. Missing entries fall back to the drawn Kino. */
const KINDS = ['ember', 'moss', 'pud', 'air'];
export const CUTOUTS: Record<string, string> = {};
for (const k of KINDS) for (const s of [0, 1, 2]) CUTOUTS[k + ':' + s] = `/art/kinos/${k}-${s}.webp`;
/** Height of the Kino in the 200-wide scene box for each age, so an elder towers over a hatchling. */
const ART_H = [126, 154, 182];
/** Kinos rendered by Flow standing in the studio (home screen, close-up, photos). Cropped 800x660, feet near the bottom. */
export function stagePhoto(sp, stage) { return `/art/stage/${sp}-${Math.min(2, stage)}.webp`; }
/** Fight stance renders, facing right, Kino centered in a 520x560 crop. The rival is mirrored. */
export function fightPhoto(sp, stage) { return `/art/fight/${sp}-${Math.min(2, stage)}.webp`; }
/* ---- Final Kino art: one dark-studio 16:9 still per growth form, plus Flow video clips where made. ----
 * A form is kind + branch + level band, so a Kino visibly grows between the big evolutions:
 * hatchling Lv1, young Lv5 and Lv15, elder Lv30, Lv40 and the Lv50 legend. */
const BRANCHES = ['fierce', 'gentle', 'wild'];
const BANDS = { 1: [5, 15], 2: [30, 40, 50] };
/** Forms that have a new still in /art/kino2. Missing forms fall back to the interim art. */
export const FORMS = new Set<string>([
  ...KINDS.flatMap(k => [`${k}-base-1`, ...BRANCHES.flatMap(b => [5, 15, 30, 40, 50].map(l => `${k}-${b}-${l}`))]),
]);
/** Bump when clip files or how they are served change: Cloudflare caches /art by full URL, so a new
 *  query string makes every phone and every Cloudflare edge fetch the clips fresh. */
export const MEDIA_V = 3;
/** iPhone, iPad (iPadOS reports a Mac with touch) and iPod. */
export const IOS = typeof navigator !== 'undefined' && (/iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1));
/** Flow clips per form, /art/clips/<form>-<clip>.mp4. idle loops; attack plays once in fights. */
export const CLIPS: Record<string, string[]> = { 'air-base-1': ['idle', 'ko'], 'air-fierce-15': ['idle', 'ko'], 'air-fierce-30': ['idle'], 'air-fierce-40': ['idle'], 'air-fierce-5': ['idle', 'ko'], 'air-fierce-50': ['idle'], 'air-gentle-15': ['idle', 'ko'], 'air-gentle-30': ['idle'], 'air-gentle-40': ['idle'], 'air-gentle-5': ['idle', 'ko'], 'air-gentle-50': ['idle'], 'air-wild-15': ['idle', 'ko'], 'air-wild-30': ['idle'], 'air-wild-40': ['idle'], 'air-wild-5': ['idle', 'ko'], 'air-wild-50': ['idle'], 'ember-base-1': ['idle', 'ko'], 'ember-fierce-15': ['idle', 'ko'], 'ember-fierce-30': ['idle'], 'ember-fierce-40': ['idle'], 'ember-fierce-5': ['idle', 'ko'], 'ember-fierce-50': ['idle'], 'ember-gentle-15': ['idle', 'ko'], 'ember-gentle-30': ['idle'], 'ember-gentle-40': ['idle'], 'ember-gentle-5': ['idle', 'ko'], 'ember-gentle-50': ['idle'], 'ember-wild-15': ['idle', 'ko'], 'ember-wild-30': ['idle'], 'ember-wild-40': ['idle'], 'ember-wild-5': ['idle', 'ko'], 'ember-wild-50': ['idle'], 'moss-base-1': ['idle', 'ko'], 'moss-fierce-15': ['idle', 'ko'], 'moss-fierce-30': ['idle'], 'moss-fierce-40': ['idle'], 'moss-fierce-5': ['idle', 'ko'], 'moss-fierce-50': ['idle'], 'moss-gentle-15': ['idle', 'ko'], 'moss-gentle-30': ['idle'], 'moss-gentle-40': ['idle'], 'moss-gentle-5': ['idle', 'ko'], 'moss-gentle-50': ['idle'], 'moss-wild-15': ['idle', 'ko'], 'moss-wild-30': ['idle'], 'moss-wild-40': ['idle'], 'moss-wild-5': ['idle', 'ko'], 'moss-wild-50': ['idle'], 'pud-base-1': ['idle', 'ko'], 'pud-fierce-15': ['idle', 'ko'], 'pud-fierce-30': ['idle'], 'pud-fierce-40': ['idle'], 'pud-fierce-5': ['idle', 'ko'], 'pud-fierce-50': ['idle'], 'pud-gentle-15': ['idle', 'ko'], 'pud-gentle-30': ['idle'], 'pud-gentle-40': ['idle'], 'pud-gentle-5': ['idle', 'ko'], 'pud-gentle-50': ['idle'], 'pud-wild-15': ['idle', 'ko'], 'pud-wild-30': ['idle'], 'pud-wild-40': ['idle'], 'pud-wild-5': ['idle', 'ko'], 'pud-wild-50': ['idle'] };
export function formKey(k) {
  const st = Math.min(2, k.stage || 0), lv = k.lvl || 1;
  if (!st || !k.branch) return `${k.sp}-base-1`;
  const band = BANDS[st].filter(b => lv >= b).pop() || BANDS[st][0];
  return `${k.sp}-${k.branch}-${band}`;
}
/** Still image for a Kino: the new form still when there is one, else the interim stage photo. */
/** The CSS filter that a Kino's color genes put on its art ('' when its color is natural and plain). */
export function tintOf(k) { if (!k) return ''; try { return (k.tint || kinoColor(k)).filter || ''; } catch { return ''; } }
/** style="filter:…" for a still picture of a Kino, so portraits match its clip. */
export function tintAttr(k) { const t = tintOf(k); return t ? ` style="filter:${t}"` : ''; }
export function kinoStill(k) { const f = formKey(k); return FORMS.has(f) ? `/art/kino2/${f}.webp` : stagePhoto(k.sp, k.stage); }
/** Animated 3D models (Meshy), /art/kino3d/<form>.glb. Value is the rig type, which picks the shared clip library.
 *  Forms not listed keep their still. Filled from art/kino3d/index.json at build time (see MODELS3D_LIST). */
export const MODELS3D: Record<string, 'quad' | 'biped'> = MODELS3D_LIST as any;
const can3D = (() => { try { if (localStorage.getItem('kinorix-3d') === 'off') return false; const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch { return false; } })();
/** Swap every 3D placeholder under `root` for a live model once it has loaded. The still stays if anything fails. */
export function upgrade3D(root: ParentNode = document) {
  const hosts = [...root.querySelectorAll('.k3d-host:not([data-m])')] as HTMLElement[];
  if (!hosts.length) return;
  import('./kino3d').then(({ mountKino }) => {
    for (const h of hosts) {
      h.dataset.m = '1';
      let fx = []; try { fx = JSON.parse(h.dataset.fx || '[]'); } catch { /* none */ }
      mountKino(h, { form: h.dataset.form, rig: h.dataset.rig, clip: h.dataset.clip, turn: +h.dataset.turn, kind: h.dataset.kind, fx, t0: +h.dataset.t0 || 0, glow: h.dataset.glow || '' })
        .then(ctl => { if (ctl && h.previousElementSibling) (h.previousElementSibling as HTMLElement).style.visibility = 'hidden'; })
        .catch(() => {});
    }
  }).catch(() => {});
}
const esc3 = (x: string) => x.replace(/&/g, '&amp;').replace(/"/g, '&quot;');
const role3D = (h: Element) => /duel-me/.test(h.className) ? 'me' : /duel-op/.test(h.className) ? 'op' : 'stage';
/** Live 3D Kinos inside `root`, to keep across a re-render (see reuse3D). */
export function grab3D(root: ParentNode): HTMLElement[] { return [...root.querySelectorAll('.k3d-host[data-m]')].filter((h: any) => h.__k3d) as HTMLElement[]; }
/** After `root` is re-rendered, put the still-running 3D Kinos back in place of their new empty hosts (same form, same
 *  role) instead of loading them again: no pop-in between fight phases, and effects carry on. Takes the new markup's
 *  classes (CSS lunges restart), clip, glow and effects. */
export function reuse3D(old: HTMLElement[], root: ParentNode) {
  const used = new Set();
  for (const h of [...root.querySelectorAll('.k3d-host:not([data-m])')] as HTMLElement[]) {
    const o = old.find(x => !used.has(x) && x.dataset.form === h.dataset.form && role3D(x) === role3D(h)); if (!o) continue;
    used.add(o); const ctl = (o as any).__k3d;
    o.className = h.className + ' k3d-on'; o.setAttribute('style', h.getAttribute('style') || '');
    o.style.animation = 'none'; void o.offsetWidth; o.style.animation = ''; // restart lunges/hops
    for (const k of ['clip', 'glow', 'fx', 't0']) { if (h.dataset[k] != null) o.dataset[k] = h.dataset[k]; else delete o.dataset[k]; }
    h.replaceWith(o); if (o.previousElementSibling) (o.previousElementSibling as HTMLElement).style.visibility = 'hidden';
    ctl.set(h.dataset.clip); ctl.glow(h.dataset.glow || '');
    if (h.dataset.fx) { try { ctl.fx(JSON.parse(h.dataset.fx), +h.dataset.t0 || Date.now()); } catch { /* none */ } }
  }
}
export function hasClip(k, clip) { return FORMS.has(formKey(k)) && (CLIPS[formKey(k)] || []).includes(clip); }
/** Markup for a Kino on screen: a muted looping video when the form has the clip, else the still.
 *  `fallback` is the interim art used when the form has no new still yet. */
export function kinoMedia(k, { cls = '', style = '', alt = '', clip = 'idle', fallback = '', k3d = null } = {}) {
  // genes color every Kino: its own tint on top of the shared clip; a knocked-out Kino goes grey instead
  const tint = /\bdown\b/.test(cls) ? '' : tintOf(k);
  if (tint) style = /(^|;)\s*filter:/.test(style) ? style.replace(/((?:^|;)\s*filter:)([^;]*)/, `$1$2 ${tint}`) : `${style ? style + ';' : ''}filter:${tint}`;
  const f = formKey(k), a = `${cls || FORMS.has(f) ? ` class="${[cls, FORMS.has(f) ? 'k2' : ''].filter(Boolean).join(' ')}"` : ''}${style ? ` style="${style}"` : ''}`;
  if (!FORMS.has(f)) return `<img${a} src="${fallback || stagePhoto(k.sp, k.stage)}" alt="${alt}">`;
  const still = `/art/kino2/${f}.webp`, c = CLIPS[f] || [], down = /\bdown\b/.test(cls);
  // a knocked-out Kino plays its Flow knockout clip once and stays on the last frame (lying down)
  const use = down && c.includes('ko') ? 'ko' : c.includes(clip) ? clip : c.includes('idle') ? 'idle' : '';
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const duel = /duel-/.test(cls);
  // Flow clips everywhere a form has one, fights included (Karl, Dec 10: keep the quality consistent); 3D only fills in for forms without a clip.
  if (MODELS3D[f] && can3D && !calm && !use) {
    // the still shows at once; the model replaces it when loaded. Fights face right (the rival is mirrored by CSS).
    const c3 = down ? 'ko' : duel ? (clip === 'attack' ? 'attack' : 'fight_idle') : clip;
    return `<img${a} src="${still}" alt="${alt}"><div class="k3d-host${cls && !/stage-kino/.test(cls) ? ' ' + cls : ''}${/stage-kino/.test(cls) ? ' k3d-stage' : ''}" data-form="${f}" data-rig="${MODELS3D[f]}" data-kind="${k.sp}" data-clip="${c3}" data-turn="${duel ? .9 : -.5}"${k3d?.fx?.length ? ` data-fx="${esc3(JSON.stringify(k3d.fx))}" data-t0="${Date.now()}"` : ''}${k3d?.glow ? ` data-glow="${k3d.glow}"` : ''}${style ? ` style="${style}"` : ''} aria-hidden="true"></div>`;
  }
  if (!use || calm) return `<img${a} src="${still}" alt="${alt}">`;
  // iPhone/iPad: Safari often won't show masked, animated <video> layers (and Low Power Mode blocks
  // autoplay), so Kinos there use the animated WebP copy of the same clip, which always plays.
  if (IOS && (use === 'idle' || use === 'ko')) return `<img${a} src="/art/clips/${f}-${use}.webp?v=${MEDIA_V}" alt="${alt}" onerror="this.onerror=null;this.src='${still}'">`;
  return `<video${a} src="/art/clips/${f}-${use}.mp4?v=${MEDIA_V}" poster="${still}" autoplay muted playsinline${use === 'idle' ? ' loop' : ''} aria-label="${alt}"></video>`;
}
export function stateFilter(st) {
  const asleep = !st.dead && st.energy <= 0;
  return st.dead ? 'grayscale(1) brightness(.8)' : asleep ? 'brightness(.7) saturate(.8)' : st.health < 40 ? 'saturate(.7) brightness(.92)' : st.clean < 30 ? 'sepia(.3) saturate(.85)' : st.mood < 30 ? 'saturate(.8)' : '';
}
export function photoKino(sp, stage, st) {
  const src = CUTOUTS[sp + ':' + Math.min(2, stage)]; if (!src) return '';
  const h = ART_H[Math.min(2, stage)], x = 100 - h / 2, y = 184 - h, asleep = !st.dead && st.energy <= 0;
  const f = st.dead ? 'grayscale(1) brightness(.8)' : asleep ? 'brightness(.82) saturate(.8)' : st.health < 40 ? 'saturate(.7) brightness(.95)' : st.clean < 30 ? 'sepia(.35) saturate(.85)' : st.mood < 30 ? 'saturate(.8)' : '';
  let g = `<ellipse cx="100" cy="184" rx="${h * .36}" ry="8" fill="#000" opacity=".22"/><image href="${src}" x="${x}" y="${y}" width="${h}" height="${h}" preserveAspectRatio="xMidYMax meet"${f ? ` style="filter:${f}"` : ''}/>`;
  if (st.clean < 30 && !st.dead) g += `<g fill="#6b4a2b" opacity=".55"><ellipse cx="${100 - h * .18}" cy="178" rx="7" ry="3"/><ellipse cx="${100 + h * .15}" cy="181" rx="9" ry="3"/><ellipse cx="${100 + h * .02}" cy="${184 - h * .35}" rx="4" ry="2.5"/></g>`;
  if (st.wounds && !st.dead) g += `<rect x="${100 - h * .22}" y="${184 - h * .3}" width="20" height="8" rx="3" transform="rotate(-20 ${100 - h * .22 + 10} ${184 - h * .3 + 4})" fill="#f4ecdf" stroke="#b9a58a"/>`;
  if (asleep) g += `<g font-family="Oxanium,sans-serif" font-weight="700" fill="#fff" stroke="#36194a" stroke-width="1" opacity=".9"><text x="${100 + h * .3}" y="${190 - h}" font-size="14">z</text><text x="${112 + h * .3}" y="${178 - h}" font-size="19">Z</text></g>`;
  return g;
}

export function petSvg(sp,stage,branch,st){
  const photo = photoKino(sp, stage, st); if (photo) return photo;
  const P=SP[sp],[b,d,l]=branch==='wild'?P.w:P.c,s=stage>=2?1.3:stage?1.15:1,ink='#2a1a2e';
  let g=`${stage>=2?`<ellipse cx="100" cy="120" rx="92" ry="80" fill="${l}" opacity=".35"/><ellipse cx="100" cy="120" rx="76" ry="66" fill="#fff" opacity=".18"/>`:''}<ellipse cx="100" cy="183" rx="${52*s}" ry="9" fill="#000" opacity=".16"/><g transform="translate(100 180) scale(${s}) translate(-100 -180)">`;
  const G=st.g,tail=G?G.tail:{ember:'fluffy',pud:'fin',moss:'none',air:'fluffy'}[sp],zf=(c,z)=>`transform="translate(${c}) scale(${z}) translate(${c.split(' ').map(v=>-v).join(' ')})"`;
  if(G&&G.wingsZ&&G.wings!=='none'){const z=G.wingsZ,w=G.wings==='nubs'?`<ellipse cx="146" cy="108" rx="12" ry="7" fill="${d}"/>`:G.wings==='feathered'?`<path d="M132 112C160 62 198 72 192 92C200 100 190 110 182 112C190 120 176 128 162 126C168 132 150 134 138 126Z" fill="${l}" stroke="${d}" stroke-width="2"/><path d="M146 112C160 96 174 90 186 92M146 118C162 110 172 110 180 112" stroke="${d}" stroke-width="2" fill="none"/>`:`<path d="M134 112L182 66L178 96L198 98L176 114L186 128L140 126Z" fill="${d}" opacity=".9"/><path d="M134 112L182 66M140 118L198 98M140 124L186 128" stroke="${b}" stroke-width="2"/>`;
    g+=`<g ${zf('134 115',z)}>${w}</g><g transform="translate(200 0) scale(-1 1)"><g ${zf('134 115',z)}>${w}</g></g>`}
  if(tail==='fluffy')g+=`<path d="M138 152C186 152 194 96 166 78C174 110 160 128 134 132Z" fill="${b}"/><path d="M166 78C175 92 175 106 170 114C163 102 161 90 166 78Z" fill="${l}"/>`;
  if(tail==='fin')g+=`<path d="M140 152C168 152 178 130 188 118C184 142 176 162 144 166Z" fill="${d}"/>`;
  if(tail==='spiked')g+=`<path d="M138 152L160 142L158 128L170 134L174 118L182 128L194 112L188 142L146 162Z" fill="${d}"/>`;
  if(tail==='whip')g+=`<path d="M140 154C176 164 178 124 194 112" stroke="${d}" stroke-width="7" fill="none" stroke-linecap="round"/><path d="M188 106L202 104L196 118Z" fill="${d}"/>`;
  if(branch==='fierce')g+=`<path d="M64 120L70 92L82 112L92 84L104 110L116 84L124 112L136 92L138 122Z" fill="${d}"/>`;
  if(sp==='air')g+=`<path d="M62 114C36 124 28 156 58 170L70 150Z" fill="${l}" stroke="${d}" stroke-width="2"/><path d="M138 114C164 124 172 156 142 170L130 150Z" fill="${l}" stroke="${d}" stroke-width="2"/>`;
  g+=`<ellipse cx="100" cy="136" rx="50" ry="42" fill="${b}"/><ellipse cx="100" cy="156" rx="44" ry="20" fill="${d}" opacity=".22"/><ellipse cx="84" cy="112" rx="18" ry="7" fill="#fff" opacity=".22"/>${G&&G.patternZ&&G.pattern!=='plain'?`<g opacity="${(.55*G.patternZ).toFixed(2)}">${G.pattern==='spots'?[[70,125,6],[128,120,5],[80,152,4],[124,150,6],[112,106,4],[60,140,3]].map(([x,y,r])=>`<circle cx="${x}" cy="${y}" r="${r}" fill="${d}"/>`).join(''):G.pattern==='stripes'?`<path d="M66 116q7 14 0 30M80 102q7 18 0 40M120 102q-7 18 0 40M134 116q-7 14 0 30" stroke="${d}" stroke-width="5" fill="none" stroke-linecap="round"/>`:[110,124,138,152].map(y=>[60,72,84,96,108,120,132].filter(x=>Math.hypot((x+6-100)/50,(y-136)/42)<.95).map(x=>`<path d="M${x} ${y}a6 6 0 0 0 12 0" stroke="${d}" stroke-width="2.5" fill="none"/>`).join('')).join('')}</g>`:''}<ellipse cx="100" cy="146" rx="28" ry="24" fill="${l}"/><ellipse cx="78" cy="176" rx="14" ry="7" fill="${d}"/><ellipse cx="122" cy="176" rx="14" ry="7" fill="${d}"/>`;
  if(sp==='air')g+=`<path d="M70 66L58 30L92 54Z" fill="${d}"/><path d="M130 66L142 30L108 54Z" fill="${d}"/><path d="M72 58L66 40L86 54Z" fill="${l}"/><path d="M128 58L134 40L114 54Z" fill="${l}"/>`;
  if(sp==='ember')g+=`<path d="M66 72L62 28L95 56Z" fill="${b}"/><path d="M134 72L138 28L105 56Z" fill="${b}"/><path d="M70 64L68 40L87 57Z" fill="${l}"/><path d="M130 64L132 40L113 57Z" fill="${l}"/>`;
  if(G&&G.hornsZ&&G.horns!=='none'){const h=G.horns==='nubs'?`<path d="M80 58L84 38L92 54Z" fill="#efe3c8" stroke="${d}" stroke-width="1.5"/>`:G.horns==='curved'?`<path d="M84 56C70 34 46 44 56 62C62 70 72 64 68 58" stroke="#e6d7b5" stroke-width="9" fill="none" stroke-linecap="round"/>`:`<path d="M86 54L78 26M81 40L66 32M79 31L86 20M72 35L64 24" stroke="#b88a55" stroke-width="5" fill="none" stroke-linecap="round"/>`;
    g+=`<g ${zf('100 56',G.hornsZ)}>${h}<g transform="translate(200 0) scale(-1 1)">${h}</g></g>`}
  g+=`<circle cx="100" cy="88" r="40" fill="${b}"/><ellipse cx="86" cy="64" rx="14" ry="6" fill="#fff" opacity=".28"/>`;
  if(sp==='air')g+=`<path d="M100 48V70" stroke="${d}" stroke-width="5" stroke-linecap="round"/><path d="M100 76C90 66 68 68 66 88C64 106 84 112 100 104C116 112 136 106 134 88C132 68 110 66 100 76Z" fill="${l}" opacity=".85"/><path d="M96 97h8l-4 5Z" fill="#e9a84a"/>`;
  if(G&&G.patternZ&&G.pattern==='stripes')g+=`<path d="M88 50q4 8 0 14M100 48v16M112 50q-4 8 0 14" stroke="${d}" stroke-width="4" fill="none" stroke-linecap="round" opacity="${(.55*G.patternZ).toFixed(2)}"/>`;
  if(G&&G.patternZ&&G.pattern==='spots')g+=`<g fill="${d}" opacity="${(.5*G.patternZ).toFixed(2)}"><circle cx="72" cy="78" r="4"/><circle cx="126" cy="72" r="3.5"/></g>`;
  if(G&&G.crestZ&&G.crest==='crest')g+=`<g ${zf('100 50',G.crestZ)}><path d="M84 54l4-14 5 11 7-17 7 17 5-11 4 14Z" fill="${d}"/></g>`;
  if(sp==='pud')g+=`<ellipse cx="62" cy="92" rx="11" ry="24" transform="rotate(18 62 92)" fill="${d}"/><ellipse cx="138" cy="92" rx="11" ry="24" transform="rotate(-18 138 92)" fill="${d}"/>`;
  if(sp==='moss')g+=`<path d="M100 50C100 40 101 34 103 28" stroke="${d}" stroke-width="4" fill="none"/><path d="M103 30C112 14 132 18 128 26C120 34 108 34 103 30Z" fill="${b}" stroke="${d}" stroke-width="2"/><path d="M101 32C90 18 74 24 78 30C84 36 96 36 101 32Z" fill="${l}" stroke="${d}" stroke-width="2"/>`;
  if(branch==='wild')g+=`<path d="M78 56l5-12 5 9 6-13 5 11 6-12 5 10 6-10 4 12Z" fill="${b}"/><path d="M114 68l12 14" stroke="${d}" stroke-width="3" stroke-linecap="round"/>`;
  if(branch==='gentle')g+=[0,1,2,3,4].map(i=>`<circle cx="${76+i*12}" cy="${54-[0,3,5,3,0][i]}" r="5.5" fill="${['#ffc83d','#ff8fb1','#ffffff'][i%3]}" stroke="${d}" stroke-width="1"/>`).join('');
  const sw=`stroke="${ink}" stroke-width="4" fill="none" stroke-linecap="round"`;
  if(st.dead)g+=`<path d="M78 82l12 12M90 82l-12 12M110 82l12 12M122 82l-12 12" ${sw}/>`;
  else if(st.energy<8)g+=`<path d="M76 90q8 6 16 0M108 90q8 6 16 0" ${sw}/>`;
  else if(st.mood>65)g+=`<path d="M76 92q8-10 16 0M108 92q8-10 16 0" ${sw}/>`;
  else g+=`<circle cx="84" cy="89" r="7" fill="${ink}"/><circle cx="116" cy="89" r="7" fill="${ink}"/><circle cx="86.5" cy="86" r="2.4" fill="#fff"/><circle cx="118.5" cy="86" r="2.4" fill="#fff"/>`;
  if(!st.dead&&branch==='fierce')g+=`<path d="M74 74l17 6M126 74l-17 6" ${sw}/>`;
  else if(!st.dead&&st.mood<30)g+=`<path d="M76 79l14-5M124 79l-14-5" ${sw}/>`;
  g+=st.mood>45&&!st.dead?`<path d="M92 104q8 8 16 0" ${sw}/>`:`<path d="M92 109q8-7 16 0" ${sw}/>`;
  g+=`<ellipse cx="71" cy="103" rx="7" ry="4" fill="#ff7a8a" opacity=".45"/><ellipse cx="129" cy="103" rx="7" ry="4" fill="#ff7a8a" opacity=".45"/>`;
  if(G&&G.breathZ&&G.breath!=='none'&&!st.dead&&st.mood>45){const c={fire:['#ff7a1a','#ffd23d'],frost:['#bfe8ff','#ffffff'],spore:['#9bd36a','#d8f2a8'],bubble:['#9ad9ff','#e8f7ff']}[G.breath];g+=`<g opacity="${(.5+.5*G.breathZ).toFixed(2)}"><circle cx="122" cy="106" r="5" fill="${c[0]}"/><circle cx="132" cy="102" r="4" fill="${c[1]}" stroke="${c[0]}"/><circle cx="140" cy="97" r="3" fill="${c[0]}"/></g>`}
  if(st.clean<30)g+=`<ellipse cx="80" cy="140" rx="7" ry="4" fill="#6b4a2b" opacity=".5"/><ellipse cx="122" cy="128" rx="5" ry="3" fill="#6b4a2b" opacity=".5"/><ellipse cx="108" cy="160" rx="6" ry="3" fill="#6b4a2b" opacity=".5"/>`;
  if(st.health<40&&!st.dead)g+=`<path d="M142 60q7 11 0 15q-7-4 0-15Z" fill="#7fd0ff" stroke="#2a6fa8" stroke-width="1.5"/>`;
  if(st.scars){g+=`<path d="M118 120l10 14M122 118l10 14" stroke="#7a2a2a" stroke-width="2.5" stroke-linecap="round" opacity=".7"/>`;if(st.scars>2)g+=`<path d="M72 70l8 10" stroke="#7a2a2a" stroke-width="2.5" stroke-linecap="round" opacity=".7"/>`}
  if(st.wounds)g+=`<rect x="58" y="130" width="22" height="9" rx="3" transform="rotate(-20 69 134)" fill="#f4ecdf" stroke="#b9a58a"/>`;
  return g+'</g>';
}
export function eggSvg(e){
  const p=eggPct(e),x=expr(e.genes,15),[b,d,l]=SP[e.sp].c,shell=p>=.33?l:'#fff6e6';
  return `<svg viewBox="0 0 60 70" width="48" height="56" aria-hidden="true"><ellipse cx="30" cy="66" rx="18" ry="3" fill="#000" opacity=".15"/><path d="M30 4C46 4 54 32 54 44C54 58 43 66 30 66S6 58 6 44C6 32 14 4 30 4Z" fill="${shell}" stroke="${p>=.33?d:'#36194a'}" stroke-width="2.5"/>${p>=.66&&x.pattern==='spots'?`<g fill="${d}" opacity=".45"><circle cx="22" cy="30" r="4"/><circle cx="38" cy="42" r="5"/><circle cx="24" cy="52" r="3"/></g>`:''}${p>=.66&&x.pattern==='stripes'?`<path d="M12 36q18-8 36 0M10 48q20-8 40 0" stroke="${d}" stroke-width="3" fill="none" opacity=".45"/>`:''}${p>=.66&&x.pattern==='scales'?`<path d="M16 40a5 5 0 0 0 10 0M26 40a5 5 0 0 0 10 0M36 40a5 5 0 0 0 10 0" stroke="${d}" stroke-width="2" fill="none" opacity=".5"/>`:''}${p>=.9?`<path d="M14 30l8 6 6-8 6 9 7-6 6 5" stroke="#36194a" stroke-width="2" fill="none"/>`:''}</svg>`;
}
const RCOL={hollow:['#7fbf6a','#4f9a46','#3f7f3a'],coast:['#e9d9a6','#7cc4d8','#e3cf95'],bad:['#e0a070','#b8643a','#9a4f2e'],cliffs:['#eef3fb','#c9d6ec','#b3c3dd']};
/** Photoreal virtual studio from Flow (4:3, seamless cove). The Kino cutouts were shot on white, so a studio
 *  matches their light. Night dims it. `reg` is kept for later per-region looks. */
const STUDIO = '/art/scenes/studio.webp';
export function backdrop(_reg?) {
  const h = new Date().getHours(), night = h < 6 || h >= 20;
  return `<rect y="-140" width="400" height="400" fill="#15181c"/><image href="${STUDIO}" x="-67" y="-140" width="534" height="400" preserveAspectRatio="xMidYMax slice"/>${night ? '<rect y="-140" width="400" height="400" fill="#0b1030" opacity=".5"/>' : ''}`;
}
export function drawnBackdrop(reg){
  const h=new Date().getHours(),night=h<6||h>=20,rc=!night&&RCOL[reg];
  const sky=night?['#1d1640','#4a3b7a']:['#8fd3f4','#e4f6fb'],hill1=rc?rc[0]:night?'#3c5a52':'#9fd58a',hill2=rc?rc[1]:night?'#2d4a3a':'#6dbb5a',gr=rc?rc[2]:night?'#25402f':'#5aa84a';
  let tufts='';let s=7;for(let i=0;i<26;i++){s=s*16807%2147483647;const x=(s%400),y=232+(s%24);tufts+=`<path d="M${x} ${y}l3-9 3 9M${x+4} ${y}l4-7" stroke="${night?'#3f6a4a':'#4a9440'}" stroke-width="2" fill="none"/>`}
  return `<defs><linearGradient id="sk" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${sky[0]}"/><stop offset="1" stop-color="${sky[1]}"/></linearGradient></defs><rect y="-140" width="400" height="400" fill="url(#sk)"/>${night?'<circle cx="330" cy="46" r="18" fill="#f4efd0"/><circle cx="338" cy="40" r="16" fill="'+sky[0]+'"/>':'<circle cx="330" cy="50" r="22" fill="#ffe38a"/><circle cx="330" cy="50" r="32" fill="#ffe38a" opacity=".25"/>'}<path d="M0 190C60 150 120 160 180 180S300 150 400 170V260H0Z" fill="${hill1}"/><path d="M0 214C80 196 160 206 240 212S350 196 400 204V260H0Z" fill="${hill2}"/><rect y="226" width="400" height="34" fill="${gr}"/>${tufts}`;
}

// iPhone/iPad: make sure every Kino clip really plays. Safari can skip autoplay (low power mode,
// clips added by innerHTML before they load), so nudge each new video to play, retry on the first
// touch, and if a clip can't load at all, swap in its still so the Kino never disappears.
if (typeof document !== 'undefined' && typeof MutationObserver !== 'undefined') {
  // Swap a video for a picture: the animated WebP copy of an idle loop (Low Power Mode can't stop
  // those), the lying-down last frame of a knockout, else the still poster. The picture keeps the video's classes, style and label.
  const toImg = (v: HTMLVideoElement) => {
    if (!v.isConnected || !v.poster) return;
    const src = v.getAttribute('src') || '', anim = /-(idle|ko)\.mp4(\?|$)/.test(src) ? src.replace(/\.mp4(\?.*)?$/, `.webp?v=${MEDIA_V}`) : '';
    const img = document.createElement('img'); img.className = v.className; img.alt = v.getAttribute('aria-label') || '';
    if (v.getAttribute('style')) img.setAttribute('style', v.getAttribute('style')!);
    img.src = anim || v.poster; if (anim) img.onerror = () => { img.onerror = null; img.src = v.poster; };
    v.replaceWith(img);
  };
  const kick = (v: HTMLVideoElement) => {
    if ((v as any)._kick) return; (v as any)._kick = 1;
    v.muted = true; v.defaultMuted = true; v.playsInline = true; v.setAttribute('playsinline', ''); v.setAttribute('webkit-playsinline', '');
    const go = () => { if (v.paused && !(v.ended && !v.loop)) v.play().catch(e => { if (e?.name === 'NotAllowedError') toImg(v); }); };
    v.addEventListener('loadeddata', go); v.addEventListener('canplay', go); go();
    v.addEventListener('error', () => toImg(v));
    // still not moving after a few seconds (autoplay blocked without an error): show the animated copy
    const check = (n: number) => setTimeout(() => { if (!v.isConnected || !v.paused) return; if (v.readyState >= 2 || n > 2) toImg(v); else check(n + 1); }, 3500);
    check(0);
  };
  const scan = (n: ParentNode) => n.querySelectorAll?.('video').forEach(v => kick(v as HTMLVideoElement));
  new MutationObserver(ms => ms.forEach(m => m.addedNodes.forEach(n => { if (n instanceof HTMLVideoElement) kick(n); else if (n instanceof Element) scan(n); }))).observe(document.documentElement, { childList: true, subtree: true });
  const wake = () => document.querySelectorAll('video').forEach(v => { const x = v as HTMLVideoElement; if (x.paused && !(x.ended && !x.loop)) x.play().catch(() => {}); });
  ['touchend', 'click'].forEach(e => document.addEventListener(e, wake, { passive: true }));
  document.addEventListener('visibilitychange', () => { if (!document.hidden) wake(); });
  if (document.readyState !== 'loading') scan(document); else document.addEventListener('DOMContentLoaded', () => scan(document));
}
