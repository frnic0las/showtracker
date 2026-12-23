# Architecture Decisions

## ADR-001: Next.js App Router (monolith over separate frontend/backend)

Unlike Kiroku (FastAPI + React SPA), ShowTracker uses Next.js App Router as a unified full-stack framework. This eliminates the need for a separate backend deployment, simplifies auth handling (Supabase SSR middleware), and enables Server Components for fast initial loads on mobile.

Trade-off: tighter coupling between frontend and backend code. Mitigated by clear directory separation (`src/app/api/` for Route Handlers, `src/actions/` for Server Actions, `src/lib/` for shared logic).

## ADR-002: Supabase over SQLite

ShowTracker is multi-user with auth, deployed on Vercel (serverless). SQLite doesn't work in serverless — Supabase provides managed PostgreSQL with built-in auth and RLS. Free tier (500 MB, 2 projects) is sufficient for this use case.

## ADR-003: TMDB over TVDB

TVDB requires a paid API subscription. TMDB is free for non-commercial use, has better documentation, and covers both TV and movies. TV Time export uses TVDB IDs, so an import step maps TVDB → TMDB via TMDB's `/find` endpoint.

## ADR-004: TMDB cache in Supabase

TMDB rate limit is ~40 requests/10 seconds. With multiple users, hitting TMDB on every page load isn't sustainable. Cache TMDB metadata in Supabase tables (`series_cache`, `episodes_cache`, `movies_cache`) with a `last_fetched_at` timestamp for stale-while-revalidate.

Cache writes use the Supabase service role key (bypass RLS) in Route Handlers only. Cache reads go through the anon key (RLS allows authenticated SELECT).

## ADR-005: Tailwind CSS over component library

Mobile-only iOS aesthetic doesn't map well to Material UI, Mantine, or shadcn. Custom components with Tailwind utility classes give full control over the iOS look and feel. The design system (`docs/DESIGN_SYSTEM.md`) is the source of truth for tokens.

## ADR-006: PWA over native app

A PWA with `manifest.json` and a service worker lets users add the app to their home screen and get a near-native experience without App Store deployment. No push notifications needed — the calendar view handles "what's new."

At launch the service worker shows the Series page stored on the device before contacting the server, then fetches the current one and the page refreshes itself in place, so server delays are not added to the launch. Changes made in the app that affect the Series page must call `updateStoredSeriesPage()` once they succeed, so the next launch starts from the current list. Every other navigation stays network-first, and stored pages are deleted whenever `/login` is shown.

## ADR-007: Episode-level tracking

Users track progress at the episode level, not the series level. A series is "completed" when all episodes of a finished series are watched (computed). This matches TV Time's UX and enables the calendar "catch-up" view (episodes aired but not watched).

## ADR-008: No i18n (for now)

Unlike Kiroku which supports 6 languages, ShowTracker starts English-only. i18n can be added later with `next-intl` if needed, but it's not worth the complexity for an initial release. All user-facing strings should still avoid being deeply embedded in components (use a constants file) to make future i18n easier.

## API Routes

### TMDB Proxy

| Route                          | Method | Description                        |
| ------------------------------ | ------ | ---------------------------------- |
| `/api/tmdb/search`             | GET    | Search series and movies           |
| `/api/tmdb/series/[id]`        | GET    | Series details + seasons overview  |
| `/api/tmdb/series/[id]/season/[n]` | GET | Season episodes list           |
| `/api/tmdb/movies/[id]`        | GET    | Movie details                      |

### Availability

| Route               | Method | Description                                             |
| ------------------- | ------ | ------------------------------------------------------- |
| `/api/availability` | POST   | Ask again for one title (Retry of the detail pages). Not a Server Action: those run one at a time, so marking an episode would wait for it |

### Import

| Route               | Method | Description                         |
| -------------------- | ------ | ----------------------------------- |
| `/api/import/tvtime` | POST   | Upload TV Time JSON, runs migration |

### Server Actions (not API routes)

| Action                | File                    | Description                              |
| --------------------- | ----------------------- | ---------------------------------------- |
| `addSeries`           | `src/actions/series.ts` | Add a series to user's watchlist          |
| `removeSeries`        | `src/actions/series.ts` | Remove series + cascade episodes          |
| `updateSeriesStatus`  | `src/actions/series.ts` | Change status (watching/stopped/watchlist)|
| `toggleEpisodeWatched`| `src/actions/series.ts` | Mark/unmark an episode as watched         |
| `markSeasonWatched`   | `src/actions/series.ts` | Mark all episodes in a season as watched  |
| `addMovie`            | `src/actions/movies.ts` | Add movie to watchlist or mark as watched |
| `removeMovie`         | `src/actions/movies.ts` | Remove movie                              |
| `toggleMovieWatched`  | `src/actions/movies.ts` | Toggle watched status                     |
| `setPlatformSelected` | `src/actions/availability.ts` | Select or unselect a platform in "My platforms" |
| `retryUnknownAvailability` | `src/actions/availability.ts` | Check again the user's titles whose availability is unknown |

`addSeries`, `addMovie` (watchlist), `toggleMovieWatched` (back to the watchlist), `updateSeriesStatus` (`watching` or `watchlist`) and the episode mark and unmark actions also check the title's availability in the background with `after()`.

### Cron

Both routes require `Authorization: Bearer $CRON_SECRET` and are scheduled in `vercel.json`.

| Route                            | Schedule (UTC) | Description                               |
| -------------------------------- | -------------- | ----------------------------------------- |
| `/api/cron/refresh-cache`        | 04:00          | Refresh stale returning series            |
| `/api/cron/refresh-availability` | 05:00          | Check where tracked titles can be watched |

## Where to watch

Availability in France comes from TMDB's watch providers (data: JustWatch), requested per movie or per season, and is stored in `watch_availability_cache`. The answer is computed only in `src/lib/availability/answer.ts`, so detail pages, poster marks and the filter agree. Lists (`getListAvailability`) read the database only. Detail pages (`getWatchAvailability`) ask TMDB when the stored result is older than 24 hours. The cron keeps tracked titles up to date: watchlist movies, and the next episode's season of series being watched or in the watchlist. A run starts no new title after 50 seconds; the next one continues with the longest untried.

### In the UI

- **Detail pages** start `getWatchAvailability` without awaiting it and pass the promise to `WhereToWatch`, which waits for it in an effect. Not a Suspense boundary: after an episode is marked, a suspending refresh would keep the watched button pending while TMDB answers.
- **Tabs** call `getListAvailability` next to the list query. A title with no stored row is `not_checked` (the background check has not reached it): no mark, not counted as a failure. `unknown` means the check failed or is older than 7 days, or nothing could be read; those are counted in the failure line.
- **Filter** state lives in `AvailabilityFilterProvider`, in the app layout: it survives opening a title or changing the sort, and is off after switching tab or relaunching. It is not a query param, since the stored Series page is only served without one.
- **Platform logos** on Profile come from TMDB's provider list for France (`getPlatformLogos`), cached for a day with `unstable_cache`; failures are not cached, and the names are shown without logos. The availability actions do not revalidate `/profile`, which would drop that cache.

### First fill after deployment

The table starts empty. To fill it without waiting for the cron, call the route and repeat until `remaining` is `0`:

```sh
curl -H "Authorization: Bearer $CRON_SECRET" https://<deployment>/api/cron/refresh-availability
```
