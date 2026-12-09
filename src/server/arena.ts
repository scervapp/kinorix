// Ranked matchmaking and live fight rooms. Live fights are held in memory on this one server;
// if the server restarts mid-fight, the fight is called off and neither Kino is affected.
/* eslint-disable @typescript-eslint/no-explicit-any */
import { makeFighter, resolveTurn, aiPick, blocked, legal, cost, moveName, COST, TURN_MS, GRACE_MS, REVEAL_MS, MAX_TURNS, type Fighter, type Move } from '../game/fight.js';
import { findKeeper } from '../game/keepers.js';
import { effTrust, type Game } from '../game/engine.js';

type Run = (uid: string, fn: (g: Game) => any, need?: { defenders?: boolean }) => Promise<{ game: Game; version: number }>;

interface QEntry { uid: string; lvl: number; at: number; aiAt: number; seen: number; keeper: string }
interface Side { uid: string; keeper: string; f: Fighter; pick: Move | null; miss: number; quit?: boolean; record: { w: number; l: number } }
export interface Room { id: string; sides: [Side, Side]; turn: number; turnAt: number; last: any; over: boolean; endedAt?: number }

const queue = new Map<string, QEntry>();
export const rooms = new Map<string, Room>();
const byUid = new Map<string, string>();
const uuid = () => (globalThis.crypto as any).randomUUID();
let run: Run;
export function initArena(r: Run) { run = r; setInterval(() => { tick().catch(e => console.error('[arena tick]', e.message)); }, 500).unref(); }

/* ---------- views ---------- */
const pub = (f: Fighter) => ({ name: f.name, sp: f.sp, stage: f.stage, branch: f.branch, lvl: f.lvl, hp: f.hp, max: f.max, en: f.en, cd: f.cd, elderUsed: f.elderUsed, slot: f.slot, hist: f.hist, burn: f.burn, poison: f.poison, root: f.root, stagger: f.stagger, stun: f.stun, lastDodge: f.lastDodge, genes: f.genes, wounds: f.wounds });
const moves = (f: Fighter) => (['quick', 'heavy', 'feint', 'guard', 'dodge', f.slot] as Move[]).map(m => ({ m, name: moveName(f, m), cost: cost(f, m), why: blocked(f, m) }));
/** The same view shape for AI fights and live fights, so the client can't tell them apart. */
export function aiView(B: any, now: number) {
  if (!B || B.live) return null;
  const last = B.last ? { ...B.last, revealIn: Math.max(0, (B.last.revealAt || 0) - now) } : null;
  if (last) { delete last.revealAt; delete last.auto; }
  return {
    id: B.id, kind: B.kind, turn: B.turn, endsIn: B.over ? 0 : Math.max(0, B.turnAt + TURN_MS - now), startsIn: Math.max(0, B.turnAt - now),
    me: pub(B.me), opp: pub(B.opp), keeper: B.keeper ? { name: B.keeper.name, record: B.keeper.record } : null,
    oppLocked: !B.over && now >= (B.oppLockAt || 0), oppLockIn: B.over ? 0 : Math.max(0, (B.oppLockAt || 0) - now), meLocked: false, last, over: B.over, result: B.result || null, moves: B.over ? [] : moves(B.me),
    region: B.region, rival: B.rival,
  };
}
function roomView(R: Room, uid: string, now: number) {
  const i = R.sides[0].uid === uid ? 0 : 1, me = R.sides[i], op = R.sides[1 - i];
  const last = R.last ? { turn: R.last.turn, mine: R.last.played[i], theirs: R.last.played[1 - i], picked: R.last.picked[i], obeyed: R.last.obeyed[i], log: R.last.log, revealIn: 0 } : null;
  return {
    id: R.id, kind: 'ranked', turn: R.turn, endsIn: R.over ? 0 : Math.max(0, R.turnAt + TURN_MS - now), startsIn: Math.max(0, R.turnAt - now),
    me: pub(me.f), opp: pub(op.f), keeper: { name: op.keeper, record: op.record },
    oppLocked: !!op.pick, meLocked: !!me.pick, last, over: R.over ? 'pending' : null, result: null, moves: R.over ? [] : moves(me.f),
  };
}
export function fightView(uid: string, S: any, now: number) {
  const id = S?.battle?.live;
  if (id) { const R = rooms.get(id); return R && !R.over ? roomView(R, uid, now) : null; }
  return aiView(S?.battle, now);
}
/** Live fight view without touching saved state (cheap enough to poll every second). */
export function liveView(uid: string, now = Date.now()) { const id = byUid.get(uid), R = id ? rooms.get(id) : null; return R && !R.over ? roomView(R, uid, now) : null; }
export function queueView(uid: string, now: number) { const q = queue.get(uid); return q ? { since: now - q.at } : null; }
/** Called before each action: a live fight that no longer exists (server restart) is dropped. */
export function dropStaleLive(g: Game) {
  const B = g.S.battle;
  if (B?.live && !rooms.has(B.live)) { g.S.battle = null; const p = g.S.pet; if (p && p.id === B.petId) p.energy = Math.min(100, p.energy + 20); g.say('That fight was called off. Your Kino is fine.'); }
}

