-- Shared game records that belong to no single player: the weekend tournament, the champion, Legend Hall.
create table if not exists public.game_kv (
  key text primary key,
  value jsonb not null,
  version integer not null default 1,
  updated_at timestamptz not null default now()
);
alter table public.game_kv enable row level security; -- no policies: only the server's service role reads or writes it
grant all privileges on public.game_kv to service_role;
