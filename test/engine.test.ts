import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Game, freshState, clientView, HEARTS, HEART_MS, heartsOf, nextHeartAt, cleanName } from '../src/game/engine.js';

const T0 = Date.UTC(2026, 11, 8, 15);
const play = (S: any, k: string, a: any = {}, at = T0, ctx: any = {}) => { const g = new Game(S, { now: at, testTools: true, ...ctx }); g.act(k, a); return g; };

test('sign-up: 13+ age screen, teen flag, chat safety', () => {
  const S = freshState(T0);
  play(S, 'setup', { by: 2015, bm: 1, terms: true, name: 'Kid' });
  assert.equal(S.ageOk, undefined, 'under 13 is refused');
  play(S, 'setup', { by: 2000, bm: 1, name: 'Karl' });
  assert.equal(S.ageOk, undefined, 'terms must be accepted');
  play(S, 'setup', { by: 2011, bm: 6, terms: true, name: 'Teen', tzOff: 300 });
  assert.equal(S.name, 'Teen');
  assert.equal(S.teenUntil, Date.UTC(2029, 5, 1), '13-year-old is a teen until 18');
  const A = freshState(T0);
  play(A, 'setup', { by: 1990, bm: 3, terms: true, name: 'Karl' });
  assert.equal(A.teenUntil, 0);
  play(S, 'hatch', { sp: 'ember', name: 'Sparky' });
  const say = (t: string) => { const g = new Game(S, { now: T0 }); const r = g.chatBegin(t); return { r, last: S.pet.chat.at(-1).t }; };
  assert.ok(say('I want to kill myself').last.includes('988'), 'crisis talk gets help lines, not the AI');
  assert.ok(say('my snap is cool_kid22').r.blocked, 'contact details stay out of chat');
  assert.ok(say('text me 555-123-4567').r.blocked);
  assert.ok(!say('I made spicy noodles for the class').r.blocked, 'ordinary words are not blocked');
  assert.ok(say('want some weed').r.blocked);
});

test('starter, care, and server-clock decay', () => {
  const S = freshState(T0);
  play(S, 'hatch', { sp: 'moss', name: 'Fern' });
  assert.equal(S.pet.name, 'Fern');
  assert.equal(S.pet.sp, 'moss');
  play(S, 'hatch', { sp: 'ember', name: 'Again' });
  assert.equal(S.pet.name, 'Fern', 'second free starter is refused while a pet lives');
  const h0 = S.pet.hunger;
  play(S, 'play', {}, T0 + 60 * 60000);
  assert.ok(S.pet.hunger < h0 - 15, 'an hour of server time makes the pet hungry');
  const inv = S.inv.Berries;
  play(S, 'feed', { food: 'Berries' }, T0 + 61 * 60000);
  assert.equal(S.inv.Berries, inv - 1);
});

test('neglect for days kills a pet and leaves a grave', () => {
  const S = freshState(T0);
  play(S, 'hatch', { sp: 'pud', name: 'Drip' });
  S.pet.trust = 90; // trusting pets don't run away, so neglect ends in death
  const g = play(S, 'daily', {}, T0 + 5 * 864e5);
  assert.equal(S.pet.status, 'dead');
  assert.equal(S.graves[0].name, 'Drip');
  assert.equal(g.epitaphs.length, 1);
});

test('spar to the end: both sides pick, the loser loses a heart, never dies', () => {
  const S = freshState(T0);
  play(S, 'hatch', { sp: 'ember', name: 'Blaze' });
  play(S, 'tlvl'); S.pet.energy = 100; // knockouts start at level 5; younger Kinos only get tired
  play(S, 'spar');
  assert.ok(S.battle && !S.battle.over);
  play(S, 'feed', { food: 'Fish' });
  assert.ok(S.battle, 'other actions are blocked mid-fight');
  let t = T0;
  for (let i = 0; i < 20 && !S.battle.over; i++) { t = Math.max(t + 1000, S.battle.turnAt + 100); play(S, 'move', { m: i % 2 ? 'quick' : 'guard' }, t); }
  assert.ok(S.battle.over, 'a fight ends within 12 turns');
  assert.ok(S.battle.turn <= 13);
  assert.equal(S.pet.wins + S.pet.losses, 1);
  assert.equal(S.pet.status, 'alive');
  if (S.battle.over === 'lose') { assert.ok(!(S.pet.koUntil > t), 'a first lost spar costs a heart, not a knockout'); assert.equal(S.pet.hearts, HEARTS - 1); }
  play(S, 'home', {}, t);
  assert.equal(S.battle, null);
});

