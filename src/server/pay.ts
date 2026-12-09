// Real-money coin packs through Stripe Checkout.
// The browser only asks for a checkout link. Coins are granted only after the server has checked the payment
// with Stripe: a signed webhook (the normal path) or a direct read of the session when the player returns.
// Each Checkout Session can grant coins once (store.purchaseGrant is atomic).
/* eslint-disable @typescript-eslint/no-explicit-any */
import Stripe from 'stripe';
import { COIN_PACKS } from '../game/data.js';
import { isTeen, TEEN_MONTHLY_CAP_USD, type State } from '../game/engine.js';
import type { Store, Purchase } from './store.js';

export interface PayDeps { store: Store; stripe: Stripe | null; webhookSecret: string; testMode: boolean }
export const TEEN_CAP_CENTS = TEEN_MONTHLY_CAP_USD * 100;
const OPEN_MINUTES = 30; // Stripe's shortest allowed session life; unpaid sessions count toward a teen's cap until then

export function makeStripe(secretKey: string): Stripe | null {
  return secretKey ? new Stripe(secretKey, { maxNetworkRetries: 2, appInfo: { name: 'Kinorix' } }) : null;
}

const monthStart = (now: number) => { const d = new Date(now); return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1)).toISOString(); };

/** US cents a player has spent (or has an unpaid checkout open for) this calendar month (UTC). */
export async function spentThisMonth(store: Store, uid: string, now = Date.now()) {
  const rows = await store.purchasesSince(uid, monthStart(now), new Date(now - (OPEN_MINUTES + 5) * 60000).toISOString());
  return rows.reduce((t, r) => t + r.amount_cents, 0);
}

/** What the shop shows: packs, and for teens the parent rule and how much of the month's limit is left. */
export async function payInfo(d: PayDeps, uid: string, S: State, guest: boolean) {
  const teen = isTeen(S);
  return {
    enabled: !!d.stripe && !!d.webhookSecret,
    testMode: d.testMode,
    packs: Object.entries(COIN_PACKS).map(([id, [coins, cents, name]]) => ({ id, coins, cents, name })),
    guest, teen,
    capCents: teen ? TEEN_CAP_CENTS : null,
    spentCents: teen ? await spentThisMonth(d.store, uid) : null,
  };
}

/** Start a Stripe Checkout for one coin pack. Returns the Stripe page to send the player to, or an error to show. */
export async function createCheckout(d: PayDeps, uid: string, S: State, a: { pack: string; parentOk?: boolean; guest: boolean; baseUrl: string }): Promise<{ url?: string; error?: string }> {
  if (!d.stripe || !d.webhookSecret) return { error: 'Coin packs are not open yet.' };
  const p = COIN_PACKS[a.pack]; if (!p) return { error: 'Pick a coin pack.' };
  if (!S.ageOk) return { error: 'Finish sign-up first.' };
  if (a.guest) return { error: 'Save your progress with an email account before buying coins, so they can never be lost.' };
  const [coins, cents, name] = p, teen = isTeen(S);
  if (teen) {
    if (a.parentOk !== true) return { error: 'A parent or guardian needs to approve this purchase.' };
    const spent = await spentThisMonth(d.store, uid);
    if (spent + cents > TEEN_CAP_CENTS) return { error: `Players under 18 can spend up to $${TEEN_MONTHLY_CAP_USD} a month. $${((TEEN_CAP_CENTS - spent) / 100).toFixed(2)} is left this month.` };
  }
  const params: Stripe.Checkout.SessionCreateParams = {
    mode: 'payment',
    line_items: [{ quantity: 1, price_data: { currency: 'usd', unit_amount: cents, product_data: { name: `${coins} Kinorix coins`, description: `${name}: ${coins} coins for your Kinorix account. Coins have no cash value.` } } }],
    client_reference_id: uid,
    metadata: { uid, pack: a.pack, coins: String(coins), teen: teen ? '1' : '0' },
    payment_intent_data: { metadata: { uid, pack: a.pack } },
    success_url: `${a.baseUrl}/?paid={CHECKOUT_SESSION_ID}`,
    cancel_url: `${a.baseUrl}/?paid=cancel`,
    expires_at: Math.floor(Date.now() / 1000) + OPEN_MINUTES * 60 + 30,
    custom_text: { submit: { message: teen ? 'This player is under 18. A parent or guardian must approve and pay. Coins are added to the game right after payment.' : 'Coins are added to your game right after payment.' } },
  };
  if (teen) params.custom_fields = [{ key: 'parent_ok', label: { type: 'custom', custom: 'Parent or guardian approval' }, type: 'dropdown', optional: false, dropdown: { options: [{ label: 'I am the parent or guardian and I approve', value: 'yes' }] } }];
  let s: Stripe.Checkout.Session;
  try { s = await d.stripe.checkout.sessions.create(params); } catch (e) { console.error('[pay] checkout create failed', (e as Error).message); return { error: "The payment page couldn't open. Try again in a minute." }; }
  await d.store.purchaseCreate({ session_id: s.id, user_id: uid, pack: a.pack, coins, amount_cents: cents, currency: 'usd', status: 'open', teen, parent_ok: false, payment_intent: null, livemode: !!s.livemode });
  return { url: s.url || undefined };
}

