import { ThemeToggle } from "./ThemeToggle";
import { fileNameFromPath } from "../lib/openMarkdown";
import type { RecentFile } from "../lib/recentStore";
import type { Theme } from "../lib/theme";
import "./RecentFiles.css";

type RecentFilesProps = {
  files: RecentFile[];
  activePath: string | null;
  theme: Theme;
  onThemeChange: (theme: Theme) => void;
  onOpen: () => void;
  onSelect: (path: string) => void;
  onRemove: (path: string) => void;
};

export function RecentFiles({
  files,
  activePath,
  theme,
  onThemeChange,
  onOpen,
  onSelect,
  onRemove,
}: RecentFilesProps) {
  return (
    <aside className="sidebar pane">
      <div className="sidebar-header">
        <div className="sidebar-title-row">
          <h1>Markdown Viewer</h1>
          <ThemeToggle theme={theme} onChange={onThemeChange} />
        </div>
        <button type="button" className="open-button" onClick={onOpen}>
          Open…
        </button>
      </div>

      <h2 className="sidebar-section-title">Recent files</h2>

      {files.length === 0 ? (
        <p className="sidebar-empty">No recent files yet.</p>
      ) : (
        <ul className="recent-list">
          {files.map((file) => {
            const active = file.path === activePath;
            return (
              <li key={file.path} className={active ? "recent-item active" : "recent-item"}>
                <button
                  type="button"
                  className="recent-main"
                  onClick={() => onSelect(file.path)}
                  title={file.path}
                >
                  <span className="recent-name">{fileNameFromPath(file.path)}</span>
                  <span className="recent-path">{file.path}</span>
                </button>
                <button
                  type="button"
                  className="recent-remove"
                  aria-label={`Remove ${fileNameFromPath(file.path)} from recent`}
                  onClick={() => onRemove(file.path)}
                >
                  ×
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </aside>
  );
}