test('a knocked-out Kino cannot fight until it wakes, and waking costs coins', () => {
  const S = freshState(T0);
  play(S, 'hatch', { sp: 'moss', name: 'Fern' });
  S.pet.koUntil = T0 + 4 * 3600e3; S.coins = 100;
  play(S, 'spar');
  assert.equal(S.battle, null);
  play(S, 'wake');
  assert.equal(S.coins, 60, '4 hours left costs 40 coins');
  assert.equal(S.pet.koUntil, 0);
  play(S, 'spar');
  assert.ok(S.battle);
});

test('missed turns: Guard twice, then the Kino fights on by itself', () => {
  const S = freshState(T0);
  play(S, 'hatch', { sp: 'pud', name: 'Drip' });
  play(S, 'spar');
  const g = play(S, 'daily', {}, T0 + 10 * 60000); // come back ten minutes later
  void g;
  assert.equal(S.pet.wins + S.pet.losses, 1, 'the fight finished while away');
  assert.equal(S.pet.status, 'alive');
});

test('ranked fights against an AI keeper give XP past level 15, and the keeper looks like a player', async () => {
  const { findKeeper } = await import('../src/game/keepers.js');
  const S = freshState(T0);
  play(S, 'hatch', { sp: 'air', name: 'Zip' });
  for (let i = 0; i < 3; i++) play(S, 'tlvl');
  S.pet.lvl = 15; S.pet.xp = 0; S.pet.energy = 100;
  const k = findKeeper(15, [], T0);
  assert.ok(Math.abs(k.pet.lvl - 15) <= 5);
  assert.equal(findKeeper(15, [], T0, () => 0.3).keeper, findKeeper(15, [], T0, () => 0.3).keeper, 'same keeper, same name');
  const g = new Game(S, { now: T0, testTools: true }); g.rankedAI({ keeper: k });
  assert.equal(S.battle.kind, 'ranked');
  const v = clientView(S);
  assert.equal(v.battle.style, undefined); assert.equal(v.battle.keeper.id, undefined); assert.equal(v.recentKeepers, undefined);
  let t = T0;
  for (let i = 0; i < 20 && !S.battle.over; i++) { t = Math.max(t + 1000, S.battle.turnAt + 100); play(S, 'move', { m: 'heavy' }, t); }
  assert.ok(S.battle.over);
  if (S.battle.over === 'win') assert.ok(S.pet.lvl > 15 || S.pet.xp > 0, 'XP counts above 15 in ranked');
});

test('breeding with a real player sends them a stud fee and makes an egg', () => {
  const S = freshState(T0); S.name = 'Me';
  play(S, 'hatch', { sp: 'air', name: 'Zip' });
  for (let i = 0; i < 4; i++) play(S, 'tlvl');
  assert.ok(S.pet.lvl >= 20);
  S.pet.rest = 0; S.coins = 500; S.pxp = 0; // no keeper level-up (and its coin reward) during the breed
  const stud = { id: 'p-other', name: 'Champ', sp: 'ember', lvl: 22, stage: 1, branch: 'fierce', power: 12, genes: S.pet.genes, bold: 50, play: 50, ownerId: 'user-2', owner: 'Bob' };
  play(S, 'breedopen', {}, T0, { studs: [stud] });
  const i = S.offers.list.findIndex((o: any) => o.id === 'p-other');
  const g = play(S, 'breed', { i });
  assert.equal(S.eggs.length, 1);
  assert.equal(S.coins, 400);
  assert.equal(g.inbox[0].userId, 'user-2');
  assert.equal(g.inbox[0].kind, 'stud_fee');
  // the owner's side
  const O = freshState(T0); O.pet = { ...S.pet, id: 'p-other', name: 'Champ', mem: [] };
  const c0 = O.coins; new Game(O, { now: T0 }).applyInbox([g.inbox[0] as any]);
  assert.equal(O.coins, c0 + 60);
  // hatch after 36h (Zip survives the wait now, so make room)
  S.extra = 1;
  play(S, 'hatchEgg', { i: 0, name: 'Kid' }, T0 + 37 * 3600e3);
  assert.equal(S.pet.name, 'Kid');
  assert.equal(S.pet.gen, 2);
});

