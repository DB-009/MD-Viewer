import "./LoadingOverlay.css";

export type LoadingOverlayProps = {
  active: boolean;
  label: string;
  detail?: string;
  current?: number;
  total?: number;
  countLabel?: string;
};

export function LoadingOverlay({
  active,
  label,
  detail,
  current,
  total,
  countLabel,
}: LoadingOverlayProps) {
  if (!active) {
    return null;
  }

  const hasProgress =
    typeof current === "number" &&
    typeof total === "number" &&
    total > 0;
  const percent = hasProgress
    ? Math.min(100, Math.round((current / total) * 100))
    : 0;

  return (
    <div className="loading-overlay" role="status" aria-live="polite">
      <div className="loading-overlay-card">
        <div className="loading-spinner" aria-hidden="true" />
        <p className="loading-overlay-label">{label}</p>
        {detail ? <p className="loading-overlay-detail">{detail}</p> : null}
        {hasProgress ? (
          <>
            <div
              className="loading-progress-track"
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={total}
              aria-valuenow={current}
            >
              <div
                className="loading-progress-fill"
                style={{ width: `${percent}%` }}
              />
            </div>
            <p className="loading-overlay-count">
              {current} / {total}
              {countLabel ? ` ${countLabel}` : ""}
            </p>
          </>
        ) : null}
      </div>
    </div>
  );
}
