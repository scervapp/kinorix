// Seasons: a calendar month (UTC) with a 30-tier reward track.
// Every keeper XP point earned during the season also counts as a season point. Each tier has a free reward
// and a premium reward; the premium track is unlocked with coins (so it reuses the coin shop, its Stripe
// checks, refunds and the under-18 monthly cap). Unclaimed rewards expire with the season.
/* eslint-disable @typescript-eslint/no-explicit-any */

export const SEASON_TIERS = 30;
export const PTS_PER_TIER = 25;
export const PREMIUM_COST = 450; // coins; the "Bag of coins" pack covers it
const FIRST = Date.UTC(2026, 11, 1); // Season 1 is December 2026

const NAMES = ['Frost', 'Hearth', 'Thaw', 'Bloom', 'Meadow', 'Tide', 'Blaze', 'Storm', 'Harvest', 'Ember', 'Mist', 'Starfall'];
/** Keeper titles from the premium track, one per month theme. */
const TITLE_A = ['Frostbound', 'Hearthward', 'Thawrunner', 'Bloomcaller', 'Meadowkin', 'Tidesworn', 'Blazeborn', 'Stormchaser', 'Harvestheart', 'Embersworn', 'Mistwalker', 'Starfallen'];
const TINT = ['#9FD8FF', '#FF9A6B', '#7FE0C2', '#FF8FC8', '#9BE26A', '#56C8F5', '#FF7A3D', '#B98CFF', '#F5C451', '#FF5A5F', '#B8C4D6', '#FFC25C'];

export interface Season { id: string; num: number; name: string; tint: string; start: number; end: number }
export function seasonAt(now = Date.now()): Season {
  const d = new Date(now), y = d.getUTCFullYear(), m = d.getUTCMonth();
  const num = Math.max(1, (y - 2026) * 12 + m - 11 + 1);
  return { id: `${y}-${String(m + 1).padStart(2, '0')}`, num, name: `Season of ${NAMES[m]}`, tint: TINT[m], start: Date.UTC(y, m, 1), end: Date.UTC(y, m + 1, 1) };
}
export const seasonEpoch = FIRST;

export type Reward =
  | { k: 'coins'; n: number }
  | { k: 'supplies'; n: number }      // n of each food, plus n+1 water
  | { k: 'boost'; n: number }         // double XP for n battles or training sessions on the active Kino
  | { k: 'drink' }                     // fills the active Kino's energy
  | { k: 'title'; t: string }          // a keeper title to wear on the keeper card
  | { k: 'frame'; f: string };         // a keeper card frame

/** The two rewards of a tier (1..30) in a season. */
export function tierRewards(tier: number, s: Season = seasonAt()): { free: Reward; prem: Reward } {
  const m = new Date(s.start).getUTCMonth();
  let free: Reward, prem: Reward;
  if (tier === SEASON_TIERS) free = { k: 'title', t: `Season ${s.num} Finisher` };
  else if (tier % 5 === 0) free = { k: 'coins', n: 30 };
  else if (tier % 3 === 0) free = { k: 'supplies', n: 1 };
  else if (tier % 4 === 0) free = { k: 'drink' };
  else free = { k: 'coins', n: 10 };
  if (tier === 10) prem = { k: 'title', t: TITLE_A[m] };
  else if (tier === 20) prem = { k: 'frame', f: s.id };
  else if (tier === SEASON_TIERS) prem = { k: 'title', t: `${TITLE_A[m]} Champion` };
  else if (tier % 5 === 0) prem = { k: 'coins', n: 60 };
  else if (tier % 3 === 0) prem = { k: 'boost', n: 5 };
  else if (tier % 2 === 0) prem = { k: 'supplies', n: 2 };
  else prem = { k: 'coins', n: 20 };
  return { free, prem };
}
export function rewardText(r: Reward): string {
  switch (r.k) {
    case 'coins': return `${r.n} coins`;
    case 'supplies': return `${r.n} of each food, ${r.n + 1} water`;
    case 'boost': return `XP boost x${r.n}`;
    case 'drink': return 'Energy drink';
    case 'title': return `Title: ${r.t}`;
    case 'frame': return 'Season card frame';
  }
}
/** Total coins each track pays out over a full season (for the shop pitch). */
export function trackCoins(track: 'free' | 'prem', s: Season = seasonAt()) {
  let n = 0; for (let t = 1; t <= SEASON_TIERS; t++) { const r = tierRewards(t, s)[track]; if (r.k === 'coins') n += r.n; } return n;
}

/** The player's season record, started fresh when the month changes. */
export function seasonState(S: any, now = Date.now()) {
  const s = seasonAt(now);
  if (!S.season || S.season.id !== s.id) S.season = { id: s.id, pts: 0, fc: [], pc: [], prem: false };
  return S.season;
}
export const tierOf = (pts: number) => Math.min(SEASON_TIERS, Math.floor(pts / PTS_PER_TIER));
export const daysLeft = (now = Date.now()) => Math.max(0, Math.ceil((seasonAt(now).end - now) / 864e5));
