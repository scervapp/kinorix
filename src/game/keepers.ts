// AI keepers: made-up players with consistent names, Kinos and records, used when no live opponent is free.
// Everything is derived from a fixed seed per keeper, so the same keeper always has the same Kino,
// and its level and record grow with real time like a player who keeps playing.
/* eslint-disable @typescript-eslint/no-explicit-any */
import { genStats, type StatKey } from './stats.js';
import { GENES, SPECIES } from './data.js';
import type { Style } from './fight.js';

export function seeded(seed: number) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const P = <T>(r: () => number, a: T[]) => a[(r() * a.length) | 0];

const HANDLE_A = ['marrow', 'ash', 'moss', 'tide', 'ember', 'quill', 'birch', 'cinder', 'drift', 'fable', 'gale', 'hollow', 'ivy', 'juniper', 'kettle', 'lumen', 'maple', 'nettle', 'onyx', 'pebble', 'rook', 'sable', 'thistle', 'umber', 'vale', 'wren', 'yarrow', 'zephyr', 'brine', 'clover', 'dusk', 'fern', 'flint', 'heron', 'lark', 'mist', 'otter', 'pine', 'rune', 'sorrel'];
const HANDLE_B = ['fox', 'paw', 'fang', 'tail', 'claw', 'wing', 'heart', 'keeper', 'rider', 'song', 'storm', 'thorn', 'wood', 'brook', 'stone', 'light', 'shade', 'root', 'spark', 'gale'];
const FIRST = ['Ana', 'Theo', 'Mara', 'Jonah', 'Iris', 'Kai', 'Nell', 'Owen', 'Priya', 'Luca', 'Tess', 'Ravi', 'June', 'Eli', 'Sana', 'Milo', 'Hana', 'Cole', 'Wren', 'Dani', 'Ezra', 'Lena', 'Omar', 'Rosa', 'Finn', 'Mei', 'Abe', 'Noor', 'Jules', 'Ty'];
const TITLE = ['Tidewife', 'Old', 'Lucky', 'Captain', 'Auntie', 'Doc', 'Big', 'Little', 'Sir', 'Coach'];
const PET = ['Juniper', 'Rook', 'Biscuit', 'Ziggy', 'Clover', 'Nettle', 'Pocket', 'Sable', 'Mochi', 'Pip', 'Cinder', 'Bramble', 'Marlow', 'Fizz', 'Tofu', 'Echo', 'Saffron', 'Gizmo', 'Kelp', 'Nimbus', 'Pepper', 'Quince', 'Rumble', 'Sprout', 'Tango', 'Umi', 'Vesper', 'Wasabi', 'Yuzu', 'Ziti', 'Basil', 'Comet', 'Dumpling', 'Ember', 'Flick', 'Gus', 'Hazel', 'Inky', 'Jinx', 'Kiwi', 'Loki', 'Maple', 'Noodle', 'Olive', 'Pudding', 'Rascal', 'Scout', 'Toast', 'Waffles', 'Bean'];

export const KEEPER_COUNT = 600;
const EPOCH = Date.UTC(2026, 11, 1);

function handle(r: () => number) {
  const k = r();
  if (k < 0.45) return P(r, HANDLE_A) + (r() < 0.5 ? '_' : '') + P(r, HANDLE_B) + (r() < 0.4 ? String((r() * 99) | 0) : '');
  if (k < 0.75) return P(r, FIRST) + (r() < 0.5 ? String(80 + ((r() * 25) | 0)) : P(r, ['', 'x', 'ie', 'oo', 'z']));
  if (k < 0.9) return P(r, TITLE) + ' ' + P(r, FIRST);
  return P(r, HANDLE_A).replace(/^./, c => c.toUpperCase()) + P(r, ['', 'Keeper', 'Kinos', 'TTV', 'Main']);
}

