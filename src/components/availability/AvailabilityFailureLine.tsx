'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { retryUnknownAvailability } from '@/actions/availability';
import { updateStoredSeriesPage } from '@/lib/stored-series';

interface AvailabilityFailureLineProps {
  failedCount: number;
  allFailed: boolean;
}

/**
 * The line at the top of a tab when checks failed, with Retry. The wrapper stays
 * mounted so that screen readers announce changes. No transition around the
 * action (see #137).
 */
export function AvailabilityFailureLine({ failedCount, allFailed }: AvailabilityFailureLineProps) {
  const router = useRouter();
  const [retrying, setRetrying] = useState(false);

  async function retry() {
    setRetrying(true);
    try {
      const result = await retryUnknownAvailability();
      if (result.ok) {
        updateStoredSeriesPage();
      } else {
        router.refresh();
      }
    } catch (error) {
      // Offline: the line stays and Retry is active again.
      console.warn('Could not retry availability:', error);
    }
    setRetrying(false);
  }

  return (
    <div role="status">
      {failedCount > 0 ? (
        <div className="flex items-center justify-between gap-2 px-4">
          <p className="text-[13px] text-text-primary">
            {allFailed
              ? "Couldn't check what's available to you."
              : `Couldn't check availability for ${failedCount} title${failedCount === 1 ? '' : 's'}.`}
          </p>
          <button
            type="button"
            onClick={() => void retry()}
            disabled={retrying}
            className="min-h-11 min-w-11 shrink-0 text-[13px] font-semibold text-accent disabled:opacity-50"
          >
            {retrying ? 'Checking…' : 'Retry'}
          </button>
        </div>
      ) : null}
    </div>
  );
}
