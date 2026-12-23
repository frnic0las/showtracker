'use client';

import type { ReactNode } from 'react';
import Link from 'next/link';
import {
  useAvailabilityFilter,
  type FilterTab,
} from '@/components/availability/AvailabilityFilterProvider';
import { PosterMark } from '@/components/availability/PosterMark';

interface FilterableWatchlistProps<T> {
  tab: FilterTab;
  items: T[];
  /** Titles available to the user. */
  availableIds: number[];
  /** `null` when the choices could not be read. */
  hasPlatforms: boolean | null;
  /** No title of the tab could be checked. */
  allFailed: boolean;
  /** Control on the heading line (the Movies sort menu). */
  headingAction?: ReactNode;
  /** Shown under the grid, unless the filter leaves it empty. */
  hint?: ReactNode;
  renderGrid: (shown: T[], markedIds: ReadonlySet<number>) => ReactNode;
}

function CloseIcon() {
  return (
    <svg
      width="12"
      height="12"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M6 6l12 12M18 6L6 18" />
    </svg>
  );
}

/**
 * The "Watchlist" section of the Series and Movies tabs: heading, "Available to
 * you" filter, grid and no-result message. Without a usable answer there is no
 * filter and no mark, even if the filter was on. While it is on, every title
 * shown is available, so none is marked.
 */
export function FilterableWatchlist<T extends { tmdbId: number }>({
  tab,
  items,
  availableIds,
  hasPlatforms,
  allFailed,
  headingAction,
  hint,
  renderGrid,
}: FilterableWatchlistProps<T>) {
  const [filterRequested, setFilter] = useAvailabilityFilter(tab);
  const canFilter = hasPlatforms !== null && !allFailed;
  const filterOn = canFilter && filterRequested;

  const available = new Set(canFilter ? availableIds : []);
  const shown = filterOn ? items.filter((item) => available.has(item.tmdbId)) : items;
  const markedIds = filterOn ? new Set<number>() : available;
  const noun = tab === '/movies' ? 'movie' : 'series';
  const plural = tab === '/movies' ? 'movies' : 'series';

  return (
    <section>
      {headingAction ? (
        <div className="flex items-center justify-between px-4 pt-4 pb-2">
          <h2 className="flex items-baseline gap-2 text-[20px] font-semibold tracking-tight text-text-primary">
            Watchlist <span className="text-text-secondary">· {shown.length}</span>
          </h2>
          {headingAction}
        </div>
      ) : (
        <h2 className="px-4 pt-4 pb-2 text-[20px] font-semibold tracking-tight text-text-primary">
          Watchlist <span className="font-semibold text-text-secondary">· {shown.length}</span>
        </h2>
      )}

      {canFilter ? (
        <div className="-mt-2 flex items-center justify-between px-4 pb-2 text-xs text-text-secondary">
          <button
            type="button"
            aria-pressed={filterOn}
            onClick={() => setFilter(!filterOn)}
            className="inline-flex min-h-11 items-center"
          >
            <span
              className={`inline-flex h-9 items-center gap-2 rounded-full border pl-1.5 pr-3 text-[13px] font-semibold text-text-primary ${
                filterOn ? 'border-accent bg-accent/[.14]' : 'border-transparent bg-bg-secondary'
              }`}
            >
              <PosterMark kind="available" inline />
              Available to you
              {filterOn ? <CloseIcon /> : null}
            </span>
          </button>
          <span>Data: JustWatch</span>
        </div>
      ) : null}

      <p aria-live="polite" className="sr-only">
        {shown.length} {shown.length === 1 ? noun : plural} shown
      </p>

      {filterOn && hasPlatforms === false ? (
        <div className="flex items-center justify-between gap-2 px-4 text-[13px] text-text-primary">
          <span>Free titles only.</span>
          <Link
            href="/profile"
            className="inline-flex min-h-11 min-w-11 items-center text-[13px] font-semibold text-accent"
          >
            Choose your platforms
          </Link>
        </div>
      ) : null}

      {filterOn && shown.length === 0 ? (
        <div className="flex flex-col items-center gap-1 px-10 pb-2 pt-7 text-center">
          <p className="text-[17px] font-semibold text-text-primary">Nothing available to you</p>
          <p className="max-w-[260px] text-[15px] leading-snug text-text-secondary">
            {items.length === 1
              ? `The ${noun} in your watchlist isn't listed as free or on your platforms.`
              : `None of the ${items.length} ${plural} in your watchlist is listed as free or on your platforms.`}
          </p>
          <button
            type="button"
            onClick={() => setFilter(false)}
            className="mt-3 inline-flex min-h-11 items-center rounded-full bg-accent/[.14] px-4 text-[15px] font-semibold text-accent"
          >
            Show all
          </button>
        </div>
      ) : (
        <>
          {renderGrid(shown, markedIds)}
          {hint}
        </>
      )}
    </section>
  );
}
