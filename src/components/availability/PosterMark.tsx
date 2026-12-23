import { ScreenIcon } from '@/components/availability/ScreenIcon';
import { SlashedScreenIcon } from '@/components/availability/SlashedScreenIcon';

interface PosterMarkProps {
  kind: 'available' | 'not_available';
  /** Smaller and in the text flow, for the legend and the filter pill. */
  inline?: boolean;
}

/**
 * The availability disc, at the bottom left of a poster to stay clear of the
 * badge and the watched toggle. Not a control: taps and long presses go through
 * to the poster. Decorative, so callers put the state in text.
 */
export function PosterMark({ kind, inline = false }: PosterMarkProps) {
  const Icon = kind === 'available' ? ScreenIcon : SlashedScreenIcon;

  return (
    <span
      aria-hidden="true"
      className={`pointer-events-none flex shrink-0 items-center justify-center rounded-full text-white ring-1 ring-white/70 ${
        inline ? 'h-5 w-5' : 'absolute bottom-2 left-2 h-6 w-6'
      } ${kind === 'available' ? 'bg-accent' : 'bg-black/75'}`}
    >
      <Icon size={14} strokeWidth={2.2} />
    </span>
  );
}
