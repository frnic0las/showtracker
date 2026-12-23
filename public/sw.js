// Hand-written service worker for ShowTracker's offline app shell.
// No Workbox / next-pwa: kept minimal and deploy-safe on purpose.

// Bump VERSION on every deploy where cached assets should be invalidated.
// The activate handler uses this to drop any caches left over from a
// previous version, so users never get stuck on stale content.
const VERSION = 'v2';
const SHELL_CACHE = `showtracker-shell-${VERSION}`;
const RUNTIME_CACHE = `showtracker-runtime-${VERSION}`;
// All navigation HTML, apart from the static assets, so it can be deleted as a
// whole on logout (see the /login page, which relies on the name prefix).
const PAGES_CACHE = `showtracker-pages-${VERSION}`;
const CURRENT_CACHES = [SHELL_CACHE, RUNTIME_CACHE, PAGES_CACHE];

const OFFLINE_URL = '/offline.html';
// Key of the stored Series page, shown immediately at launch.
const SERIES_URL = '/series';
// Rendered by the Series page only on success: a page that throws behind its
// loading.tsx still answers HTTP 200.
const SERIES_MARKER = 'data-series-list';
const REFRESH_TIMEOUT_MS = 15000;

// The refresh currently running, if any.
let refreshInFlight = null;
// The refresh started by the last stored launch, until the page asks for it.
let launchRefresh = null;
// Pending while a refresh waits for its response headers, which is when the
// renewed session cookies arrive.
let sessionRenewal = null;
// A change was made that no refresh started since then has picked up.
let changePending = false;
// The refreshes started by changes, until the last one is done.
let changeRefresh = null;
// Fetches of the Series page are numbered in the order they start, so that a
// slow one never overwrites the result of a later one.
let lastFetchId = 0;
let storedFetchId = 0;

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(SHELL_CACHE);
      // Precache the offline fallback so it is always available, even on
      // the very first offline visit.
      await cache.add(OFFLINE_URL);
      // Activate this worker immediately instead of waiting for old tabs
      // to close, so deploy fixes reach users as fast as possible.
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const cacheNames = await caches.keys();
      await Promise.all(
        cacheNames
          .filter((name) => !CURRENT_CACHES.includes(name))
          .map((name) => caches.delete(name)),
      );
      await self.clients.claim();
    })(),
  );
});

/**
 * True for requests we must never cache: same-origin API routes and any
 * call to Supabase (or another auth-bearing endpoint). These responses can
 * contain per-user, authenticated data, so caching them would risk leaking
 * data between sessions or serving stale/private content. (Same-origin ones
 * may still be delayed during a refresh, see the fetch handler.)
 */
function isBypassRequest(url) {
  if (url.origin === self.location.origin && url.pathname.startsWith('/api/')) {
    return true;
  }
  if (url.hostname.includes('supabase')) {
    return true;
  }
  return false;
}

function isStaticAsset(url) {
  if (url.origin !== self.location.origin) {
    return false;
  }
  if (url.pathname.startsWith('/_next/static/')) {
    return true;
  }
  return (
    url.pathname === '/manifest.json' ||
    url.pathname.startsWith('/icons/') ||
    url.pathname.startsWith('/splash/')
  );
}

/**
 * True for TMDB posters/backdrops. The app renders them through Next.js
 * `<Image>`, so the browser actually requests the same-origin optimizer route
 * `/_next/image?url=<encoded tmdb url>&w=…&q=…` rather than image.tmdb.org
 * directly. Match both: the optimizer route (the real production case) and a
 * bare image.tmdb.org request (in case a raw <img> is ever used).
 */
function isTmdbImage(url) {
  if (url.hostname === 'image.tmdb.org') {
    return true;
  }
  if (url.origin === self.location.origin && url.pathname === '/_next/image') {
    const target = url.searchParams.get('url');
    return target != null && target.startsWith('https://image.tmdb.org/');
  }
  return false;
}

/**
 * Returns the build files a page references. Flight data lists them without the
 * `/_next/` prefix, and React cuts it into several inline scripts, possibly in
 * the middle of a path, so it is reassembled first. Paths contain parentheses
 * (route groups such as `(app)`).
 */
