// Kinorix fight rules: both keepers pick a move in secret, then both moves resolve together.
// Pure functions shared by AI fights (stored in the player's state) and live fights (server rooms).
/* eslint-disable @typescript-eslint/no-explicit-any */
import { kinoColor } from './color.js';
import { ROLE, POW, ELD, adv, powKey, clamp } from './data.js';
import { topRibbons } from './honors.js';
import { statsOf, statMult, blockSoak, slipChance, surgeChance } from './stats.js';

export type Move = 'quick' | 'heavy' | 'feint' | 'guard' | 'dodge' | 'sig' | 'elder' | 'finish';
export const MOVES: Move[] = ['quick', 'heavy', 'feint', 'guard', 'dodge', 'sig', 'elder', 'finish'];
export const COST: Record<Move, number> = { quick: 0, heavy: 3, feint: 1, guard: 0, dodge: 1, sig: 4, elder: 6, finish: 0 };
/** Winning this many turns (outguessing the rival or outdamaging it) unlocks the finisher. */
export const FOCUS_MAX = 3;
export const FINISH_NAME: Record<string, string> = { ember: 'Blazing Finish', moss: 'Thornquake Finish', pud: 'Tidal Finish', air: 'Tempest Finish' };
/** Which basic move beats which (the chart shown to players). Every move beats two and loses to two, so no
 *  single move is safe to spam. Reading the rival right builds focus.
 *  Quick interrupts Heavy and catches a Dodge. Heavy smashes a Guard and outweighs a Feint. Guard blocks Quick and
 *  banks energy while a Dodge wastes it. Feint breaks a Guard and baits a Quick into missing. Dodge slips Heavy and Feint. */
export const BEATS: Record<string, string[]> = { quick: ['heavy', 'dodge'], heavy: ['guard', 'feint'], guard: ['quick', 'dodge'], feint: ['guard', 'quick'], dodge: ['heavy', 'feint'] };
export const beats = (a: string, b: string) => !!BEATS[a]?.includes(b);
export const MOVE_NAME: Record<string, string> = { quick: 'Quick strike', heavy: 'Heavy blow', feint: 'Feint', guard: 'Guard', dodge: 'Dodge' };
export const TURN_MS = 15000, GRACE_MS = 3000, REVEAL_MS = 3700, MAX_TURNS = 12, EN_START = 4, EN_GAIN = 2, EN_MAX = 10;
export const KO_MS = 4 * 3600e3;

export interface Fighter {
  name: string; sp: string; stage: number; branch: string | null; lvl: number; power: number;
  trust: number; bold: number; resent: number; hunger: number; wounds: number;
  hp: number; max: number; en: number; cd: number; elderUsed: boolean; slot: 'sig' | 'elder';
  burn: number; poison: number; regen: number; thorns: number; murk: boolean; stun: boolean;
  root: boolean; stagger: boolean; lastDodge: boolean; hitTaken: number; home?: boolean; grudge?: number;
  genes?: any; tint?: { color: string; name: string; shiny: boolean; filter: string; alleles: [string, string] }; hist: string[]; rib?: { id: string; n: number }[];
  /** Times this fight the Kino read the rival's move (capped at FOCUS_MAX); dm scales its damage (shorter spars). */
  focus?: number; dm?: number; counter?: boolean; turns?: number; rattled?: number;
  off: number; def: number; agi: number; foc: number; nHit?: number; nBlock?: number; nDodge?: number; nSlip?: number; tDodge?: number; tGuard?: number; finKO?: boolean; tape?: Tape | null;
  /** How often this Kino has used each move this fight (what a sharp rival reads). */
  uses?: Record<string, number>; nCombo?: number;
}

