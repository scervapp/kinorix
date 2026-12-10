import { test } from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import Stripe from 'stripe';
import { Game, freshState } from '../src/game/engine.js';
import { MemoryStore } from '../src/server/store.js';
import { createCheckout, handleWebhook, checkReturn, payInfo, type PayDeps } from '../src/server/pay.js';

const SECRET = 'whsec_test_secret';
const real = new Stripe('sk_test_dummy');

/** Stripe stand-in: records created sessions; webhooks use the real SDK so signatures are truly checked. */
function fakeStripe() {
  const sessions: Record<string, any> = {}; let n = 0;
  const f: any = {
    webhooks: real.webhooks,
    checkout: { sessions: {
      create: async (p: any) => { const id = `cs_test_${String(++n).padStart(12, '0')}`; sessions[id] = { id, url: 'https://checkout.stripe.com/c/pay/' + id, livemode: false, params: p, payment_status: 'unpaid', status: 'open', amount_total: p.line_items[0].price_data.unit_amount, currency: 'usd' }; return sessions[id]; },
      retrieve: async (id: string) => sessions[id],
    } },
  };
  return { f, sessions };
}
function setup() {
  const store = new MemoryStore(path.join(os.tmpdir(), `kinorix-pay-${Date.now()}-${Math.random()}.json`));
  const { f, sessions } = fakeStripe();
  const d: PayDeps = { store, stripe: f, webhookSecret: SECRET, testMode: true };
  return { store, d, sessions };
}
const adult = () => { const S = freshState(); new Game(S, { now: Date.now() }).act('setup', { by: 1990, bm: 1, terms: true, name: 'Karl' }); return S; };
const teen = () => { const S = freshState(); const y = new Date().getUTCFullYear() - 15; new Game(S, { now: Date.now() }).act('setup', { by: y, bm: 1, terms: true, name: 'Teen' }); return S; };
const base = 'https://playkinorix.com';
function signed(type: string, object: any) {
  const payload = JSON.stringify({ id: 'evt_' + Math.random().toString(36).slice(2), object: 'event', type, data: { object } });
  return { raw: Buffer.from(payload), sig: real.webhooks.generateTestHeaderString({ payload, secret: SECRET }) };
}
const paid = (s: any, extra: any = {}) => ({ ...s, params: undefined, payment_status: 'paid', status: 'complete', payment_intent: 'pi_' + s.id, ...extra });

test('checkout: guests and unknown packs refused; adult gets a Stripe link and an open purchase row', async () => {
  const { store, d, sessions } = setup();
  assert.match((await createCheckout(d, 'u1', adult(), { pack: 'bag', guest: true, baseUrl: base })).error!, /email/);
  assert.match((await createCheckout(d, 'u1', adult(), { pack: 'nope', guest: false, baseUrl: base })).error!, /Pick/);
  const r = await createCheckout(d, 'u1', adult(), { pack: 'bag', guest: false, baseUrl: base });
  assert.ok(r.url?.startsWith('https://checkout.stripe.com/'));
  const [id] = Object.keys(sessions);
  assert.equal(sessions[id].params.metadata.uid, 'u1');
  assert.equal(sessions[id].params.custom_fields, undefined, 'adults see no parent field');
  assert.equal((await store.purchaseGet(id))!.status, 'open');
});

