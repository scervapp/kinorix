// Keeper badges and Kino service ribbons.
// Badges belong to the keeper (the player) and mark their journey. Ribbons belong to a Kino and show,
// like a general's ribbon rack, what it has been through: tournaments, title defenses, close calls.
// Everything is decided on the server: the server calls awardHonors(g) after every action, before saving.
// Awards live inside the player's save (S.badges, pet.ribbons), so no database change is needed.
/* eslint-disable @typescript-eslint/no-explicit-any */

export interface BadgeDef { name: string; icon: string; desc: string; hidden?: boolean }
export interface RibbonDef { name: string; desc: string; colors: string[]; tiers?: number[]; rank: number; legacy?: boolean }

/** Keeper badges, in the order they are shown. */
export const BADGES: Record<string, BadgeDef> = {
  founder: { name: 'Founding Tester', icon: '🛠️', desc: 'Played Kinorix during the alpha. This badge can never be earned again.' },
  hatch: { name: 'First Hatch', icon: '🥚', desc: 'Hatched your first Kino.' },
  firstwin: { name: 'First Victory', icon: '⚔️', desc: 'Won your first fight.' },
  streak7: { name: 'Devoted Keeper', icon: '📅', desc: 'Cared for a Kino 7 days in a row.' },
  breeder: { name: 'Matchmaker', icon: '💞', desc: 'Made your first egg by breeding.' },
  bloodline: { name: 'Bloodline Begun', icon: '🧬', desc: 'Hatched a Kino from your own bloodline.' },
  lvl10: { name: 'Rising Keeper', icon: '🌱', desc: 'Reached keeper level 10.' },
  found: { name: 'Never Gave Up', icon: '🔦', desc: 'Found a Kino that ran away.' },
  arena25: { name: 'Arena Regular', icon: '🏟️', desc: 'Won 25 ranked fights.' },
  tourney: { name: 'Tournament Debut', icon: '🎟️', desc: 'Entered a weekend tournament.' },
  streak30: { name: 'Unbreakable Bond', icon: '🗓️', desc: 'Cared for a Kino 30 days in a row.' },
  lvl25: { name: 'Seasoned Keeper', icon: '🌿', desc: 'Reached keeper level 25.' },
  crowned: { name: 'Crowned', icon: '👑', desc: 'One of your Kinos became Champion of Kinorix.' },
  lvl50: { name: 'Master Keeper', icon: '🌳', desc: 'Reached keeper level 50.' },
  legend: { name: 'Legend Maker', icon: '🌟', desc: 'Honored a Kino as a legend of its line.' },
  mourner: { name: 'Never Forgotten', icon: '🕯️', desc: 'A Kino of yours rests in the meadow. It is remembered.' },
};

/** Kino ribbons. rank orders the rack (highest first). tiers add stars as the count grows. */
export const RIBBONS: Record<string, RibbonDef> = {
  legend: { name: 'Legend', desc: 'Honored as a legend of its line.', colors: ['#ffd54a', '#fff3c4', '#ffd54a'], rank: 100, legacy: true },
  champion: { name: 'Champion of Kinorix', desc: 'Held the Kinorix title. Count is weeks held.', colors: ['#7b2cbf', '#ffc83d', '#7b2cbf'], tiers: [1, 4, 12], rank: 95, legacy: true },
  defender: { name: 'Title Defender', desc: 'Kept the title through a weekend.', colors: ['#ffc83d', '#7b2cbf', '#ffc83d'], tiers: [1, 3, 8], rank: 90, legacy: true },
  conqueror: { name: 'Conqueror', desc: 'Won a match in the weekend tournament.', colors: ['#b3261e', '#111', '#b3261e'], tiers: [1, 5, 15], rank: 85, legacy: true },
  deathsdoor: { name: "Death's Door", desc: 'Fell in a death match and lived, saved by a guardian charm.', colors: ['#222', '#e5484d', '#222'], rank: 80 },
  laststand: { name: 'Last Stand', desc: 'Won a fight with almost no health left.', colors: ['#e5484d', '#fff', '#e5484d'], tiers: [1, 5, 20], rank: 75 },
  ironwill: { name: 'Iron Will', desc: 'Won a fight while carrying three wounds.', colors: ['#5c6773', '#c9d1d9', '#5c6773'], tiers: [1, 5, 20], rank: 70 },
  contender: { name: 'Tournament Contender', desc: 'Entered the weekend tournament.', colors: ['#1f6feb', '#ffc83d', '#1f6feb'], tiers: [1, 5, 15], rank: 65 },
  underdog: { name: 'Underdog', desc: 'Beat a Kino at least 5 levels higher.', colors: ['#2da44e', '#fff', '#2da44e'], tiers: [1, 10, 30], rank: 60 },
  grudge: { name: 'Grudge Settled', desc: 'Got revenge on a rival in a rematch.', colors: ['#bf3989', '#2b1a2f', '#bf3989'], tiers: [1, 5, 15], rank: 55 },
  arena: { name: 'Arena Victor', desc: 'Won ranked fights.', colors: ['#0969da', '#fff', '#0969da'], tiers: [1, 10, 50], rank: 50 },
  veteran: { name: 'Veteran', desc: 'Fought many fights.', colors: ['#6e5b3b', '#d4b483', '#6e5b3b'], tiers: [25, 100, 250], rank: 45 },
  elder: { name: 'Elder', desc: 'Reached its elder form.', colors: ['#4a3a7a', '#b9a7ff', '#4a3a7a'], rank: 40 },
  homecoming: { name: 'Came Home', desc: 'Ran away, and its keeper found it.', colors: ['#8a5a00', '#ffdf91', '#8a5a00'], rank: 30 },
  victory: { name: 'First Victory', desc: 'Won its first fight.', colors: ['#2f81f7', '#fff', '#2f81f7'], rank: 10 },
};