/** Turn when sudden heat starts, and the damage multiplier on a given turn. */
export const HEAT_TURN = 6;
export const heatMult = (turn: number) => (turn >= HEAT_TURN ? 1 + 0.2 * (turn - HEAT_TURN + 1) : 1);
/** Effective bond (trust minus resentment) at which a Kino starts every fight with one finisher charge. */
export const BOND_FOCUS = 75;
/** The tale of the tape: a short fight record both keepers see before a ranked or tournament fight. */
export interface Tape { w: number; l: number; kos: number; avg: number; slays: number; titles: number; streak: number }
export function tapeOf(p: any): Tape | null {
  const r = p.rec; if (!r || !r.f) return null;
  return { w: r.w || 0, l: r.l || 0, kos: r.kos || 0, avg: Math.round(((r.turns || 0) / r.f) * 10) / 10, slays: r.slays || 0, titles: r.titles || 0, streak: r.streak || 0 };
}
/** Build a fighter from a pet (own, rival, wild or another keeper's). */
export function makeFighter(p: any, o: { home?: boolean; grudge?: number; slot?: 'sig' | 'elder' } = {}): Fighter {
  const role = ROLE[p.sp] || ({ hp: 1 } as any);
  const wounds = Math.min(3, p.wounds || 0);
  const max = Math.round((40 + p.lvl * 6 + (p.power || 0)) * role.hp);
  const hp = Math.max(1, Math.round(max * (0.6 + (p.health ?? 100) / 250) * (1 - 0.05 * wounds)));
  return {
    name: p.name, sp: p.sp, stage: p.stage || 0, branch: p.branch || null, lvl: p.lvl, power: p.power || 0,
    trust: p.trust ?? 50, bold: p.bold ?? 50, resent: p.resent || 0, hunger: p.hunger ?? 80, wounds,
    hp, max, en: EN_START, cd: 0, elderUsed: false, slot: o.slot || ((p.stage || 0) >= 2 ? 'elder' : 'sig'),
    burn: 0, poison: 0, regen: 0, thorns: 0, murk: false, stun: false, root: false, stagger: false, lastDodge: false, hitTaken: 0,
    home: o.home, grudge: o.grudge, genes: p.genes, tint: kinoColor(p), hist: [], rib: p.rib || topRibbons(p), ...statsOf(p), nHit: 0, nBlock: 0, nDodge: 0, tape: tapeOf(p),
    focus: clamp((p.trust ?? 50) - 5 * (p.resent || 0)) >= BOND_FOCUS ? 1 : 0, // a deep bond starts the fight one charge into the finisher
  };
}

export const cost = (f: Fighter, m: Move) => COST[m] + (f.stagger && m !== 'guard' ? 1 : 0);
export const sigName = (f: Fighter) => POW[powKey(f as any)]?.[0] || 'Signature';
export const elderName = (f: Fighter) => ELD[f.sp]?.[0] || 'Elder power';
export function moveName(f: Fighter, m: string) {
  return m === 'sig' ? sigName(f) : m === 'elder' ? elderName(f) : m === 'finish' ? FINISH_NAME[f.sp] || 'Finisher' : m === 'sulk' ? 'Sulk' : m === 'stunned' ? 'Stunned' : MOVE_NAME[m] || m;
}
/** Why a move can't be picked right now, or '' if it can. */
export function blocked(f: Fighter, m: Move): string {
  if (!MOVES.includes(m)) return 'Unknown move';
  if (m === 'sig' && f.slot !== 'sig') return 'Not in the power slot';
  if (m === 'elder' && (f.slot !== 'elder' || f.stage < 2)) return 'Not in the power slot';
  if (m === 'elder' && f.elderUsed) return 'Used';
  if (m === 'finish' && (f.focus || 0) < FOCUS_MAX) return `Win ${FOCUS_MAX - (f.focus || 0)} more turns`;
  if (m === 'sig' && f.cd > 0) return `Ready in ${f.cd}`;
  if (m === 'dodge' && (f.lastDodge || f.root)) return f.root ? 'Rooted' : 'Not twice in a row';
  if (cost(f, m) > f.en) return 'Not enough energy';
  return '';
}
export const legal = (f: Fighter) => MOVES.filter(m => !blocked(f, m));

/** Chance the pet does what its keeper picked: about 98% at high trust, 85% at middle, 65% at low. */
export function obeyChance(f: Fighter) {
  const t = clamp(f.trust - 5 * f.resent);
  return clamp(0.65 + 0.33 * Math.pow(t / 100, 0.8) - 0.03 * f.wounds - (f.hunger < 20 ? 0.05 : 0) - (f.rattled ? 0.1 : 0), 0.4, 0.98);
}
/** What the pet does on its own when it ignores its keeper, by personality. */
export function ownMove(f: Fighter, rng: () => number): Move | 'sulk' {
  if (f.resent >= 2 && rng() < 0.5) return 'sulk';
  if (f.bold > 62) return !blocked(f, 'heavy') ? 'heavy' : 'quick';
  if (f.bold < 38) return 'guard';
  return rng() < 0.5 ? 'quick' : 'guard';
}

