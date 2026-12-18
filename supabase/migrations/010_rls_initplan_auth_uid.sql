-- 010_rls_initplan_auth_uid.sql
--
-- Issue #128: the owner policies from migration 001 compare `auth.uid() =
-- user_id`, which Postgres re-evaluates for every row scanned. The progress
-- RPCs are `security invoker` and join `user_episodes`, which holds tens of
-- thousands of rows after a TV Time import, so the call adds up on every load
-- of the Series page.
--
-- Wrapping the call as `(select auth.uid())` turns it into an initplan that
-- runs once per query (Supabase RLS performance guide, linter rule
-- `auth_rls_initplan`). Access rules are unchanged: same tables, commands,
-- names and predicates.

-- user_series
drop policy if exists "users_own_series_select" on user_series;
drop policy if exists "users_own_series_insert" on user_series;
drop policy if exists "users_own_series_update" on user_series;
drop policy if exists "users_own_series_delete" on user_series;
create policy "users_own_series_select" on user_series for select using ((select auth.uid()) = user_id);
create policy "users_own_series_insert" on user_series for insert with check ((select auth.uid()) = user_id);
create policy "users_own_series_update" on user_series for update using ((select auth.uid()) = user_id);
create policy "users_own_series_delete" on user_series for delete using ((select auth.uid()) = user_id);

-- user_episodes
drop policy if exists "users_own_episodes_select" on user_episodes;
drop policy if exists "users_own_episodes_insert" on user_episodes;
drop policy if exists "users_own_episodes_update" on user_episodes;
drop policy if exists "users_own_episodes_delete" on user_episodes;
create policy "users_own_episodes_select" on user_episodes for select using ((select auth.uid()) = user_id);
create policy "users_own_episodes_insert" on user_episodes for insert with check ((select auth.uid()) = user_id);
create policy "users_own_episodes_update" on user_episodes for update using ((select auth.uid()) = user_id);
create policy "users_own_episodes_delete" on user_episodes for delete using ((select auth.uid()) = user_id);

-- user_movies
drop policy if exists "users_own_movies_select" on user_movies;
drop policy if exists "users_own_movies_insert" on user_movies;
drop policy if exists "users_own_movies_update" on user_movies;
drop policy if exists "users_own_movies_delete" on user_movies;
create policy "users_own_movies_select" on user_movies for select using ((select auth.uid()) = user_id);
create policy "users_own_movies_insert" on user_movies for insert with check ((select auth.uid()) = user_id);
create policy "users_own_movies_update" on user_movies for update using ((select auth.uid()) = user_id);
create policy "users_own_movies_delete" on user_movies for delete using ((select auth.uid()) = user_id);
