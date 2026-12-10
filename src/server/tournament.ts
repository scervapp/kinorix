// The Ultimate Weekend Tournament: sign-ups all week, a single-elimination bracket of live death matches
// on Saturday and Sunday evenings (US Eastern), then the champion's title match on Sunday night.
// One record in game_kv holds the current tournament; the server's tick moves it along on the clock.
/* eslint-disable @typescript-eslint/no-explicit-any */
import type { Store } from './store.js';
import type { Game } from '../game/engine.js';
import { startRoom, type RoomEnd } from './arena.js';

type Run = (uid: string, fn: (g: Game) => any) => Promise<{ game: Game; version: number }>;

export const ENTRY_FEE = 150, ENTRY_LVL = 20, MAX_ENTRIES = 64, MIN_ENTRIES = 8, STIPEND = 100;
const WINDOW = 30 * 60000;
const ET = 'America/New_York';

/* ---------- US Eastern clock ---------- */
const fmt = new Intl.DateTimeFormat('en-US', { timeZone: ET, year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', hourCycle: 'h23', weekday: 'short' });
function etParts(t: number) {
  const o: any = {}; for (const p of fmt.formatToParts(new Date(t))) o[p.type] = p.value;
  return { y: +o.year, mo: +o.month, d: +o.day, h: +o.hour, mi: +o.minute, dow: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(o.weekday) };
}
/** UTC time of a US Eastern wall-clock time (handles daylight saving). */
export function etTime(y: number, mo: number, d: number, h = 0, mi = 0) {
  let t = Date.UTC(y, mo - 1, d, h + 5, mi);
  for (let i = 0; i < 2; i++) { const p = etParts(t); t += (Date.UTC(y, mo - 1, d, h, mi) - Date.UTC(p.y, p.mo - 1, p.d, p.h, p.mi)); }
  return t;
}
/** The tournament week containing `now`: Monday 00:00 ET through Sunday night. Keyed by its Saturday. */
export function weekSchedule(now: number) {
  const p = etParts(now), back = (p.dow + 6) % 7; // days since Monday
  const mon = new Date(Date.UTC(p.y, p.mo - 1, p.d - back));
  const day = (n: number) => { const x = new Date(mon.getTime() + n * 864e5); return [x.getUTCFullYear(), x.getUTCMonth() + 1, x.getUTCDate()] as const; };
  const [sy, sm, sd] = day(5), [uy, um, ud] = day(6), [my, mm, md] = day(0);
  return {
    week: `${sy}-${String(sm).padStart(2, '0')}-${String(sd).padStart(2, '0')}`,
    open: etTime(my, mm, md), close: etTime(sy, sm, sd, 12),
    rounds: [etTime(sy, sm, sd, 19), etTime(sy, sm, sd, 20), etTime(sy, sm, sd, 21), etTime(uy, um, ud, 17), etTime(uy, um, ud, 18), etTime(uy, um, ud, 19)],
    title: etTime(uy, um, ud, 20), end: etTime(uy, um, ud, 21), window: WINDOW,
  };
}

/* ---------- records ---------- */
interface Entry { uid: string; petId: string; name: string; keeper: string; sp: string; lvl: number; stage: number; branch: string | null }
interface Match { a: number | null; b: number | null; w: number | null; st: 'wait' | 'open' | 'live' | 'done'; ready: [boolean, boolean]; room?: string; note?: string; died?: boolean }
interface Champ { uid: string; petId: string; name: string; keeper: string; sp: string; lvl: number; streak: number; since: string }
interface Title { champ: Champ; challenger: number; st: 'wait' | 'open' | 'live' | 'done'; ready: [boolean, boolean]; room?: string; result?: string }
interface Tourney { week: string; sched: ReturnType<typeof weekSchedule>; status: 'signup' | 'running' | 'title' | 'done' | 'cancelled'; entries: Entry[]; rounds: Match[][]; pool: number; min: number; title: Title | null; paid?: boolean; test?: boolean; winner?: number | null }

let store: Store, run: Run, testTools = false;
let mutex: Promise<unknown> = Promise.resolve();
function locked<T>(fn: () => Promise<T>): Promise<T> { const p = mutex.catch(() => {}).then(fn); mutex = p; return p; }

async function kv<T>(key: string, init: () => T): Promise<{ value: T; version: number }> {
  return (await store.kvGet(key)) || { value: init(), version: 0 };
}
/** Read-modify-write a shared record, retrying on a version conflict. */
async function mutate<T>(key: string, init: () => T, fn: (v: T) => any): Promise<{ value: T; out: any }> {
  for (let i = 0; i < 4; i++) {
    const cur = await kv(key, init);
    const out = await fn(cur.value);
    if (out === false) return { value: cur.value, out };
    if (await store.kvPut(key, cur.value, cur.version)) return { value: cur.value, out };
  }
  throw new Error('tournament busy');
}
const fresh = (now = Date.now()): Tourney => { const sched = weekSchedule(now); return { week: sched.week, sched, status: 'signup', entries: [], rounds: [], pool: 0, min: MIN_ENTRIES, title: null }; };

export function initTournament(s: Store, r: Run, tt: boolean) {
  store = s; run = r; testTools = tt;
  setInterval(() => { locked(tick).catch(e => console.error('[tourney tick]', e.message)); }, tt ? 2000 : 10000).unref();
}

/* ---------- the clock ---------- */
async function tick() {
  const now = Date.now();
  await mutate<Tourney>('tourney', fresh, async T => {
    let changed = false;
    // A finished tournament rolls over to the next week's sign-ups once its Sunday is over.
    if (['done', 'cancelled'].includes(T.status) && now >= T.sched.end && (T.test || weekSchedule(now).week !== T.week)) { Object.assign(T, fresh(now)); return true; }
    if (T.status === 'signup' && now >= T.sched.close) {
      if (T.entries.length < T.min) {
        T.status = 'cancelled';
        for (const e of T.entries) await pay(e.uid, ENTRY_FEE, `The weekend tournament was called off (fewer than ${T.min} entries). Your ${ENTRY_FEE} coin entry fee is refunded.`);
      } else buildBracket(T);
      return true;
    }
    if (T.status === 'running') changed = (await runRounds(T, now)) || changed;
    if (T.status === 'title') changed = (await runTitle(T, now)) || changed;
    return changed;
  });
}
function buildBracket(T: Tourney) {
  const n = T.entries.length, size = 2 ** Math.ceil(Math.log2(Math.max(2, n)));
  const r0: Match[] = seedByLevel(T.entries.map(e => e.lvl), size).map(([a, b]) => ({ a, b, w: null, st: 'wait', ready: [false, false] }));
  T.rounds = [r0];
  for (let s = size / 4; s >= 1; s /= 2) T.rounds.push(Array.from({ length: s }, () => ({ a: null, b: null, w: null, st: 'wait', ready: [false, false] } as Match)));
  // Use the last round slots of the weekend so the final is always Sunday evening.
  const R = T.rounds.length; T.sched.rounds = T.sched.rounds.slice(T.sched.rounds.length - R);
  T.status = 'running';
}
/**
 * First-round pairs for a bracket of `size`, so Kinos of similar level meet each other and neighbouring matches
 * feed each other: sort by level (ties shuffled), the highest levels get the byes, the rest pair up with the next.
 */
export function seedByLevel(lvls: number[], size: number): [number | null, number | null][] {
  const order = lvls.map((l, i) => [l, Math.random(), i]).sort((x, y) => y[0] - x[0] || x[1] - y[1]).map(x => x[2]);
  const byes = size - lvls.length, pairs: [number | null, number | null][] = [];
  let k = 0;
  for (let m = 0; m < size / 2; m++) pairs.push(m < byes ? [order[k++], null] : [order[k++] ?? null, order[k++] ?? null]);
  return pairs;
}
async function runRounds(T: Tourney, now: number) {
  let changed = false;
  for (let r = 0; r < T.rounds.length; r++) {
    const prevDone = r === 0 || T.rounds[r - 1].every(m => m.st === 'done');
    if (!prevDone) break;
    for (const m of T.rounds[r]) {
      if (m.st === 'done' || m.st === 'live') continue;
      if (r > 0 && m.st === 'wait') { /* a and b are filled as earlier matches finish */ }
      const realA = m.a !== null, realB = m.b !== null;
      if (!realA || !realB) { m.w = realA ? m.a : realB ? m.b : null; m.st = 'done'; m.note = 'bye'; advance(T, r, m); changed = true; continue; }
      const start = T.sched.rounds[r];
      if (now >= start && m.st === 'wait') { m.st = 'open'; changed = true; }
      if (m.st === 'open' && now >= start + T.sched.window) {
        // Window closed without a fight: whoever readied up advances; nobody loses a Kino.
        m.w = m.ready[0] && !m.ready[1] ? m.a : m.ready[1] && !m.ready[0] ? m.b : null;
        m.st = 'done'; m.note = m.w === null ? 'no show' : 'walkover'; advance(T, r, m); changed = true;
      }
    }
  }
  const last = T.rounds[T.rounds.length - 1];
  if (last.every(m => m.st === 'done')) { T.winner = last[0].w; await afterFinal(T); changed = true; }
  return changed;
}
function advance(T: Tourney, r: number, m: Match) {
  const next = T.rounds[r + 1]; if (!next) return;
  const i = T.rounds[r].indexOf(m), nm = next[i >> 1];
  if (i % 2 === 0) nm.a = m.w; else nm.b = m.w;
}
async function afterFinal(T: Tourney) {
  const champ = (await kv<Champ | null>('champion', () => null)).value;
  const w = T.winner;
  if (w === null || w === undefined) { await finishWeek(T, champ ? `No one reached the title match. ${champ.name} stays champion.` : 'No winner this weekend.'); if (champ) await stipend(champ); return; }
  const E = T.entries[w];
  if (!champ || champ.uid === E.uid) { await crown(T, E, champ && champ.uid === E.uid ? champ.streak + 1 : 1); await finishWeek(T, `${E.keeper}'s ${E.name} won the tournament and is champion.`); return; }
  // Is the champion's Kino still alive? If not, the title is vacant.
  const alive = await championAlive(champ);
  if (!alive) { await crown(T, E, 1); await finishWeek(T, `${champ.name} is gone, so ${E.keeper}'s ${E.name} takes the vacant title.`); return; }
  T.title = { champ, challenger: w, st: 'wait', ready: [false, false] };
  T.status = 'title';
}
async function championAlive(c: Champ) {
  let ok = false;
  await run(c.uid, g => { g.advance(); ok = [g.S.pet, ...g.S.roster].some((p: any) => p && p.id === c.petId && p.status === 'alive'); });
  return ok;
}
async function runTitle(T: Tourney, now: number) {
  const X = T.title!; let changed = false;
  if (X.st === 'wait' && now >= T.sched.title) { X.st = 'open'; changed = true; }
  if (X.st === 'open' && now >= T.sched.title + T.sched.window) {
    const E = T.entries[X.challenger];
    if (X.ready[0] && !X.ready[1]) { await crown(T, E, 1); X.result = `${X.champ.keeper} didn't show up, so ${E.keeper}'s ${E.name} takes the title. ${X.champ.name} lives.`; }
    else if (X.ready[1] && !X.ready[0]) { await crown(T, null, X.champ.streak + 1, X.champ); X.result = `${E.keeper} didn't show up. ${X.champ.name} keeps the title.`; }
    else { await crown(T, null, X.champ.streak + 1, X.champ); X.result = `Nobody showed up for the title match. ${X.champ.name} keeps the title.`; }
    X.st = 'done'; await finishWeek(T, X.result); changed = true;
  }
  return changed;
}
async function crown(T: Tourney, E: Entry | null, streak: number, keep?: Champ) {
  const c: Champ = keep ? { ...keep, streak } : { uid: E!.uid, petId: E!.petId, name: E!.name, keeper: E!.keeper, sp: E!.sp, lvl: E!.lvl, streak, since: T.week };
  for (let i = 0; i < 4; i++) { const cur = await store.kvGet('champion'); if (await store.kvPut('champion', c, cur ? cur.version : 0)) break; }
  // The pet's fight record keeps titles won and defenses, for its profile and the champions board.
  await run(c.uid, g => { const p = [g.S.pet, ...g.S.roster].find((x: any) => x && x.id === c.petId); if (p) { p.rec = p.rec || {}; if (keep) p.rec.defenses = (p.rec.defenses || 0) + 1; else p.rec.titles = (p.rec.titles || 0) + 1; } }).catch(() => {});
  await stipend(c);
}
async function stipend(c: Champ) {
  await run(c.uid, g => { g.advance(); g.S.coins += STIPEND; g.log(`${c.name} holds the Kinorix title (${c.streak} week${c.streak > 1 ? 's' : ''}). Champion stipend: +${STIPEND} coins.`); const p = [g.S.pet, ...g.S.roster].find((x: any) => x && x.id === c.petId); if (p) { p.champion = c.streak; g.mem(p, `Champion of Kinorix, week ${c.streak}.`); } });
}
async function finishWeek(T: Tourney, note: string) {
  T.status = 'done';
  if (!T.paid) {
    T.paid = true;
    const R = T.rounds, final = R[R.length - 1]?.[0], semis = R.length >= 2 ? R[R.length - 2] : [];
    const share = (i: number | null | undefined, pct: number, what: string) => i != null && T.entries[i] ? pay(T.entries[i].uid, Math.floor(T.pool * pct), `Weekend tournament: ${what}. +${Math.floor(T.pool * pct)} coins.`) : Promise.resolve();
    const runner = final && final.w != null ? (final.w === final.a ? final.b : final.a) : null;
    await share(T.winner, 0.5, 'you won the bracket');
    await share(runner, 0.2, 'runner-up');
    for (const m of semis) { const l = m.w === m.a ? m.b : m.a; if (m.w != null && l != null) await share(l, 0.1, 'semi-finalist'); }
  }
  await mutate<any[]>('hall', () => [], H => { H.unshift({ week: T.week, note, winner: T.winner != null ? { name: T.entries[T.winner].name, keeper: T.entries[T.winner].keeper } : null, entries: T.entries.length }); H.splice(30); });
}
async function pay(uid: string, coins: number, note: string) {
  if (coins <= 0) return;
  await run(uid, g => { g.advance(); g.S.coins += coins; g.log(note); }).catch(e => console.error('[tourney pay]', uid, e.message));
}

/* ---------- player actions ---------- */
export async function enter(uid: string, typed: string): Promise<string> {
  return locked(async () => {
    const T = (await kv<Tourney>('tourney', fresh)).value, champ = (await kv<Champ | null>('champion', () => null)).value;
    if (T.status !== 'signup' || Date.now() >= T.sched.close) return 'Sign-ups are closed for this weekend.';
    if (Date.now() < T.sched.open) return 'Sign-ups open Monday.';
    if (T.entries.some(e => e.uid === uid)) return 'You already have a Kino entered.';
    if (T.entries.length >= MAX_ENTRIES) return 'The bracket is full.';
    let why = '', entry: Entry | null = null;
    await run(uid, g => {
      g.advance(); const S = g.S, p = S.pet;
      if (S.tourneyBanUntil > Date.now()) return void (why = 'You gave up a tournament fight last weekend, so you sit this one out.');
      if (!p || p.status !== 'alive') return void (why = 'Choose a living Kino first.');
      if (champ && champ.petId === p.id) return void (why = `${p.name} is the champion. It defends the title on Sunday night instead.`);
      if (p.lvl < ENTRY_LVL) return void (why = `Kinos need level ${ENTRY_LVL} to enter.`);
      if (p.wounds > 0) return void (why = `${p.name} has wounds. Heal them first.`);
      if (p.koUntil > Date.now()) return void (why = `${p.name} is knocked out.`);
      if (String(typed || '').trim().toLowerCase() !== String(p.name).toLowerCase()) return void (why = `Type ${p.name}'s name to confirm.`);
      if (S.coins < ENTRY_FEE) return void (why = `Entry costs ${ENTRY_FEE} coins.`);
      S.coins -= ENTRY_FEE; S.tourney = T.week;
      g.log(`${p.name} is entered in the weekend tournament. If it loses a fight there, it dies.`); g.mem(p, 'Entered the weekend tournament.');
      g.ev('tourney_enter', p, { week: T.week, fee: ENTRY_FEE });
      entry = { uid, petId: p.id, name: p.name, keeper: S.name || 'A keeper', sp: p.sp, lvl: p.lvl, stage: p.stage, branch: p.branch };
    });
    if (why || !entry) return why || 'Could not enter.';
    const r = await mutate<Tourney>('tourney', fresh, T2 => { if (T2.status !== 'signup' || T2.entries.some(e => e.uid === uid)) return false; T2.entries.push(entry!); T2.pool += ENTRY_FEE; });
    if (r.out === false) { await pay(uid, ENTRY_FEE, 'Your tournament entry did not go through, so the fee is refunded.'); return 'Sign-ups just closed.'; }
    return '';
  });
}
export async function withdraw(uid: string): Promise<string> {
  return locked(async () => {
    const r = await mutate<Tourney>('tourney', fresh, T => { const i = T.entries.findIndex(e => e.uid === uid); if (T.status !== 'signup' || i < 0) return false; T.entries.splice(i, 1); T.pool -= ENTRY_FEE; });
    if (r.out === false) return 'You can only withdraw before sign-ups close.';
    await pay(uid, ENTRY_FEE, `You withdrew from the weekend tournament. ${ENTRY_FEE} coins refunded.`);
    return '';
  });
}
/** "I'm here": when both keepers in an open match are ready, the death match starts. */
export async function ready(uid: string): Promise<string> {
  type Start = { a: string; b: string; pets: Record<string, string>; key: { r: number; i: number } | 'title' };
  let start = null as Start | null;
  const msg = await locked(async () => {
    let m2 = '';
    await mutate<Tourney>('tourney', fresh, T => {
      const find = () => {
        if (T.status === 'running') for (let r = 0; r < T.rounds.length; r++) for (let i = 0; i < T.rounds[r].length; i++) {
          const m = T.rounds[r][i]; if (m.st !== 'open') continue;
          const side = m.a !== null && T.entries[m.a].uid === uid ? 0 : m.b !== null && T.entries[m.b].uid === uid ? 1 : -1;
          if (side >= 0) return { m, side, key: { r, i } as any };
        }
        if (T.status === 'title' && T.title?.st === 'open') {
          const X = T.title, side = T.entries[X.challenger].uid === uid ? 0 : X.champ.uid === uid ? 1 : -1;
          if (side >= 0) return { m: X as any, side, key: 'title' as const };
        }
        return null;
      };
      const f = find(); if (!f) { m2 = 'You have no fight open right now.'; return false; }
      f.m.ready[f.side] = true;
      if (f.m.ready[0] && f.m.ready[1]) {
        const ua = f.key === 'title' ? T.entries[T.title!.challenger] : T.entries[f.m.a], ub = f.key === 'title' ? T.title!.champ : T.entries[f.m.b];
        start = { a: ua.uid, b: ub.uid, pets: { [ua.uid]: ua.petId, [ub.uid]: ub.petId }, key: f.key };
        f.m.st = 'live';
      }
    });
    return m2;
  });
  if (msg || !start) return msg;
  const s = start as unknown as Start;
  // Each keeper must be caring for the entered Kino when the fight starts.
  let okPets = true;
  for (const u of [s.a, s.b]) await run(u, g => { g.advance(); if (g.S.pet?.id !== s.pets[u]) { const i = g.S.roster.findIndex((x: any) => x.id === s.pets[u] && x.status === 'alive'); if (i >= 0) g.act('switch', { i }); else okPets = false; } });
  const ok = okPets && await startRoom(s.a, s.b, { kind: 'tourney', onEnd: e => locked(() => matchEnded(s.key, e)) });
  if (!ok) {
    await locked(() => mutate<Tourney>('tourney', fresh, T => { const m: any = s.key === 'title' ? T.title : T.rounds[s.key.r][s.key.i]; m.st = 'open'; m.ready = [false, false]; }));
    return 'One of the Kinos can\'t fight right now (knocked out or gone). Both keepers need to press Fight again.';
  }
  return '';
}
async function matchEnded(key: { r: number; i: number } | 'title', e: RoomEnd) {
  await mutate<Tourney>('tourney', fresh, async T => {
    if (key === 'title') {
      const X = T.title!; if (X.st === 'done') return false;
      const E = T.entries[X.challenger];
      if (e.winner === E.uid) { await crown(T, E, 1); X.result = `${E.keeper}'s ${E.name} defeated the champion ${X.champ.name}${e.loserDied ? ', who fell' : ''}. New champion!`; }
      else { await crown(T, null, X.champ.streak + 1, X.champ); X.result = `${X.champ.name} defended the title against ${E.name}${e.loserDied ? ', who fell' : ''}. Streak: ${X.champ.streak + 1}.`; }
      X.st = 'done'; await finishWeek(T, X.result);
      return;
    }
    const m = T.rounds[key.r][key.i]; if (m.st === 'done') return false;
    m.w = T.entries[m.a!].uid === e.winner ? m.a : m.b; m.st = 'done'; m.died = e.loserDied; m.note = e.loserDied ? 'fell' : e.protected ? 'out, protected' : 'out';
    advance(T, key.r, m);
    await runRounds(T, Date.now());
  });
}

/* ---------- what the client sees ---------- */
export async function view(uid: string) {
  const T = (await kv<Tourney>('tourney', fresh)).value, champ = (await kv<Champ | null>('champion', () => null)).value, hall = (await kv<any[]>('hall', () => [])).value;
  const ent = (i: number | null) => (i === null || !T.entries[i] ? null : { name: T.entries[i].name, keeper: T.entries[i].keeper, sp: T.entries[i].sp, lvl: T.entries[i].lvl, me: T.entries[i].uid === uid });
  let mine: any = null;
  T.rounds.forEach((R, r) => R.forEach(m => {
    const side = m.a !== null && T.entries[m.a]?.uid === uid ? 0 : m.b !== null && T.entries[m.b]?.uid === uid ? 1 : -1;
    if (side >= 0 && (m.st === 'open' || m.st === 'wait' || m.st === 'live')) mine ??= { round: r, opp: ent(side ? m.a : m.b), opensAt: T.sched.rounds[r], closesAt: T.sched.rounds[r] + T.sched.window, st: m.st, ready: (m.ready as boolean[])[side], oppReady: (m.ready as boolean[])[1 - side] };
  }));
  if (T.title && T.title.st !== 'done') {
    const side = T.entries[T.title.challenger].uid === uid ? 0 : T.title.champ.uid === uid ? 1 : -1;
    if (side >= 0) mine = { round: 'title', opp: side ? ent(T.title.challenger) : { name: T.title.champ.name, keeper: T.title.champ.keeper, sp: T.title.champ.sp, lvl: T.title.champ.lvl }, opensAt: T.sched.title, closesAt: T.sched.title + T.sched.window, st: T.title.st, ready: (T.title.ready as boolean[])[side], oppReady: (T.title.ready as boolean[])[1 - side] };
  }
  return {
    week: T.week, status: T.status, sched: T.sched, pool: T.pool, min: T.min, fee: ENTRY_FEE, lvl: ENTRY_LVL, test: !!T.test,
    entries: T.entries.map((_, i) => ent(i)), entered: T.entries.some(e => e.uid === uid),
    rounds: T.rounds.map(R => R.map(m => ({ a: ent(m.a), b: ent(m.b), w: m.w === null ? null : m.w === m.a ? 'a' : 'b', st: m.st, note: m.note || null }))),
    title: T.title ? { champ: { name: T.title.champ.name, keeper: T.title.champ.keeper, streak: T.title.champ.streak }, challenger: ent(T.title.challenger), st: T.title.st, result: T.title.result || null } : null,
    mine, champion: champ ? { name: champ.name, keeper: champ.keeper, sp: champ.sp, lvl: champ.lvl, streak: champ.streak, me: champ.uid === uid } : null,
    hall: hall.slice(0, 10),
  };
}

/* ---------- test tools (dev only): run a whole weekend in a few minutes ---------- */
export async function testFast(scale = 1) {
  if (!testTools) return 'Test tools are off.';
  const now = Date.now(), min = 60000 * Math.min(1, Math.max(0.05, scale || 1));
  await locked(() => mutate<Tourney>('tourney', fresh, T => {
    Object.assign(T, fresh(now));
    T.test = true; T.min = 2; T.week = 'test-' + new Date(now).toISOString().slice(11, 16);
    T.sched = { ...T.sched, open: now - min, close: now + 1.5 * min, rounds: [0, 1, 2, 3, 4, 5].map(i => now + (2 + i * 2.5) * min), title: now + 17.5 * min, end: now + 20 * min, window: 2 * min };
  }));
  return '';
}
export const tickNow = () => locked(tick);