/* ---------- AI keeper ---------- */
export type Style = 'aggressive' | 'cautious' | 'tricky';
/** Two-turn combos: play `after`, then this move next turn, and it lands harder. Everyone can see the setup,
 *  so a combo is also a promise the rival can read and punish. */
export const COMBOS: Record<string, { after: string; x: number; name: string; tip: string }> = {
  heavy: { after: 'feint', x: 1.4, name: 'Crushing Blow', tip: 'Feint, then Heavy' },
  quick: { after: 'dodge', x: 1.8, name: 'Riposte', tip: 'Dodge, then Quick' },
  feint: { after: 'guard', x: 2, name: 'Sucker Punch', tip: 'Guard, then Feint' },
};
/** The combo move m would complete this turn, if any. */
export const comboOf = (f: Fighter, m: string) => { const c = COMBOS[m]; return c && f.hist[f.hist.length - 1] === c.after ? c : null; };
/** What the AI expects the rival to do next, from public information only: energy, cooldowns and habits. */
export function predict(o: Fighter): Record<string, number> {
  const L = legal(o), w: Record<string, number> = {};
  const base: Record<string, number> = { quick: 3, heavy: 3, feint: 2, guard: 2.5, dodge: 2, sig: 3, elder: 2.5, finish: 12 };
  const h = o.hist, last = h[h.length - 1];
  for (const m of L) {
    let x = base[m] || 1;
    // People repeat what worked: weight each move by how often they just used it.
    const n = h.filter(y => y === m).length, all = o.uses?.[m] || 0;
    x *= 1 + 1.0 * n + 0.35 * all;
    if (h.length >= 2 && h.slice(-2).every(y => y === m)) x *= 1.8;
    if (m === last && m === 'heavy' && o.en < 6) x *= 0.7; // heavy drains them; a second one in a row is less likely
    if (COMBOS[m]?.after === last) x *= 1.7; // a set-up combo is likely to follow
    w[m] = x;
  }
  let t = 0; for (const k in w) t += w[k];
  for (const k in w) w[k] /= t;
  return w;
}
/** Rough damage swing (mine minus theirs, in basic hits) for each pair of basic moves. */
const NET: Record<string, Record<string, number>> = {
  quick: { quick: 0, heavy: 0.9, feint: -0.5, guard: -0.6, dodge: 0.8 },
  heavy: { quick: -0.9, heavy: 0, feint: 1.3, guard: 1.3, dodge: -1.1 },
  feint: { quick: 0.5, heavy: -1.3, feint: 0, guard: 0.8, dodge: -0.6 },
  guard: { quick: 0.6, heavy: -1.3, feint: -0.8, guard: 0, dodge: 0.3 },
  dodge: { quick: -0.8, heavy: 1.1, feint: 0.6, guard: -0.3, dodge: 0 },
};
/** How good my move m is against their move om: +1 when it beats it, -1 when it loses, plus power moves. */
function payoff(f: Fighter, o: Fighter, m: string, om: string): number {
  if (m === 'finish') return om === 'guard' ? 1.6 : 2.2;
  if (om === 'finish') return m === 'guard' ? -0.6 : -1.4;
  const atkLike = (x: string) => x === 'sig' || x === 'elder';
  if (atkLike(m)) return (m === 'elder' ? 1.1 : 0.45) - (om === 'dodge' && m === 'sig' ? 0.9 : 0) - (om === 'guard' ? 0.3 : 0);
  if (atkLike(om)) return m === 'dodge' && om === 'sig' ? 0.8 : m === 'guard' ? 0.2 : m === 'quick' || m === 'heavy' ? 0 : -0.3;
  let v = (NET[m]?.[om] ?? 0) * (beats(m, om) && comboOf(f, m) ? comboOf(f, m)!.x : 1) + (beats(m, om) ? 0.3 : beats(om, m) ? -0.3 : 0);
  if (m === 'guard' && f.en <= 2) v += 0.2; // banking energy matters when low
  return v;
}
/**
 * The AI picks from public information only: it never sees the rival's pick. It predicts the rival from energy and
 * habits and answers with the move that beats the likely pick, so spamming one move gets punished. skill 0..1 sets
 * how sharp it is (spars are softer than ranked).
 */
