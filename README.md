# Kinorix

Raise a Kino (an AI creature) that remembers how you treat it. Battle, breed and build a bloodline with other players.
This is the **web alpha**: a phone-friendly web app (installable to the home screen) backed by a game server
that decides every coin, battle, death and egg. iOS and Android wrappers come later on the same server.

## How it fits together

```
browser (src/web)  ──intents──▶  game server (src/server)  ──▶  Supabase Postgres
  shows state                     runs the rules (src/game)        player saves, public pets,
  never decides outcomes          on the server clock              inbox, event log, coin ledger
                                  calls Claude for pet chat
```

- `src/game/` is the prototype's rules, ported to TypeScript. The server runs every change here; the client only
  imports it for display and to move the meters smoothly between server replies.
- Each player's save is one JSON row (`player_state`) with a version number, so two tabs can't overwrite each other.
- Other players' pets are read from `public_pets` (arena opponents, breeding partners). Results for the other
  player (an arena defense, a stud fee) go through `inbox` and are applied the next time they load.
- Everything important is written to `event_log` with permanent pet IDs, and coin changes to `coin_ledger`.
- An hourly copy of every save goes to `state_history`, and `npm run restore` brings back a lost pet.

## What's in the alpha

Everything in prototype v8, now multiplayer and server-run: four starters, care meters on the server clock (offline
time counts, up to 14 days), food likes and dislikes, foraging regions, sparring,
graves and AI epitaphs, rivals, genes with growth and mutation, eggs and family trees, levels to 50, elders and
legends, the coin shop, daily tasks and supplies, and a real community pantry shared by all players.

New for multiplayer:
- **Domain:** set `CANONICAL_HOST` (e.g. playkinorix.com) and the server 301s page requests from any other host there; /api is untouched.
- **Accounts:** guest play (one tap), Google, or an email link, through Supabase Auth. 18+ gate at sign-up.
- **Fights (src/game/fight.ts):** both sides pick a move in secret within 15 seconds (Quick strike, Heavy blow, Feint,
  Guard, Dodge, plus a signature or elder power), then both resolve. Energy, cooldowns and the rival's last moves are
  public. Low trust makes a Kino disobey. A loss is a knockout (one wound, about 4 hours asleep, paid wake-up), never
  death. Spars and wild fights give XP to 15; ranked fights to 50.
- **Ranked queue (src/server/arena.ts):** matches live keepers within 3 levels (6 after 10 s) in an in-memory fight
  room. After 9 to 20 s with no one free, it falls back to another player's saved Kino or a made-up AI keeper
  (src/game/keepers.ts) that looks like any other player. Missed turns play Guard twice, then the AI plays for you.
  Live rooms don't survive a server restart; the fight is called off with no effect.
