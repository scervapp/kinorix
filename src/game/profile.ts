// A keeper's public profile: what other players see when they tap a keeper's name.
// Built from the save on request, with an explicit whitelist, so nothing private (age, coins, purchases,
// chat, inventory, time zone) can leak through a new save field.
/* eslint-disable @typescript-eslint/no-explicit-any */
import { keeperProgress, rankOf } from './path.js';
import { seasonAt, tierOf } from './season.js';
import { publicPet, allPets } from './engine.js';

export function publicKeeper(S: any, now = Date.now()) {
  const k = keeperProgress(S.pxp), s = seasonAt(now), ss = S.season?.id === s.id ? S.season : null;
  const pets = allPets(S);
  const title = S.title && (S.titles || []).includes(S.title) ? S.title : rankOf(k.lvl).name;
  const kinos = pets.filter((p: any) => p.status === 'alive' || p.status === 'legend')
    .sort((a: any, b: any) => (b.status === 'legend' ? 1 : 0) - (a.status === 'legend' ? 1 : 0) || b.lvl - a.lvl).slice(0, 8).map(publicPet);
  return {
    name: S.name || 'Keeper', title, lvl: k.lvl, rank: rankOf(k.lvl).name, frame: S.frame || null,
    since: S.ageOk || null,
    badges: Object.entries(S.badges || {}).map(([id, b]: any) => ({ id, t: b.t })).sort((a, b) => a.t - b.t),
    season: { name: s.name, tier: ss ? tierOf(ss.pts) : 0, prem: !!ss?.prem },
    stats: {
      raised: pets.length + (S.graves || []).length,
      wins: pets.reduce((a: number, p: any) => a + (p.wins || 0), 0),
      champion: pets.some((p: any) => (p.champion || 0) >= 1),
      streak: S.careStreak?.best || 0,
      legends: (S.graves || []).filter((g: any) => g.cause === 'legend').length,
    },
    kinos,
    memorial: (S.graves || []).slice(0, 3).map((g: any) => ({ name: g.name, kind: g.kind, lvl: g.lvl, cause: g.cause === 'legend' ? 'legend' : 'rests' })),
  };
}