export function aiPick(f: Fighter, o: Fighter, style: Style, rng: () => number = Math.random, skill = 0.6): Move {
  const L = legal(f);
  if (!L.length) return 'guard';
  if (rng() < 0.15 * (1 - skill)) return L[(rng() * L.length) | 0];
  const P = predict(o), score: Record<string, number> = {};
  const share = f.hp / f.max, oShare = o.hp / o.max;
  const healer = ['ember:gentle', 'moss:base', 'moss:gentle', 'pud:gentle', 'air:gentle'].includes(powKey(f as any));
  const sb: Record<Style, Record<string, number>> = {
    aggressive: { heavy: 0.35, quick: 0.25, sig: 0.2, guard: -0.2 },
    cautious: { guard: 0.3, dodge: 0.25, heavy: -0.15 },
    tricky: { feint: 0.35, dodge: 0.15, sig: 0.15 },
  };
  for (const m of L) {
    let v = 0; for (const om in P) v += P[om] * payoff(f, o, m, om);
    v += sb[style][m] || 0;
    if (m === 'sig' && healer) v += share < 0.4 ? 1.2 : -0.6;
    if (m === 'elder' && f.sp === 'moss') v += share < 0.4 ? 1.2 : -0.8;
    if (oShare < 0.3 && (m === 'heavy' || m === 'elder' || m === 'sig')) v += 0.3;
    score[m] = v;
  }
  // Softmax: low skill spreads picks out (more random), high skill commits to the best answer.
  const temp = 0.15 + 0.85 * (1 - skill);
  let tot = 0; const ex: Record<string, number> = {};
  for (const m of L) { ex[m] = Math.exp(score[m] / temp); tot += ex[m]; }
  let r = rng() * tot;
  for (const m of L) { r -= ex[m]; if (r <= 0) return m; }
  return L[L.length - 1];
}

/** What a rival's body language gives away before both lock in. Honest most of the time; tricky keepers bluff. */
export type Tell = 'windup' | 'bounce' | 'plant' | 'shifty' | 'light';
export const TELL_TEXT: Record<Tell, string> = {
  windup: 'is winding up. A big hit may be coming.',
  bounce: 'is bouncing on its toes, ready to strike fast.',
  plant: 'plants its feet and lowers its head.',
  shifty: 'is shifting side to side, up to something.',
  light: 'leans back, light on its feet.',
};
const TELL_OF: Record<string, Tell> = { heavy: 'windup', sig: 'windup', elder: 'windup', finish: 'windup', quick: 'bounce', guard: 'plant', feint: 'shifty', dodge: 'light' };
/** The tell a Kino shows for its planned move m. honest is the chance it shows the true one. */
export function tellFor(m: string, style: Style, rng: () => number = Math.random, honest?: number): Tell {
  const h = honest ?? (style === 'tricky' ? 0.4 : 0.6);
  const t = TELL_OF[m] || 'plant';
  if (rng() < h) return t;
  const others = (Object.keys(TELL_TEXT) as Tell[]).filter(x => x !== t);
  return others[(rng() * others.length) | 0];
}
export const TELL_MOVES: Record<Tell, string[]> = { windup: ['heavy'], bounce: ['quick'], plant: ['guard'], shifty: ['feint'], light: ['dodge'] };

/* ---------- resolution ---------- */
type Played = Move | 'sulk' | 'stunned';
/** One visual beat for the client: on = the Kino it happened to (A or B). */
export interface Fx { on: 'A' | 'B'; k: 'hit' | 'block' | 'dodge' | 'miss' | 'heal' | 'read' | 'note'; t?: string; n?: number; big?: boolean; crit?: boolean; super?: boolean; counter?: boolean }
export interface TurnOut { a: Played; b: Played; aObeyed: boolean; bObeyed: boolean; log: string[]; dmgA: number; dmgB: number; fx: Fx[] }

const PRIORITY = (f: Fighter, m: Played) => m === 'quick' || (m === 'sig' && ['ember:base', 'air:base'].includes(powKey(f as any)));
const isAttackKind = (m: Played) => m === 'heavy' || m === 'feint' || m === 'sig' || m === 'elder' || m === 'finish';

/**
 * Resolve one turn. pa and pb are each keeper's pick (already checked as legal).
 * Mutates both fighters. Returns what each pet actually did and a short log.
 */
