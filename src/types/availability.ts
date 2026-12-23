/**
 * Shared types for "where to watch": the platforms a user can select, what TMDB
 * lists for a title in France, and the answers computed from both. An empty
 * list of offers ("no platform listed") and a failed check ("unknown") are
 * always distinct values.
 */

/** A choice in "My platforms". */
export type PlatformId =
  | 'amazon_prime_video'
  | 'apple_tv'
  | 'canal_plus'
  | 'disney_plus'
  | 'hbo_max'
  | 'netflix'
  | 'paramount_plus';

export interface Platform {
  id: PlatformId;
  name: string;
  /** TMDB provider ids covered by this choice, the main one first. */
  providerIds: readonly number[];
}

/** The TMDB list an offer comes from. */
export type OfferType = 'flatrate' | 'free' | 'ads' | 'rent' | 'buy';

/** One provider in one TMDB list, as stored in `watch_availability_cache.offers`. */
export interface AvailabilityOffer {
  providerId: number;
  name: string;
  logoPath: string | null;
  type: OfferType;
  /** TMDB `display_priority`; lower comes first. */
  priority: number;
}

/** A movie, or one season of a series, as keyed in the cache. */
export interface AvailabilityTarget {
  mediaType: 'movie' | 'tv';
  tmdbId: number;
  /** 0 for movies. */
  seasonNumber: number;
}

/** A title shown on a detail page, with the date that says whether it is released. */
export type AvailabilityTitle =
  | { mediaType: 'movie'; tmdbId: number; releaseDate: string | null }
  | { mediaType: 'tv'; tmdbId: number; seasonNumber: number; airDate: string | null };

/**
 * Availability of a title in the lists. `unknown` means the check failed or is
 * too old; `not_checked` means the background check has not reached it yet.
 */
export type ListStatus = 'available' | 'not_available' | 'unknown' | 'not_checked';

/** Which answer a detail page shows. */
export type DetailAnswer =
  | 'free'
  | 'included'
  | 'choose_platforms'
  | 'other_platforms'
  | 'costs_extra'
  | 'not_released'
  | 'no_platform'
  | 'unknown';

export type AvailabilityRowKind = 'free' | 'subscription' | 'rent_or_buy' | 'rent' | 'buy';

export interface AvailabilityProvider {
  /** Unique within a result: the platform id, or the TMDB provider id. */
  key: string;
  providerId: number;
  name: string;
  logoPath: string | null;
  /** Set in a `rent_or_buy` row on a store that does only one of the two. */
  remark: 'rent_only' | 'buy_only' | null;
}

export interface AvailabilityRow {
  kind: AvailabilityRowKind;
  providers: AvailabilityProvider[];
}

interface KnownAvailability {
  /** Ordered cheapest first; each platform appears once. */
  rows: AvailabilityRow[];
  tmdbUrl: string;
}

/** Everything a detail page needs. `unknown` carries no rows and no link. */
export type DetailAvailability =
  | { answer: 'unknown' }
  | (KnownAvailability & { answer: 'included'; platformName: string })
  | (KnownAvailability & { answer: Exclude<DetailAnswer, 'included' | 'unknown'> });

/**
 * Availability for the lists, as plain data so it can be passed to client
 * components. Read it with `movieListStatus` and `seriesListStatus`.
 */
export interface ListAvailability {
  /** Whether the user selected any platform; `null` when it could not be read. */
  hasPlatforms: boolean | null;
  /** Keyed by `{tmdbId}:{seasonNumber}`; a missing entry means never checked. */
  statuses: Record<string, ListStatus>;
}

/** Result of the `setPlatformSelected` server action. */
export type SetPlatformSelectedResult = { ok: true } | { ok: false; error: string };

/** Outcome of a batch of checks. */
export interface AvailabilityRefreshSummary {
  checked: number;
  failed: number;
  /** Due titles that were not started. */
  remaining: number;
}

/** Result of the `retryUnknownAvailability` server action. */
export type RetryAvailabilityResult =
  | ({ ok: true } & AvailabilityRefreshSummary)
  | { ok: false; error: string };
