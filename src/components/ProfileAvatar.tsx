import React from "react";
import type { ProfileConfig } from "../types/git";

export interface SeaCreatureDef {
  id: string;
  label: string;
  renderSvg: (size: number) => React.ReactNode;
}

export const SEA_CREATURES: SeaCreatureDef[] = [
  {
    id: "octopus",
    label: "Octopus",
    renderSvg: (size) => (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
        <path
          d="M6.5 10.5C6.5 7 8.9 4.5 12 4.5C15.1 4.5 17.5 7 17.5 10.5C17.5 12.6 16.1 14 14 14.3H10C7.9 14 6.5 12.6 6.5 10.5Z"
          fill="#0d0d0d"
        />
        <circle cx="9.8" cy="10" r="1.1" fill="currentColor" />
        <circle cx="14.2" cy="10" r="1.1" fill="currentColor" />
        <path
          d="M8.5 13.8C7 15.5 5.8 17 5.8 19M10.8 14.2C10.8 16.5 9.8 18 9.8 20M13.2 14.2C13.2 16.5 14.2 18 14.2 20M15.5 13.8C17 15.5 18.2 17 18.2 19"
          stroke="#0d0d0d"
          strokeWidth="1.7"
          strokeLinecap="round"
        />
      </svg>
    ),
  },
  {
    id: "manta",
    label: "Manta Ray",
    renderSvg: (size) => (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
        <path
          d="M12 5C14.8 7.5 18.2 8.2 20.5 11.2C17.2 12.6 15.2 14.3 13 16.8L12 20.5L11 16.8C8.8 14.3 6.8 12.6 3.5 11.2C5.8 8.2 9.2 7.5 12 5Z"
          fill="#0d0d0d"
        />
        <circle cx="10" cy="10.2" r="0.8" fill="currentColor" />
        <circle cx="14" cy="10.2" r="0.8" fill="currentColor" />
      </svg>
    ),
  },
  {
    id: "turtle",
    label: "Sea Turtle",
    renderSvg: (size) => (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
        <ellipse cx="12" cy="12.8" rx="4.6" ry="5.5" fill="#0d0d0d" />
        <circle cx="12" cy="5.5" r="2.1" fill="#0d0d0d" />
        <path
          d="M7.5 9.5C5.2 8.5 4.2 9.8 5.2 11.6L7.5 12M16.5 9.5C18.8 8.5 19.8 9.8 18.8 11.6L16.5 12M8.4 16.5L6.5 19M15.6 16.5L17.5 19"
          stroke="#0d0d0d"
          strokeWidth="1.8"
          strokeLinecap="round"
        />
      </svg>
    ),
  },
  {
    id: "orca",
    label: "Orca",
    renderSvg: (size) => (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
        <path
          d="M4.5 14.5C6.5 9.8 10.5 7.5 14.8 8.2C17.6 8.7 19.8 11 20 13.8C17.5 15.4 14 16.2 9.5 16C7.5 15.9 5.8 15.3 4.5 14.5Z"
          fill="#0d0d0d"
        />
        <path d="M11.5 8.2L12.8 4.2L14.8 8.3Z" fill="#0d0d0d" />
        <path d="M5 14.2L3.2 11.8L5.5 13L3.5 16.2Z" fill="#0d0d0d" />
        <ellipse cx="16.2" cy="11.2" rx="1.3" ry="0.8" fill="currentColor" />
      </svg>
    ),
  },
  {
    id: "shark",
    label: "Hammerhead",
    renderSvg: (size) => (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
        <path
          d="M6 6.2C9.5 5.2 14.5 5.2 18 6.2C18.8 6.4 18.8 8.2 17.8 8.6L14 9.5V15.5L17.5 19.2L12 17.5L6.5 19.2L10 15.5V9.5L6.2 8.6C5.2 8.2 5.2 6.4 6 6.2Z"
          fill="#0d0d0d"
        />
        <circle cx="7" cy="7.3" r="0.8" fill="currentColor" />
        <circle cx="17" cy="7.3" r="0.8" fill="currentColor" />
      </svg>
    ),
  },
  {
    id: "jellyfish",
    label: "Jellyfish",
    renderSvg: (size) => (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
        <path
          d="M6.2 11.5C6.2 7.6 8.8 5 12 5C15.2 5 17.8 7.6 17.8 11.5C17.8 12.2 17.2 12.6 16.4 12.6H7.6C6.8 12.6 6.2 12.2 6.2 11.5Z"
          fill="#0d0d0d"
        />
        <path
          d="M8.5 13.5C8.5 15.8 7.6 17.4 8.2 19.5M12 13.5C12 16 11.5 17.8 12.2 20M15.5 13.5C15.5 15.8 16.4 17.4 15.8 19.5"
          stroke="#0d0d0d"
          strokeWidth="1.6"
          strokeLinecap="round"
        />
      </svg>
    ),
  },
  {
    id: "seahorse",
    label: "Seahorse",
    renderSvg: (size) => (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
        <path
          d="M12.8 4.6C14.7 4.6 16 6.1 15.5 7.9C15.1 9.1 13.8 9.6 13.8 11C13.8 12.4 15.2 13.3 15.2 15.2C15.2 17.5 13.5 19.4 11.5 19.4C10.1 19.4 9.2 18.4 9.5 17.2C9.8 16.2 11.1 16.2 11.2 17.1"
          stroke="#0d0d0d"
          strokeWidth="2.4"
          strokeLinecap="round"
        />
        <path d="M15.4 6.8L18.2 7.2L15.4 8.3Z" fill="#0d0d0d" />
        <circle cx="13.5" cy="6.6" r="0.8" fill="currentColor" />
      </svg>
    ),
  },
  {
    id: "nautilus",
    label: "Nautilus",
    renderSvg: (size) => (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
        <path
          d="M12.5 5C16.5 5 19.2 7.9 19.2 11.8C19.2 15.8 16 19 11.8 19C8.2 19 5.5 16.4 5.5 13C5.5 10.2 7.7 8 10.5 8C12.7 8 14.3 9.6 14.3 11.7C14.3 13.3 13.1 14.5 11.5 14.5C10.3 14.5 9.5 13.7 9.5 12.6"
          stroke="#0d0d0d"
          strokeWidth="2.2"
          strokeLinecap="round"
        />
        <circle cx="11.4" cy="12" r="1.2" fill="#0d0d0d" />
      </svg>
    ),
  },
];