/* ---------- queue ---------- */
export async function joinQueue(uid: string) {
  let ok = false;
  const o = await run(uid, g => {
    g.advance(); g.catchUp();
    const p = g.S.pet, why = g.cantFight(p);
    if (why) return void g.say(why);
    if (g.S.battle && !g.S.battle.over) return void g.say('Finish the fight first.');
    if (g.S.battle?.over) g.S.battle = null;
    ok = true;
    const now = Date.now();
    queue.set(uid, { uid, lvl: p.lvl, at: now, seen: now, aiAt: now + 9000 + Math.random() * 11000, keeper: g.S.name || 'A keeper' });
  });
  if (ok) await tryMatch(uid);
  return o;
}
export function leaveQueue(uid: string) { queue.delete(uid); }
/** The client polls while queued; this is where the AI fallback kicks in. */
export async function pollQueue(uid: string) {
  const q = queue.get(uid); if (!q) return;
  q.seen = Date.now();
  if (await tryMatch(uid)) return;
  if (Date.now() >= q.aiAt) {
    queue.delete(uid);
    await run(uid, g => {
      g.advance();
      const defs = (g.ctx.defenders || []).filter((d: any) => Math.abs(d.lvl - (g.S.pet?.lvl || 1)) <= 3);
      if (defs.length && Math.random() < 0.35) g.rankedAI({ defender: defs[(Math.random() * defs.length) | 0] });
      else g.rankedAI({ keeper: findKeeper(g.S.pet?.lvl || 1, g.S.recentKeepers || []) });
    }, { defenders: true });
  }
}
async function tryMatch(uid: string): Promise<boolean> {
  const q = queue.get(uid); if (!q) return false;
  const now = Date.now(), band = now - q.at > 10000 ? 6 : 3;
  let best: QEntry | null = null;
  for (const o of queue.values()) {
    if (o.uid === uid || now - o.seen > 15000) continue;
    if (Math.abs(o.lvl - q.lvl) <= band && (!best || o.at < best.at)) best = o;
  }
  if (!best) return false;
  queue.delete(uid); queue.delete(best.uid);
  await startRoom(best.uid, uid);
  return true;
}
async function startRoom(a: string, b: string) {
  const id = uuid();
  const snap: any[] = [];
  for (const uid of [a, b]) {
    await run(uid, g => {
      g.advance();
      const p = g.S.pet;
      if (g.cantFight(p) || (g.S.battle && !g.S.battle.over)) { snap.push(null); return; }
      snap.push({ uid, keeper: g.S.name || 'A keeper', f: makeFighter({ ...p, trust: effTrust(p) + 5 * (p.resent || 0) }), record: { w: p.wins, l: p.losses } });
    });
  }
  if (!snap[0] || !snap[1]) { // one of them can't fight any more: put the other back in the queue
    for (const s of snap) if (s) queue.set(s.uid, { uid: s.uid, lvl: s.f.lvl, at: Date.now(), seen: Date.now(), aiAt: Date.now() + 6000, keeper: s.keeper });
    return;
  }
  const now = Date.now();
  const R: Room = { id, sides: [{ ...snap[0], pick: null, miss: 0 }, { ...snap[1], pick: null, miss: 0 }], turn: 1, turnAt: now + 1500, last: null, over: false };
  rooms.set(id, R); byUid.set(a, id); byUid.set(b, id);
  await run(a, g => g.liveStart(id, { keeper: R.sides[1].keeper, pet: pub(R.sides[1].f) }));
  await run(b, g => g.liveStart(id, { keeper: R.sides[0].keeper, pet: pub(R.sides[0].f) }));
}

