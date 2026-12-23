import Image from 'next/image';
import { posterUrl } from '@/lib/tmdb/images';
import type {
  AvailabilityProvider,
  AvailabilityRow,
  AvailabilityRowKind,
} from '@/types/availability';

const KEYS: Record<AvailabilityRowKind, string> = {
  free: 'Free',
  subscription: 'Subscription',
  rent_or_buy: 'Rent or buy',
  rent: 'Rent',
  buy: 'Buy',
};

/** From this many platforms on, the row is a list that opens on tap. */
const COLLAPSE_FROM = 4;
const CLOSED_LOGOS = 3;

function ProviderLogo({ path, className = '' }: { path: string | null; className?: string }) {
  const logo = posterUrl(path, 'w92');

  return (
    <span
      className={`h-6 w-6 shrink-0 overflow-hidden rounded-[6px] border border-separator ${className}`}
    >
      {logo ? <Image src={logo} alt="" width={24} height={24} /> : null}
    </span>
  );
}

function ProviderName({ provider }: { provider: AvailabilityProvider }) {
  return (
    <span className="min-w-0">
      {provider.name}
      {provider.remark ? (
        <span className="block text-xs text-text-secondary">
          {provider.remark === 'rent_only' ? 'Rent only' : 'Buy only'}
        </span>
      ) : null}
    </span>
  );
}

/**
 * One cost tier of the "Where to watch" card. Up to three platforms show their
 * names; more show three logos and a count, opening in place through a native
 * `<details>`. Nothing here is a link.
 */
export function AvailabilityRowItem({ row }: { row: AvailabilityRow }) {
  const { kind, providers } = row;

  if (providers.length < COLLAPSE_FROM) {
    return (
      <div className="flex min-h-11 items-center justify-between gap-4 px-4 py-2 text-[15px] text-text-primary">
        <span className="shrink-0">{KEYS[kind]}</span>
        <span className="flex flex-wrap justify-end gap-x-3 gap-y-1.5">
          {providers.map((provider) => (
            <span key={provider.key} className="inline-flex items-center gap-1.5">
              <ProviderLogo path={provider.logoPath} />
              <ProviderName provider={provider} />
            </span>
          ))}
        </span>
      </div>
    );
  }

  const noun = kind === 'free' || kind === 'subscription' ? 'platforms' : 'stores';

  return (
    <details className="group">
      <summary className="flex min-h-11 list-none items-center justify-between gap-4 px-4 py-2 text-[15px] text-text-primary [&::-webkit-details-marker]:hidden">
        <span className="shrink-0">
          {KEYS[kind]}
          <span className="sr-only">, </span>
        </span>
        <span className="flex items-center gap-1">
          {providers.slice(0, CLOSED_LOGOS).map((provider) => (
            <ProviderLogo
              key={provider.key}
              path={provider.logoPath}
              className="group-open:hidden"
            />
          ))}
          <span className="ml-1 mr-1.5">
            {providers.length} {noun}
          </span>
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
            className="h-4 w-2.5 shrink-0 text-text-tertiary transition-transform duration-200 group-open:rotate-90"
          >
            <path d="M1 1l6 7-6 7" />
          </svg>
        </span>
      </summary>
      <ul className="grid grid-cols-2 gap-x-3 gap-y-2.5 px-4 pb-3.5 pt-1 text-[13px] leading-tight text-text-primary">
        {providers.map((provider) => (
          <li key={provider.key} className="flex items-center gap-2">
            <ProviderLogo path={provider.logoPath} />
            <ProviderName provider={provider} />
          </li>
        ))}
      </ul>
    </details>
  );
}