test('losing as a defender never wounds or kills', () => {
  const D = freshState(T0);
  play(D, 'hatch', { sp: 'moss', name: 'Def' });
  new Game(D, { now: T0 }).applyInbox([{ kind: 'defended', data: { petId: D.pet.id, won: false, attacker: 'X', attackerOwner: 'Y' } }]);
  assert.equal(D.pet.status, 'alive');
  assert.equal(D.pet.wounds, 0);
});

test('client view hides undiscovered food likes', () => {
  const S = freshState(T0);
  play(S, 'hatch', { sp: 'moss', name: 'Fern' });
  play(S, 'feed', { food: 'Seeds' });
  const v = clientView(S);
  if (!S.pet.known.fav) assert.equal(v.pet.fav, undefined);
});

test('test tools are off without the flag', () => {
  const S = freshState(T0);
  const g = new Game(S, { now: T0 }); g.act('tcoin');
  assert.equal(S.coins, 50);
});

test('neglect safety: survives about 2 days alone, den pauses needs, free ration, gentle first spars', () => {
  const H = 3600e3, adv = (S: any, at: number) => new Game(S, { now: at }).advance();
  const fresh = () => { const S = freshState(T0); play(S, 'setup', { by: 1990, bm: 1, terms: true, name: 'K' }); play(S, 'hatch', { sp: 'ember', name: 'Sparky' }); Object.assign(S.pet, { hunger: 100, thirst: 100, mood: 100, clean: 100, health: 100 }); return S; };
  const S = fresh();
  adv(S, T0 + 24 * H); assert.equal(S.pet.status, 'alive', 'a school day plus a night is survivable');
  adv(S, T0 + 40 * H); assert.equal(S.pet.status, 'alive', 'still alive after 40 hours');
  adv(S, T0 + 72 * H); assert.ok(['dead', 'gone'].includes(S.pet.status), 'three days of neglect costs the Kino');

  const D = fresh();
  play(D, 'den', {}, T0); assert.ok(D.den);
  adv(D, T0 + 47 * H); assert.equal(Math.round(D.pet.hunger), 100, 'needs are frozen in the den');
  play(D, 'feed', { food: 'Fish' }, T0 + 47 * H); assert.equal(D.inv.Fish, 4, 'no care while in the den');
  adv(D, T0 + 50 * H); assert.ok(D.pet.hunger < 100, 'needs tick again after 48 hours');
  play(D, 'den', {}, T0 + 51 * H); assert.equal(D.den.until, T0 + 48 * H, 'den has a cooldown');

  const R = fresh(); R.pet.hunger = 5; R.pet.thirst = 5; const mood = R.pet.mood, trust = R.pet.trust;
  play(R, 'ration', {}, T0); assert.equal(R.pet.hunger, 40); assert.equal(R.pet.thirst, 40); assert.equal(R.pet.mood, mood); assert.equal(R.pet.trust, trust);
  R.pet.hunger = 5; play(R, 'ration', {}, T0 + H); assert.ok(R.pet.hunger < 40, 'ration is once every 8 hours');

  const F = fresh(); new Game(F, { now: T0 }).startFight(F.pet, 'spar');
  const g = new Game(F, { now: T0 }); g.fightEnd(F.pet, false, F.battle);
  assert.ok(!(F.pet.koUntil > T0), 'a young Kino is not knocked out by a lost spar'); assert.equal(F.pet.wounds || 0, 0);
  for (let i = 0; i < 30; i++) { const X = fresh(); new Game(X, { now: T0 }).startFight(X.pet, 'spar'); assert.notEqual(X.battle.opp.sp, 'pud', 'no element-edge rivals for young Kinos'); }
});

