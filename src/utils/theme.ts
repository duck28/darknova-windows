import type { ThemeName } from "../types/git";

export const THEME_OPTIONS: { id: ThemeName; label: string }[] = [
  { id: "system", label: "System" },
  { id: "dark", label: "Dark" },
  { id: "light", label: "Light" },
];

/**
 * Maps any saved theme value onto the three supported choices. Retired themes
 * (midnight, high-contrast) and unknown values fall back to dark.
 */
export function normalizeTheme(value: unknown): ThemeName {
  return value === "system" || value === "light" || value === "dark" ? value : "dark";
}

/** Resolves "system" to the OS preference; dark when it cannot be read. */
export function resolveTheme(theme: ThemeName): "dark" | "light" {
  if (theme !== "system") return theme;
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return "dark";
  return window.matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark";
}

let systemListener: ((e: MediaQueryListEvent) => void) | null = null;
let systemQuery: MediaQueryList | null = null;

/** Applies a theme to the document and follows OS changes while "system" is chosen. */
export function applyTheme(value: unknown): ThemeName {
  const theme = normalizeTheme(value);
  if (typeof document === "undefined") return theme;
  document.documentElement.setAttribute("data-theme", resolveTheme(theme));

  if (systemQuery && systemListener) {
    systemQuery.removeEventListener("change", systemListener);
    systemListener = null;
    systemQuery = null;
  }
  if (theme === "system" && typeof window.matchMedia === "function") {
    systemQuery = window.matchMedia("(prefers-color-scheme: light)");
    systemListener = (e) => {
      document.documentElement.setAttribute("data-theme", e.matches ? "light" : "dark");
    };
    systemQuery.addEventListener("change", systemListener);
  }
  return theme;
}
