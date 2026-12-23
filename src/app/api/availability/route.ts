import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { getWatchAvailability } from '@/lib/availability/queries';
import { localTodayIsoDate, TZ_COOKIE } from '@/lib/dates';
import { createClient } from '@/lib/supabase/server';
import type { AvailabilityTitle } from '@/types/availability';

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

function isPositiveInteger(value: unknown): boolean {
  return typeof value === 'number' && Number.isInteger(value) && value >= 1;
}

function isDateOrNull(value: unknown): boolean {
  return value === null || (typeof value === 'string' && ISO_DATE.test(value));
}

/** The body comes from the client, so it is checked. */
function isAvailabilityTitle(value: unknown): value is AvailabilityTitle {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const title = value as Record<string, unknown>;
  if (!isPositiveInteger(title.tmdbId)) {
    return false;
  }
  if (title.mediaType === 'movie') {
    return isDateOrNull(title.releaseDate);
  }
  return (
    title.mediaType === 'tv' &&
    isPositiveInteger(title.seasonNumber) &&
    isDateOrNull(title.airDate)
  );
}

/**
 * Asks again for one title, for the Retry button of the detail pages. A Route
 * Handler and not a Server Action: Next.js runs Server Actions one at a time, so
 * marking an episode would wait for TMDB while a retry is running.
 */
export async function POST(request: Request): Promise<NextResponse> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const title: unknown = await request.json().catch(() => null);
  if (!isAvailabilityTitle(title)) {
    return NextResponse.json({ error: 'Invalid title' }, { status: 400 });
  }

  const cookieStore = await cookies();
  const today = localTodayIsoDate(cookieStore.get(TZ_COOKIE)?.value);
  return NextResponse.json(await getWatchAvailability(user.id, title, today));
}
