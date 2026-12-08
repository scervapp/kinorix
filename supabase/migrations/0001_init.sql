-- Kinorix web alpha schema.
-- The browser never touches these tables: Row Level Security is on with no policies,
-- so only the game server (service role key) can read or write. The server decides everything.

-- One row per player: the whole game save as JSON, with a version number for safe concurrent saves.
create table if not exists public.player_state (
  user_id      uuid primary key references auth.users (id) on delete cascade,
  state        jsonb not null,
  version      integer not null default 1,
  display_name text,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

-- Public snapshot of every pet, used for arena opponents and breeding partners.
create table if not exists public.public_pets (
  pet_id     uuid primary key,
  owner_id   uuid not null references auth.users (id) on delete cascade,
  owner_name text,
  lvl        integer not null,
  sp         text not null,
  stud       boolean not null default false,
  alive      boolean not null default true,
  snapshot   jsonb not null,
  updated_at timestamptz not null default now()
);
create index if not exists public_pets_arena on public.public_pets (alive, lvl, updated_at desc);
create index if not exists public_pets_studs on public.public_pets (updated_at desc) where stud and alive;

-- Messages from one player's actions to another (arena results, stud fees). Applied on the receiver's next load.
create table if not exists public.inbox (
  id         bigserial primary key,
  user_id    uuid not null references auth.users (id) on delete cascade,
  kind       text not null,
  data       jsonb not null default '{}',
  created_at timestamptz not null default now()
);
create index if not exists inbox_user on public.inbox (user_id, id);

-- Append-only log of important events with permanent pet IDs (hatch, evolve, battle, breed, death, purchase, ai_chat).
create table if not exists public.event_log (
  id         bigserial primary key,
  user_id    uuid,
  pet_id     text,
  type       text not null,
  data       jsonb not null default '{}',
  created_at timestamptz not null default now()
);
create index if not exists event_log_user on public.event_log (user_id, created_at desc);
create index if not exists event_log_type on public.event_log (type, created_at desc);

-- Every coin change, for audits and refunds.
create table if not exists public.coin_ledger (
  id         bigserial primary key,
  user_id    uuid not null,
  delta      integer not null,
  balance    integer not null,
  reason     text not null,
  created_at timestamptz not null default now()
);
create index if not exists coin_ledger_user on public.coin_ledger (user_id, created_at desc);

-- Hourly copies of each player's save, for the pet restore tool.
create table if not exists public.state_history (
  id         bigserial primary key,
  user_id    uuid not null,
  state      jsonb not null,
  version    integer not null,
  created_at timestamptz not null default now()
);
create index if not exists state_history_user on public.state_history (user_id, created_at desc);

-- Weekly community pantry.
create table if not exists public.pantry (
  week  integer primary key,
  total integer not null default 0
);
create or replace function public.pantry_add(w integer, n integer) returns integer
language sql security definer set search_path = public as $$
  insert into public.pantry (week, total) values (w, n)
  on conflict (week) do update set total = public.pantry.total + excluded.total
  returning total;
$$;
revoke all on function public.pantry_add(integer, integer) from public, anon, authenticated;

alter table public.player_state  enable row level security;
alter table public.public_pets   enable row level security;
alter table public.inbox         enable row level security;
alter table public.event_log     enable row level security;
alter table public.coin_ledger   enable row level security;
alter table public.state_history enable row level security;
alter table public.pantry        enable row level security;

-- Daily AI usage view for the cost dashboard.
create or replace view public.ai_usage_daily with (security_invoker = true) as
select date_trunc('day', created_at)::date as day,
       count(*) as chats,
       count(distinct user_id) as players,
       sum((data->>'in')::int) as input_tokens,
       sum((data->>'out')::int) as output_tokens
from public.event_log where type = 'ai_chat' group by 1 order by 1 desc;