/* ---------- live turns ---------- */
export async function liveMove(uid: string, m: string): Promise<boolean> {
  const id = byUid.get(uid), R = id ? rooms.get(id) : null;
  if (!R || R.over) return false;
  const s = R.sides.find(x => x.uid === uid)!;
  if (Date.now() < R.turnAt || s.pick) return true;
  s.pick = !blocked(s.f, m as Move) ? (m as Move) : 'guard'; s.miss = 0;
  if (R.sides.every(x => x.pick)) await resolve(R);
  return true;
}
export async function liveQuit(uid: string): Promise<boolean> {
  const id = byUid.get(uid), R = id ? rooms.get(id) : null;
  if (!R || R.over) return false;
  R.sides.find(x => x.uid === uid)!.quit = true;
  await finish(R);
  return true;
}
async function resolve(R: Room) {
  const [A, B] = R.sides;
  const pk = (s: Side, o: Side): Move => { if (s.pick) return s.pick; s.miss++; return s.miss >= 3 ? aiPick(s.f, o.f, 'cautious') : (legal(s.f).includes('guard') ? 'guard' : 'quick'); };
  const pa = pk(A, B), pb = pk(B, A);
  const out = resolveTurn(A.f, B.f, pa, pb);
  R.last = { turn: R.turn, played: [out.a, out.b], picked: [pa, pb], obeyed: [out.aObeyed, out.bObeyed], log: out.log, dmg: [out.dmgA, out.dmgB] };
  A.pick = null; B.pick = null; R.turn++; R.turnAt = Date.now() + REVEAL_MS;
  if (A.f.hp <= 0 || B.f.hp <= 0 || R.turn > MAX_TURNS) await finish(R);
}
async function finish(R: Room) {
  if (R.over) return;
  R.over = true; R.endedAt = Date.now();
  const [A, B] = R.sides;
  let aWins: boolean;
  if (A.quit || B.quit) aWins = !!B.quit;
  else if (A.f.hp <= 0 && B.f.hp <= 0) aWins = (R.last?.dmg?.[0] || 0) >= (R.last?.dmg?.[1] || 0);
  else if (B.f.hp <= 0) aWins = true; else if (A.f.hp <= 0) aWins = false;
  else aWins = A.f.hp / A.f.max >= B.f.hp / B.f.max;
  const sides: [Side, Side, boolean][] = [[A, B, aWins], [B, A, !aWins]];
  for (const [s, o, win] of sides) {
    const last = R.last ? { turn: R.last.turn, mine: R.last.played[s === A ? 0 : 1], theirs: R.last.played[s === A ? 1 : 0], picked: R.last.picked[s === A ? 0 : 1], obeyed: R.last.obeyed[s === A ? 0 : 1], log: R.last.log, revealAt: 0 } : null;
    await run(s.uid, g => {
      g.advance();
      g.liveEnd(R.id, { win, me: s.f, opp: o.f, keeper: { name: o.keeper, record: o.record }, turns: R.turn - 1, quit: !!s.quit });
      if (g.S.battle && last) { g.S.battle.last = last; g.S.battle.over = win ? 'win' : 'lose'; }
      if (g.S.battle) { delete g.S.battle.live; g.S.battle.id = R.id; g.S.battle.kind = 'ranked'; g.S.battle.turnAt = Date.now(); }
    }).catch(e => console.error('[arena finish]', s.uid, e.message));
  }
  for (const s of R.sides) byUid.delete(s.uid);
  setTimeout(() => rooms.delete(R.id), 60000).unref();
}
async function tick() {
  const now = Date.now();
  for (const R of rooms.values()) {
    if (R.over) continue;
    if (now > R.turnAt + TURN_MS + GRACE_MS) await resolve(R);
  }
  for (const q of queue.values()) if (now - q.seen > 30000) queue.delete(q.uid);
}
export { COST };
