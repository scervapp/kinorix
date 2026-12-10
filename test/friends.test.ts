import { test } from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import { Game, freshState, allPets, publicPet, GIFTS_PER_DAY, GIFT_COINS, FRIEND_XP_SPARS } from '../src/game/engine.js';
import { MemoryStore } from '../src/server/store.js';
import { initArena, startRoom, liveQuit, liveView } from '../src/server/arena.js';
import { initFriends, addByCode, friendsView, challenge, accept, ping, cleanCode } from '../src/server/friends.js';

// A small copy of the server's load -> inbox -> act -> save loop, on the in-memory store.
const store = new MemoryStore(path.join(os.tmpdir(), `kx-friends-${process.pid}.json`));
async function run(uid: string, fn: (g: Game) => any) {
  const l = (await store.load(uid)) || (await store.create(uid, freshState()));
  const g = new Game(l.state, { uid, now: Date.now(), testTools: true });
  const inbox = await store.inboxAfter(uid, l.state.inboxMax || 0);
  if (inbox.length) { g.advance(); g.applyInbox(inbox); l.state.inboxMax = inbox[inbox.length - 1].id; }
  await fn(g);
  await store.save(uid, l.state, l.version);
  if (g.inbox.length) await store.sendInbox(g.inbox);
  await store.publishPets(uid, allPets(l.state).map((p: any) => ({ pet_id: p.id, owner_id: uid, owner_name: l.state.name, lvl: p.lvl, sp: p.sp, stud: false, alive: true, snapshot: publicPet(p), updated_at: new Date().toISOString() })));
  return { game: g, version: l.version + 1 };
}
initArena(run as any); initFriends(store, run as any);
const keeper = (uid: string, name: string) => run(uid, g => { g.act('setup', { by: 2000, bm: 1, terms: true, name, tzOff: 0 }); g.act('hatch', { sp: 'ember', name: name + 'Kino' }); g.S.pet.energy = 100; });
const S = async (uid: string) => (await store.load(uid))!.state;

test('friend codes add both ways, and gifts are capped per day', async () => {
  await keeper('ann', 'Ann'); await keeper('bo', 'Bo');
  const code = (await friendsView('bo')).code;
  assert.match(code, /^[A-Z2-9]{3}-[A-Z2-9]{3}$/);
  assert.equal(cleanCode(code.toLowerCase()), code.replace('-', ''));
  assert.match(await addByCode('ann', 'ZZZ-ZZZ'), /No keeper/);
  assert.match(await addByCode('bo', code), /own code/);
  assert.equal(await addByCode('ann', code.toLowerCase()), '');
  assert.match(await addByCode('ann', code), /already friends/);
  await run('bo', g => g.advance()); // Bo picks up the friend request from the inbox
  assert.deepEqual((await S('bo')).friends.map((f: any) => f.name), ['Ann']);
  const v = await friendsView('ann');
  assert.equal(v.friends[0].name, 'Bo'); assert.equal(v.friends[0].kinos[0].name, 'BoKino');

  const coins0 = (await S('bo')).coins;
  await run('ann', g => g.act('gift', { id: 'bo' }));
  await run('ann', g => g.act('gift', { id: 'bo' })); // second gift the same day is refused
  await run('bo', g => g.advance());
  assert.equal((await S('bo')).coins, coins0 + GIFT_COINS);
  assert.equal((await friendsView('ann')).friends[0].gifted, true);
  // Receiving is capped, so extra accounts can't farm gifts.
  await run('bo', g => { for (let i = 0; i < GIFTS_PER_DAY + 3; i++) g.applyInbox([{ kind: 'fgift', data: { from: 'Ann', fromId: 'ann' } }]); });
  assert.equal((await S('bo')).coins, coins0 + GIFT_COINS * GIFTS_PER_DAY);
  // Gifts from someone who is not a friend are ignored.
  await run('bo', g => { g.S.gifts.got = 0; g.applyInbox([{ kind: 'fgift', data: { from: 'X', fromId: 'stranger' } }]); });
  assert.equal((await S('bo')).coins, coins0 + GIFT_COINS * GIFTS_PER_DAY);
});

test('a friendly spar never knocks out, and skips records', async () => {
  assert.match(await challenge('ann', 'stranger'), /only challenge friends/);
  assert.equal(await challenge('ann', 'bo'), '');
  assert.equal(ping('bo').invite?.name, 'Ann');
  assert.equal(ping('ann').out?.name, 'Bo');
  assert.equal(await accept('bo'), '');
  assert.ok(liveView('ann') && liveView('bo'));
  assert.equal(liveView('ann')!.kind, 'friend');
  assert.equal((await S('ann')).pet.energy, 90, 'a friendly spar costs 10 energy');
  await liveQuit('bo'); // Bo gives up: a normal live fight would knock Bo's Kino out
  const b = (await S('bo')).pet, a = (await S('ann')).pet;
  assert.equal(b.koUntil || 0, 0); assert.equal(b.wounds || 0, 0); assert.equal(b.losses, 0); assert.equal(a.wins, 0);
  assert.equal(b.rec?.f || 0, 0, 'friendly spars stay off the fight record and leaderboards');
  assert.ok(a.xp > 0, 'the winner gets a little XP');
  assert.equal((await S('ann')).battle.over, 'win');
});

test('friendly spar XP stops after the daily limit', () => {
  const T = Date.UTC(2026, 11, 10, 15), st = freshState(T), g = new Game(st, { now: T, testTools: true });
  g.act('setup', { by: 2000, bm: 1, terms: true, name: 'C', tzOff: 0 }); g.act('hatch', { sp: 'moss', name: 'M' });
  const p = st.pet, B = () => ({ kind: 'friend', opp: { name: 'O', lvl: 1, sp: 'ember' }, keeper: { name: 'K' }, turn: 3 });
  for (let i = 0; i < FRIEND_XP_SPARS; i++) g.fightEnd(p, true, B());
  const lv = p.lvl, xp = p.xp;
  g.fightEnd(p, true, B());
  assert.equal(p.lvl === lv && p.xp === xp, true);
  assert.equal(p.wins, 0);
});
