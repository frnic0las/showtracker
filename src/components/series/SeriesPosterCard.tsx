import Image from 'next/image';
import Link from 'next/link';
import { PosterMark } from '@/components/availability/PosterMark';
import { posterUrl } from '@/lib/tmdb/images';

interface SeriesPosterCardProps {
  tmdbId: number;
  title: string;
  posterPath: string | null;
  /** Muted line under the title; omit for a title-only card (archive's completed series). */
  subcaption?: string;
  badge?: number;
  /** Dims the poster to read as inactive (archive's stopped series). */
  dimmed?: boolean;
  /** Availability mark at the bottom left of the poster. */
  mark?: 'available' | 'not_available';
}

/**
 * A single poster grid item: series poster with an optional unwatched-count
 * badge, title, and subcaption. The whole card links to the series detail page.
 */
export function SeriesPosterCard({
  tmdbId,
  title,
  posterPath,
  subcaption,
  badge,
  dimmed = false,
  mark,
}: SeriesPosterCardProps) {
  const poster = posterUrl(posterPath, 'w185');

  return (
    <Link href={`/series/${tmdbId}`} prefetch={false} className="min-w-0">
      <div
        className={`relative aspect-[2/3] overflow-hidden rounded-md bg-bg-secondary${
          dimmed ? ' opacity-[.62]' : ''
        }`}
      >
        {poster ? (
          <Image src={poster} alt="" fill sizes="33vw" className="object-cover" />
        ) : null}
        {badge !== undefined && badge > 0 ? (
          <span className="absolute right-2 top-2 flex h-[22px] min-w-[22px] items-center justify-center rounded-full bg-accent px-1.5 text-xs font-bold text-white shadow">
            {badge}
          </span>
        ) : null}
        {mark ? <PosterMark kind={mark} /> : null}
      </div>
      <p className="mt-2 truncate text-[13px] font-semibold text-text-primary">{title}</p>
      {subcaption ? <p className="truncate text-xs text-text-secondary">{subcaption}</p> : null}
      {mark ? (
        <p className="sr-only">
          {mark === 'available' ? 'Available to you' : 'Next episode not found on your platforms'}
        </p>
      ) : null}
    </Link>
  );
}
