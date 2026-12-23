'use client';

import { FilterableWatchlist } from '@/components/availability/FilterableWatchlist';
import { PosterGrid } from '@/components/series/PosterGrid';
import type { SeriesWithProgress } from '@/types/series';

interface SeriesWatchlistProps {
  items: SeriesWithProgress[];
  availableIds: number[];
  hasPlatforms: boolean | null;
  allFailed: boolean;
}

/**
 * The Series watchlist with its availability filter. Client-side only so the
 * filtered grid can be rendered from client state.
 */
export function SeriesWatchlist(props: SeriesWatchlistProps) {
  return (
    <FilterableWatchlist
      {...props}
      tab="/series"
      renderGrid={(shown, markedIds) => (
        <PosterGrid items={shown} variant="watchlist" markedIds={markedIds} />
      )}
    />
  );
}
