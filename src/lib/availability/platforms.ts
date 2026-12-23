/**
 * The "My platforms" choices: the single place where they are defined. Matched
 * by TMDB provider id, never by name (docs/mockups/issue-139, decision 5).
 * Safe to import from client code.
 */

import type { Platform, PlatformId } from '@/types/availability';

export const PLATFORMS: readonly Platform[] = [
  { id: 'amazon_prime_video', name: 'Amazon Prime Video', providerIds: [119, 2100] },
  { id: 'apple_tv', name: 'Apple TV', providerIds: [350, 2243] },
  { id: 'canal_plus', name: 'Canal+', providerIds: [381, 345] },
  { id: 'disney_plus', name: 'Disney Plus', providerIds: [337] },
  { id: 'hbo_max', name: 'HBO Max', providerIds: [1899, 1825] },
  { id: 'netflix', name: 'Netflix', providerIds: [8, 1796] },
  { id: 'paramount_plus', name: 'Paramount+', providerIds: [531, 2303, 582, 1853] },
];

const PLATFORM_BY_PROVIDER_ID = new Map<number, Platform>(
  PLATFORMS.flatMap((platform) =>
    platform.providerIds.map((providerId): [number, Platform] => [providerId, platform]),
  ),
);

/** Narrows an untrusted value to a `PlatformId`. */
export function isPlatformId(value: unknown): value is PlatformId {
  return PLATFORMS.some((platform) => platform.id === value);
}

/** The choice that covers a TMDB provider, if any. */
export function platformForProvider(providerId: number): Platform | undefined {
  return PLATFORM_BY_PROVIDER_ID.get(providerId);
}
