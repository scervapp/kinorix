import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Game, freshState, clientView } from '../src/game/engine.js';

const T0 = Date.UTC(2026, 11, 8, 15);
const play = (S: any, k: string, a: any = {}, at = T0, ctx: any = {}) => { const g = new Game(S, { now: at, testTools: true, ...ctx }); g.act(k, a); return g; };

test('sign-up needs adult confirmation', () => {
  const S = freshState(T0);
  play(S, 'setup', { adult: false, name: 'Karl' });
  assert.equal(S.ageOk, undefined);
  play(S, 'setup', { adult: true, name: 'Karl', tzOff: 300 });
  assert.equal(S.name, 'Karl');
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

test('spar to the end, coins and XP awarded by the server', () => {
  const S = freshState(T0);
  play(S, 'hatch', { sp: 'ember', name: 'Blaze' });
  play(S, 'spar');
  assert.ok(S.battle && !S.battle.over);
  play(S, 'feed', { food: 'Fish' });
  assert.ok(S.battle, 'other actions are blocked mid-fight');
  for (let i = 0; i < 60 && !S.battle.over; i++) play(S, 'move', { m: 'strike' });
  assert.ok(S.battle.over);
  assert.ok(S.pet.wins + S.pet.losses === 1);
  play(S, 'home');
  assert.equal(S.battle, null);
});

test('breeding with a real player sends them a stud fee and makes an egg', () => {
  const S = freshState(T0); S.name = 'Me';
  play(S, 'hatch', { sp: 'air', name: 'Zip' });
  for (let i = 0; i < 4; i++) play(S, 'tlvl');
  assert.ok(S.pet.lvl >= 20);
  S.pet.rest = 0; S.coins = 500;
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
  // hatch after 36h
  play(S, 'hatchEgg', { i: 0, name: 'Kid' }, T0 + 37 * 3600e3);
  assert.equal(S.pet.name, 'Kid');
  assert.equal(S.pet.gen, 2);
});

test('arena blood loss only wounds the defender', () => {
  const D = freshState(T0);
  play(D, 'hatch', { sp: 'moss', name: 'Def' });
  new Game(D, { now: T0 }).applyInbox([{ kind: 'defended', data: { petId: D.pet.id, won: false, attacker: 'X', attackerOwner: 'Y', blood: true } }]);
  assert.equal(D.pet.status, 'alive');
  assert.equal(D.pet.wounds, 1);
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
