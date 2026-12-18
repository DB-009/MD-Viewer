// Ported from Command Hub's @commandhub/ui (packages/ui/src/surface.ts). Keep in sync with the source.
/**
 * App colours: the surfaces and text of the whole app (backgrounds, sidebar,
 * cards, borders, hover, normal and muted text), taken from a palette's
 * colours. The accent stays the profile's own (accent.ts); status colours
 * stay fixed. With no palette the defaults in theme.css apply.
 *
 * Applied as inline CSS variables on <html>, like the accent.
 */

type Mode = "dark" | "light";
type Rgb = { r: number; g: number; b: number };

/** The theme tokens a palette sets (HSL triplets, as in theme.css). */
export interface SurfaceTokens {
  background: string;
  foreground: string;
  card: string;
  "card-foreground": string;
  muted: string;
  "muted-foreground": string;
  faint: string;
  border: string;
  "border-strong": string;
  accent: string;
  sidebar: string;
  "sidebar-foreground": string;
}

/** What the app looks like with the default colours (theme.css), for swatches. */
export const DEFAULT_SURFACE: Record<Mode, Pick<SurfaceTokens, "background" | "sidebar" | "card" | "foreground">> = {
  dark: { background: "0 0% 7%", sidebar: "0 0% 5%", card: "0 0% 10%", foreground: "0 0% 93%" },
  light: { background: "0 0% 98%", sidebar: "0 0% 96%", card: "0 0% 100%", foreground: "0 0% 9%" },
};

const TOKENS: (keyof SurfaceTokens)[] = [
  "background",
  "foreground",
  "card",
  "card-foreground",
  "muted",
  "muted-foreground",
  "faint",
  "border",
  "border-strong",
  "accent",
  "sidebar",
  "sidebar-foreground",
];

/** `#rgb`, `#rrggbb` or `#rrggbbaa`; a see-through colour is blended over `over`. */
function parse(text: string | undefined, over?: Rgb): Rgb | null {
  if (!text) return null;
  const hex = text.trim().replace(/^#/, "");
  const full = hex.length === 3 || hex.length === 4 ? [...hex].map((c) => c + c).join("") : hex;
  if (!/^[0-9a-f]{6}([0-9a-f]{2})?$/i.test(full)) return null;
  const n = (i: number) => parseInt(full.slice(i, i + 2), 16);
  const rgb = { r: n(0), g: n(2), b: n(4) };
  const alpha = full.length === 8 ? n(6) / 255 : 1;
  return alpha < 1 && over ? mix(rgb, over, 1 - alpha) : rgb;
}

/** `a` moved `t` (0-1) of the way to `b`. */
function mix(a: Rgb, b: Rgb, t: number): Rgb {
  return { r: a.r + (b.r - a.r) * t, g: a.g + (b.g - a.g) * t, b: a.b + (b.b - a.b) * t };
}

function toHsl({ r, g, b }: Rgb) {
  const [R, G, B] = [r / 255, g / 255, b / 255];
  const max = Math.max(R, G, B);
  const min = Math.min(R, G, B);
  const l = (max + min) / 2;
  let h = 0;
  let s = 0;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    if (max === R) h = (G - B) / d + (G < B ? 6 : 0);
    else if (max === G) h = (B - R) / d + 2;
    else h = (R - G) / d + 4;
    h *= 60;
  }
  return { h, s: s * 100, l: l * 100 };
}

function fromHsl(h: number, s: number, l: number): Rgb {
  const sat = s / 100;
  const lig = l / 100;
  const k = (n: number) => (n + h / 30) % 12;
  const a = sat * Math.min(lig, 1 - lig);
  const f = (n: number) => lig - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return { r: f(0) * 255, g: f(8) * 255, b: f(4) * 255 };
}

/** Lighter (+) or darker (−) by `dl` lightness points, same hue. */
function shift(c: Rgb, dl: number): Rgb {
  const { h, s, l } = toHsl(c);
  return fromHsl(h, s, Math.min(100, Math.max(0, l + dl)));
}

function luminance({ r, g, b }: Rgb) {
  const [R, G, B] = [r, g, b].map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * R + 0.7152 * G + 0.0722 * B;
}

function contrast(a: Rgb, b: Rgb) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/** `text` moved away from `bg` until it contrasts at least `min`. */
function readable(text: Rgb, bg: Rgb, min: number): Rgb {
  const away = luminance(bg) > 0.4 ? -1 : 1;
  let c = text;
  for (let i = 0; i < 100 && contrast(c, bg) < min; i++) c = shift(c, away);
  return c;
}

/**
 * Lines (borders) at least `min` contrast from `bg`, about what the default
 * greys have (1.3 for borders, 1.6 for strong ones): tinted backgrounds such
 * as Solarized's cream otherwise swallow them.
 */
const BORDER_CONTRAST = 1.3;
const STRONG_BORDER_CONTRAST = 1.6;

const triple = (c: Rgb) => {
  const { h, s, l } = toHsl(c);
  return `${Math.round(h)} ${Math.round(s)}% ${Math.round(l)}%`;
};

export function toHex({ r, g, b }: Rgb) {
  return `#${[r, g, b].map((v) => Math.round(v).toString(16).padStart(2, "0")).join("")}`;
}

/**
 * The app's surfaces from a palette's colours (VS Code colour keys): its
 * editor background, sidebar and text. Borders, cards and hover colours are
 * steps from the background, so every palette gets the same structure; text
 * is kept readable (7:1 normal, 4.5:1 muted).
 */
export function surfaceFromColors(colors: Record<string, string>, mode: Mode): { tokens: SurfaceTokens; backgroundHex: string } | null {
  const bg = parse(colors["editor.background"]);
  if (!bg) return null;
  const dark = mode === "dark";
  const step = (dark: number, light: number) => shift(bg, mode === "dark" ? dark : light);

  let sidebar = parse(colors["sideBar.background"], bg) ?? step(-2.5, -2);
  // Keep the sidebar a touch apart from the page, as the defaults do.
  if (Math.abs(toHsl(sidebar).l - toHsl(bg).l) < 1.5) sidebar = step(-2.5, -2);
  const fg = readable(parse(colors["foreground"], bg) ?? parse(colors["editor.foreground"], bg) ?? (dark ? { r: 235, g: 235, b: 235 } : { r: 25, g: 25, b: 25 }), bg, 7);
  const mutedFg = readable(parse(colors["descriptionForeground"], bg) ?? mix(fg, bg, 0.35), bg, 4.5);
  const faint = readable(mix(fg, bg, 0.55), bg, 2.5);

  const tokens: SurfaceTokens = {
    background: triple(bg),
    foreground: triple(fg),
    card: triple(step(3, 2)),
    "card-foreground": triple(fg),
    muted: triple(step(6, -3)),
    "muted-foreground": triple(mutedFg),
    faint: triple(faint),
    border: triple(readable(step(10, -9), bg, BORDER_CONTRAST)),
    "border-strong": triple(readable(step(17, -18), bg, STRONG_BORDER_CONTRAST)),
    accent: triple(step(8, -5)),
    sidebar: triple(sidebar),
    "sidebar-foreground": triple(fg),
  };
  return { tokens, backgroundHex: toHex(bg) };
}

/** Applies a palette's surfaces, or (null) goes back to the defaults. */
export function applySurface(tokens: SurfaceTokens | null) {
  const root = document.documentElement.style;
  for (const name of TOKENS) {
    if (tokens) root.setProperty(`--${name}`, tokens[name]);
    else root.removeProperty(`--${name}`);
  }
}
