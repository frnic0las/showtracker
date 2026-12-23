import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { after } from 'next/server';
import { SeriesSearch } from '@/components/series/SeriesSearch';
import { SeriesTabs } from '@/components/series/SeriesTabs';
import { StoredListRefresh } from '@/components/series/StoredListRefresh';
import { ToWatchView } from '@/components/series/ToWatchView';
import { UpcomingView } from '@/components/series/UpcomingView';
import { getListAvailability } from '@/lib/availability/queries';
import { localTodayIsoDate, TZ_COOKIE } from '@/lib/dates';
import {
  getUpcomingEpisodes,
  getUserSeriesWithProgress,
  refreshStaleSeries,
} from '@/lib/series/queries';
import { createClient } from '@/lib/supabase/server';

// The `after()` callback below refreshes stale series from TMDB sequentially,
// and runs within this route's function budget — not the cron's. Raise the
// ceiling to 60s (Hobby max) so a batch of stale series isn't cut off at the
// 10s default mid-refresh.
export const maxDuration = 60;

export default async function SeriesPage() {
  const supabase = await createClient();
  // `getClaims()` verifies the JWT locally (ES256 + cached JWKS): no Auth
  // server round-trip on the app's launch page.
  const { data, error } = await supabase.auth.getClaims();
  const userId = error ? undefined : data?.claims.sub;

  if (!userId) {
    redirect('/login');
  }

  const cookieStore = await cookies();
  const today = localTodayIsoDate(cookieStore.get(TZ_COOKIE)?.value);

  const [series, upcoming, availability] = await Promise.all([
    getUserSeriesWithProgress(userId),
    getUpcomingEpisodes(userId, today),
    getListAvailability(userId, 'tv'),
  ]);

  const trackedIds = series.map((item) => item.tmdbId);

  after(async () => {
    await refreshStaleSeries();
  });

  return (
    <div data-series-list>
      <header className="flex items-center justify-between px-4 pt-3 pb-1.5">
        <h1 className="text-[34px] font-bold tracking-tight text-text-primary">Series</h1>
        <SeriesSearch trackedIds={trackedIds} />
      </header>
      <StoredListRefresh renderedAt={Date.now()} />
      <SeriesTabs
        toWatch={
          <ToWatchView series={series} trackedIds={trackedIds} availability={availability} />
        }
        upcoming={<UpcomingView episodes={upcoming} today={today} />}
      />
    </div>
  );
}
