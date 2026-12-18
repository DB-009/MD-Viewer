// Ported from Command Hub's @commandhub/ui (packages/ui/src/accent.ts). Keep in sync with the source.
/**
 * The accent colour: buttons, links, selection and focus rings. The user picks
 * a preset or any colour; everything else (hover, soft backgrounds, text on the
 * accent) is worked out here, so every choice stays readable in both modes.
 *
 * Applied as inline CSS variables on <html>, over the defaults in index.css.
 */

type Mode = "dark" | "light";
export type Hsl = { h: number; s: number; l: number };

export interface AccentPreset {
  id: string;
  label: string;
  dark: Hsl;
  light: Hsl;
}

export const ACCENT_PRESETS: AccentPreset[] = [
  { id: "blue", label: "Blue", dark: { h: 217, s: 91, l: 63 }, light: { h: 221, s: 83, l: 53 } },
  { id: "violet", label: "Violet", dark: { h: 258, s: 90, l: 70 }, light: { h: 262, s: 72, l: 56 } },
  { id: "teal", label: "Teal", dark: { h: 172, s: 66, l: 48 }, light: { h: 175, s: 84, l: 30 } },
  { id: "green", label: "Green", dark: { h: 142, s: 64, l: 52 }, light: { h: 142, s: 72, l: 32 } },
  { id: "amber", label: "Amber", dark: { h: 38, s: 92, l: 55 }, light: { h: 32, s: 95, l: 42 } },
  { id: "orange", label: "Orange", dark: { h: 24, s: 95, l: 60 }, light: { h: 21, s: 90, l: 48 } },
  { id: "rose", label: "Rose", dark: { h: 350, s: 89, l: 66 }, light: { h: 347, s: 77, l: 50 } },
  { id: "slate", label: "Slate", dark: { h: 215, s: 16, l: 72 }, light: { h: 215, s: 25, l: 32 } },
];

export const DEFAULT_ACCENT = "blue";

const HEX = /^#([0-9a-f]{6})$/i;

export function isCustomAccent(accent: string) {
  return HEX.test(accent);
}

function hexToHsl(hex: string): Hsl {
  const n = parseInt(hex.slice(1), 16);
  const r = ((n >> 16) & 255) / 255;
  const g = ((n >> 8) & 255) / 255;
  const b = (n & 255) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  let h = 0;
  let s = 0;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h *= 60;
  }
  return { h: Math.round(h), s: Math.round(s * 100), l: Math.round(l * 100) };
}

function hslToRgb({ h, s, l }: Hsl): [number, number, number] {
  const sat = s / 100;
  const lig = l / 100;
  const k = (n: number) => (n + h / 30) % 12;
  const a = sat * Math.min(lig, 1 - lig);
  const f = (n: number) => lig - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return [f(0), f(8), f(4)];
}

/** WCAG relative luminance. */
function luminance(c: Hsl) {
  const [r, g, b] = hslToRgb(c).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const css = ({ h, s, l }: Hsl) => `${h} ${s}% ${l}%`;

/** The accent as it's shown in a mode. Custom colours are nudged into a readable lightness range. */
export function resolveAccent(accent: string, mode: Mode): Hsl {
  const preset = ACCENT_PRESETS.find((p) => p.id === accent);
  if (preset) return preset[mode];
  if (isCustomAccent(accent)) {
    const c = hexToHsl(accent);
    return { ...c, l: mode === "dark" ? clamp(c.l, 48, 74) : clamp(c.l, 30, 52) };
  }
  return ACCENT_PRESETS[0][mode];
}

/** Swatch colour for pickers (the dark-mode shade, as a CSS colour). */
export function accentSwatch(accent: string, mode: Mode) {
  return `hsl(${css(resolveAccent(accent, mode))})`;
}

export function applyAccent(accent: string, mode: Mode) {
  const c = resolveAccent(accent, mode);
  // Text on the accent: whichever of near-white and near-black contrasts more.
  const lum = luminance(c);
  const onWhite = 1.05 / (lum + 0.05);
  const onBlack = (lum + 0.05) / 0.05;
  const foreground = onBlack > onWhite ? "0 0% 8%" : "0 0% 100%";
  const hover = { ...c, l: clamp(c.l + (mode === "dark" ? 6 : -6), 0, 100) };

  const root = document.documentElement.style;
  root.setProperty("--primary", css(c));
  root.setProperty("--primary-foreground", foreground);
  root.setProperty("--primary-hover", css(hover));
  root.setProperty("--ring", css(c));
}

/** "217 91% 63%" (a theme token) → HSL; null when it isn't one. */
export function parseHslTriple(text: string): Hsl | null {
  const m = text.trim().match(/^(-?[\d.]+)\s+([\d.]+)%\s+([\d.]+)%$/);
  return m ? { h: Number(m[1]), s: Number(m[2]), l: Number(m[3]) } : null;
}

/** WCAG contrast ratio of two colours. */
export function contrastRatio(a: Hsl, b: Hsl) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/**
 * The accent moved just far enough in lightness (away from `surface`) to
 * contrast at least `min` with it: 3 for strokes and glyphs, 4.5 for text.
 * Keeps hue and saturation, so a custom accent close to the background still
 * reads as itself. Returns a CSS `hsl()` colour.
 */
export function accentOn(accent: Hsl, surface: Hsl, min: number) {
  const darker = luminance(surface) > 0.4;
  let c = { ...accent };
  for (let i = 0; i < 100 && contrastRatio(c, surface) < min; i++) {
    const l = clamp(c.l + (darker ? -1 : 1), 0, 100);
    if (l === c.l) break;
    c = { ...c, l };
  }
  return `hsl(${css(c)})`;
}

/** Light/dark mode and accent together; called whenever settings load or change. */
export function applyAppearance(theme: Mode, accent: string) {
  document.documentElement.classList.toggle("dark", theme === "dark");
  applyAccent(accent || DEFAULT_ACCENT, theme);
}
