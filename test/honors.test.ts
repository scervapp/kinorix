import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Game, freshState, publicPet } from '../src/game/engine.js';
import { awardHonors, inherit, topRibbons, stars, fakeRibbons, FOUNDING_UNTIL } from '../src/game/honors.js';

const T0 = Date.UTC(2026, 11, 9, 15);
const DAY = 864e5;
const play = (S: any, k: string, a: any = {}, at = T0, ctx: any = {}) => { const g = new Game(S, { now: at, testTools: true, ...ctx }); g.act(k, a); awardHonors(g); return g; };
const setup = (at = T0) => { const S = freshState(at); play(S, 'setup', { by: 1990, bm: 3, terms: true, name: 'Karl' }, at); return S; };

test('Founding Tester only inside the alpha window, and it is never taken away', () => {
  const S = setup();
  assert.ok(S.badges.founder, 'alpha player gets the badge');
  const late = freshState(FOUNDING_UNTIL + DAY);
  play(late, 'setup', { by: 1990, bm: 3, terms: true }, FOUNDING_UNTIL + DAY);
  assert.equal(late.badges.founder, undefined, 'players who join after the window do not');
  play(S, 'daily', {}, FOUNDING_UNTIL + 2 * DAY);
  assert.ok(S.badges.founder, 'kept after the window closes');
  const custom = freshState(T0);
  play(custom, 'setup', { by: 1990, bm: 3, terms: true }, T0, { foundingUntil: T0 - 1 });
  assert.equal(custom.badges.founder, undefined, 'server can close the window early');
  const noSetup = freshState(T0); play(noSetup, 'daily');
  assert.equal(noSetup.badges.founder, undefined, 'needs a finished sign-up');
});

test('first hatch and a 7-day care streak; a missed day resets the streak', () => {
  const S = setup();
  play(S, 'hatch', { sp: 'ember', name: 'Pip' });
  assert.ok(S.badges.hatch);
  const keepAlive = () => Object.assign(S.pet, { hunger: 60, thirst: 60, clean: 60, health: 100, mood: 60, last: 0 });
  const careOn = (k: string, at: number) => { S.last = at; keepAlive(); play(S, k, k === 'feed' ? { food: 'Fish' } : {}, at); };
  for (let d = 0; d < 6; d++) careOn(d % 2 ? 'feed' : 'water', T0 + d * DAY);
  assert.equal(S.careStreak.n, 6); assert.equal(S.badges.streak7, undefined);
  careOn('clean', T0 + 6 * DAY + 3600e3);
  careOn('clean', T0 + 6 * DAY + 7200e3);
  assert.equal(S.careStreak.n, 7, 'two care actions on one day count once');
  assert.ok(S.badges.streak7);
  careOn('clean', T0 + 9 * DAY);
  assert.equal(S.careStreak.n, 1, 'missed days restart the count');
  assert.equal(S.careStreak.best, 7);
});

test('fight ribbons: first victory, last stand, iron will, underdog, rival, arena, conqueror', () => {
  const S = setup(); play(S, 'hatch', { sp: 'ember', name: 'Pip' });
  const p = S.pet;
  const g = new Game(S, { now: T0 });
  g.ev('battle', p, { win: true, kind: 'spar', hp: 1, max: 120, wounds: 3, lvl: 5, vs: { lvl: 11 }, rival: true });
  awardHonors(g);
  for (const id of ['victory', 'laststand', 'ironwill', 'underdog', 'grudge']) assert.ok(p.ribbons[id], id);
  assert.equal(p.ribbons.arena, undefined, 'a spar is not a ranked win');
  assert.ok(S.badges.firstwin);
  const g2 = new Game(S, { now: T0 + 1 });
  g2.ev('battle', p, { win: true, kind: 'tourney', hp: 80, max: 120, wounds: 0, lvl: 20, vs: { lvl: 20 } });
  g2.ev('battle', p, { win: false, kind: 'ranked', hp: 0, max: 120, wounds: 0, lvl: 20, vs: { lvl: 30 } });
  awardHonors(g2);
  assert.equal(p.ribbons.arena.n, 1); assert.equal(p.ribbons.conqueror.n, 1);
  assert.equal(p.ribbons.laststand.n, 1, 'a comfortable win is not a last stand');
  assert.equal(p.ribbons.underdog.n, 1, 'a loss earns nothing');
  assert.equal(p.ribbons.victory.n, 1, 'first victory is one-time');
});

