import type { ReactNode } from 'react';
import { ScreenIcon } from '@/components/availability/ScreenIcon';
import { SlashedScreenIcon } from '@/components/availability/SlashedScreenIcon';
import type { AvailabilityTitle, DetailAnswer, DetailAvailability } from '@/types/availability';

interface AvailabilityAnswerProps {
  availability: DetailAvailability;
  title: AvailabilityTitle;
  /** Trailing control (Retry). */
  children?: ReactNode;
}

function Glyph({ children }: { children: ReactNode }) {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {children}
    </svg>
  );
}

function answerIcon(answer: DetailAnswer): ReactNode {
  switch (answer) {
    case 'free':
    case 'included':
    case 'choose_platforms':
      return <ScreenIcon size={18} strokeWidth={2} />;
    case 'other_platforms':
      return <SlashedScreenIcon size={18} strokeWidth={2} />;
    case 'costs_extra':
      return (
        <Glyph>
          <path d="M3 12V4h8l10 10-8 8z" />
          <path d="M7.5 8.5h.01" />
        </Glyph>
      );
    case 'not_released':
      return (
        <Glyph>
          <circle cx="12" cy="12" r="9" />
          <path d="M12 7v5l3 2" />
        </Glyph>
      );
    case 'no_platform':
      return (
        <Glyph>
          <path d="M8.5 9a3.5 3.5 0 1 1 5 3.2c-1 .5-1.5 1.1-1.5 2.3" />
          <path d="M12 18.5h.01" />
        </Glyph>
      );
    case 'unknown':
      return (
        <Glyph>
          <circle cx="12" cy="12" r="9" />
          <path d="M12 8v5M12 16h.01" />
        </Glyph>
      );
  }
}

/** The title and text of an answer; a series answers for one season. */
function answerCopy(
  availability: DetailAvailability,
  title: AvailabilityTitle,
): [string, string] {
  const season = title.mediaType === 'tv' ? title.seasonNumber : null;

  switch (availability.answer) {
    case 'free':
      return ['Available to you', season === null ? 'Free to watch' : `Season ${season} is free`];
    case 'included':
      return [
        'Available to you',
        season === null
          ? `Included with ${availability.platformName}`
          : `Season ${season} is included with ${availability.platformName}`,
      ];
    case 'choose_platforms':
      return [
        'On subscription',
        season === null
          ? "Choose your platforms to see if it's included"
          : `Choose your platforms to see if season ${season} is included`,
      ];
    case 'other_platforms':
      return [
        'Not on your platforms',
        season === null
          ? 'Included with other platforms'
          : `Season ${season} is on other platforms`,
      ];
    case 'costs_extra':
      return ['Costs extra', 'Nothing free or included is listed'];
    case 'not_released':
      return [
        'Not released yet',
        season === null
          ? 'JustWatch lists nothing for this movie in France yet.'
          : `The next episode hasn't aired. JustWatch lists nothing for season ${season} in France yet.`,
      ];
    case 'no_platform':
      return [
        'No known platform',
        `JustWatch lists nothing for ${
          season === null ? 'this movie' : `season ${season}`
        } in France. It may still be on a platform JustWatch doesn't cover.`,
      ];
    case 'unknown':
      return ["Couldn't load availability", 'It may still be available'];
  }
}

/** The first line of the "Where to watch" card: icon disc, answer and one sentence. */
export function AvailabilityAnswer({ availability, title, children }: AvailabilityAnswerProps) {
  const [heading, text] = answerCopy(availability, title);
  const available = availability.answer === 'free' || availability.answer === 'included';

  return (
    <div className="flex items-center gap-3 p-3.5">
      <span
        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${
          available
            ? 'bg-accent/[.18] text-accent'
            : 'bg-text-secondary/[.18] text-text-secondary'
        }`}
      >
        {answerIcon(availability.answer)}
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-[15px] font-semibold text-text-primary">{heading}</p>
        <p className="mt-0.5 text-[13px] text-text-primary">{text}</p>
      </div>
      {children}
    </div>
  );
}
