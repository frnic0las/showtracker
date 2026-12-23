/**
 * Asks the service worker (`public/sw.js`) to update the stored Series page in
 * the background, so that the next launch starts from the current list. Call it
 * after every successful change that affects the Series page. Returns
 * immediately and never touches the page on screen; without a worker there is
 * no stored page to update.
 */
export function updateStoredSeriesPage(): void {
  navigator.serviceWorker?.controller?.postMessage({ type: 'series-changed' });
}
