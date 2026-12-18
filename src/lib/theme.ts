import { applyAppearance, DEFAULT_ACCENT, isCustomAccent, ACCENT_PRESETS } from "./appearance/accent";
import { applySurface } from "./appearance/surface";
import { appPaletteSurface, APP_PALETTES, DEFAULT_APP_PALETTE } from "./appearance/palettes";

export type Theme = "light" | "dark";

/** The three appearance choices: mode, accent (preset id or #rrggbb) and app colours (palette id). */
export type Appearance = {
  theme: Theme;
  accent: string;
  palette: string;
};

const THEME_KEY = "markdown-viewer-theme";
const ACCENT_KEY = "markdown-viewer-accent";
const PALETTE_KEY = "markdown-viewer-palette";

function validAccent(value: string | null): string {
  if (value && (isCustomAccent(value) || ACCENT_PRESETS.some((p) => p.id === value))) {
    return value.toLowerCase();
  }
  return DEFAULT_ACCENT;
}

function validPalette(value: string | null): string {
  return value && APP_PALETTES.some((p) => p.id === value) ? value : DEFAULT_APP_PALETTE;
}

export function getStoredTheme(): Theme {
  const stored = localStorage.getItem(THEME_KEY);
  if (stored === "light" || stored === "dark") {
    return stored;
  }
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

export function getStoredAppearance(): Appearance {
  return {
    theme: getStoredTheme(),
    accent: validAccent(localStorage.getItem(ACCENT_KEY)),
    palette: validPalette(localStorage.getItem(PALETTE_KEY)),
  };
}

/**
 * Applies mode, accent and palette together. Inline palette variables beat the
 * .dark defaults, so the palette must be re-applied for the new mode on every
 * mode change: always go through this function.
 */
export function applyTheme(appearance: Appearance): void {
  const root = document.documentElement;
  applyAppearance(appearance.theme, appearance.accent);
  applySurface(appPaletteSurface(appearance.palette, appearance.theme)?.tokens ?? null);
  // MermaidBlock observes this attribute to re-render diagrams.
  root.dataset.theme = appearance.theme;
}

export function saveAppearance(appearance: Appearance): void {
  localStorage.setItem(THEME_KEY, appearance.theme);
  localStorage.setItem(ACCENT_KEY, validAccent(appearance.accent));
  localStorage.setItem(PALETTE_KEY, validPalette(appearance.palette));
}
