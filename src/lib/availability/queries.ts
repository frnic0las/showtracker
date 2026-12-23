/**
 * Server-side reads and refreshes of "where to watch" availability. Reads go
 * through the RLS-scoped client; `watch_availability_cache` is written with the
 * service-role client, like the other cache tables. Lists only ever read the
 * database; TMDB is called by detail pages, the cron and background checks.
 */

import { unstable_cache } from 'next/cache';
import {
  type CheckedAvailability,
  detailAvailability,
  isCheckedWithin,
  listStatus,
  UNKNOWN_AFTER_MS,
} from '@/lib/availability/answer';
import { isPlatformId, PLATFORMS } from '@/lib/availability/platforms';
import { createAdminClient } from '@/lib/supabase/admin';
import { createClient } from '@/lib/supabase/server';
import {
  getMovieWatchProviders,
  getSeasonWatchProviders,
  getTvWatchProviderList,
} from '@/lib/tmdb/client';
import type { TmdbCountryWatchProviders } from '@/lib/tmdb/types';
import type {
  AvailabilityOffer,
  AvailabilityRefreshSummary,
  AvailabilityTarget,
  AvailabilityTitle,
  DetailAvailability,
  ListAvailability,
  ListStatus,
  OfferType,
  PlatformId,
} from '@/types/availability';

const COUNTRY = 'FR';
const OFFER_TYPES: readonly OfferType[] = ['flatrate', 'free', 'ads', 'rent', 'buy'];
const HOUR_MS = 60 * 60 * 1000;
/** How long a stored result is served without asking TMDB again. */
const FRESH_MS = 24 * HOUR_MS;
const CONCURRENCY = 5;

type DatabaseClient =
  | Awaited<ReturnType<typeof createClient>>
  | ReturnType<typeof createAdminClient>;

interface DueTargetRow {
  media_type: 'movie' | 'tv';
  tmdb_id: number;
  season_number: number;
}

interface CacheRow {
  offers: AvailabilityOffer[] | null;
  link: string | null;
  checked_at: string | null;
}

interface UserPlatformRow {
  platform: string;
}

interface ListRpcResult {
  platforms: string[];
  titles: {
    tmdb_id: number;
    season_number: number;
    checked_at: string | null;
    offers: Pick<AvailabilityOffer, 'providerId' | 'type'>[] | null;
  }[];
}

interface RefreshOutcome {
  /** `null` when TMDB could not be asked. */
  checked: CheckedAvailability | null;
  stored: boolean;
}

function toOffers(country: TmdbCountryWatchProviders | undefined): AvailabilityOffer[] {
  return OFFER_TYPES.flatMap((type) =>
    (country?.[type] ?? []).map((provider) => ({
      providerId: provider.provider_id,
      name: provider.provider_name,
      logoPath: provider.logo_path,
      type,
      priority: provider.display_priority,
    })),
  );
}

/**
 * Asks TMDB about one title and stores the answer. After a failed request only
 * `attempted_at` is written, so the last known result is kept. Never throws.
 */
async function refreshAvailability(target: AvailabilityTarget): Promise<RefreshOutcome> {
  const { mediaType, tmdbId, seasonNumber } = target;
  const label = `${mediaType} ${tmdbId}, season ${seasonNumber}`;

  let checked: CheckedAvailability | null = null;
  try {
    const response =
      mediaType === 'movie'
        ? await getMovieWatchProviders(String(tmdbId))
        : await getSeasonWatchProviders(String(tmdbId), String(seasonNumber));
    const country = response.results[COUNTRY];
    checked = { offers: toOffers(country), link: country?.link ?? null };
  } catch (error) {
    console.warn(`Could not check availability of ${label}:`, error);
  }

  try {
    const now = new Date().toISOString();
    const { error } = await createAdminClient()
      .from('watch_availability_cache')
      .upsert(
        {
          media_type: mediaType,
          tmdb_id: tmdbId,
          season_number: seasonNumber,
          attempted_at: now,
          ...(checked ? { offers: checked.offers, link: checked.link, checked_at: now } : {}),
        },
        { onConflict: 'media_type,tmdb_id,season_number' },
      );

    if (error) {
      console.warn(`Could not save availability of ${label}:`, error);
    }
    return { checked, stored: !error };
  } catch (error) {
    console.warn(`Could not save availability of ${label}:`, error);
    return { checked, stored: false };
  }
}

/**
 * Checks the titles not successfully checked since `checkedBefore`, longest
 * untried first, a few at a time. No title is started after `startBudgetMs`, so
 * the run ends before the function is cut off and the next one continues. The
 * client decides the scope: service role for every user, a signed-in client for
 * the caller's own titles.
 */
export async function refreshDueAvailability(
  client: DatabaseClient,
  checkedBefore: Date,
  startBudgetMs: number,
): Promise<AvailabilityRefreshSummary> {
  const startedAt = Date.now();
  // The exact count includes the titles beyond PostgREST's 1000-row cap.
  const { data, error, count } = await client.rpc(
    'get_due_watch_availability',
    { p_checked_before: checkedBefore.toISOString() },
    { count: 'exact' },
  );

  if (error) {
    throw new Error(`Could not load the titles to check: ${error.message}`);
  }

  const due = (data ?? []) as DueTargetRow[];
  let started = 0;
  let checked = 0;
  let failed = 0;

  async function work(): Promise<void> {
    while (started < due.length && Date.now() - startedAt < startBudgetMs) {
      const row = due[started];
      started += 1;
      const outcome = await refreshAvailability({
        mediaType: row.media_type,
        tmdbId: row.tmdb_id,
        seasonNumber: row.season_number,
      });
      if (outcome.checked && outcome.stored) {
        checked += 1;
      } else {
        failed += 1;
      }
    }
  }

  await Promise.all(Array.from({ length: CONCURRENCY }, work));

  return { checked, failed, remaining: (count ?? due.length) - started };
}

