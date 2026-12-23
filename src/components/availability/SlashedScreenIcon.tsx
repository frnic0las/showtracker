interface SlashedScreenIconProps {
  size: number;
  strokeWidth: number;
}

/**
 * A struck-through screen: "not on your platforms". The slash, not only the
 * color, tells it apart from `ScreenIcon`.
 */
export function SlashedScreenIcon({ size, strokeWidth }: SlashedScreenIconProps) {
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
      <path d="M8.5 5H19a2 2 0 0 1 2 2v8M17.5 17H5a2 2 0 0 1-2-2V7a2 2 0 0 1 1.2-1.8M8 21h8M12 17v4M3 2l18 19" />
    </svg>
  );
}
