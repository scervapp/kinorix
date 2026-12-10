// Kino stats: Offense, Defense, Agility and Focus. Each grows by doing (landing hits, blocking, dodging,
// care and bond) and by drills, inside a budget that grows with level, so every Kino ends up with a build.
import { clamp } from './data.js';

export type StatKey = 'off' | 'def' | 'agi' | 'foc';
export const STATS: StatKey[] = ['off', 'def', 'agi', 'foc'];
export const STAT_NAME: Record<StatKey, string> = { off: 'Offense', def: 'Defense', agi: 'Agility', foc: 'Focus' };
export const STAT_ICON: Record<StatKey, string> = { off: '🗡️', def: '🛡️', agi: '💨', foc: '✨' };
export const STAT_DESC: Record<StatKey, string> = {
  off: 'Hits land harder when Offense beats the rival\'s Defense.',
  def: 'Takes less from hits, and a Guard soaks up to 80% when Defense beats the attacker\'s Offense.',
  agi: 'Sometimes slips a hit entirely, and counters hit harder.',
  foc: 'Winning a turn sometimes charges the finisher twice.',
};
/** Stat points a Kino can hold: 3 per level (150 at level 50), plus any bloodline head start. */
export const PER_LVL = 3;
export const budget = (p: any) => PER_LVL * (p.lvl || 1) + (p.stHead || 0);
export const statsOf = (p: any): Record<StatKey, number> => ({ off: 0, def: 0, agi: 0, foc: 0, ...(p.st || {}) });
export const total = (p: any) => STATS.reduce((t, k) => t + (statsOf(p)[k] || 0), 0);
export const shown = (v: number) => Math.floor(v + 1e-9);

/** Add up to n points to one stat, within the budget. Returns how many whole points it crossed (for "+1" chips). */
export function gainStat(p: any, k: StatKey, n: number): number {
  const st = (p.st = statsOf(p)), room = Math.max(0, budget(p) - total(p)), add = Math.min(room, n);
  if (add <= 0) return 0;
  const before = shown(st[k]); st[k] = Math.round((st[k] + add) * 100) / 100;
  return shown(st[k]) - before;
}

/** Stats for a computer-run or wild Kino: about 60-80% of its budget, leaning toward its style. */
export function genStats(lvl: number, lean: StatKey | null = null, rnd = Math.random): Record<StatKey, number> {
  const pts = Math.round(PER_LVL * lvl * (0.6 + rnd() * 0.2)), st: Record<StatKey, number> = { off: 0, def: 0, agi: 0, foc: 0 };
  for (let i = 0; i < pts; i++) { const k = lean && rnd() < 0.35 ? lean : STATS[(rnd() * 4) | 0]; st[k]++; }
  return st;
}

/** Damage multiplier from the attacker's Offense against the defender's Defense: 1x when equal, 0.5x to 1.5x. */
export const statMult = (off: number, def: number) => clamp(1 + (off - def) / 100, 0.5, 1.5);
/** Share of a hit that a Guard soaks: 50%, up to 80% when the guard's Defense beats the attacker's Offense. */
export const blockSoak = (off: number, def: number) => 0.5 + clamp((def - off) / 100, 0, 0.3);
/** Chance an Agile Kino slips a hit it didn't dodge: up to 25% at 150 Agility. */
export const slipChance = (agi: number) => Math.min(0.25, agi / 600);
/** Chance a won turn charges the finisher twice: up to 50% at 150 Focus. */
export const surgeChance = (foc: number) => Math.min(0.5, foc / 300);

/** Bloodline head start: 10% of the strongest stat either parent trained, in that stat. */
export function headStart(a: any, b: any): { k: StatKey; n: number } | null {
  let best: { k: StatKey; n: number } | null = null;
  for (const p of [a, b]) { if (!p) continue; const st = statsOf(p); for (const k of STATS) if (!best || st[k] > best.n) best = { k, n: st[k] }; }
  if (!best || best.n < 10) return null;
  return { k: best.k, n: Math.round(best.n * 0.1) };
}
