// The Keeper Path: the player's own progression, apart from any one Kino.
// Keeper level comes from S.pxp (15 per level, see plevel in engine.ts). This file adds what the keeper
// sees along the way: a rank title every few levels, a reward for every level, and a road of what opens next.
// Shared by the server (rewards are paid in Game.gainP) and the client (HUD ring, ceremony, keeper card).
/* eslint-disable @typescript-eslint/no-explicit-any */
import { REG } from './data.js';

export const PXP_PER_LVL = 15;
export const MAX_KEEPER_LVL = 50;

export interface Rank { lvl: number; name: string; tint: string; desc: string }
/** Rank titles, lowest first. A new rank is a bigger moment than a plain level. */
export const RANKS: Rank[] = [
  { lvl: 1, name: 'Novice Keeper', tint: '#9AA3AE', desc: 'Just starting out with a Kino of your own.' },
  { lvl: 5, name: 'Trailfinder', tint: '#4FD18B', desc: 'Knows the trails past the Hollow.' },
  { lvl: 10, name: 'Warden', tint: '#56C8F5', desc: 'Trusted to raise more than one Kino.' },
  { lvl: 15, name: 'Ranger', tint: '#5B8CFF', desc: 'At home on every ground in Kinorix.' },
  { lvl: 20, name: 'Pathkeeper', tint: '#B98CFF', desc: 'Other keepers ask you for advice.' },
  { lvl: 25, name: 'Highwarden', tint: '#FF7AB6', desc: 'A name people recognise in the arena.' },
  { lvl: 35, name: 'Lorekeeper', tint: '#FF5A5F', desc: 'Has seen bloodlines rise and fall.' },
  { lvl: 45, name: 'Grand Keeper', tint: '#FF9A1F', desc: 'One of the most seasoned keepers alive.' },
  { lvl: 50, name: 'Master Keeper', tint: '#FFC25C', desc: 'The top of the Keeper Path.' },
];

export const keeperLevel = (pxp = 0) => Math.min(MAX_KEEPER_LVL, 1 + Math.floor(pxp / PXP_PER_LVL));
/** Where the keeper is on the current level: XP into it, XP it needs, and 0..1. */
export function keeperProgress(pxp = 0) {
  const raw = 1 + Math.floor(pxp / PXP_PER_LVL), lvl = Math.min(MAX_KEEPER_LVL, raw);
  if (raw >= MAX_KEEPER_LVL) return { lvl, into: PXP_PER_LVL, need: PXP_PER_LVL, pct: 1, max: true };
  const into = pxp - (lvl - 1) * PXP_PER_LVL;
  return { lvl, into, need: PXP_PER_LVL, pct: into / PXP_PER_LVL, max: false };
}
export const rankOf = (lvl: number) => [...RANKS].reverse().find(r => lvl >= r.lvl) || RANKS[0];
export const rankIndex = (lvl: number) => RANKS.indexOf(rankOf(lvl));
export const isRankUp = (lvl: number) => RANKS.some(r => r.lvl === lvl && lvl > 1);

/** Coins and supplies for reaching a level. Every level pays; a new rank and every fifth level pay more. */
export function levelReward(lvl: number): { coins: number; food: number; water: number } {
  if (lvl <= 1) return { coins: 0, food: 0, water: 0 };
  const rank = isRankUp(lvl), five = lvl % 5 === 0;
  return { coins: rank ? 50 : five ? 30 : 10, food: rank || five ? 2 : 0, water: rank || five ? 3 : 0 };
}

export interface Unlock { kind: 'rank' | 'region' | 'slot' | 'badge' | 'reward'; text: string }
const SLOT_AT: Record<number, number> = { 10: 2, 25: 3, 50: 4 };
const BADGE_AT: Record<number, string> = { 10: 'Rising Keeper', 25: 'Seasoned Keeper', 50: 'Master Keeper' };
/** Everything that opens at exactly this keeper level, biggest first. */
export function unlocksAt(lvl: number): Unlock[] {
  const out: Unlock[] = [];
  const rk = RANKS.find(r => r.lvl === lvl && lvl > 1);
  if (rk) out.push({ kind: 'rank', text: `New rank: ${rk.name}` });
  if (SLOT_AT[lvl]) out.push({ kind: 'slot', text: `Kino slot ${SLOT_AT[lvl]}: raise another Kino` });
  for (const R of Object.values(REG)) if (R.lvl === lvl && lvl > 1) out.push({ kind: 'region', text: `New forage ground: ${R.n}` });
  if (BADGE_AT[lvl]) out.push({ kind: 'badge', text: `Badge: ${BADGE_AT[lvl]}` });
  const rw = levelReward(lvl);
  if (rw.coins) out.push({ kind: 'reward', text: `${rw.coins} coins${rw.food ? `, ${rw.food} of each food and ${rw.water} water` : ''}` });
  return out;
}
/** The next few levels that open something besides coins, for the "road ahead". */
export function roadAhead(lvl: number, n = 4): { lvl: number; items: Unlock[] }[] {
  const out: { lvl: number; items: Unlock[] }[] = [];
  for (let l = lvl + 1; l <= MAX_KEEPER_LVL && out.length < n; l++) {
    const items = unlocksAt(l);
    if (items.some(u => u.kind !== 'reward')) out.push({ lvl: l, items });
  }
  return out;
}
