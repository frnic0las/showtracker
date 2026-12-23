'use server';

import { revalidatePath } from 'next/cache';
import { UNKNOWN_AFTER_MS } from '@/lib/availability/answer';
import { isPlatformId } from '@/lib/availability/platforms';
import { refreshDueAvailability } from '@/lib/availability/queries';
import { createClient } from '@/lib/supabase/server';
import type {
  PlatformId,
  RetryAvailabilityResult,
  SetPlatformSelectedResult,
} from '@/types/availability';

/** The Movies page runs with the default function duration, so retry stays short. */
const RETRY_START_BUDGET_MS = 4000;

/**
 * Not `/profile`: revalidating it would also drop the cached logo list it reads,
 * and the current page is re-rendered anyway as soon as any path is revalidated.
 */
function revalidateAvailabilityPages(): void {
  revalidatePath('/series');
  revalidatePath('/movies');
}

/**
 * Selects or unselects one platform in "My platforms". Idempotent: selecting
 * twice ignores the conflict and unselecting a missing row is a no-op. RLS
 * scopes both writes to the caller's own rows.
 */
export async function setPlatformSelected(
  platform: PlatformId,
  selected: boolean,
): Promise<SetPlatformSelectedResult> {
  if (!isPlatformId(platform) || typeof selected !== 'boolean') {
    return { ok: false, error: 'Invalid platform.' };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { ok: false, error: 'You must be signed in.' };
  }

  const { error } = selected
    ? await supabase
        .from('user_platforms')
        .upsert(
          { user_id: user.id, platform },
          { onConflict: 'user_id,platform', ignoreDuplicates: true },
        )
    : await supabase
        .from('user_platforms')
        .delete()
        .eq('user_id', user.id)
        .eq('platform', platform);

  if (error) {
    return { ok: false, error: 'Could not save your platforms. Please try again.' };
  }

  revalidateAvailabilityPages();
  return { ok: true };
}

/**
 * Checks again the current user's titles whose availability is unknown, for the
 * Retry button of the tabs. The user's client limits the run to their own
 * titles; what does not fit in the time budget is reported as `remaining`.
 */
export async function retryUnknownAvailability(): Promise<RetryAvailabilityResult> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { ok: false, error: 'You must be signed in.' };
  }

  let summary;
  try {
    summary = await refreshDueAvailability(
      supabase,
      new Date(Date.now() - UNKNOWN_AFTER_MS),
      RETRY_START_BUDGET_MS,
    );
  } catch (error) {
    console.warn('Could not retry availability:', error);
    return { ok: false, error: 'Could not check availability. Please try again.' };
  }

  revalidateAvailabilityPages();
  return { ok: true, ...summary };
}
