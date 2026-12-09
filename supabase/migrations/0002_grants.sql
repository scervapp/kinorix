-- Newer Supabase projects don't grant table access to API roles automatically.
-- The game server uses the service_role key, so give that role access. anon and authenticated get nothing.
grant usage on schema public to service_role;
grant all privileges on all tables in schema public to service_role;
grant all privileges on all sequences in schema public to service_role;
grant execute on function public.pantry_add(integer, integer) to service_role;
alter default privileges in schema public grant all on tables to service_role;
alter default privileges in schema public grant all on sequences to service_role;
