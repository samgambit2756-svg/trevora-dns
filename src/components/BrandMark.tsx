export function BrandMark({ size = 24 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      aria-hidden="true"
      className="shrink-0"
    >
      <rect width="32" height="32" rx="7" fill="#0F1730" />
      <rect
        x="0.75"
        y="0.75"
        width="30.5"
        height="30.5"
        rx="6.25"
        stroke="#2F6BFF"
        strokeOpacity="0.45"
        strokeWidth="1.5"
      />
      <path d="M7.5 10.5H24.5" stroke="#4F85FF" strokeWidth="2.4" strokeLinecap="round" />
      <path d="M16 10.5V22.5" stroke="#E6ECFF" strokeWidth="2.4" strokeLinecap="round" />
      <path d="M10 17.5L16 22.5L22 17.5" stroke="#7C5CFF" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