/** Default end of the Founding Tester window (UTC). The server can override it with FOUNDING_TESTER_UNTIL. */
export const FOUNDING_UNTIL = Date.UTC(2027, 2, 1);

/** How many stars a ribbon shows (0 when it has no tiers or is below the second tier). */
export function stars(id: string, n: number) { const t = RIBBONS[id]?.tiers; if (!t) return 0; return t.filter(x => n >= x).length - 1; }

/** A Kino's ribbon ids, highest rank first. Used for fight intros and public snapshots. */
export function topRibbons(p: any, max = 6): { id: string; n: number }[] {
  const r = p?.ribbons || {};
  return Object.keys(r).filter(k => RIBBONS[k]).sort((a, b) => RIBBONS[b].rank - RIBBONS[a].rank).slice(0, max).map(id => ({ id, n: r[id].n || 1 }));
}

/** Plausible ribbons for an AI keeper's Kino, so it looks like any other player's. */
export function fakeRibbons(lvl: number, record: { w: number; l: number } | undefined): { id: string; n: number }[] {
  const w = record?.w || 0, l = record?.l || 0, out: { id: string; n: number }[] = [];
  if (lvl >= 30) out.push({ id: 'elder', n: 1 });
  if (w >= 8) out.push({ id: 'underdog', n: Math.max(1, Math.floor(w / 25)) });
  if (w) out.push({ id: 'arena', n: Math.max(1, Math.floor(w * 0.6)) });
  if (w + l >= 25) out.push({ id: 'veteran', n: w + l });
  if (w) out.push({ id: 'victory', n: 1 });
  return out.sort((a, b) => RIBBONS[b.id].rank - RIBBONS[a.id].rank).slice(0, 6);
}

const dayOf = (S: any, t: number) => { const d = new Date(t - (S.tzOff || 0) * 60000); return d.getUTCFullYear() + '-' + (d.getUTCMonth() + 1) + '-' + d.getUTCDate(); };
const plevel = (S: any) => 1 + Math.floor((S.pxp || 0) / 15);
const pets = (S: any) => [S.pet, ...(S.roster || [])].filter(Boolean);

/** Minimal view of the Game the award logic needs (kept loose so engine.ts and honors.ts don't import each other). */
interface G { S: any; now: number; ctx: any; events: { type: string; petId?: string | null; data?: any }[]; careMark?: boolean; log(s: string): void; ev(type: string, p?: any, data?: any): void; mem(p: any, t: string): void }

/**
 * Hand out badges and ribbons for what just happened (g.events) and for anything the save already shows
 * (so existing players get what they earned before this shipped). Safe to call more than once.
 */
