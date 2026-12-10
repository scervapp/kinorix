import test from 'node:test';
import assert from 'node:assert/strict';
import { buildBoards } from '../src/server/boards.js';
import { recordFight } from '../src/game/engine.js';
import { keeper } from '../src/game/keepers.js';

const row = (owner: string, name: string, lvl: number, rec: any, extra: any = {}) => ({ pet_id: owner + name, owner_id: owner, owner_name: owner.toUpperCase(), lvl, sp: 'ember', stud: false, alive: true, snapshot: { id: owner + name, name, sp: 'ember', lvl, stage: 1, branch: 'fierce', line: extra.line || name, gen: 1, status: 'alive', rec } }) as any;

test('boards rank champions, ladder bands, fastest KOs and bloodlines', () => {
  const rows = [
    row('a', 'Ash', 25, { f: 12, w: 9, l: 3, rw: 6, rl: 1, turns: 60, fast: 3, kos: 5, slays: 2, titles: 1 }),
    row('b', 'Bee', 27, { f: 20, w: 10, l: 10, rw: 8, rl: 4, turns: 140, fast: 5, kos: 4, slays: 3 }),
    row('c', 'Cub', 22, { f: 2, w: 2, l: 0, rw: 2, rl: 0, turns: 10, fast: 4, kos: 2 }),
    row('a', 'Ash2', 40, { f: 4, w: 3, l: 1, rw: 3, rl: 1, turns: 20 }, { line: 'Ash' }),
  ];
  const B = buildBoards(rows, { petId: 'bBee' });
  assert.deepEqual(B.champions.map((x: any) => x.name), ['Ash', 'Bee']);
  assert.ok(B.champions[1].champ);
  const band = B.ladder.find((l: any) => l.label === 'Lv 20-29')!;
  assert.deepEqual(band.list.map((x: any) => x.name), ['Bee', 'Ash']); // Cub has under 3 ranked fights
  assert.deepEqual(B.fastest.map((x: any) => x.name), ['Ash', 'Bee']); // Cub has under 10 fights
  assert.equal(B.bloodlines[0].line, 'Ash');
  assert.equal(B.bloodlines[0].w, 12);
  assert.equal(B.bloodlines[0].members, 2);
});

test('recordFight counts wins, knockouts, fastest KO and streaks', () => {
  const p: any = { id: 'x', rec: undefined };
  recordFight(p, { kind: 'ranked', turn: 6, me: { nDodge: 2, tDodge: 3, finKO: true }, opp: { hp: 0 } }, true);
  recordFight(p, { kind: 'spar', turn: 9, me: {}, opp: { hp: 10 } }, true);
  recordFight(p, { kind: 'ranked', turn: 4, me: {}, opp: { hp: 5 } }, false);
  assert.equal(p.rec.f, 3); assert.equal(p.rec.w, 2); assert.equal(p.rec.rw, 1); assert.equal(p.rec.rl, 1);
  assert.equal(p.rec.kos, 1); assert.equal(p.rec.fast, 5); assert.equal(p.rec.fin, 1);
  assert.equal(p.rec.best, 2); assert.equal(p.rec.streak, 0); assert.equal(p.rec.dodge, 2);
});

test('computer keepers carry a believable record for the tale of the tape', () => {
  const k = keeper(7);
  assert.ok(k.pet.rec.f > 0 && k.pet.rec.w <= k.pet.rec.f);
  assert.equal(k.pet.rec.slays, 0);
});