/** Avatar swatches: the muted graph-lane hues plus a neutral grey. */
export const PROFILE_COLORS = [
  "#7aa2f7",
  "#bb9af7",
  "#9ece6a",
  "#e0af68",
  "#f7768e",
  "#7dcfff",
  "#c0caf5",
  "#a5a5a5",
];

interface ProfileAvatarProps {
  profile?: ProfileConfig | null;
  size?: number;
  className?: string;
}

export const ProfileAvatar: React.FC<ProfileAvatarProps> = ({
  profile,
  size = 18,
  className = "",
}) => {
  const bgColor = profile?.avatarColor || PROFILE_COLORS[0];
  const avatarType = profile?.avatarType || "creature";
  const creatureId = profile?.avatarCreature || "octopus";
  const photo = profile?.avatarPhoto || "";

  if (avatarType === "photo" && photo) {
    return (
      <img
        src={photo}
        alt={profile?.name || "Profile"}
        style={{ width: size, height: size }}
        className={`object-cover shrink-0 ${className}`}
      />
    );
  }

  if (avatarType === "creature") {
    const creature =
      SEA_CREATURES.find((c) => c.id === creatureId) || SEA_CREATURES[0];
    return (
      <span
        style={{ width: size, height: size, backgroundColor: bgColor, color: bgColor }}
        className={`flex items-center justify-center shrink-0 overflow-hidden ${className}`}
      >
        {creature.renderSvg(Math.round(size * 0.82))}
      </span>
    );
  }

  const letter = (profile?.name || "P").charAt(0).toUpperCase();
  return (
    <span
      style={{
        width: size,
        height: size,
        backgroundColor: bgColor,
        color: "#0d0d0d",
        fontFamily: "var(--font-display)",
        fontSize: Math.max(9, Math.round(size * 0.52)),
      }}
      className={`flex items-center justify-center font-bold shrink-0 ${className}`}
    >
      {letter}
    </span>
  );
};