function referencedBuildFiles(html) {
  const flightScript =
    /<script>self\.__next_f\.push\(\[1,("(?:\\.|[^"\\])*")\]\)<\/script>/g;
  let flight = '';
  const markup = html.replace(flightScript, (_, chunk) => {
    flight += JSON.parse(chunk);
    return '';
  });
  const buildFile =
    /static\/(?:chunks|css|media)\/(?:\([^()"'\\\s]*\)|[^()"'\\\s])+/g;
  const matches = `${markup}\n${flight}`.match(buildFile) ?? [];
  return [...new Set(matches)].map((path) => `/_next/${path}`);
}

/**
 * Stores the Series page together with every build file it references, or not
 * at all: after a deploy the old files are gone from the server, so a stored
 * page without them would be broken. Throws when that is not possible. Does
 * nothing if the page of a later fetch is already stored.
 */
async function storeSeriesPage(cache, html, fetchId) {
  if (!html.includes(SERIES_MARKER)) {
    throw new Error('Not a successfully rendered Series page');
  }

  const assets = await caches.open(RUNTIME_CACHE);
  await Promise.all(
    referencedBuildFiles(html).map(async (url) => {
      if (await assets.match(url)) {
        return;
      }
      const response = await fetch(url, {
        signal: AbortSignal.timeout(REFRESH_TIMEOUT_MS),
      });
      if (!response.ok) {
        throw new Error(`Failed to fetch ${url}: ${response.status}`);
      }
      await assets.put(url, response);
    }),
  );

  if (fetchId < storedFetchId) {
    return;
  }
  storedFetchId = fetchId;

  // The attribute tells the client that it is looking at the stored copy.
  await cache.put(
    SERIES_URL,
    new Response(html.replace('<html ', '<html data-stored-copy '), {
      headers: { 'content-type': 'text/html; charset=utf-8' },
    }),
  );
}

/**
 * Replaces the stored Series page with the current one. Resolves to 'updated',
 * 'login' (session no longer valid) or 'failed' (the previous page is kept);
 * never rejects. Only one refresh runs at a time.
 *
 * `holdRequests` delays the page's own requests until the renewed session
 * cookies arrive (see `sessionRenewal`).
 */
function refreshSeriesPage({ holdRequests }) {
  if (refreshInFlight) {
    return refreshInFlight;
  }

  // Set up before the first await, so that no request from the page can slip
  // through ahead of the refresh.
  let endSessionRenewal = () => {};
  if (holdRequests) {
    sessionRenewal = new Promise((resolve) => {
      endSessionRenewal = () => {
        sessionRenewal = null;
        resolve();
      };
    });
  }

  refreshInFlight = (async () => {
    try {
      // Opened before the fetch: if logout deletes the cache meanwhile, the
      // late put goes to the detached cache and nothing comes back.
      const cache = await caches.open(PAGES_CACHE);
      const fetchId = ++lastFetchId;
      const response = await fetch(SERIES_URL, {
        credentials: 'same-origin',
        cache: 'no-store',
        headers: { accept: 'text/html' },
        signal: AbortSignal.timeout(REFRESH_TIMEOUT_MS),
      });
      endSessionRenewal();

      if (new URL(response.url).pathname === '/login') {
        await caches.delete(PAGES_CACHE);
        return 'login';
      }
      if (!response.ok) {
        return 'failed';
      }
      await storeSeriesPage(cache, await response.text(), fetchId);
      return 'updated';
    } catch {
      return 'failed';
    } finally {
      endSessionRenewal();
      refreshInFlight = null;
    }
  })();

  return refreshInFlight;
}

/**
 * Updates the stored Series page after a change made in the app. A refresh
 * already running may have read the data before the change, so another one
 * always follows it; changes made meanwhile share that one.
 */
function refreshAfterChange() {
  changePending = true;
  changeRefresh ??= (async () => {
    while (changePending) {
      while (refreshInFlight) {
        await refreshInFlight;
      }
      changePending = false;
      // The change itself has just renewed the session if needed, so there is
      // no reason to delay what the user does next.
      await refreshSeriesPage({ holdRequests: false });
    }
    changeRefresh = null;
  })();
  return changeRefresh;
}

/**
 * True when the app is being opened (home screen, typed URL), as opposed to a
 * reload or a navigation started by the app itself. The latter include Next's
 * full navigation after a failed or outdated `router.refresh()`, which must get
 * the page from the network.
 */
function isLaunchNavigation(request, url) {
  const fromApp =
    request.referrer !== '' &&
    new URL(request.referrer).origin === self.location.origin;
  return (
    !fromApp &&
    request.cache !== 'reload' &&
    request.cache !== 'no-cache' &&
    url.search === '' &&
    (url.pathname === SERIES_URL || url.pathname === '/')
  );
}

/**
 * Stored-first for launches: the last Series page is shown immediately, so that
 * no server delay is added to the launch, and replaced in the background.
 * Network-first for every other navigation (and for a launch with nothing
 * stored), so a fresh deploy is picked up immediately; the stored page (or the
 * offline shell) is only used when the network is unreachable.
 */
async function handleNavigation(event, url) {
  const { request } = event;

  if (isLaunchNavigation(request, url)) {
    const cache = await caches.open(PAGES_CACHE);
    const stored = await cache.match(SERIES_URL);
    if (stored) {
      // That navigation comes back through this handler.
      if (url.pathname === '/') {
        return Response.redirect(SERIES_URL);
      }
      // Started here rather than by the page, so that a stored page that fails
      // to run is still replaced for the next launch.
      launchRefresh = refreshSeriesPage({ holdRequests: true });
      event.waitUntil(launchRefresh);
      return stored;
    }
  }

  try {
    // Opened before the fetch, for the same reason as in refreshSeriesPage.
    const cache = await caches.open(PAGES_CACHE);
    const fetchId = ++lastFetchId;
    const response = await fetch(request);
    // Only cache successful responses: a transient 500 must not be served
    // from cache the moment the user goes offline instead of the fallback.
    if (response.ok) {
      if (url.pathname === SERIES_URL && url.search === '') {
        // Not awaited: the page must keep streaming meanwhile.
        event.waitUntil(
          response
            .clone()
            .text()
            .then((html) => storeSeriesPage(cache, html, fetchId))
            .catch((error) => console.warn('Series page not stored:', error)),
        );
      } else {
        cache.put(request, response.clone());
      }
    }
    return response;
  } catch {
    const cache = await caches.open(PAGES_CACHE);
    const cached = await cache.match(request);
    if (cached) {
      return cached;
    }
    const shellCache = await caches.open(SHELL_CACHE);
    const offline = await shellCache.match(OFFLINE_URL);
    return offline ?? Response.error();
  }
}

/**
 * Cache-first for content-hashed static assets: these never change under
 * the same URL, so serving straight from cache is safe and fast.
 */
async function handleStaticAsset(request) {
  const cache = await caches.open(RUNTIME_CACHE);
  const cached = await cache.match(request);
  if (cached) {
    return cached;
  }
  try {
    const response = await fetch(request);
    if (response.ok) {
      cache.put(request, response.clone());
    }
    return response;
  } catch {
    // `cached` is necessarily undefined here — a cache hit early-returns above.
    return Response.error();
  }
}

/**
 * Stale-while-revalidate for TMDB posters/backdrops: show the cached image
 * instantly for a snappy UI, then refresh it in the background so future
 * visits stay up to date.
 */
async function handleTmdbImage(request, event) {
  const cache = await caches.open(RUNTIME_CACHE);
  const cached = await cache.match(request);

  const networkFetch = fetch(request)
    .then((response) => {
      if (response.ok) {
        cache.put(request, response.clone());
      }
      return response;
    })
    .catch(() => undefined);

  if (cached) {
    // Keep the worker alive until the background refresh finishes; otherwise
    // it may be terminated before the cache is updated.
    event.waitUntil(networkFetch);
    return cached;
  }

  const response = await networkFetch;
  return response ?? Response.error();
}

/**
 * True for requests that reach the server with the session cookies, and could
 * therefore renew an expired token in parallel with a refresh.
 */
function carriesSession(request, url) {
  return (
    url.origin === self.location.origin &&
    request.mode !== 'navigate' &&
    !isStaticAsset(url) &&
    url.pathname !== '/_next/image' &&
    url.pathname !== '/favicon.ico'
  );
}

self.addEventListener('message', (event) => {
  if (event.data?.type === 'series-changed') {
    event.waitUntil(refreshAfterChange());
    return;
  }

  const port = event.ports[0];
  if (event.data?.type !== 'refresh-series' || !port) {
    return;
  }

  // The first request after a stored launch gets the result of the refresh
  // that launch started; later ones (Retry) start a new one.
  const refresh = launchRefresh ?? refreshSeriesPage({ holdRequests: true });
  launchRefresh = null;
  event.waitUntil(refresh.then((status) => port.postMessage(status)));
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);

  // One token renewal per launch: hold these until the refresh has its
  // response headers, whether it succeeds or not.
  if (sessionRenewal && carriesSession(request, url)) {
    event.respondWith(sessionRenewal.then(() => fetch(request)));
    return;
  }

  // Only GET requests are cacheable; let everything else hit the network.
  if (request.method !== 'GET') {
    return;
  }

  // Never cache API calls or Supabase traffic: it carries authenticated,
  // per-user data that must always come from the network.
  if (isBypassRequest(url)) {
    return;
  }

  if (request.mode === 'navigate') {
    event.respondWith(handleNavigation(event, url));
    return;
  }

  if (isStaticAsset(url)) {
    event.respondWith(handleStaticAsset(request));
    return;
  }

  if (isTmdbImage(url)) {
    event.respondWith(handleTmdbImage(request, event));
    return;
  }

  // Anything else (third-party scripts, uncategorized requests): let the
  // browser handle it normally.
});
