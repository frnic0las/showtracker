-- 010_rls_auth_uid_initplan.sql
--
-- Performance: the owner policies from migration 001 call `auth.uid()`
-- directly, which Postgres re-evaluates for every row the query scans. On
-- `user_episodes` (tens of thousands of rows after a TV Time import) this
-- runs inside `get_user_series_with_progress` on every Series page load.
--
-- Wrapping the call as `(select auth.uid())` lets the planner evaluate it once
-- per statement (an initPlan) and reuse the result. This is the pattern
-- recommended by Supabase's RLS performance guide and flagged by its database
-- linter (`auth_rls_initplan`). Access rules are unchanged: each policy still
-- compares the same value to `user_id`.

alter policy "users_own_series_select" on user_series using ((select auth.uid()) = user_id);
alter policy "users_own_series_insert" on user_series with check ((select auth.uid()) = user_id);
alter policy "users_own_series_update" on user_series using ((select auth.uid()) = user_id);
alter policy "users_own_series_delete" on user_series using ((select auth.uid()) = user_id);

alter policy "users_own_episodes_select" on user_episodes using ((select auth.uid()) = user_id);
alter policy "users_own_episodes_insert" on user_episodes with check ((select auth.uid()) = user_id);
alter policy "users_own_episodes_update" on user_episodes using ((select auth.uid()) = user_id);
alter policy "users_own_episodes_delete" on user_episodes using ((select auth.uid()) = user_id);

alter policy "users_own_movies_select" on user_movies using ((select auth.uid()) = user_id);
alter policy "users_own_movies_insert" on user_movies with check ((select auth.uid()) = user_id);
alter policy "users_own_movies_update" on user_movies using ((select auth.uid()) = user_id);
alter policy "users_own_movies_delete" on user_movies using ((select auth.uid()) = user_id);
