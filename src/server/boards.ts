// Leaderboards, built from the Kinos players publish (real players only: computer keepers never publish).
// Recomputed at most every few minutes; at alpha scale reading the table is cheaper than keeping sorted sets.
import type { Store, PubPet } from './store.js';

const TTL = 3 * 60000, LIMIT = 5000, TOP = 10;
let cache: { at: number; data: any } | null = null;

export const BANDS: [string, number, number][] = [['Lv 1-19', 1, 19], ['Lv 20-29', 20, 29], ['Lv 30-49', 30, 49], ['Lv 50', 50, 50]];
const row = (r: PubPet) => {
  const s = r.snapshot || {}, rec = s.rec || {};
  return { id: r.pet_id, owner: r.owner_id, keeper: r.owner_name || 'A keeper', name: s.name, sp: s.sp, lvl: s.lvl, stage: s.stage, branch: s.branch, line: s.line || s.name, gen: s.gen || 1, alive: r.alive || s.status === 'alive', rec };
};
const pub = (x: any, extra: any = {}) => ({ id: x.id, name: x.name, keeper: x.keeper, owner: x.owner, sp: x.sp, lvl: x.lvl, stage: x.stage, branch: x.branch, alive: x.alive, ...extra });

/** All four boards plus the stats each shows. */
export function buildBoards(rows: PubPet[], champ: any) {
  const pets = rows.map(row).filter(p => p.name);
  const r = (p: any, k: string) => p.rec?.[k] || 0;
  const champions = pets.filter(p => r(p, 'slays') || r(p, 'titles') || r(p, 'defenses'))
    .sort((a, b) => r(b, 'titles') - r(a, 'titles') || r(b, 'slays') - r(a, 'slays') || r(b, 'defenses') - r(a, 'defenses'))
    .slice(0, TOP).map(p => pub(p, { titles: r(p, 'titles'), defenses: r(p, 'defenses'), slays: r(p, 'slays'), w: r(p, 'w'), l: r(p, 'l'), champ: !!champ && champ.petId === p.id }));
  const ladder = BANDS.map(([label, lo, hi]) => ({
    label, lo, hi, list: pets.filter(p => p.alive && p.lvl >= lo && p.lvl <= hi && r(p, 'rw') + r(p, 'rl') >= 3)
      .sort((a, b) => r(b, 'rw') - r(a, 'rw') || r(a, 'rl') - r(b, 'rl'))
      .slice(0, TOP).map(p => pub(p, { rw: r(p, 'rw'), rl: r(p, 'rl'), streak: r(p, 'streak') })),
  }));
  const fastest = pets.filter(p => r(p, 'f') >= 10 && r(p, 'fast') > 0)
    .sort((a, b) => r(a, 'fast') - r(b, 'fast') || r(a, 'turns') / r(a, 'f') - r(b, 'turns') / r(b, 'f'))
    .slice(0, TOP).map(p => pub(p, { fast: r(p, 'fast'), avg: Math.round((r(p, 'turns') / r(p, 'f')) * 10) / 10, kos: r(p, 'kos'), fin: r(p, 'fin') }));
  const lines = new Map<string, any>();
  for (const p of pets) {
    const k = p.owner + '|' + p.line, L = lines.get(k) || { line: p.line, keeper: p.keeper, owner: p.owner, members: 0, alive: 0, w: 0, slays: 0, titles: 0, gen: 0, best: null as any };
    L.members++; if (p.alive) L.alive++; L.w += r(p, 'w'); L.slays += r(p, 'slays'); L.titles += r(p, 'titles'); L.gen = Math.max(L.gen, p.gen);
    if (p.alive && (!L.best || p.lvl > L.best.lvl)) L.best = pub(p);
    lines.set(k, L);
  }
  const bloodlines = [...lines.values()].filter(L => L.w > 0).sort((a, b) => b.titles - a.titles || b.slays - a.slays || b.w - a.w).slice(0, TOP);
  return { champions, ladder, fastest, bloodlines, at: Date.now() };
}

export async function boards(store: Store, champ: any) {
  if (cache && Date.now() - cache.at < TTL) return cache.data;
  const data = buildBoards(await store.allPublic(LIMIT), champ);
  cache = { at: Date.now(), data };
  return data;
}
