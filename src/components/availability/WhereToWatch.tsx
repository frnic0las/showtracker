'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { AvailabilityAnswer } from '@/components/availability/AvailabilityAnswer';
import { AvailabilityRowItem } from '@/components/availability/AvailabilityRowItem';
import { updateStoredSeriesPage } from '@/lib/stored-series';
import type { AvailabilityTitle, DetailAvailability } from '@/types/availability';

interface WhereToWatchProps {
  title: AvailabilityTitle;
  /** Started by the page and not awaited. */
  availability: Promise<DetailAvailability>;
}

function Separator() {
  return <div className="ml-4 border-t border-separator" />;
}

function Skeleton() {
  return (
    <>
      <div className="mx-4 overflow-hidden rounded-md bg-bg-secondary">
        <span className="sr-only">Loading availability</span>
        <div className="flex items-center gap-3 p-3.5">
          <div className="h-9 w-9 shrink-0 animate-pulse rounded-full bg-bg-elevated" />
          <div className="flex-1">
            <div className="h-4 w-36 animate-pulse rounded bg-bg-elevated" />
            <div className="mt-2 h-3 w-48 animate-pulse rounded bg-bg-elevated" />
          </div>
        </div>
        <Separator />
        <div className="flex min-h-11 items-center justify-between gap-4 px-4">
          <div className="h-3.5 w-20 animate-pulse rounded bg-bg-elevated" />
          <div className="h-3.5 w-24 animate-pulse rounded bg-bg-elevated" />
        </div>
      </div>
      <div className="h-11" />
    </>
  );
}

/**
 * The "Where to watch" block of the movie and series pages. The page hands over
 * a pending promise and this component waits for it in an effect. It is
 * deliberately not a Suspense boundary: when the page is refreshed, for example
 * after an episode is marked, a suspending update would keep the page's
 * transition, and so the watched button, pending for up to the 5 s TMDB
 * timeout. Here the previous answer stays until the new one is there; the series
 * page keys the block by season so another season starts on the skeleton.
 */
export function WhereToWatch({ title, availability }: WhereToWatchProps) {
  const [result, setResult] = useState<DetailAvailability | null>(null);
  const [retrying, setRetrying] = useState(false);

  useEffect(() => {
    let current = true;
    async function load() {
      let next: DetailAvailability;
      try {
        next = await availability;
      } catch (error) {
        console.warn('Could not load availability:', error);
        next = { answer: 'unknown' };
      }
      if (current) {
        setResult(next);
      }
    }
    void load();
    return () => {
      current = false;
    };
  }, [availability]);

  async function retry() {
    setRetrying(true);
    try {
      const response = await fetch('/api/availability', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(title),
      });
      if (!response.ok) {
        throw new Error(`Retry failed with status ${response.status}`);
      }
      const next = (await response.json()) as DetailAvailability;
      setResult(next);
      if (next.answer !== 'unknown') {
        updateStoredSeriesPage();
      }
    } catch (error) {
      // Offline or refused: the failure state stays, with the button active again.
      console.warn('Could not retry availability:', error);
    }
    setRetrying(false);
  }

  return (
    <section>
      <h2 className="px-4 pt-4 pb-2 text-[20px] font-semibold tracking-tight text-text-primary">
        Where to watch
        {title.mediaType === 'tv' ? (
          <span className="text-text-secondary"> · Season {title.seasonNumber}</span>
        ) : null}
      </h2>

      {result === null ? (
        <Skeleton />
      ) : (
        <>
          <div className="mx-4 overflow-hidden rounded-md bg-bg-secondary">
            <AvailabilityAnswer availability={result} title={title}>
              {result.answer === 'unknown' ? (
                <button
                  type="button"
                  onClick={() => void retry()}
                  disabled={retrying}
                  className="inline-flex min-h-11 shrink-0 items-center rounded-full bg-accent/[.14] px-4 text-[15px] font-semibold text-accent disabled:opacity-50"
                >
                  Retry
                </button>
              ) : null}
            </AvailabilityAnswer>

            {result.answer !== 'unknown'
              ? result.rows.map((row) => (
                  <div key={row.kind}>
                    <Separator />
                    <AvailabilityRowItem row={row} />
                  </div>
                ))
              : null}

            {result.answer === 'choose_platforms' ? (
              <>
                <Separator />
                <Link
                  href="/profile"
                  className="flex min-h-11 items-center justify-between gap-4 px-4 py-2 text-[15px] font-semibold text-accent"
                >
                  Choose your platforms
                  <svg
                    width="9"
                    height="16"
                    viewBox="0 0 9 16"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                    className="h-4 w-2.5 shrink-0 text-text-tertiary"
                  >
                    <path d="M1 1l6 7-6 7" />
                  </svg>
                </Link>
              </>
            ) : null}
          </div>

          {result.answer !== 'unknown' ? (
            <div className="flex min-h-11 items-center justify-between gap-3 px-4 text-[13px] text-text-secondary">
              <span>France · Data: JustWatch</span>
              <a
                href={result.tmdbUrl}
                target="_blank"
                rel="noreferrer"
                aria-label="View on TMDB, opens in the browser"
                className="inline-flex min-h-11 items-center gap-1 font-semibold text-accent"
              >
                View on TMDB
                <svg
                  width="13"
                  height="13"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.4"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M7 17L17 7M9 7h8v8" />
                </svg>
              </a>
            </div>
          ) : null}
        </>
      )}
    </section>
  );
}