test('webhook: bad signature rejected, coins granted exactly once, then applied by the game', async () => {
  const { store, d, sessions } = setup();
  await createCheckout(d, 'u1', adult(), { pack: 'chest', guest: false, baseUrl: base });
  const s = Object.values(sessions)[0];
  const forged = signed('checkout.session.completed', paid(s));
  const tampered = Buffer.from(forged.raw.toString().replace('"paid"', '"paid" '));
  assert.equal((await handleWebhook(d, tampered, forged.sig)).code, 400, 'edited body fails the signature');
  assert.equal((await handleWebhook(d, forged.raw, 't=1,v1=' + '0'.repeat(64))).code, 400, 'made-up signature fails');
  assert.equal((await store.inboxAfter('u1', 0)).length, 0, 'forged event grants nothing');

  const unpaid = signed('checkout.session.completed', { ...s, params: undefined, payment_status: 'unpaid' });
  await handleWebhook(d, unpaid.raw, unpaid.sig);
  assert.equal((await store.inboxAfter('u1', 0)).length, 0, 'delayed payment waits');

  for (const t of ['checkout.session.completed', 'checkout.session.async_payment_succeeded', 'checkout.session.completed']) {
    const e = signed(t, paid(s)); assert.equal((await handleWebhook(d, e.raw, e.sig)).code, 200);
  }
  const inbox = await store.inboxAfter('u1', 0);
  assert.equal(inbox.length, 1, 'repeated events grant once');
  assert.deepEqual([inbox[0].kind, inbox[0].data.coins], ['purchase', 1200]);
  assert.equal((await checkReturn(d, 'u1', s.id)).status, 'paid');
  assert.equal((await checkReturn(d, 'someone-else', s.id)).status, 'unknown');

  const S = adult(), before = S.coins; new Game(S, { now: Date.now() }).applyInbox(inbox);
  assert.equal(S.coins, before + 1200);

  const ref = signed('charge.refunded', { id: 'ch_1', object: 'charge', refunded: true, payment_intent: 'pi_' + s.id });
  await handleWebhook(d, ref.raw, ref.sig); await handleWebhook(d, ref.raw, ref.sig);
  const back = (await store.inboxAfter('u1', inbox[0].id));
  assert.equal(back.length, 1); assert.equal(back[0].kind, 'refund');
  new Game(S, { now: Date.now() }).applyInbox(back);
  assert.equal(S.coins, before, 'refund takes the coins back');
  S.coins = 5; new Game(S, { now: Date.now() }).applyInbox(back);
  assert.equal(S.coins, 0, 'never below zero');
});

test('return page: fulfils from Stripe even if the webhook has not arrived', async () => {
  const { store, d, sessions } = setup();
  await createCheckout(d, 'u1', adult(), { pack: 'pouch', guest: false, baseUrl: base });
  const s = Object.values(sessions)[0];
  assert.equal((await checkReturn(d, 'u1', s.id)).status, 'pending');
  Object.assign(s, paid(s));
  assert.equal((await checkReturn(d, 'u1', s.id)).status, 'paid');
  const e = signed('checkout.session.completed', paid(s)); await handleWebhook(d, e.raw, e.sig);
  assert.equal((await store.inboxAfter('u1', 0)).length, 1);
});

test('teens: parent approval required and a $25 monthly limit', async () => {
  const { d, sessions } = setup();
  const T = teen();
  assert.match((await createCheckout(d, 't1', T, { pack: 'bag', guest: false, baseUrl: base })).error!, /parent/);
  assert.ok((await createCheckout(d, 't1', T, { pack: 'hoard', parentOk: true, guest: false, baseUrl: base })).url);
  const s = Object.values(sessions)[0];
  assert.equal(s.params.custom_fields[0].key, 'parent_ok', 'Stripe page asks the parent too');
  assert.match((await createCheckout(d, 't1', T, { pack: 'chest', parentOk: true, guest: false, baseUrl: base })).error!, /\$25 a month/, 'open checkout counts toward the limit');
  assert.ok((await createCheckout(d, 't1', T, { pack: 'pouch', parentOk: true, guest: false, baseUrl: base })).url, '$19.99 + $1.99 fits');
  const info = await payInfo(d, 't1', T, false);
  assert.equal(info.teen, true); assert.equal(info.capCents, 2500); assert.equal(info.spentCents, 2198);
  const a = await payInfo(d, 'u1', adult(), false);
  assert.equal(a.teen, false); assert.equal(a.capCents, null);
});

test('payments off without keys', async () => {
  const { store } = setup();
  const d: PayDeps = { store, stripe: null, webhookSecret: '', testMode: true };
  assert.match((await createCheckout(d, 'u1', adult(), { pack: 'bag', guest: false, baseUrl: base })).error!, /not open/);
  assert.equal((await payInfo(d, 'u1', adult(), false)).enabled, false);
});