- **Weekend tournament (src/server/tournament.ts):** sign-ups Monday to Saturday noon US Eastern (level 20+,
  150 coins, type the Kino's name to confirm). Single-elimination live death matches Saturday and Sunday evenings,
  30 minute windows (a no-show loses by walkover, nobody dies), then the champion's title match Sunday 8 PM ET.
  Losing kills the Kino unless a guardian charm saves it, the keeper was disconnected for half the fight, or it was 8+ levels below the winner (underdog protection). First-round pairs are seeded by level. Winners
  of a death match get a trophy and a bloodline egg; losers get a comeback boost. Prize pool 50/20/10/10. Needs
  `supabase/migrations/0003_game_kv.sql`. Test tools add "run a fast tournament now".
- **Cross-player breeding:** turn on "Open to other keepers" for a level 20+ pet. Others pay 100 coins to breed with
  it and you get 60. If there aren't enough real studs yet, wild champions fill the list.
- **Pet chat** through Claude (Haiku 5.5 by default), 20 free messages a day per player, with a word filter on what
  players send and what pets say, plus safety rules in the prompt. Without an API key pets use canned lines.
- **Installable:** web app manifest, icons and a service worker; an "Add to home screen" button appears where supported.

Not in yet (next steps from the ship-fast plan): Stripe shop for real money, web push, analytics, Flow art cutouts
(see "Art" below), VIP.

## Run it locally (no accounts needed)

```bash
npm install
npm run dev        # server on :8787, web on http://localhost:5173
npm test           # rules tests
```

With no Supabase keys the server runs in **dev mode**: sign-in is skipped, saves go to `.data/dev-db.json`,
and the test buttons (fast time, +levels, +coins) are on. Open a private window to play as a second player.

## Go live

1. **Supabase database.** In the Supabase dashboard for project `mqvfhnvkvmersrrsfcxd`, open SQL Editor and run
   `supabase/migrations/0001_init.sql`.
2. **Supabase auth.** Authentication → Sign In / Providers: turn on **Anonymous sign-ins** (for guests) and
   **Email**. For Google, add a Google OAuth client. Under URL Configuration set the Site URL to your game's URL.
3. **Host the server** (Railway, Fly.io or Render; the `Dockerfile` works on all three). Set these variables there:
   - `SUPABASE_URL` = `https://mqvfhnvkvmersrrsfcxd.supabase.co`
   - `SUPABASE_ANON_KEY` (Project Settings → API; public, safe in the browser)
   - `SUPABASE_SERVICE_ROLE_KEY` (Project Settings → API; **secret**, server only)
   - `ANTHROPIC_API_KEY` (console.anthropic.com; secret, server only)
   - `HCAPTCHA_SITE_KEY` if captcha protection is on in Supabase Auth (the public site key from your hCaptcha dashboard;
     the secret key goes only in Supabase's Attack Protection settings)
4. Open the URL on your phone, sign in as a guest, and use the browser's "Add to Home Screen".
5. **Backups.** Supabase Pro keeps daily backups. For your own copy, run `npm run backup` nightly (for example a
   scheduled job on the host with the same variables).

Restore a pet: `npm run restore -- <user_id>` lists saved copies; `npm run restore -- <user_id> <copy_id> <pet_id>`
brings one pet back without touching the rest of the save.

## Coin packs (Stripe)

Players buy coins with real money through Stripe Checkout. Prices live in `COIN_PACKS` in `src/game/data.ts`
(placeholders). How it stays safe:

- The browser only asks for a checkout link. Coins are granted only after the server checks the payment with Stripe:
  a signed webhook (`POST /api/stripe/webhook`), or a direct read of the session when the player comes back.
- Each Stripe session can grant coins once (`grant_purchase()` in `supabase/migrations/0004_purchases.sql`).
  A full refund or a dispute takes the coins back (never below zero).
- Guests must save an email account before buying. Under-18 players need a parent or guardian to tick approval in the
  game and again on the Stripe page, and can spend at most `TEEN_MONTHLY_CAP_USD` ($25) per calendar month.
- No loot boxes: every pack is a fixed number of coins.

Setup: run `0004_purchases.sql` in the Supabase SQL editor, then set on the host:

- `STRIPE_SECRET_KEY` (Stripe → Developers → API keys; `sk_test_...` while testing; **secret**)
- `STRIPE_WEBHOOK_SECRET` (Stripe → Workbench → Webhooks → your endpoint → signing secret `whsec_...`; **secret**).
  Endpoint URL `https://playkinorix.com/api/stripe/webhook`, payload **Snapshot**, events
  `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `checkout.session.expired`,
  `charge.refunded`, `charge.dispute.created`.
- Optional `PUBLIC_URL` (where Stripe sends players back; defaults to `https://CANONICAL_HOST`).

Without both Stripe variables the shop shows "coming soon". In test mode the shop shows the test card number.

## Art

The pets are drawn as layers (body, pattern, tail, wings, horns, crest, breath, scars, bandages, mood) in
`src/web/art.ts`. When the matching-pose Flow cutouts are ready (transparent PNG or WebP, one per base and stage),
put them in `src/web/public/art/` and list them in `CUTOUTS` in `art.ts`; they replace the body layer and the gene and
state layers keep drawing on top.

## Tuning

Numbers live in `src/game/data.ts` (shop prices, stud fee and reward, chat cap, unlock levels) and the rules in
`src/game/engine.ts`. Run `npm test` after changes.

## Badges and ribbons

Keepers earn **badges** for their journey (first hatch, care streaks, first tournament, Founding Tester...).
Each Kino earns **service ribbons** for what it has been through (tournament wins, title defenses, Last Stand,
Iron Will, Death's Door...). Ribbons gain stars at higher counts, stay on the Kino's grave, and a bloodline
hatchling inherits its parents' biggest honors as faded **legacy marks**.

- Catalog and award rules: `src/game/honors.ts`. The server calls `awardHonors(g)` after every action, so all
  awards are server-decided. Existing saves are caught up on their next load.
- Display pieces: `src/web/honors.ts` (badge shelf in the Kinos tab, ribbons in the close-up, photo card and fight start).
- Stored inside each player's save (`S.badges`, `pet.ribbons`, `pet.legacy`): no database migration.
- `FOUNDING_TESTER_UNTIL` (ISO date, optional): last moment a new player can earn the Founding Tester badge.
  Default is 2027-03-01 UTC.