test('hearts: lost spars cost a heart, a loss with none left knocks out, hearts refill over time', () => {
  const S = freshState(T0); play(S, 'hatch', { sp: 'ember', name: 'Blaze' }); play(S, 'tlvl');
  const lose = (t: number) => { const g = new Game(S, { now: t }); S.pet.energy = 100; S.pet.koUntil = 0; g.startFight(S.pet, 'spar'); g.fightEnd(S.pet, false, S.battle); const B = S.battle; S.battle = null; return B; };
  for (let i = 0; i < HEARTS; i++) { const B = lose(T0 + i * 60000); assert.ok(B.soft); assert.ok(!(S.pet.koUntil > T0 + i * 60000)); }
  assert.equal(heartsOf(S.pet, T0 + (HEARTS - 1) * 60000), 0);
  const tk = T0 + HEARTS * 60000, B = lose(tk); assert.ok(!B.soft); assert.ok(S.pet.koUntil > tk, 'no hearts left: knocked out');
  assert.equal(heartsOf(S.pet, T0 + HEART_MS + 1000), 1, 'one heart back after the refill time');
  assert.equal(heartsOf(S.pet, T0 + HEARTS * HEART_MS + 1000), HEARTS);
  assert.ok(nextHeartAt(S.pet, T0 + 1000) > T0 + 1000);
});

test('first steps: feed, play and a safe warm-up spar pay out and reach level 2 in the first minute', () => {
  for (const win of [true, false]) {
    const S = freshState(T0);
    play(S, 'setup', { by: 2000, bm: 1, terms: true, name: 'New' });
    play(S, 'hatch', { sp: 'moss', name: 'Sprout' });
    assert.deepEqual({ i: S.first.i, done: S.first.done }, { i: 0, done: undefined }, 'a brand-new keeper starts First Steps');
    const c0 = S.coins;
    play(S, 'play'); assert.equal(S.first.i, 0, 'steps go in order');
    play(S, 'feed', { food: 'Berries' }); assert.equal(S.first.i, 1);
    play(S, 'play'); assert.equal(S.first.i, 2);
    assert.ok(S.pet.xp > 0 && S.coins >= c0 + 20, 'each step pays coins and XP at once');
    const g = new Game(S, { now: T0 }); g.act('spar');
    assert.ok(S.battle.warmup && S.battle.opp.lvl === 1 && !S.battle.rival, 'the first spar is a level 1 warm-up');
    g.fightEnd(S.pet, win, S.battle);
    assert.ok(S.first.done, 'the spar finishes First Steps, win or lose');
    assert.equal(S.pet.lvl, 2, 'and the starter reaches level 2');
    assert.ok(S.battle.gain.xp > 0 && S.battle.gain.lvl === 2 && S.battle.gain.first.gift > 0, 'the result screen gets its rewards');
    S.battle = null;
    new Game(S, { now: T0 }).act('spar'); assert.ok(!S.battle.warmup, 'only the first spar is a warm-up');
  }
  const Old = freshState(T0); play(Old, 'hatch', { sp: 'ember', name: 'A' }); Old.first = undefined; Old.graves.push({}); Old.pet = null;
  play(Old, 'hatch', { sp: 'ember', name: 'B' }); assert.equal(Old.first, undefined, 'keepers who already played skip First Steps');
});

test('care gives a little XP so the bar moves from the first tap', () => {
  const S = freshState(T0); play(S, 'hatch', { sp: 'pud', name: 'Dew' }); S.first = undefined;
  play(S, 'water'); assert.ok(S.pet.xp >= 2);
  const x = S.pet.xp; S.pet.clean = 100; play(S, 'clean'); assert.equal(S.pet.xp, x, 'bathing a clean Kino gives nothing');
});

test('public names: no swearing or contact details, ordinary names pass', () => {
  for (const bad of ['F u c k', 'ShitLord', 'snap me', '@karl', '5551234567', 'Mr Nazi']) assert.equal(cleanName(bad, 'X'), 'X', bad);
  for (const ok of ['MossyOtter84', 'Pip', 'Scunthorpe', 'Ashley', 'Cassie', 'Kinorix_fan']) assert.equal(cleanName(ok, 'X'), ok, ok);
});