test('a real fight end feeds the award logic', () => {
  const S = setup(); play(S, 'hatch', { sp: 'ember', name: 'Pip' });
  const g = new Game(S, { now: T0 }); g.act('spar');
  const B = S.battle; B.opp.hp = 0; g.fightEnd(S.pet, true, B); awardHonors(g);
  assert.ok(S.pet.ribbons.victory);
  assert.ok(S.log.some((l: any) => l.s.includes('First Victory')));
});

test('champion, title defenses and veteran come from the save (catch-up for existing players)', () => {
  const S = setup(); play(S, 'hatch', { sp: 'ember', name: 'Pip' });
  Object.assign(S.pet, { champion: 3, wins: 90, losses: 12, stage: 2 });
  const g = new Game(S, { now: T0 }); awardHonors(g);
  const r = S.pet.ribbons;
  assert.equal(r.champion.n, 3); assert.equal(r.defender.n, 2); assert.equal(r.veteran.n, 102); assert.ok(r.elder);
  assert.ok(S.badges.crowned);
  assert.equal(stars('veteran', 102), 1); assert.equal(stars('champion', 3), 0); assert.equal(stars('champion', 4), 1);
  const logs = S.log.length; awardHonors(new Game(S, { now: T0 + 5 }));
  assert.equal(S.log.length, logs, 'running again awards nothing twice');
  assert.deepEqual(topRibbons(S.pet).slice(0, 2).map(x => x.id), ['champion', 'defender'], 'highest honors lead the rack');
  assert.ok(publicPet(S.pet).rib.length, 'other players see the ribbons');
});

test("death's door, tournament contender, legend, and graves keep their ribbons", () => {
  const S = setup(); play(S, 'hatch', { sp: 'ember', name: 'Pip' });
  const p = S.pet, g = new Game(S, { now: T0 });
  g.ev('charm_used', p); g.ev('tourney_enter', p); awardHonors(g);
  assert.ok(p.ribbons.deathsdoor); assert.ok(p.ribbons.contender); assert.ok(S.badges.tourney);
  const g2 = new Game(S, { now: T0 }); g2.die(p, 'battle', 'Rex'); awardHonors(g2);
  assert.ok(S.badges.mourner);
  assert.ok(S.graves[0].ribbons.some((x: any) => x.id === 'deathsdoor'), 'the grave remembers its ribbons');
});

test('a bloodline hatchling inherits legacy marks from its honored parent', () => {
  const S = setup(); play(S, 'hatch', { sp: 'ember', name: 'Pip' });
  const par = S.pet; par.ribbons = { champion: { n: 2 }, conqueror: { n: 4 }, victory: { n: 1 } };
  const kid: any = { name: 'Kit', parentIds: [par.id, 'npc-1'] };
  inherit(S, kid);
  assert.deepEqual(kid.legacy.map((m: any) => m.id), ['champion', 'conqueror'], 'only big honors pass down');
  assert.equal(kid.legacy[0].from, 'Pip');
});

test('AI keepers get believable ribbons so they look like real players', () => {
  assert.deepEqual(fakeRibbons(3, { w: 0, l: 0 }), []);
  const r = fakeRibbons(32, { w: 40, l: 20 }).map(x => x.id);
  assert.ok(r.includes('elder') && r.includes('veteran') && r.includes('arena'));
});
