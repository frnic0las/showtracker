/**
 * The one place where "where to watch" answers are computed, so that detail
 * pages, poster marks and the filter cannot disagree. Pure functions: safe to
 * import from client code. The rules are those of
 * docs/mockups/issue-139/README.md.
 */

import { platformForProvider } from '@/lib/availability/platforms';
import type {
  AvailabilityOffer,
  AvailabilityProvider,
  AvailabilityRow,
  AvailabilityTitle,
  DetailAnswer,
  DetailAvailability,
  ListAvailability,
  ListStatus,
  Platform,
  PlatformId,
} from '@/types/availability';
import type { NextEpisode } from '@/types/series';

/** After this long without a successful check, a title is unknown. */
export const UNKNOWN_AFTER_MS = 7 * 24 * 60 * 60 * 1000;

/** What the answer depends on; lists only load these two fields. */
type OfferRef = Pick<AvailabilityOffer, 'providerId' | 'type'> &
  Partial<Pick<AvailabilityOffer, 'priority'>>;

/** Cost tiers, cheapest first. */
const FREE = 0;
const SUBSCRIPTION = 1;
const RENT_OR_BUY = 2;

/** One platform, reduced to the offers of its cheapest tier. */
interface OfferGroup<T extends OfferRef> {
  key: string;
  platform: Platform | null;
  tier: number;
  priority: number;
  offers: T[];
}

/**
 * A platform covered by a choice is a paid plan: TMDB sometimes lists it under
 * `free` or `ads`, which must never count as free.
 */
function tierOf(offer: OfferRef, platform: Platform | null): number {
  if (offer.type === 'rent' || offer.type === 'buy') {
    return RENT_OR_BUY;
  }
  if (offer.type === 'flatrate' || platform) {
    return SUBSCRIPTION;
  }
  return FREE;
}

/** Deduplicates offers by platform, keeping each in its cheapest tier only. */
function groupOffers<T extends OfferRef>(offers: readonly T[]): OfferGroup<T>[] {
  const groups = new Map<string, OfferGroup<T>>();

  for (const offer of offers) {
    const platform = platformForProvider(offer.providerId) ?? null;
    const key = platform?.id ?? String(offer.providerId);
    const tier = tierOf(offer, platform);
    const priority = offer.priority ?? 0;
    const group = groups.get(key);

    if (!group || tier < group.tier) {
      groups.set(key, { key, platform, tier, priority, offers: [offer] });
    } else if (tier === group.tier) {
      group.offers.push(offer);
      group.priority = Math.min(group.priority, priority);
    }
  }

  return [...groups.values()].sort((a, b) => a.priority - b.priority);
}

interface Classification<T extends OfferRef> {
  answer: Exclude<DetailAnswer, 'unknown'>;
  /** The selected platform to name, when the answer is `included`. */
  platformName: string | null;
  free: OfferGroup<T>[];
  subscription: OfferGroup<T>[];
  rentOrBuy: OfferGroup<T>[];
}

/** Picks the answer: the first matching case wins, cheapest first. */
function classify<T extends OfferRef>(
  offers: readonly T[],
  selected: ReadonlySet<PlatformId>,
  released: boolean,
): Classification<T> {
  const groups = groupOffers(offers);
  const isSelected = (group: OfferGroup<T>) =>
    group.platform !== null && selected.has(group.platform.id);

  const free = groups.filter((group) => group.tier === FREE);
  const rentOrBuy = groups.filter((group) => group.tier === RENT_OR_BUY);
  // Selected platforms come first; the sort is stable, so priority still orders the rest.
  const subscription = groups
    .filter((group) => group.tier === SUBSCRIPTION)
    .sort((a, b) => Number(isSelected(b)) - Number(isSelected(a)));

  const included = subscription.find(isSelected)?.platform ?? null;

  let answer: Classification<T>['answer'];
  if (free.length > 0) {
    answer = 'free';
  } else if (included) {
    answer = 'included';
  } else if (selected.size === 0 && subscription.some((group) => group.platform !== null)) {
    answer = 'choose_platforms';
  } else if (subscription.length > 0) {
    answer = 'other_platforms';
  } else if (rentOrBuy.length > 0) {
    answer = 'costs_extra';
  } else {
    answer = released ? 'no_platform' : 'not_released';
  }

  return {
    answer,
    platformName: answer === 'included' ? (included?.name ?? null) : null,
    free,
    subscription,
    rentOrBuy,
  };
}

/** Shows a group under its choice's name, with the logo of the main entry. */
function toProvider(
  group: OfferGroup<AvailabilityOffer>,
  remark: AvailabilityProvider['remark'] = null,
): AvailabilityProvider {
  const rank = (offer: AvailabilityOffer) =>
    group.platform?.providerIds.indexOf(offer.providerId) ?? 0;
  const main = group.offers.reduce((best, offer) => (rank(offer) < rank(best) ? offer : best));

  return {
    key: group.key,
    providerId: main.providerId,
    name: group.platform?.name ?? main.name,
    logoPath: main.logoPath,
    remark,
  };
}

