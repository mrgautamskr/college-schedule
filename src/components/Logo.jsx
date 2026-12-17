/**
 * App logo — green→yellow badge with a calendar and a checkmark.
 * Inline SVG so it inherits the current theme, stays crisp at any size
 * and needs no extra network request.
 */
export default function Logo({ size = 32, className = "", label = "College Schedule" }) {
  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 64 64"
      role="img"
      aria-label={label}
      focusable="false"
    >
      <defs>
        <linearGradient id="cs-logo-grad" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#16a34a" />
          <stop offset=".55" stopColor="#22c55e" />
          <stop offset="1" stopColor="#ca8a04" />
        </linearGradient>
      </defs>

      {/* rounded badge */}
      <rect x="2" y="2" width="60" height="60" rx="16" fill="url(#cs-logo-grad)" />

      {/* calendar hanger rings (behind the page) */}
      <rect x="19" y="9" width="5.5" height="13" rx="2.75" fill="#ffffff" />
      <rect x="39.5" y="9" width="5.5" height="13" rx="2.75" fill="#ffffff" />

      {/* calendar page */}
      <rect x="11" y="15" width="42" height="40" rx="7" fill="#ffffff" />

      {/* calendar header band */}
      <path d="M11 26V22a7 7 0 0 1 7-7h28a7 7 0 0 1 7 7v4Z" fill="#15803d" />

      {/* checkmark */}
      <path
        d="M23 41.5 29.5 48 42 34.5"
        fill="none"
        stroke="#16a34a"
        strokeWidth="5.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
