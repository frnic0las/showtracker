'use client';

import { useCallback, useEffect, useRef, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';

/** Reply of the service worker (`public/sw.js`) to a refresh request. */
type RefreshStatus = 'updated' | 'login' | 'failed';

interface StoredListRefreshProps {
  /** Identifies the server render of the list on screen. */
  renderedAt: number;
}

const WORKER_TIMEOUT_MS = 20_000;
const RENDER_RETRY_MS = 250;

// `renderedAt` of the first render mounted in this document if the document is
// the stored copy, null if it is not, undefined before the first mount.
let storedRenderedAt: number | null | undefined;

/** Asks the service worker to replace the stored Series page. */
function requestRefresh(): Promise<RefreshStatus> {
  const worker = navigator.serviceWorker?.controller;
  if (!worker) {
    return Promise.resolve('failed');
  }

  return new Promise((resolve) => {
    const channel = new MessageChannel();
    const timeout = setTimeout(() => resolve('failed'), WORKER_TIMEOUT_MS);
    channel.port1.onmessage = (event: MessageEvent<RefreshStatus>) => {
      clearTimeout(timeout);
      resolve(event.data);
    };
    worker.postMessage({ type: 'refresh-series' }, [channel.port2]);
  });
}

/**
 * When the list on screen is the copy the service worker stored, replaces it
 * with the current one without reloading the page. Renders nothing unless that
 * fails, then a notice with a retry button.
 */
export function StoredListRefresh({ renderedAt }: StoredListRefreshProps) {
  const router = useRouter();
  const [failedRender, setFailedRender] = useState<number | null>(null);
  const [isRequesting, setIsRequesting] = useState(false);
  const [isRefreshing, startTransition] = useTransition();
  const [, setRenderRetries] = useState(0);
  const isMounted = useRef(false);
  const mountRenderedAt = useRef(renderedAt);

  const refresh = useCallback(async () => {
    setIsRequesting(true);
    const status = await requestRefresh();
    // The network may be gone: router.refresh() is only safe once the worker
    // has just reached the server.
    if (!isMounted.current) {
      return;
    }
    setIsRequesting(false);

    if (status === 'updated') {
      startTransition(() => router.refresh());
    } else if (status === 'login') {
      window.location.replace('/login');
    } else {
      setFailedRender(storedRenderedAt ?? null);
    }
  }, [router]);

  useEffect(() => {
    isMounted.current = true;
    if (storedRenderedAt === undefined) {
      storedRenderedAt = document.documentElement.hasAttribute('data-stored-copy')
        ? mountRenderedAt.current
        : null;
    }
    if (storedRenderedAt === mountRenderedAt.current) {
      void refresh();
    }
    return () => {
      isMounted.current = false;
    };
  }, [refresh]);

  // When the page streams slowly behind its loading.tsx, React does not resume
  // the pending `router.refresh()` render once the data is there: the new list
  // only appears at the next state update, e.g. a tap (seen with Next 15.5.20).
  // Any state update makes it retry, so trigger some until it is done.
  useEffect(() => {
    if (!isRefreshing) {
      return;
    }
    const interval = setInterval(() => setRenderRetries((count) => count + 1), RENDER_RETRY_MS);
    return () => clearInterval(interval);
  }, [isRefreshing]);

  return (
    <div role="status">
      {failedRender === renderedAt && (
        <div className="flex items-center justify-between gap-2 px-4">
          <p className="text-[13px] text-text-secondary">
            Couldn&apos;t update. This list may be out of date.
          </p>
          <button
            type="button"
            onClick={() => void refresh()}
            disabled={isRequesting || isRefreshing}
            className="min-h-11 min-w-11 shrink-0 text-[13px] font-semibold text-accent disabled:opacity-50"
          >
            Retry
          </button>
        </div>
      )}
    </div>
  );
}