export function awardHonors(g: G) {
  const S = g.S, now = g.now, ctx = g.ctx || {};
  S.badges = S.badges || {};
  const fresh: string[] = [];
  const badge = (id: string) => {
    if (S.badges[id] || !BADGES[id]) return;
    S.badges[id] = { t: now }; fresh.push(BADGES[id].name);
    g.log(`Badge earned: ${BADGES[id].name}. ${BADGES[id].desc}`); g.ev('honor', null, { kind: 'badge', id });
  };
  const ribbon = (p: any, id: string, n?: number) => {
    if (!p || !RIBBONS[id]) return;
    p.ribbons = p.ribbons || {};
    const cur = p.ribbons[id];
    const next = n === undefined ? (cur ? cur.n + 1 : 1) : n;
    if (cur && next <= cur.n) return;
    const before = cur ? stars(id, cur.n) : -1;
    p.ribbons[id] = { t: cur?.t || now, n: next, last: now };
    if (!cur) { g.log(`${p.name} earned the ${RIBBONS[id].name} ribbon. ${RIBBONS[id].desc}`); g.mem(p, `Earned the ${RIBBONS[id].name} ribbon.`); g.ev('honor', p, { kind: 'ribbon', id }); }
    else if (stars(id, next) > before) { g.log(`${p.name}'s ${RIBBONS[id].name} ribbon gained a star.`); g.ev('honor', p, { kind: 'ribbon', id, star: stars(id, next) }); }
  };
  const byId = (id: any) => pets(S).find((x: any) => x.id === id);

  // Founding Tester: anyone who has set up an account while the alpha window is open.
  const until = Number(ctx.foundingUntil) || FOUNDING_UNTIL;
  if (S.ageOk && now < until) badge('founder');

  // Care streak: a day counts when the keeper feeds, waters, plays with or cleans a Kino.
  if (g.careMark) {
    const today = dayOf(S, now), c = S.careStreak || { day: '', n: 0, best: 0 };
    if (c.day !== today) { c.n = c.day === dayOf(S, now - 864e5) ? c.n + 1 : 1; c.day = today; c.best = Math.max(c.best || 0, c.n); }
    S.careStreak = c;
  }
  const best = S.careStreak?.best || 0;
  if (best >= 7) badge('streak7');
  if (best >= 30) badge('streak30');

  for (const e of g.events) {
    const p = e.petId ? byId(e.petId) : null, d = e.data || {};
    switch (e.type) {
      case 'hatch':
        badge('hatch');
        if (!d.starter && (d.gen || 1) >= 2) { badge('bloodline'); if (p) inherit(S, p); }
        break;
      case 'breed': badge('breeder'); break;
      case 'found': badge('found'); ribbon(p, 'homecoming'); break;
      case 'elder': ribbon(p, 'elder'); break;
      case 'legend': badge('legend'); ribbon(p, 'legend'); break;
      case 'charm_used': ribbon(p, 'deathsdoor'); break;
      case 'tourney_enter': badge('tourney'); ribbon(p, 'contender'); break;
      case 'death': case 'lost': badge('mourner'); break;
      case 'battle': {
        if (!d.win || !p) break;
        badge('firstwin'); ribbon(p, 'victory', 1);
        const ranked = d.kind === 'ranked' || d.kind === 'tourney';
        if (ranked) { ribbon(p, 'arena'); S.rankedW = (S.rankedW || 0) + 1; }
        if (d.kind === 'tourney') ribbon(p, 'conqueror');
        if (d.hp !== undefined && d.max && d.hp <= Math.max(1, d.max * 0.05)) ribbon(p, 'laststand');
        if ((d.wounds || 0) >= 3) ribbon(p, 'ironwill');
        if (d.vs?.lvl && d.vs.lvl - (d.lvl ?? p.lvl) >= 5) ribbon(p, 'underdog');
        if (d.rival) ribbon(p, 'grudge');
        break;
      }
    }
  }

  // Catch-up from what the save already shows.
  const all = pets(S);
  if (all.length || (S.graves || []).length) badge('hatch');
  if (all.some((p: any) => (p.gen || 1) >= 2)) badge('bloodline');
  if ((S.graves || []).some((x: any) => x.cause === 'legend')) badge('legend');
  if ((S.graves || []).some((x: any) => x.cause !== 'legend')) badge('mourner');
  if ((S.rankedW || 0) >= 25) badge('arena25');
  const pl = plevel(S);
  if (pl >= 10) badge('lvl10');
  if (pl >= 25) badge('lvl25');
  if (pl >= 50) badge('lvl50');
  for (const p of all) {
    if (p.wins > 0) { badge('firstwin'); ribbon(p, 'victory', 1); }
    const fights = (p.wins || 0) + (p.losses || 0);
    if (fights >= 25) ribbon(p, 'veteran', fights);
    if ((p.stage || 0) >= 2) ribbon(p, 'elder', 1);
    if (p.status === 'legend') ribbon(p, 'legend', 1);
    if (p.champion >= 1) { badge('crowned'); ribbon(p, 'champion', p.champion); if (p.champion >= 2) ribbon(p, 'defender', p.champion - 1); }
  }
  return fresh;
}

/** A Kino hatched from your own bloodline inherits its parents' and ancestor's highest honors as legacy marks. */
export function inherit(S: any, k: any) {
  if (k.legacy) return;
  const src: any[] = [];
  for (const id of k.parentIds || []) {
    const par = pets(S).find((x: any) => x.id === id);
    if (par) src.push({ name: par.name, rib: topRibbons(par, 10) });
    else { const gr = (S.graves || []).find((x: any) => x.petId === id); if (gr?.ribbons) src.push({ name: gr.name, rib: gr.ribbons }); }
  }
  if (k.ancestor) { const gr = (S.graves || []).find((x: any) => x.name === k.ancestor && x.ribbons); if (gr) src.push({ name: gr.name, rib: gr.ribbons }); }
  const marks: { id: string; from: string }[] = [];
  for (const s of src) for (const r of s.rib) if (RIBBONS[r.id]?.legacy && !marks.some(m => m.id === r.id)) marks.push({ id: r.id, from: s.name });
  if (marks.length) k.legacy = marks.slice(0, 3);
}
