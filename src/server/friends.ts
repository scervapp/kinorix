// Friends: share a code or invite link, see each other's Kinos, send a daily gift, and challenge each other
// to friendly spars. There is no player search and no free-text chat, which keeps it safe for a 13+ game.
// Friend codes live in game_kv ('fc:CODE' -> { uid }). Spar challenges are held in memory on this one server,
// like live fight rooms; a restart just drops pending challenges.
/* eslint-disable @typescript-eslint/no-explicit-any */
import type { Store } from './store.js';
import type { Game } from '../game/engine.js';
import { MAX_FRIENDS } from '../game/engine.js';
import { startRoom, liveView, leaveQueue } from './arena.js';

type Run = (uid: string, fn: (g: Game) => any) => Promise<{ game: Game; version: number }>;
let store: Store, run: Run;
export function initFriends(s: Store, r: Run) { store = s; run = r; }

/* ---------- codes ---------- */
const ABC = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no 0/O or 1/I, easy to read out loud
const rndCode = () => Array.from(globalThis.crypto.getRandomValues(new Uint32Array(6)), n => ABC[n % ABC.length]).join('');
export const cleanCode = (c: string) => String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
export const showCode = (c: string) => c ? c.slice(0, 3) + '-' + c.slice(3) : '';

async function newCode(uid: string): Promise<string> {
  for (let i = 0; i < 6; i++) {
    const c = rndCode();
    if (await store.kvPut('fc:' + c, { uid }, 0)) return c; // insert fails if the code is taken
  }
  throw new Error('could not make a friend code');
}
/** This keeper's code, made the first time it is asked for. */
async function codeOf(uid: string): Promise<string> {
  const S = (await store.load(uid))?.state;
  if (S?.fcode) return S.fcode;
  const c = await newCode(uid);
  let out = c;
  await run(uid, g => { if (g.S.fcode) out = g.S.fcode; else g.S.fcode = c; });
  return out;
}
/** Swap to a fresh code, so an old code that was shared too widely stops working. */
export async function resetCode(uid: string): Promise<string> {
  const S = (await store.load(uid))?.state, old = S?.fcode;
  const c = await newCode(uid);
  await run(uid, g => { g.S.fcode = c; g.say('New friend code ready. Your old code no longer works.'); });
  if (old) { const kv = await store.kvGet('fc:' + old); if (kv) await store.kvPut('fc:' + old, { uid: null }, kv.version); }
  return c;
}

/* ---------- adding ---------- */
export async function addByCode(uid: string, raw: string): Promise<string> {
  const code = cleanCode(raw);
  if (code.length !== 6) return 'Friend codes have 6 letters and numbers, like KX7-4PQ.';
  const kv = await store.kvGet('fc:' + code);
  const other = kv?.value?.uid as string | undefined;
  if (!other) return 'No keeper has that code. Check it and try again.';
  if (other === uid) return "That's your own code. Share it with a friend instead.";
  const me = (await store.load(uid))?.state, them = (await store.load(other))?.state;
  if (!them?.ageOk) return 'No keeper has that code. Check it and try again.';
  if ((me?.friends || []).some((f: any) => f.id === other)) return `You're already friends with ${them.name || 'that keeper'}.`;
  if ((me?.friends || []).length >= MAX_FRIENDS) return `You can have up to ${MAX_FRIENDS} friends. Remove one first.`;
  if ((them.friends || []).length >= MAX_FRIENDS) return `${them.name || 'That keeper'} already has ${MAX_FRIENDS} friends.`;
  let myName = 'A keeper';
  await run(uid, g => { myName = g.S.name || 'A keeper'; g.friendAdd(other, them.name || 'Keeper'); g.say(`You and ${them.name || 'your friend'} are now friends!`, 5000); });
  await store.sendInbox([{ userId: other, kind: 'friend_add', data: { id: uid, name: myName } }]);
  return '';
}