/**
 * Background check of one title after it was added, moved back to a covered
 * list, or its episodes were marked or unmarked. Does nothing when the movie or
 * the user's next season was checked in the last 24 hours. Never throws.
 */
export async function checkTitleAvailability(
  client: DatabaseClient,
  mediaType: 'movie' | 'tv',
  tmdbId: number,
): Promise<void> {
  try {
    const { data, error } = await client
      .rpc('get_due_watch_availability', {
        p_checked_before: new Date(Date.now() - FRESH_MS).toISOString(),
      })
      .eq('media_type', mediaType)
      .eq('tmdb_id', tmdbId);

    if (error) {
      console.warn(`Could not check availability of ${mediaType} ${tmdbId}:`, error);
      return;
    }

    for (const row of (data ?? []) as DueTargetRow[]) {
      await refreshAvailability({ mediaType, tmdbId, seasonNumber: row.season_number });
    }
  } catch (error) {
    console.warn(`Could not check availability of ${mediaType} ${tmdbId}:`, error);
  }
}

/** The platforms the user selected in "My platforms". */
export async function getSelectedPlatforms(userId: string): Promise<PlatformId[]> {
  const supabase = await createClient();

  const { data, error } = await supabase
    .from('user_platforms')
    .select('platform')
    .eq('user_id', userId)
    .overrideTypes<UserPlatformRow[], { merge: false }>();

  if (error) {
    throw new Error(`Could not load your platforms: ${error.message}`);
  }

  return (data ?? []).map((row) => row.platform).filter(isPlatformId);
}

/**
 * Availability of one title for its detail page, tracked or not. A result less
 * than 24 hours old is used as is; otherwise TMDB is asked, and if that fails
 * the last known result is used for up to 7 days. Never throws: the answer is
 * `unknown` when nothing reliable can be said.
 */
export async function getWatchAvailability(
  userId: string,
  title: AvailabilityTitle,
  today: string,
): Promise<DetailAvailability> {
  const target: AvailabilityTarget = {
    mediaType: title.mediaType,
    tmdbId: title.tmdbId,
    seasonNumber: title.mediaType === 'tv' ? title.seasonNumber : 0,
  };

  try {
    const supabase = await createClient();
    const [platforms, { data: row, error }] = await Promise.all([
      getSelectedPlatforms(userId),
      supabase
        .from('watch_availability_cache')
        .select('offers, link, checked_at')
        .eq('media_type', target.mediaType)
        .eq('tmdb_id', target.tmdbId)
        .eq('season_number', target.seasonNumber)
        .maybeSingle()
        .overrideTypes<CacheRow, { merge: false }>(),
    ]);

    if (error) {
      console.warn(`Could not read availability of ${target.mediaType} ${target.tmdbId}:`, error);
    }

    const storedWithin = (maxAgeMs: number): CheckedAvailability | null =>
      row?.offers && isCheckedWithin(row.checked_at, maxAgeMs)
        ? { offers: row.offers, link: row.link }
        : null;

    const checked =
      storedWithin(FRESH_MS) ??
      (await refreshAvailability(target)).checked ??
      storedWithin(UNKNOWN_AFTER_MS);

    return checked
      ? detailAvailability(title, checked, new Set(platforms), today)
      : { answer: 'unknown' };
  } catch (error) {
    console.warn(`Could not load availability of ${target.mediaType} ${target.tmdbId}:`, error);
    return { answer: 'unknown' };
  }
}

/**
 * Availability of the user's watchlist movies, or of their series being watched
 * or in the watchlist, in one query that can run next to the list query. Never
 * calls TMDB and never throws: on error every title is unknown.
 */
export async function getListAvailability(
  userId: string,
  mediaType: 'movie' | 'tv',
): Promise<ListAvailability> {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase.rpc('get_user_watch_availability', {
      p_user_id: userId,
      p_media_type: mediaType,
    });

    if (error) {
      console.warn('Could not load availability:', error);
      return { hasPlatforms: null, statuses: {} };
    }

    const result = data as ListRpcResult;
    const selected = new Set(result.platforms.filter(isPlatformId));
    const statuses: Record<string, ListStatus> = {};
    for (const title of result.titles) {
      statuses[`${title.tmdb_id}:${title.season_number}`] = listStatus(
        title.offers,
        title.checked_at,
        selected,
      );
    }

    return { hasPlatforms: selected.size > 0, statuses };
  } catch (error) {
    console.warn('Could not load availability:', error);
    return { hasPlatforms: null, statuses: {} };
  }
}

/** Throws on failure, so that a failure is never cached. */
const loadPlatformLogos = unstable_cache(
  async (): Promise<Partial<Record<PlatformId, string>>> => {
    const { results } = await getTvWatchProviderList(COUNTRY);
    if (!results?.length) {
      throw new Error('TMDB returned no watch providers');
    }

    const paths = new Map(results.map((provider) => [provider.provider_id, provider.logo_path]));
    const logos: Partial<Record<PlatformId, string>> = {};
    for (const platform of PLATFORMS) {
      const logo = platform.providerIds.map((id) => paths.get(id)).find(Boolean);
      if (logo) {
        logos[platform.id] = logo;
      }
    }
    return logos;
  },
  ['platform-logos'],
  { revalidate: 24 * 60 * 60 },
);

/**
 * TMDB logo paths of the "My platforms" choices. Never rejects: without them the
 * choices are shown by name only.
 */
export async function getPlatformLogos(): Promise<Partial<Record<PlatformId, string>>> {
  try {
    return await loadPlatformLogos();
  } catch (error) {
    console.warn('Could not load platform logos:', error);
    return {};
  }
}
