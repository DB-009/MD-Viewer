// Ported from Command Hub's @commandhub/ui (packages/ui/src/palettes.ts). Keep in sync with the source.
/**
 * App colours: the palettes both apps offer for their surfaces (backgrounds,
 * sidebar, cards, borders, text). One profile setting (`app.palette`), so a
 * palette picked in either app shows in both; each app keeps its own mode.
 *
 * The colours are the few a palette's VS Code theme sets for its surfaces
 * (the themes Orbit bundles for code colours, via Shiki); surface.ts turns
 * them into the app's tokens. "orbit" (the stored id of the default) is the
 * default greys in theme.css.
 */

import { surfaceFromColors, type SurfaceTokens } from "./surface";

type Mode = "dark" | "light";

export interface AppPalette {
  id: string;
  name: string;
  /** VS Code colour keys per mode: editor.background, sideBar.background, the text colours. */
  dark: Record<string, string>;
  light: Record<string, string>;
}

/** The default greys: no palette colours. Stored as "orbit" (its first name). */
export const DEFAULT_APP_PALETTE = "orbit";

export const APP_PALETTES: AppPalette[] = [
  { id: DEFAULT_APP_PALETTE, name: "Default", dark: {}, light: {} },
  {
    id: "github",
    name: "GitHub",
    dark: { "editor.background": "#24292e", "editor.foreground": "#e1e4e8", foreground: "#d1d5da", "sideBar.background": "#1f2428", descriptionForeground: "#959da5" },
    light: { "editor.background": "#fff", "editor.foreground": "#24292e", foreground: "#444d56", "sideBar.background": "#f6f8fa", descriptionForeground: "#6a737d" },
  },
  {
    id: "one",
    name: "One",
    dark: { "editor.background": "#282c34", "editor.foreground": "#abb2bf", "sideBar.background": "#21252b", descriptionForeground: "#abb2bf" },
    light: { "editor.background": "#fafafa", "editor.foreground": "#383a42", "sideBar.background": "#eaeaeb" },
  },
  {
    id: "catppuccin",
    name: "Catppuccin",
    dark: { "editor.background": "#1e1e2e", "editor.foreground": "#cdd6f4", foreground: "#cdd6f4", "sideBar.background": "#181825", descriptionForeground: "#cdd6f4" },
    light: { "editor.background": "#eff1f5", "editor.foreground": "#4c4f69", foreground: "#4c4f69", "sideBar.background": "#e6e9ef", descriptionForeground: "#4c4f69" },
  },
  {
    id: "rose-pine",
    name: "Rosé Pine",
    dark: { "editor.background": "#191724", "editor.foreground": "#e0def4", foreground: "#e0def4", "sideBar.background": "#191724", descriptionForeground: "#908caa" },
    light: { "editor.background": "#faf4ed", "editor.foreground": "#575279", foreground: "#575279", "sideBar.background": "#faf4ed", descriptionForeground: "#797593" },
  },
  {
    id: "solarized",
    name: "Solarized",
    dark: { "editor.background": "#002b36", "editor.foreground": "#839496", "sideBar.background": "#00212b" },
    light: { "editor.background": "#fdf6e3", "editor.foreground": "#657b83", "sideBar.background": "#eee8d5" },
  },
  {
    id: "gruvbox",
    name: "Gruvbox",
    dark: { "editor.background": "#282828", "editor.foreground": "#ebdbb2", foreground: "#ebdbb2", "sideBar.background": "#282828" },
    light: { "editor.background": "#fbf1c7", "editor.foreground": "#3c3836", foreground: "#3c3836", "sideBar.background": "#fbf1c7" },
  },
];

/** A palette's surfaces in a mode; null for the default greys or an unknown id. */
export function appPaletteSurface(paletteId: string, mode: Mode): { tokens: SurfaceTokens; backgroundHex: string } | null {
  const palette = APP_PALETTES.find((p) => p.id === paletteId);
  if (!palette || palette.id === DEFAULT_APP_PALETTE) return null;
  return surfaceFromColors(palette[mode], mode);
}
