interface ScreenIconProps {
  size: number;
  strokeWidth: number;
}

/**
 * A screen, the "available" glyph of the poster mark, the filter and the detail
 * block. Same drawing as the Series tab icon; not a play triangle, which would
 * promise that a tap starts the video.
 */
export function ScreenIcon({ size, strokeWidth }: ScreenIconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <rect x="3" y="5" width="18" height="12" rx="2" />
      <path d="M8 21h8M12 17v4" />
    </svg>
  );
}
