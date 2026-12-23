'use client';

import { useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import { setPlatformSelected } from '@/actions/availability';
import { Sheet } from '@/components/ui/Sheet';
import { PLATFORMS } from '@/lib/availability/platforms';
import { updateStoredSeriesPage } from '@/lib/stored-series';
import { posterUrl } from '@/lib/tmdb/images';
import type { PlatformId } from '@/types/availability';

interface MyPlatformsProps {
  selected: PlatformId[];
  /** Not awaited by the page: the logos fill in when TMDB has answered. */
  logos: Promise<Partial<Record<PlatformId, string>>>;
}

/** What a choice covers, where the name alone is ambiguous. */
const DESCRIPTIONS: Partial<Record<PlatformId, string>> = {
  amazon_prime_video: 'With or without ads. Channels not included',
  apple_tv: 'The subscription, not the Apple TV Store',
  canal_plus: 'The subscription, not Canal VOD',
  hbo_max: 'Direct subscription or Amazon Channel',
  netflix: 'With or without ads',
  paramount_plus: 'Any plan, direct or through a channel',
};

function ChevronRightIcon() {
  return (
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
  );
}

function CheckIcon() {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.4"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M20 6L9 17l-5-5" />
    </svg>
  );
}

/**
 * The "Where to watch" group of the Profile page and its "My platforms" sheet.
 * Each tap shows at once and saves on its own; the choices are never disabled,
 * so that quick taps are all sent. A failed save only reverts the check if no
 * later tap on the same platform replaced it, and reverts to the last value the
 * server confirmed. No transition around the action (see #137).
 */
export function MyPlatforms({ selected, logos }: MyPlatformsProps) {
  const [open, setOpen] = useState(false);
  const [shown, setShown] = useState<ReadonlySet<PlatformId>>(() => new Set(selected));
  const [failed, setFailed] = useState(false);
  const [logoPaths, setLogoPaths] = useState<Partial<Record<PlatformId, string>>>({});
  const saved = useRef(new Set(selected));
  const latestTap = useRef(new Map<PlatformId, number>());

  useEffect(() => {
    let current = true;
    async function load() {
      try {
        const paths = await logos;
        if (current) {
          setLogoPaths(paths);
        }
      } catch (error) {
        console.warn('Could not load platform logos:', error);
      }
    }
    void load();
    return () => {
      current = false;
    };
  }, [logos]);

  function show(platform: PlatformId, checked: boolean) {
    setShown((previous) => {
      const next = new Set(previous);
      if (checked) {
        next.add(platform);
      } else {
        next.delete(platform);
      }
      return next;
    });
  }

  async function toggle(platform: PlatformId) {
    const checked = !shown.has(platform);
    const tap = (latestTap.current.get(platform) ?? 0) + 1;
    latestTap.current.set(platform, tap);
    setFailed(false);
    show(platform, checked);

    let ok = false;
    try {
      ok = (await setPlatformSelected(platform, checked)).ok;
    } catch (error) {
      console.warn('Could not save the platform:', error);
    }

    if (ok) {
      if (checked) {
        saved.current.add(platform);
      } else {
        saved.current.delete(platform);
      }
      updateStoredSeriesPage();
    } else if (latestTap.current.get(platform) === tap) {
      show(platform, saved.current.has(platform));
      setFailed(true);
    }
  }

  return (
    <div className="px-4">
      <h2 className="pb-2 pl-1 text-[13px] uppercase tracking-wide text-text-secondary">
        Where to watch
      </h2>
      <div className="overflow-hidden rounded-md bg-bg-secondary">
        <button
          type="button"
          aria-haspopup="dialog"
          onClick={() => {
            setFailed(false);
            setOpen(true);
          }}
          className="flex min-h-11 w-full items-center justify-between gap-3 px-4 py-2 text-left"
        >
          <span className="text-[17px] text-text-primary">My platforms</span>
          <span className="flex items-center gap-2 text-[15px] text-text-secondary">
            {shown.size > 0 ? `${shown.size} selected` : 'None'}
            <ChevronRightIcon />
          </span>
        </button>
      </div>
      <p className="px-1 pt-2 text-[13px] leading-snug text-text-secondary">
        Subscriptions you have. Free titles always count as available to you.
      </p>

      <Sheet open={open} onClose={() => setOpen(false)} title="My platforms">
        <p className="px-6 pb-2 text-center text-[13px] leading-snug text-text-secondary">
          Select the subscriptions you have.
        </p>
        {PLATFORMS.map((platform) => {
          const checked = shown.has(platform.id);
          const logo = posterUrl(logoPaths[platform.id], 'w92');
          const description = DESCRIPTIONS[platform.id];

          return (
            <button
              key={platform.id}
              type="button"
              role="checkbox"
              aria-checked={checked}
              onClick={() => void toggle(platform.id)}
              className="flex min-h-[52px] w-full items-center gap-3 px-4 py-1.5 text-left text-[17px] text-text-primary [&:not(:first-of-type)]:border-t [&:not(:first-of-type)]:border-separator"
            >
              {/* The block stays without a logo, so nothing moves when it arrives. */}
              <span className="h-8 w-8 shrink-0 overflow-hidden rounded-sm bg-bg-secondary">
                {logo ? <Image src={logo} alt="" width={32} height={32} /> : null}
              </span>
              <span className="min-w-0 flex-1">
                {platform.name}
                {description ? (
                  <span className="block text-[13px] text-text-primary">{description}</span>
                ) : null}
              </span>
              {checked ? (
                <span className="text-accent">
                  <CheckIcon />
                </span>
              ) : null}
            </button>
          );
        })}
        <div role="status">
          {failed ? (
            <p className="px-4 pt-2 text-center text-[13px] text-accent-red">
              Couldn&apos;t save. Try again.
            </p>
          ) : null}
        </div>
        <p className="px-4 pt-3 pb-[calc(12px+env(safe-area-inset-bottom))] text-center text-[13px] text-text-secondary">
          Platform list: TMDB and JustWatch
        </p>
      </Sheet>
    </div>
  );
}