const parentOk = (s: Stripe.Checkout.Session) => !!s.custom_fields?.some(f => f.key === 'parent_ok' && f.dropdown?.value === 'yes');
const piId = (x: any) => (typeof x === 'string' ? x : x?.id) || null;

/** Grant the coins for a paid session. Safe to call many times: only the first call for a session gives coins. */
export async function fulfill(d: PayDeps, s: Stripe.Checkout.Session): Promise<'granted' | 'already' | 'unpaid' | 'unknown'> {
  if (s.payment_status !== 'paid') return 'unpaid';
  const row: Purchase | null = await d.store.purchaseGet(s.id);
  if (!row) { console.error('[pay] paid session with no purchase row', s.id); return 'unknown'; }
  if (row.status === 'paid' || row.status === 'refunded' || row.status === 'disputed') return 'already';
  if (s.amount_total !== row.amount_cents || (s.currency || '').toLowerCase() !== row.currency) console.error('[pay] amount mismatch', s.id, s.amount_total, row.amount_cents);
  if (row.teen && !parentOk(s)) console.error('[pay] teen purchase without parent approval field', s.id);
  const ok = await d.store.purchaseGrant(s.id, piId(s.payment_intent), parentOk(s), s.amount_total ?? -1);
  if (ok) console.log('[pay] granted', row.coins, 'coins to', row.user_id, 'for', s.id);
  return ok ? 'granted' : 'already';
}

/** Stripe webhook. Needs the raw request body so the signature can be checked. */
export async function handleWebhook(d: PayDeps, raw: Buffer, sig: string): Promise<{ code: number; body: string }> {
  if (!d.stripe || !d.webhookSecret) return { code: 503, body: 'payments off' };
  let ev: Stripe.Event;
  try { ev = d.stripe.webhooks.constructEvent(raw, sig, d.webhookSecret); } catch (e) { console.error('[pay] bad webhook signature', (e as Error).message); return { code: 400, body: 'bad signature' }; }
  const o: any = ev.data.object;
  switch (ev.type) {
    case 'checkout.session.completed':
    case 'checkout.session.async_payment_succeeded':
      await fulfill(d, o as Stripe.Checkout.Session); break;
    case 'checkout.session.expired':
      await d.store.purchaseExpire(o.id); break;
    case 'charge.refunded':
      // Only a full refund takes the coins back; partial refunds are left to Karl to sort out by hand.
      if (o.refunded && piId(o.payment_intent) && await d.store.purchaseRevoke(piId(o.payment_intent)!, 'refunded')) console.log('[pay] refund, coins removed', piId(o.payment_intent));
      break;
    case 'charge.dispute.created':
      if (piId(o.payment_intent) && await d.store.purchaseRevoke(piId(o.payment_intent)!, 'disputed')) console.log('[pay] dispute, coins removed', piId(o.payment_intent));
      break;
    default: break;
  }
  return { code: 200, body: 'ok' };
}

/** When the player lands back on the game after paying, check the session with Stripe so coins show up at once. */
export async function checkReturn(d: PayDeps, uid: string, sessionId: string): Promise<{ status: string; coins?: number }> {
  if (!d.stripe || !/^cs_[\w]{10,200}$/.test(sessionId)) return { status: 'unknown' };
  const row = await d.store.purchaseGet(sessionId);
  if (!row || row.user_id !== uid) return { status: 'unknown' };
  if (row.status === 'paid') return { status: 'paid', coins: row.coins };
  const s = await d.stripe.checkout.sessions.retrieve(sessionId);
  const r = await fulfill(d, s);
  return { status: r === 'granted' || r === 'already' ? 'paid' : s.status === 'expired' ? 'expired' : 'pending', coins: row.coins };
}
