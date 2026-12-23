import { SeriesPosterCard } from '@/components/series/SeriesPosterCard';
import type { SeriesWithProgress } from '@/types/series';

interface PosterGridProps {
  items: SeriesWithProgress[];
  variant: 'continue' | 'watchlist';
  /** Series carrying this section's availability mark. */
  markedIds: ReadonlySet<number>;
}

/**
 * Three-column poster grid for either the continue-watching or watchlist
 * sections, computing each card's subcaption, badge and mark from the variant:
 * continue-watching marks what is not available, the watchlist what is.
 */
export function PosterGrid({ items, variant, markedIds }: PosterGridProps) {
  const mark = variant === 'continue' ? 'not_available' : 'available';

  return (
    <div className="grid grid-cols-3 gap-x-3 gap-y-4 px-4">
      {items.map((series) => {
        const subcaption =
          variant === 'continue'
            ? series.nextEpisode
              ? `Next: S${series.nextEpisode.seasonNumber} E${series.nextEpisode.episodeNumber}`
              : 'Next episode'
            : `${series.totalEpisodes} episode${series.totalEpisodes === 1 ? '' : 's'}`;

        return (
          <SeriesPosterCard
            key={series.tmdbId}
            tmdbId={series.tmdbId}
            title={series.title}
            posterPath={series.posterPath}
            subcaption={subcaption}
            badge={variant === 'continue' ? series.unwatchedCount : undefined}
            mark={markedIds.has(series.tmdbId) ? mark : undefined}
          />
        );
      })}
    </div>
  );
}
