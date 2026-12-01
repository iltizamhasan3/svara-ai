export function BrandMark({ size = 26 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      aria-hidden="true"
      className="shrink-0"
    >
      <rect width="32" height="32" rx="8" fill="#14181F" />
      <rect x="7" y="7.5" width="12" height="4.2" rx="2.1" fill="#FFFFFF" />
      <rect x="10" y="13.9" width="12" height="4.2" rx="2.1" fill="#2F5BEA" />
      <rect x="13" y="20.3" width="12" height="4.2" rx="2.1" fill="#1F7A4D" />
    </svg>
  );
}
