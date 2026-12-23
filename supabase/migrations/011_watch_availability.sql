-- 011_watch_availability.sql
--
-- Issue #141: where a title can be watched in France, and which subscriptions
-- each user has. Additive only: no existing table or function is changed.
--
-- Production's default privileges give anon, authenticated and service_role no
-- select/insert/update/delete on new tables and no execute on new functions, so
-- every privilege these objects need is granted explicitly below. RLS still
-- decides which rows a granted command can reach.

-- Shared TMDB cache, one row per movie or per season of a series. No foreign
-- key: detail pages also check titles that nobody tracks.
create table watch_availability_cache (
  media_type text not null check (media_type in ('movie', 'tv')),
  tmdb_id integer not null,
  -- 0 for movies.
  season_number smallint not null default 0,
  -- Null: never checked successfully. '[]': checked, no platform listed.
  offers jsonb,
  link text,
  -- Last successful check.
  checked_at timestamptz,
  -- Last check, successful or not.
  attempted_at timestamptz not null default now(),
  primary key (media_type, tmdb_id, season_number),
  check ((media_type = 'movie') = (season_number = 0)),
  check ((offers is null) = (checked_at is null))
);
alter table watch_availability_cache enable row level security;

create policy "cache_watch_availability_select" on watch_availability_cache
  for select to authenticated using (true);

grant select on watch_availability_cache to authenticated;
grant all on watch_availability_cache to service_role;

-- "My platforms". The list of valid platforms is defined once, in
-- src/lib/availability/platforms.ts, so it is not repeated here.
create table user_platforms (
  user_id uuid not null references auth.users(id) on delete cascade,
  platform text not null,
  created_at timestamptz not null default now(),
  primary key (user_id, platform)
);
alter table user_platforms enable row level security;

create policy "users_own_platforms_select" on user_platforms for select using ((select auth.uid()) = user_id);
create policy "users_own_platforms_insert" on user_platforms for insert with check ((select auth.uid()) = user_id);
create policy "users_own_platforms_delete" on user_platforms for delete using ((select auth.uid()) = user_id);

grant select, insert, delete on user_platforms to authenticated;
grant all on user_platforms to service_role;

-- Everything a list needs to show availability, in one query: the user's chosen
-- platforms and the cached rows of their titles ('tv': series being watched or
-- in the watchlist, every cached season; 'movie': unwatched movies). Returned as
-- a single jsonb value so PostgREST's 1000-row cap cannot truncate it. Offers
-- are reduced to what the list status needs.
drop function if exists get_user_watch_availability(uuid, text);

create function get_user_watch_availability(p_user_id uuid, p_media_type text)
returns jsonb
language sql
stable
security invoker
set search_path = public
as $$
  with titles as (
    select um.tmdb_id
    from user_movies um
    where p_media_type = 'movie'
      and um.user_id = p_user_id
      and not um.watched
    union all
    select us.tmdb_id
    from user_series us
    where p_media_type = 'tv'
      and us.user_id = p_user_id
      and us.status in ('watching', 'watchlist')
  )
  select jsonb_build_object(
    'platforms', coalesce(
      (select jsonb_agg(up.platform) from user_platforms up where up.user_id = p_user_id),
      '[]'::jsonb
    ),
    'titles', coalesce(
      (
        select jsonb_agg(jsonb_build_object(
          'tmdb_id', c.tmdb_id,
          'season_number', c.season_number,
          'checked_at', c.checked_at,
          'offers', case
            when c.offers is null then null
            else coalesce(
              (
                select jsonb_agg(jsonb_build_object('providerId', o->'providerId', 'type', o->'type'))
                from jsonb_array_elements(c.offers) as o
              ),
              '[]'::jsonb
            )
          end
        ))
        from titles t
        join watch_availability_cache c
          on c.media_type = p_media_type
          and c.tmdb_id = t.tmdb_id
      ),
      '[]'::jsonb
    )
  );
$$;

grant execute on function get_user_watch_availability(uuid, text) to authenticated, service_role;

-- Titles whose availability was never checked successfully, or not since
-- p_checked_before: unwatched movies, and the next episode's season of series
-- being watched or in the watchlist. With the service role this covers every
-- user; with a signed-in client, RLS limits it to the caller's own titles.
-- PostgREST returns at most 1000 rows, which is harmless here: the longest
-- untried come first and the next run continues with the rest.
drop function if exists get_due_watch_availability(timestamptz);

create function get_due_watch_availability(p_checked_before timestamptz)
returns table (
  media_type text,
  tmdb_id integer,
  season_number smallint
)
language sql
stable
security invoker
set search_path = public
as $$
  with targets as (
    select 'movie'::text as media_type, um.tmdb_id, 0::smallint as season_number
    from user_movies um
    where not um.watched
    union
    select 'tv'::text, p.tmdb_id, p.next_season_number
    from (select distinct us.user_id from user_series us) u
    cross join lateral get_user_series_with_progress(u.user_id) p
    where p.status in ('watching', 'watchlist')
      and p.next_season_number is not null
  )
  select t.media_type, t.tmdb_id, t.season_number
  from targets t
  left join watch_availability_cache c
    on c.media_type = t.media_type
    and c.tmdb_id = t.tmdb_id
    and c.season_number = t.season_number
  where c.checked_at is null
    or c.checked_at < p_checked_before
  order by c.attempted_at asc nulls first, t.media_type, t.tmdb_id, t.season_number;
$$;

grant execute on function get_due_watch_availability(timestamptz) to authenticated, service_role;
