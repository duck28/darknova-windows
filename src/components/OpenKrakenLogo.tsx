import React from "react";

interface OpenKrakenLogoProps {
  size?: number;
  bare?: boolean;
  className?: string;
}

/**
 * Branching Kraken logo: minimalist geometric kraken dome whose curved
 * tentacles double as Git commit graph rails terminating in glowing nodes.
 */
export const OpenKrakenLogo: React.FC<OpenKrakenLogoProps> = ({
  size = 24,
  bare = false,
  className = "",
}) => {
  const uid = React.useId().replace(/:/g, "");
  const gradId = `ok-grad-${uid}`;
  const glowId = `ok-glow-${uid}`;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={`shrink-0 ${className}`}
      aria-label="OpenKraken logo"
    >
      <defs>
        <linearGradient id={gradId} x1="16" y1="10" x2="48" y2="54" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#2ee6c5" />
          <stop offset="52%" stopColor="#1fb59b" />
          <stop offset="100%" stopColor="#148f79" />
        </linearGradient>
        <radialGradient id={glowId} cx="50%" cy="38%" r="55%">
          <stop offset="0%" stopColor="#1fb59b" stopOpacity="0.28" />
          <stop offset="100%" stopColor="#1fb59b" stopOpacity="0" />
        </radialGradient>
      </defs>

      {!bare && (
        <>
          <rect x="2" y="2" width="60" height="60" rx="15" fill="#141923" />
          <rect x="2" y="2" width="60" height="60" rx="15" fill={`url(#${glowId})`} />
          <rect
            x="2.5"
            y="2.5"
            width="59"
            height="59"
            rx="14.5"
            stroke="#2a3646"
            strokeWidth="1"
          />
        </>
      )}

      {/* Kraken Dome */}
      <path
        d="M17.5 28C17.5 18.8 23.9 12 32 12C40.1 12 46.5 18.8 46.5 28C46.5 32.5 44.1 35.6 40.6 36.8C38 37.7 35.2 38 32 38C28.8 38 26 37.7 23.4 36.8C19.9 35.6 17.5 32.5 17.5 28Z"
        fill={`url(#${gradId})`}
      />

      {/* Crisp Negative-Space Eyes */}
      <circle cx="26" cy="26.5" r="2.7" fill="#141923" />
      <circle cx="38" cy="26.5" r="2.7" fill="#141923" />

      {/* Outer Left & Right Branching Tentacle Rails */}
      <path
        d="M21.5 34.5C18 39 14 42.2 14 47.2"
        stroke="#26c6da"
        strokeWidth="3.2"
        strokeLinecap="round"
      />
      <path
        d="M42.5 34.5C46 39 50 42.2 50 47.2"
        stroke="#26c6da"
        strokeWidth="3.2"
        strokeLinecap="round"
      />

      {/* Inner Branching Tentacle Rails */}
      <path
        d="M27.5 36.5C27.5 41.5 24.5 44.5 24.5 50.5"
        stroke={`url(#${gradId})`}
        strokeWidth="3.2"
        strokeLinecap="round"
      />
      <path
        d="M36.5 36.5C36.5 41.5 39.5 44.5 39.5 50.5"
        stroke={`url(#${gradId})`}
        strokeWidth="3.2"
        strokeLinecap="round"
      />

      {/* Subtle Merge Rail Between Inner & Center */}
      <path
        d="M32 37V43.5"
        stroke="#2ee6c5"
        strokeWidth="2.4"
        strokeLinecap="round"
        opacity="0.85"
      />

      {/* Commit Nodes at Tentacle Tips */}
      <circle cx="14" cy="47.2" r="3.6" fill="#141923" stroke="#26c6da" strokeWidth="2.4" />
      <circle cx="50" cy="47.2" r="3.6" fill="#141923" stroke="#26c6da" strokeWidth="2.4" />
      <circle cx="24.5" cy="50.5" r="3.4" fill="#141923" stroke="#2ee6c5" strokeWidth="2.4" />
      <circle cx="39.5" cy="50.5" r="3.4" fill="#141923" stroke="#2ee6c5" strokeWidth="2.4" />
      <circle cx="32" cy="44" r="2.6" fill="#2ee6c5" />
    </svg>
  );
};
