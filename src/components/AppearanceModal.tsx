import { useEffect, useId, useRef } from "react";
import { createPortal } from "react-dom";
import { ACCENT_PRESETS, accentSwatch, applyAccent, isCustomAccent } from "../lib/appearance/accent";
import { DEFAULT_SURFACE } from "../lib/appearance/surface";
import { APP_PALETTES, appPaletteSurface } from "../lib/appearance/palettes";
import type { Appearance, Theme } from "../lib/theme";
import { CheckIcon } from "./icons";
import { ThemeToggle } from "./ThemeToggle";
import "./AppearanceModal.css";

type AppearanceModalProps = {
  open: boolean;
  appearance: Appearance;
  onChange: (next: Appearance) => void;
  onClose: () => void;
};

const hsl = (v: string) => `hsl(${v})`;

/** A palette's app colours in little: the sidebar, the page with a card on it, and lines of text. */
function AppTile({ paletteId, mode }: { paletteId: string; mode: Theme }) {
  const colors = appPaletteSurface(paletteId, mode)?.tokens ?? DEFAULT_SURFACE[mode];
  return (
    <span className="app-tile">
      <span className="app-tile-sidebar" style={{ background: hsl(colors.sidebar) }} />
      <span className="app-tile-page" style={{ background: hsl(colors.background) }}>
        <span className="app-tile-line" style={{ background: hsl(colors.foreground) }} />
        <span className="app-tile-card" style={{ background: hsl(colors.card) }}>
          <span className="app-tile-line short" style={{ background: hsl(colors.foreground) }} />
        </span>
      </span>
    </span>
  );
}

/**
 * Appearance: light or dark, the accent colour (a preset or any colour) and the
 * app colours (a palette). Ported from Command Hub's AppearanceSettings.
 */
export function AppearanceModal({ open, appearance, onChange, onClose }: AppearanceModalProps) {
  const titleId = useId();
  const mode = appearance.theme;
  const custom = isCustomAccent(appearance.accent) ? appearance.accent : null;

  // Dragging in the colour picker fires many changes: show each at once, save
  // the last one when the dragging pauses.
  const saveTimer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(saveTimer.current), []);
  function pickCustom(hex: string) {
    applyAccent(hex, mode);
    window.clearTimeout(saveTimer.current);
    saveTimer.current = window.setTimeout(() => onChange({ ...appearance, accent: hex }), 300);
  }

  useEffect(() => {
    if (!open) {
      return;
    }
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) {
    return null;
  }

  return createPortal(
    <div className="appearance-backdrop" role="presentation" onMouseDown={onClose}>
      <div
        className="appearance-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onMouseDown={(event) => event.stopPropagation()}
      >
        <div className="appearance-header">
          <h2 id={titleId}>Appearance</h2>
          <button type="button" className="appearance-close" aria-label="Close" onClick={onClose}>
            ×
          </button>
        </div>

        <section className="appearance-section">
          <h3>Mode</h3>
          <ThemeToggle theme={mode} onChange={(theme) => onChange({ ...appearance, theme })} />
        </section>

        <section className="appearance-section">
          <h3>Accent colour</h3>
          <p>Buttons, links, selection and focus.</p>
          <div className="accent-swatches" role="radiogroup" aria-label="Accent colour">
            {ACCENT_PRESETS.map((preset) => {
              const selected = appearance.accent === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  title={preset.label}
                  aria-label={preset.label}
                  className={selected ? "accent-swatch selected" : "accent-swatch"}
                  style={{ background: accentSwatch(preset.id, mode) }}
                  onClick={() => onChange({ ...appearance, accent: preset.id })}
                >
                  {selected && <CheckIcon className="accent-swatch-check" />}
                </button>
              );
            })}

            <label
              title="Custom colour"
              className={custom ? "accent-custom selected" : "accent-custom"}
            >
              <span
                className="accent-custom-dot"
                style={{
                  background: custom
                    ? accentSwatch(custom, mode)
                    : "conic-gradient(from 0deg, #ef4444, #f59e0b, #22c55e, #06b6d4, #6366f1, #d946ef, #ef4444)",
                }}
              />
              {custom ? custom.toUpperCase() : "Custom"}
              <input
                type="color"
                aria-label="Custom colour"
                value={custom ?? "#3b82f6"}
                onChange={(e) => pickCustom(e.target.value)}
              />
            </label>
          </div>
        </section>

        <section className="appearance-section">
          <h3>App colours</h3>
          <p>Backgrounds, sidebars, cards and text. Each follows the mode; the accent stays your own.</p>
          <div className="palette-tiles" role="radiogroup" aria-label="App colours">
            {APP_PALETTES.map((palette) => {
              const selected = appearance.palette === palette.id;
              return (
                <button
                  key={palette.id}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  className={selected ? "palette-tile selected" : "palette-tile"}
                  onClick={() => onChange({ ...appearance, palette: palette.id })}
                >
                  <AppTile paletteId={palette.id} mode={mode} />
                  <span className="palette-tile-label">
                    <span className="palette-tile-name">{palette.name}</span>
                    {selected && <CheckIcon className="palette-tile-check" />}
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        <section className="appearance-section">
          <h3>Preview</h3>
          <div className="appearance-preview">
            <span className="preview-primary">Primary button</span>
            <span className="preview-link">A link</span>
            <span className="preview-badge selected">Selected</span>
            <span className="preview-badge success">Done</span>
            <span className="preview-badge warning">Waiting</span>
            <span className="preview-badge danger">Deleted</span>
            <span className="preview-badge info">Info</span>
          </div>
        </section>
      </div>
    </div>,
    document.body,
  );
}
