import type { Theme } from "../lib/theme";
import "./ThemeToggle.css";

type ThemeToggleProps = {
  theme: Theme;
  onChange: (theme: Theme) => void;
  compact?: boolean;
};

function SunIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="theme-icon">
      <circle cx="12" cy="12" r="4.25" fill="none" stroke="currentColor" strokeWidth="1.75" />
      <path
        d="M12 2.75v2.5M12 18.75v2.5M21.25 12h-2.5M5.25 12h-2.5M18.54 5.46l-1.77 1.77M7.23 16.77l-1.77 1.77M18.54 18.54l-1.77-1.77M7.23 7.23 5.46 5.46"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
      />
    </svg>
  );
}

function MoonIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="theme-icon">
      <path
        d="M20.2 14.1A8.5 8.5 0 0 1 9.9 3.8 7.25 7.25 0 1 0 20.2 14.1Z"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function ThemeToggle({ theme, onChange, compact = false }: ThemeToggleProps) {
  return (
    <div
      className={compact ? "theme-toggle compact" : "theme-toggle"}
      role="group"
      aria-label="Color theme"
    >
      <button
        type="button"
        className={theme === "light" ? "theme-option active" : "theme-option"}
        aria-label="Light mode"
        aria-pressed={theme === "light"}
        data-tooltip={compact ? "Light mode" : undefined}
        title={compact ? undefined : "Light mode"}
        onClick={() => onChange("light")}
      >
        <SunIcon />
      </button>
      <button
        type="button"
        className={theme === "dark" ? "theme-option active" : "theme-option"}
        aria-label="Dark mode"
        aria-pressed={theme === "dark"}
        data-tooltip={compact ? "Dark mode" : undefined}
        title={compact ? undefined : "Dark mode"}
        onClick={() => onChange("dark")}
      >
        <MoonIcon />
      </button>
    </div>
  );
}
