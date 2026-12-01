import React from "react";

interface DarknovaLogoProps {
  size?: number;
  className?: string;
  title?: string;
}

/**
 * Darknova mark: a sharp four-point star with a dark diamond core. Drawn in
 * currentColor (fg by default); the core is a cut-out, so it shows whatever
 * surface the mark sits on. No background square, no gradients.
 */
export const DarknovaLogo: React.FC<DarknovaLogoProps> = ({
  size = 24,
  className = "",
  title = "Darknova",
}) => (
  <svg
    width={size}
    height={size}
    viewBox="176 176 672 672"
    xmlns="http://www.w3.org/2000/svg"
    className={`shrink-0 ${className}`}
    role="img"
    aria-label={title}
  >
    <path
      fill="currentColor"
      fillRule="evenodd"
      d="M512 176 L566 458 L848 512 L566 566 L512 848 L458 566 L176 512 L458 458 Z M512 452 L572 512 L512 572 L452 512 Z"
    />
  </svg>
);