export function resolveTurn(A: Fighter, Bf: Fighter, pa: Move, pb: Move, rng: () => number = Math.random): TurnOut {
  const log: string[] = [], fx: Fx[] = [];
  const dealt = { A: 0, B: 0 };
  // Sudden heat: from turn HEAT_TURN on, every hit lands 20% harder per turn and energy comes back faster.
  const turnNo = A.turns = (A.turns || 0) + 1; Bf.turns = turnNo;
  const heat = heatMult(turnNo);
  if (turnNo === HEAT_TURN) { log.push('Sudden heat! Every hit lands harder from now on.'); fx.push({ on: 'A', k: 'note', t: '🔥 SUDDEN HEAT' }); }
  const side = (f: Fighter): 'A' | 'B' => (f === A ? 'A' : 'B');
  // 1. Obedience, then stun.
  const decide = (f: Fighter, pick: Move): [Played, boolean] => {
    if (f.stun) { f.stun = false; return ['stunned', true]; }
    if (rng() < obeyChance(f)) return [pick, true];
    let m: Played = ownMove(f, rng);
    if (m !== 'sulk' && blocked(f, m)) m = 'guard';
    return [m, m === pick];
  };
  let [ma, oa] = decide(A, pa), [mb, ob] = decide(Bf, pb);
  if (!oa) { log.push(ma === 'sulk' ? `${A.name} ignores you and sulks.` : `${A.name} ignores you and goes for ${moveName(A, ma).toLowerCase()}.`); fx.push({ on: 'A', k: 'note', t: ma === 'sulk' ? 'SULKS 😤' : 'IGNORES YOU' }); }
  if (!ob) fx.push({ on: 'B', k: 'note', t: mb === 'sulk' ? 'SULKS 😤' : 'DISOBEYS' });
  if (!ob) log.push(mb === 'sulk' ? `${Bf.name} ignores its keeper and sulks.` : `${Bf.name} ignores its keeper and goes for ${moveName(Bf, mb).toLowerCase()}.`);
  if (ma === 'stunned') log.push(`${A.name} is stunned and can't move.`);
  if (mb === 'stunned') log.push(`${Bf.name} is stunned and can't move.`);

  // 2. Pay energy, set this turn's defenses.
  const stance = new Map<Fighter, { guard: boolean; dodge: boolean; evade: boolean; shield: boolean; m: Played }>();
  for (const [f, m] of [[A, ma], [Bf, mb]] as [Fighter, Played][]) {
    if (m !== 'sulk' && m !== 'stunned') f.en -= cost(f, m);
    stance.set(f, { guard: m === 'guard', dodge: m === 'dodge', evade: false, shield: false, m });
    if (m === 'sig') {
      const k = powKey(f as any);
      if (k === 'air:base' || k === 'air:gentle') stance.get(f)!.evade = true;
      if (k === 'pud:base') stance.get(f)!.shield = true;
    }
    if (m === 'elder' && f.sp === 'air') stance.get(f)!.evade = true;
  }
  // Last turn's root and stagger applied to this pick only; clear them now.
  for (const f of [A, Bf]) { f.root = false; f.stagger = false; }
  // Feint breaks a guard before anything lands, and staggers the guard's owner for the next pick.
  for (const [f, o] of [[A, Bf], [Bf, A]] as [Fighter, Fighter][]) {
    const so = stance.get(o)!;
    if (stance.get(f)!.m === 'feint' && so.guard) { so.guard = false; o.stagger = true; log.push(`${f.name}'s feint breaks ${o.name}'s guard!`); }
  }

  // 3. Damage.
  const base = (a: Fighter) => 5 + a.lvl * 1.6 + a.power * 0.5;
  // Casual fights: a clean dodge or block strikes back, so careful play still moves the fight along.
  const counter = (c: Fighter, t: Fighter, x = 1) => {
    if (!c.counter || c.hp <= 0 || t.hp <= 0) return;
    t.rattled = 2; // shaken for its next pick: a little less likely to obey
    const dm = Math.max(1, Math.round(base(c) * 0.6 * x * (c.dm || 1) * (1 + (c.agi || 0) / 150) * (0.9 + rng() * 0.2)));
    t.hp = Math.max(0, t.hp - dm); t.hitTaken++;
    if (t === A) dealt.B += dm; else dealt.A += dm;
    fx.push({ on: side(t), k: 'hit', n: dm, counter: true }); log.push(`${c.name} counters for ${dm}!`);
  };
  const hit = (a: Fighter, d: Fighter, mult: number, kind: Played, opts: { pierce?: boolean; noDodge?: boolean } = {}) => {
    const sd = stance.get(d)!, ra = ROLE[a.sp] || ({} as any), rd = ROLE[d.sp] || ({} as any);
    if (a.murk) { a.murk = false; if (rng() < 0.7) { log.push(`${a.name} misses in the murk.`); fx.push({ on: side(d), k: 'miss' }); return 0; } }
    if (kind === 'quick' && sd.m === 'feint') { log.push(`${a.name} bites on ${d.name}'s feint and swings at air.`); fx.push({ on: side(d), k: 'dodge' }); fx.push({ on: side(a), k: 'note', t: 'BAITED' }); return 0; }
    if (kind === 'heavy' && sd.m === 'quick' && d.hp > 0) { log.push(`${d.name}'s quick strike interrupts ${a.name}'s heavy blow!`); fx.push({ on: side(a), k: 'note', t: 'INTERRUPTED' }); a.stagger = true; return 0; }
    if (sd.evade) { log.push(`${d.name} rides the wind out of reach.`); fx.push({ on: side(d), k: 'dodge' }); return 0; }
    if (sd.dodge && !opts.noDodge && kind !== 'quick') { log.push(`${d.name} dodges ${a.name}'s ${moveName(a, kind).toLowerCase()}.`); fx.push({ on: side(d), k: 'dodge' }); d.nDodge = (d.nDodge || 0) + 1; if (kind === 'heavy') { a.stagger = true; counter(d, a, 1.25); } else counter(d, a); return 0; }
    if (!sd.guard && !sd.dodge && !opts.pierce && (d.agi || 0) > 0 && rng() < slipChance(d.agi)) { log.push(`${d.name} slips the hit. Agility!`); fx.push({ on: side(d), k: 'note', t: '💨 SLIPS!' }); d.nSlip = (d.nSlip || 0) + 1; return 0; }
    let dm = heat * statMult(a.off || 0, d.def || 0) * base(a) * mult * (0.9 + rng() * 0.2) * (a.grudge || 1) * (ra.atk || 1) * (rd.def || 1) * (a.home ? 1.15 : 1) * (a.dm || 1);
    let tail = '', crit = false, sup = false;
    if (adv(a.sp, d.sp)) { dm *= 1.25; tail = ' Super effective!'; sup = true; } else if (adv(d.sp, a.sp)) dm *= 0.8;
    if (a.sp === 'ember' && d.hp < d.max / 2) dm *= 1.2;
    if (a.trust > 70 && rng() < 0.1) { dm *= 1.4; tail += ' Bond crit!'; crit = true; }
    if (sd.guard) {
      if (kind === 'quick') { log.push(`${d.name} guards and blocks ${a.name}'s quick strike.`); fx.push({ on: side(d), k: 'block' }); d.nBlock = (d.nBlock || 0) + 1; counter(d, a); return 0; }
      if (kind === 'heavy') { dm *= 1 - 0.4 * blockSoak(a.off || 0, d.def || 0); sd.guard = false; d.stagger = true; log.push(`${a.name}'s heavy blow smashes through the guard!`); fx.push({ on: side(d), k: 'note', t: 'GUARD BROKEN' }); }
      else { dm *= opts.pierce ? 0.75 : 1 - blockSoak(a.off || 0, d.def || 0); d.nBlock = (d.nBlock || 0) + 1; }
    }
    if (d.sp === 'pud' && !d.hitTaken) dm *= 0.6;
    if (sd.shield) dm *= 0.5;
    dm = Math.max(1, Math.round(dm));
    if (d.trust > 70 && d.hp - dm <= 0 && d.hp > d.max * 0.25 && rng() < 0.3) { dm = d.hp - 1; log.push(`${d.name} hangs on out of loyalty!`); fx.push({ on: side(d), k: 'note', t: '♥ HANGS ON!' }); }
    d.hp = Math.max(0, d.hp - dm); d.hitTaken++; a.nHit = (a.nHit || 0) + 1;
    fx.push({ on: side(d), k: 'hit', n: dm, big: dm >= d.max * 0.15, crit, super: sup });
    if (d === A) dealt.B += dm; else dealt.A += dm;
    log.push(`${a.name}'s ${moveName(a, kind).toLowerCase()} hits ${d.name} for ${dm}.${sd.guard ? ' Guard softens it.' : ''}${tail}`);
    const back = (sd.shield ? 0.4 : 0) + (d.thorns > 0 ? 0.4 : 0);
    if (back) { const t = Math.max(1, Math.round(dm * back)); a.hp = Math.max(0, a.hp - t); log.push(`${t} splashes back at ${a.name}.`); }
    return dm;
  };
  const heal = (f: Fighter, x: number) => { const h = Math.min(f.max - f.hp, Math.round(f.max * x)); f.hp += h; if (h > 0) fx.push({ on: side(f), k: 'heal', n: h }); return h; };

  const combo = (a: Fighter, m: Played) => {
    const c = comboOf(a, m); if (!c) return 1;
    log.push(`Combo! ${a.name} goes for a ${c.name}.`); fx.push({ on: side(a), k: 'note', t: c.name.toUpperCase() }); a.nCombo = (a.nCombo || 0) + 1;
    return c.x;
  };
  const act = (a: Fighter, d: Fighter, m: Played, force = false) => {
    if (a.hp <= 0 && !force) return;
    switch (m) {
      case 'quick': hit(a, d, 0.8 * combo(a, m), m); break;
      case 'heavy': hit(a, d, 1.8 * combo(a, m), m); break;
      case 'feint': hit(a, d, 0.5 * combo(a, m), m); break;
      case 'guard': break;
      case 'dodge': break;
      case 'sig': {
        a.cd = 3; const k = powKey(a as any); log.push(`${a.name} uses ${sigName(a)}!`);
        switch (k) {
          case 'ember:base': if (hit(a, d, 1.3, m, { pierce: true }) && rng() < 0.5) { d.burn = 2; log.push(`${d.name} is burned.`); } break;
          case 'ember:gentle': log.push(`${a.name} heals ${heal(a, 0.3)}.`); a.burn = 0; a.poison = 0; break;
          case 'ember:fierce': { hit(a, d, 2.2, m); const r = Math.round(a.max * 0.1); a.hp = Math.max(0, a.hp - r); log.push(`Recoil for ${r}.`); } break;
          case 'ember:wild': { const r = rng(); if (r < 0.4) hit(a, d, 2.4, m); else if (r < 0.7) { d.burn = 2; d.poison = Math.min(4, d.poison + 1); log.push(`${d.name} is burned and poisoned.`); } else { const b = Math.round(a.max * 0.1); a.hp = Math.max(0, a.hp - b); log.push(`It backfires for ${b}!`); } } break;
          case 'moss:base': hit(a, d, 0.4, m); log.push(`${a.name} heals ${heal(a, 0.15)}, and roots hold ${d.name} in place.`); d.root = true; break;
          case 'moss:gentle': a.regen = 3; log.push('Healing sunlight surrounds it.'); break;
          case 'moss:fierce': a.thorns = 3; log.push('Brambles cover it.'); break;
          case 'moss:wild': if (hit(a, d, 0.6, m)) { d.poison = Math.min(4, d.poison + 1); log.push(`Poison x${d.poison}.`); } break;
          case 'pud:base': log.push(`A wall of water rises around ${a.name}.`); break;
          case 'pud:gentle': heal(a, 0.2); heal(d, 0.2); log.push('Both pets feel calmer.'); break;
          case 'pud:fierce': hit(a, d, 1.2 + 1.6 * (1 - d.hp / d.max), m); break;
          case 'pud:wild': if (hit(a, d, 0.6, m)) { d.murk = true; log.push(`${d.name} can barely see.`); } break;
          case 'air:base': hit(a, d, 1.0, m); break;
          case 'air:gentle': log.push(`${a.name} heals ${heal(a, 0.2)}.`); break;
          case 'air:fierce': hit(a, d, 1.9, m); a.root = true; break;
          case 'air:wild': if (hit(a, d, 0.8, m) && rng() < 0.4) { d.stun = true; log.push(`${d.name} is stunned by static.`); } break;
        }
        break;
      }
      case 'finish': {
        a.focus = 0; log.push(`${a.name} unleashes ${moveName(a, 'finish')}!`);
        hit(a, d, 2.6, m, { noDodge: true, pierce: true });
        if (d.hp <= 0) a.finKO = true;
        break;
      }
      case 'elder': {
        a.elderUsed = true; log.push(`${a.name} unleashes ${elderName(a)}!`);
        if (a.sp === 'ember') { if (hit(a, d, 2.4, m, { noDodge: true })) { d.burn = 3; log.push(`${d.name} is engulfed in flames.`); } }
        else if (a.sp === 'moss') { log.push(`${a.name} heals ${heal(a, 0.4)}.`); a.burn = 0; a.poison = 0; a.thorns = 3; }
        else if (a.sp === 'air') { hit(a, d, 1.1, m, { noDodge: true }); if (d.hp > 0) hit(a, d, 1.1, m, { noDodge: true }); }
        else { if (hit(a, d, 2.2, m, { noDodge: true }) && rng() < 0.5) { d.stun = true; log.push(`${d.name} is swept off its feet.`); } }
        break;
      }
    }
  };

  // Priority moves land first; if both are priority, Air goes first. Otherwise both land together,
  // so a pet knocked out by a same-speed hit still lands its own move.
  const pA = PRIORITY(A, ma), pB = PRIORITY(Bf, mb);
  const airA = A.sp === 'air', airB = Bf.sp === 'air';
  let first: Fighter | null = null;
  if (pA && !pB) first = A; else if (pB && !pA) first = Bf;
  else if (pA && pB && airA !== airB) first = airA ? A : Bf;
  if (first) {
    const second = first === A ? Bf : A, mf = first === A ? ma : mb, ms = first === A ? mb : ma;
    act(first, second, mf);
    if (second.hp > 0) act(second, first, ms);
  } else {
    const bAlive = Bf.hp > 0;
    act(A, Bf, ma); act(Bf, A, mb, bAlive);
  }
  for (const [f, m] of [[A, ma], [Bf, mb]] as [Fighter, Played][]) {
    if (m === 'guard' && stance.get(f)!.guard) f.en += 1;
  }
  if (ma === 'guard' && mb === 'guard') log.push('Both pets brace and circle, waiting.');
  // Winning the turn (picking the move that beats theirs, or dealing more damage) charges the finisher.
  for (const [f, m, om, mine, theirs] of [[A, ma, mb, dealt.A, dealt.B], [Bf, mb, ma, dealt.B, dealt.A]] as [Fighter, Played, Played, number, number][]) {
    if (m !== 'finish' && (f.focus || 0) < FOCUS_MAX && f.hp > 0 && (beats(m, om) || mine > theirs)) {
      f.focus = (f.focus || 0) + 1;
      if (f.focus < FOCUS_MAX && (f.foc || 0) > 0 && rng() < surgeChance(f.foc)) { f.focus++; log.push(`${f.name}'s focus surges!`); fx.push({ on: side(f), k: 'note', t: '✨ FOCUS SURGE' }); }
      fx.push({ on: side(f), k: 'read', n: f.focus });
      log.push(f.focus >= FOCUS_MAX ? `${f.name}'s finisher is ready!` : `${f.name} wins the turn. Finisher ${f.focus}/${FOCUS_MAX}.`);
    }
  }

  // 4. End of turn: statuses, energy, cooldowns, history.
  for (const [f, m] of [[A, ma], [Bf, mb]] as [Fighter, Played][]) {
    if (f.hp > 0) {
      if (f.burn > 0) { const b = Math.max(1, Math.round(f.max * 0.06)); f.hp = Math.max(0, f.hp - b); f.burn--; log.push(`${f.name} burns for ${b}.`); }
      if (f.poison > 0) { const b = Math.max(1, Math.round(f.max * 0.04 * f.poison)); f.hp = Math.max(0, f.hp - b); log.push(`Poison deals ${b} to ${f.name}.`); }
      if (f.regen > 0) { log.push(`${f.name} regrows ${heal(f, 0.12)}.`); f.regen--; }
      if (f.sp === 'moss' && f.hp > 0 && f.hp < f.max) heal(f, 0.03);
    }
    if (f.thorns > 0) f.thorns--;
    f.lastDodge = m === 'dodge';
    if (m === 'dodge') f.tDodge = (f.tDodge || 0) + 1; else if (m === 'guard') f.tGuard = (f.tGuard || 0) + 1;
    if (m !== 'sig' && f.cd > 0) f.cd--;
    f.en = Math.min(EN_MAX, f.en + EN_GAIN + (heat > 1 ? 1 : 0));
    if (f.rattled) f.rattled--;
    f.hist = [...f.hist, m].slice(-3);
    f.uses = { ...(f.uses || {}), [m]: (f.uses?.[m] || 0) + 1 };
  }
  return { a: ma, b: mb, aObeyed: oa, bObeyed: ob, log, dmgA: dealt.A, dmgB: dealt.B, fx };
}