/* ---------- the list ---------- */
const ONLINE_MS = 3 * 60000;
export async function friendsView(uid: string) {
  const code = await codeOf(uid);
  const S = (await store.load(uid))?.state || {};
  const list: any[] = S.friends || [];
  const pets = await store.petsByOwners(list.map(f => f.id));
  const day = S.gifts?.day, sent: string[] = S.gifts?.sent || [];
  const t = Date.now();
  const friends = list.map(f => {
    const mine = pets.filter(p => p.owner_id === f.id);
    const seen = Math.max(0, ...mine.map(p => Date.parse(p.updated_at || '') || 0));
    const kinos = mine.filter(p => p.snapshot?.status === 'alive').sort((a, b) => b.lvl - a.lvl).slice(0, 4)
      .map(p => { const x = p.snapshot; return { id: x.id, name: x.name, sp: x.sp, lvl: x.lvl, stage: x.stage, branch: x.branch, genes: x.genes, wins: x.wins, losses: x.losses, line: x.line, gen: x.gen, rib: x.rib }; });
    return { id: f.id, name: mine[0]?.owner_name || f.name, since: f.at, seen: seen || null, online: !!seen && t - seen < ONLINE_MS, kinos, gifted: !!day && sent.includes(f.id) && isToday(S, day) };
  }).sort((a, b) => (+b.online - +a.online) || ((b.seen || 0) - (a.seen || 0)));
  return { code: showCode(code), friends, ...ping(uid) };
}
// The gift list is per local day; the engine resets it on the next gift, so a stale day just means "not sent today".
function isToday(S: any, day: string) { const d = new Date(Date.now() - (S.tzOff || 0) * 60000); return day === d.getUTCFullYear() + '-' + (d.getUTCMonth() + 1) + '-' + d.getUTCDate(); }

/* ---------- friendly spar challenges ---------- */
const CHALLENGE_MS = 90000;
interface Ch { from: string; fromName: string; to: string; toName: string; at: number; declined?: number }
const byTarget = new Map<string, Ch>(), bySender = new Map<string, Ch>();
function live(c: Ch | undefined) { return c && Date.now() - c.at < CHALLENGE_MS ? c : undefined; }
function drop(c: Ch) { if (byTarget.get(c.to) === c) byTarget.delete(c.to); if (bySender.get(c.from) === c) bySender.delete(c.from); }

/** Cheap, in-memory: polled by the client every few seconds. */
export function ping(uid: string) {
  const inc = live(byTarget.get(uid)), out = bySender.get(uid);
  const o = out && (out.declined ? Date.now() - out.declined < 15000 : live(out)) ? out : undefined;
  return {
    invite: inc && !inc.declined ? { from: inc.from, name: inc.fromName, left: CHALLENGE_MS - (Date.now() - inc.at) } : null,
    out: o ? { to: o.to, name: o.toName, declined: !!o.declined, left: Math.max(0, CHALLENGE_MS - (Date.now() - o.at)) } : null,
    live: !!liveView(uid),
  };
}
export async function challenge(uid: string, id: string): Promise<string> {
  const S = (await store.load(uid))?.state, f = (S?.friends || []).find((x: any) => x.id === id);
  if (!f) return 'You can only challenge friends.';
  if (liveView(uid)) return 'Finish your fight first.';
  if (liveView(id)) return `${f.name} is in a fight right now. Try again in a minute.`;
  const p = S.pet;
  if (!p || p.status !== 'alive') return 'Choose a living Kino first.';
  if (p.koUntil > Date.now()) return `${p.name} is knocked out and sleeping it off.`;
  if (p.energy < 20) return `${p.name} is too tired to spar. It needs 20 energy.`;
  const prev = bySender.get(uid); if (prev) drop(prev);
  const theirs = live(byTarget.get(id));
  if (theirs && !theirs.declined && theirs.from !== uid) return `Someone else just challenged ${f.name}. Try again in a minute.`;
  // If they already challenged me, this is a yes.
  const mine = live(byTarget.get(uid));
  if (mine && mine.from === id && !mine.declined) return accept(uid);
  const c: Ch = { from: uid, fromName: S.name || 'A friend', to: id, toName: f.name, at: Date.now() };
  byTarget.set(id, c); bySender.set(uid, c);
  return '';
}
export async function accept(uid: string): Promise<string> {
  const c = live(byTarget.get(uid));
  if (!c || c.declined) return 'That challenge ran out. Send one back!';
  drop(c);
  const S = (await store.load(uid))?.state;
  if (!(S?.friends || []).some((x: any) => x.id === c.from)) return 'You can only spar with friends.';
  leaveQueue(uid); leaveQueue(c.from);
  const ok = await startRoom(c.from, uid, { kind: 'friend' });
  return ok ? '' : "The spar couldn't start: one of the Kinos is too tired, asleep, or already fighting.";
}
export function decline(uid: string) { const c = live(byTarget.get(uid)); if (c) { byTarget.delete(uid); c.declined = Date.now(); } }
export function cancel(uid: string) { const c = bySender.get(uid); if (c) drop(c); }
setInterval(() => { for (const c of [...bySender.values()]) if (Date.now() - c.at > CHALLENGE_MS + 20000) drop(c); }, 30000).unref();
