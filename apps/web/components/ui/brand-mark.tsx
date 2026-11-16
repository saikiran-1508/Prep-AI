/** Modified for Prep AI: waveform identity; upstream attribution is in NOTICE. */
export function BrandMark({
  size = 22,
  className,
}: {
  size?: number;
  className?: string;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 140 140"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <path
        d="M6 36a30 30 0 0 1 30-30h68a30 30 0 0 1 30 30v68a30 30 0 0 1-30 30H6V36Z"
        fill="#3F5C46"
      />
      <path
        d="M38 60v20M54 46v48M70 36v68M86 50v40M102 62v16"
        stroke="#F2F6EA"
        strokeWidth="7"
        strokeLinecap="round"
      />
    </svg>
  );
}