/** Which stat a keeper's Kino leans toward, by how the keeper fights. */
const LEAN: Record<Style, StatKey> = { aggressive: 'off', cautious: 'def', tricky: 'agi' };
export interface Keeper { id: number; keeper: string; style: Style; pet: any; record: { w: number; l: number } }

/** Keeper number i as of time now. */
export function keeper(i: number, now = Date.now()): Keeper {
  const r = seeded(0x4b1e0 + i * 7919);
  const name = handle(r);
  const sp = P(r, SPECIES);
  const branch = P(r, ['gentle', 'fierce', 'wild']);
  const start = 1 + ((r() * 24) | 0), rate = 0.15 + r() * 0.55;
  const days = Math.max(0, (now - EPOCH) / 864e5);
  const lvl = Math.min(50, start + Math.floor(days * rate));
  const genes: any = {};
  for (const k in GENES) { const ks = Object.keys(GENES[k]); genes[k] = [P(r, ks), P(r, ks)]; }
  const winRate = 0.42 + r() * 0.2, fights = Math.round(lvl * (2 + r() * 3) + days * rate * 4);
  const w = Math.round(fights * winRate);
  const style = P(r, ['aggressive', 'cautious', 'tricky'] as Style[]);
  const petName = P(r, PET);
  const k: Keeper = {
    id: i, keeper: name, style,
    pet: { st: genStats(lvl, LEAN[style], r), name: petName, sp, branch: lvl >= 5 ? branch : null, stage: lvl >= 30 ? 2 : lvl >= 5 ? 1 : 0, lvl, power: Math.round(lvl * (0.6 + r() * 0.5)), trust: 55 + ((r() * 40) | 0), bold: (r() * 100) | 0, resent: 0, hunger: 80, health: 100, wounds: r() < 0.3 ? 1 : 0, genes },
    record: { w, l: fights - w },
  };
  // A believable fight record for the tale of the tape, so a computer keeper's Kino reads like anyone else's.
  const pf = Math.max(1, Math.round(fights * (0.5 + r() * 0.3))), pw = Math.round(pf * winRate);
  k.pet.rec = { f: pf, w: pw, l: pf - pw, turns: Math.round(pf * (5 + r() * 3)), kos: Math.round(pw * (0.4 + r() * 0.3)), slays: 0, titles: 0, streak: (r() * 4) | 0 };
  return k;
}

/** A keeper whose Kino is near this level, avoiding ones faced recently. */
export function findKeeper(lvl: number, avoid: number[] = [], now = Date.now(), rng = Math.random): Keeper {
  const near: Keeper[] = [], wide: Keeper[] = [];
  const off = (rng() * KEEPER_COUNT) | 0;
  for (let n = 0; n < KEEPER_COUNT && near.length < 8; n++) {
    const k = keeper((off + n) % KEEPER_COUNT, now);
    if (avoid.includes(k.id)) continue;
    const d = Math.abs(k.pet.lvl - lvl), close = lvl <= 5 ? (k.pet.lvl <= lvl + 1 && d <= 1) : d <= 2;
    if (close) near.push(k); else if (d <= 5 && wide.length < 8) wide.push(k);
  }
  const k = near[(rng() * near.length) | 0] || wide[(rng() * wide.length) | 0];
  if (k) return k;
  // Nobody that close yet: borrow a keeper and set its Kino to this level.
  const b = keeper(off, now); b.pet.lvl = lvl; b.pet.stage = lvl >= 30 ? 2 : lvl >= 5 ? 1 : 0; b.pet.power = Math.round(lvl * 0.8); b.pet.st = genStats(lvl, LEAN[b.style]);
  if (!b.pet.branch && lvl >= 5) b.pet.branch = 'fierce';
  return b;
}
/** Human-feeling think time before an AI keeper locks in. */
export const thinkMs = (style: Style, rng = Math.random) => Math.round((style === 'cautious' ? 2200 : style === 'aggressive' ? 1200 : 1700) + rng() * 3500);
