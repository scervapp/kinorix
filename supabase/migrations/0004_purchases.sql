-- Real-money coin packs (Stripe). One row per Stripe Checkout Session.
-- Coins are granted only by grant_purchase(), which the server calls after it has verified a Stripe webhook
-- (or re-read the session from Stripe itself). It flips the row from 'open' to 'paid' and drops the coins
-- in the player's inbox in one step, so a payment can never be granted twice.
create table if not exists public.purchases (
  session_id     text primary key,               -- Stripe Checkout Session id (cs_...)
  user_id        uuid not null,                  -- no foreign key on purpose: payment records outlive accounts
  pack           text not null,
  coins          integer not null check (coins > 0),
  amount_cents   integer not null check (amount_cents > 0),
  currency       text not null default 'usd',
  status         text not null default 'open' check (status in ('open', 'paid', 'expired', 'refunded', 'disputed')),
  teen           boolean not null default false,
  parent_ok      boolean not null default false,
  payment_intent text,
  livemode       boolean not null default false,
  created_at     timestamptz not null default now(),
  paid_at        timestamptz
);
create index if not exists purchases_user on public.purchases (user_id, created_at);
create index if not exists purchases_pi on public.purchases (payment_intent);
alter table public.purchases enable row level security; -- no policies: only the server's service role touches it
grant all privileges on public.purchases to service_role;

-- Mark a session paid and give the coins. Returns true only the first time.
create or replace function public.grant_purchase(p_session text, p_pi text, p_parent_ok boolean, p_amount integer)
returns boolean language plpgsql security definer set search_path = public as $$
declare r public.purchases;
begin
  update public.purchases
     set status = 'paid', paid_at = now(), payment_intent = p_pi, parent_ok = p_parent_ok
   where session_id = p_session and status in ('open', 'expired') and amount_cents = p_amount
  returning * into r;
  if not found then return false; end if;
  insert into public.inbox (user_id, kind, data)
  values (r.user_id, 'purchase', jsonb_build_object('coins', r.coins, 'pack', r.pack, 'session', r.session_id));
  return true;
end $$;

-- Take coins back after a full refund or a dispute. Returns true only the first time.
create or replace function public.revoke_purchase(p_pi text, p_status text)
returns boolean language plpgsql security definer set search_path = public as $$
declare r public.purchases;
begin
  update public.purchases set status = p_status
   where payment_intent = p_pi and status = 'paid'
  returning * into r;
  if not found then return false; end if;
  insert into public.inbox (user_id, kind, data)
  values (r.user_id, 'refund', jsonb_build_object('coins', r.coins, 'pack', r.pack, 'session', r.session_id));
  return true;
end $$;

revoke all on function public.grant_purchase(text, text, boolean, integer) from public, anon, authenticated;
revoke all on function public.revoke_purchase(text, text) from public, anon, authenticated;
grant execute on function public.grant_purchase(text, text, boolean, integer) to service_role;
grant execute on function public.revoke_purchase(text, text) to service_role;