/** The single rent/buy row: named after the one mode when every store has only it. */
function rentOrBuyRow(groups: OfferGroup<AvailabilityOffer>[]): AvailabilityRow {
  const stores = groups.map((group) => {
    const rents = group.offers.some((offer) => offer.type === 'rent');
    const buys = group.offers.some((offer) => offer.type === 'buy');
    return { group, only: rents && buys ? null : rents ? ('rent' as const) : ('buy' as const) };
  });

  const kind = (['rent', 'buy'] as const).find((mode) =>
    stores.every((store) => store.only === mode),
  );
  if (kind) {
    return { kind, providers: stores.map((store) => toProvider(store.group)) };
  }

  return {
    kind: 'rent_or_buy',
    providers: stores.map((store) =>
      toProvider(store.group, store.only ? `${store.only}_only` : null),
    ),
  };
}

/** Whether a stored result is recent enough to be trusted. */
export function isCheckedWithin(
  checkedAt: string | null,
  maxAgeMs: number,
  now: number = Date.now(),
): boolean {
  return checkedAt !== null && now - Date.parse(checkedAt) < maxAgeMs;
}

/** An episode without an air date is not released; a movie without one is not covered. */
function isReleased(title: AvailabilityTitle, today: string): boolean {
  if (title.mediaType === 'tv') {
    return title.airDate !== null && title.airDate <= today;
  }
  return title.releaseDate === null || title.releaseDate <= today;
}

/** What is stored for a title after a successful check. */
export interface CheckedAvailability {
  offers: AvailabilityOffer[];
  link: string | null;
}

/** The detail page result for a checked title. */
export function detailAvailability(
  title: AvailabilityTitle,
  checked: CheckedAvailability,
  selected: ReadonlySet<PlatformId>,
  today: string,
): DetailAvailability {
  const { answer, platformName, free, subscription, rentOrBuy } = classify(
    checked.offers,
    selected,
    isReleased(title, today),
  );

  const rows: AvailabilityRow[] = [];
  if (free.length > 0) {
    rows.push({ kind: 'free', providers: free.map((group) => toProvider(group)) });
  }
  if (subscription.length > 0) {
    rows.push({ kind: 'subscription', providers: subscription.map((group) => toProvider(group)) });
  }
  if (rentOrBuy.length > 0) {
    rows.push(rentOrBuyRow(rentOrBuy));
  }

  const tmdbUrl =
    checked.link ?? `https://www.themoviedb.org/${title.mediaType}/${title.tmdbId}/watch?locale=FR`;

  if (answer === 'included' && platformName !== null) {
    return { answer, platformName, rows, tmdbUrl };
  }
  return { answer: answer as Exclude<typeof answer, 'included'>, rows, tmdbUrl };
}

/** The list status of a title from its stored row. */
export function listStatus(
  offers: readonly OfferRef[] | null,
  checkedAt: string | null,
  selected: ReadonlySet<PlatformId>,
): ListStatus {
  if (offers === null || !isCheckedWithin(checkedAt, UNKNOWN_AFTER_MS)) {
    return 'unknown';
  }
  // Release dates only separate two answers that are both "not available".
  const { answer } = classify(offers, selected, true);
  return answer === 'free' || answer === 'included' ? 'available' : 'not_available';
}

/**
 * A title without a stored row was never checked, unless nothing could be read
 * at all: then every title is unknown.
 */
function storedStatus(availability: ListAvailability, key: string): ListStatus {
  if (availability.hasPlatforms === null) {
    return 'unknown';
  }
  return availability.statuses[key] ?? 'not_checked';
}

/** The status of a watchlist movie. */
export function movieListStatus(availability: ListAvailability, tmdbId: number): ListStatus {
  return storedStatus(availability, `${tmdbId}:0`);
}

/**
 * The status of a series, for the season of its next aired episode. A series
 * with no aired episode left has no status (`null`).
 */
export function seriesListStatus(
  availability: ListAvailability,
  tmdbId: number,
  nextEpisode: NextEpisode | null,
): ListStatus | null {
  if (!nextEpisode) {
    return null;
  }
  return storedStatus(availability, `${tmdbId}:${nextEpisode.seasonNumber}`);
}

/**
 * What a tab says about failed checks. `allFailed` when no title of the tab got
 * an answer; never-checked titles count as neither.
 */
export function summarizeListStatuses(statuses: readonly (ListStatus | null)[]): {
  failedCount: number;
  allFailed: boolean;
} {
  const failedCount = statuses.filter((status) => status === 'unknown').length;
  const answered = statuses.some(
    (status) => status === 'available' || status === 'not_available',
  );
  return { failedCount, allFailed: failedCount > 0 && !answered };
}
