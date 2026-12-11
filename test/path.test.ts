import test from 'node:test';
import assert from 'node:assert/strict';
import { Game, freshState } from '../src/game/engine.js';
import { keeperProgress, rankOf, roadAhead, unlocksAt, levelReward } from '../src/game/path.js';
import { seasonAt, tierOf, tierRewards, SEASON_TIERS, PTS_PER_TIER, PREMIUM_COST } from '../src/game/season.js';

const T0 = Date.UTC(2026, 11, 10, 12);
const play = (S: any, k: string, a: any = {}, now = T0) => { const g = new Game(S, { now, testTools: true }); g.act(k, a); return g; };

test('keeper progress, ranks and the road ahead', () => {
  assert.deepEqual(keeperProgress(0), { lvl: 1, into: 0, need: 15, pct: 0, max: false });
  assert.equal(keeperProgress(20).lvl, 2);
  assert.equal(keeperProgress(99999).lvl, 50);
  assert.equal(rankOf(1).name, 'Novice Keeper');
  assert.equal(rankOf(12).name, 'Warden');
  assert.ok(unlocksAt(10).some(u => u.kind === 'slot'));
  assert.ok(unlocksAt(5).some(u => u.kind === 'region'));
  assert.equal(roadAhead(1, 1)[0].lvl, 5);
  assert.equal(levelReward(2).coins, 10);
  assert.equal(levelReward(5).coins, 50);
});

test('keeper level-ups pay coins and supplies, and fire an event per level', () => {
  const S = freshState(T0); const c0 = S.coins, w0 = S.inv.Water;
  const g = play(S, 'tpl'); // +150 keeper XP: level 1 -> 11
  assert.equal(keeperProgress(S.pxp).lvl, 11);
  let want = 0; for (let l = 2; l <= 11; l++) want += levelReward(l).coins;
  assert.equal(S.coins, c0 + want);
  assert.ok(S.inv.Water > w0);
  assert.equal(g.events.filter((e: any) => e.type === 'keeper_level').length, 10);
});

test('season: points follow keeper XP, claims need the tier, premium costs coins', () => {
  const S = freshState(T0);
  play(S, 'tpl');
  assert.equal(S.season.id, seasonAt(T0).id);
  assert.equal(S.season.pts, 150);
  const t = tierOf(150); assert.equal(t, Math.floor(150 / PTS_PER_TIER));
  play(S, 'seasonClaim', { track: 'free', tier: t + 1 });
  assert.equal(S.season.fc.length, 0, 'cannot claim a tier not reached');
  play(S, 'seasonClaim', { track: 'prem', tier: 1 });
  assert.equal(S.season.pc.length, 0, 'premium needs unlocking');
  S.coins = PREMIUM_COST - 1; play(S, 'seasonBuy');
  assert.equal(S.season.prem, false);
  S.coins = PREMIUM_COST + 5; play(S, 'seasonBuy');
  assert.equal(S.season.prem, true); assert.equal(S.coins, 5);
  play(S, 'hatch', { sp: 'ember', name: 'Pip' }); // boosts and drinks need a living Kino
  play(S, 'seasonClaim', { track: 'all', tier: 0 });
  assert.equal(S.season.fc.length, t); assert.equal(S.season.pc.length, t);
  const c = S.coins; play(S, 'seasonClaim', { track: 'all', tier: 0 });
  assert.equal(S.coins, c, 'claims only once');
});

test('season resets with the month, titles can be worn', () => {
  const S = freshState(T0);
  S.pxp = 0; play(S, 'tpl'); play(S, 'tpl'); // 300 points: tier 12, title at premium tier 10
  S.coins = 1000; play(S, 'seasonBuy'); play(S, 'hatch', { sp: 'moss', name: 'Moss' });
  play(S, 'seasonClaim', { track: 'prem', tier: 10 });
  const r = tierRewards(10, seasonAt(T0)).prem as any;
  assert.equal(r.k, 'title'); assert.ok(S.titles.includes(r.t)); assert.equal(S.title, r.t);
  play(S, 'title', { t: 'Not mine' }); assert.equal(S.title, r.t);
  const next = Date.UTC(2027, 0, 3);
  play(S, 'rename', { name: 'X' }, next);
  assert.equal(S.season.id, '2027-01'); assert.equal(S.season.pts, 0); assert.equal(S.season.prem, false);
  assert.equal(seasonAt(next).num, 2);
  assert.equal(SEASON_TIERS, 30);
});

test('public keeper profile shows progress and Kinos but nothing private', async () => {
  const { publicKeeper } = await import('../src/game/profile.js');
  const S = freshState(T0); S.ageOk = T0; S.name = 'Ana'; S.teenUntil = T0 + 1e9;
  play(S, 'hatch', { sp: 'pud', name: 'Drip' }); play(S, 'tpl');
  const P: any = publicKeeper(S, T0);
  assert.equal(P.name, 'Ana'); assert.equal(P.lvl, 11); assert.equal(P.rank, 'Warden');
  assert.equal(P.kinos.length, 1); assert.equal(P.kinos[0].name, 'Drip');
  const json = JSON.stringify(P);
  for (const k of ['coins', 'teenUntil', 'inv', 'tzOff', 'chat', 'fav', 'hate', 'ageOk']) assert.ok(!json.includes(`"${k}"`), k);
});
