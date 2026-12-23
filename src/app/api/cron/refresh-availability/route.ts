import { type NextRequest, NextResponse } from 'next/server';
import { refreshDueAvailability } from '@/lib/availability/queries';
import { createAdminClient } from '@/lib/supabase/admin';

export const maxDuration = 60;

/** Below 24h: the cron starts anywhere within its hour, and must not skip a day. */
const REFRESH_AFTER_MS = 20 * 60 * 60 * 1000;
/** Leaves room under `maxDuration` for the checks already started. */
const START_BUDGET_MS = 50_000;

/**
 * Daily cron entry point (see `vercel.json`) that checks where the tracked
 * titles of every user can be watched. Protected by the `CRON_SECRET` bearer
 * token, like `refresh-cache`.
 */
export async function GET(request: NextRequest): Promise<NextResponse> {
  const cronSecret = process.env.CRON_SECRET;
  const authHeader = request.headers.get('authorization');

  if (!cronSecret || authHeader !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const summary = await refreshDueAvailability(
      createAdminClient(),
      new Date(Date.now() - REFRESH_AFTER_MS),
      START_BUDGET_MS,
    );
    return NextResponse.json(summary);
  } catch (error) {
    const message =
      error instanceof Error ? error.message : 'Unexpected error refreshing availability';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
