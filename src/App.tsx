import { useCallback, useEffect, useState } from "react";
import { MarkdownPreview } from "./components/MarkdownPreview";
import { RecentFiles } from "./components/RecentFiles";
import { pickMarkdownFile, readMarkdown } from "./lib/openMarkdown";
import {
  addRecentFile,
  getRecentFiles,
  removeRecentFile,
  type RecentFile,
} from "./lib/recentStore";
import { isTauri, tauriMissingMessage } from "./lib/tauriEnv";
import { applyTheme, getStoredTheme, type Theme } from "./lib/theme";
import "./App.css";

function App() {
  const [theme, setTheme] = useState<Theme>(() => getStoredTheme());
  const [recentFiles, setRecentFiles] = useState<RecentFile[]>([]);
  const [activePath, setActivePath] = useState<string | null>(null);
  const [content, setContent] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const inTauri = isTauri();

  useEffect(() => {
    applyTheme(theme);
  }, [theme]);

  useEffect(() => {
    if (!inTauri) {
      setError(tauriMissingMessage());
      return;
    }
    void getRecentFiles()
      .then(setRecentFiles)
      .catch((err: unknown) => {
        console.error(err);
      });
  }, [inTauri]);

  const openPath = useCallback(async (path: string) => {
    setLoading(true);
    setError(null);
    try {
      const text = await readMarkdown(path);
      setContent(text);
      setActivePath(path);
      const updated = await addRecentFile(path);
      setRecentFiles(updated);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      setError(message);
      setContent(null);
      setActivePath(path);
    } finally {
      setLoading(false);
    }
  }, []);

  const handleOpen = useCallback(async () => {
    try {
      const path = await pickMarkdownFile();
      if (path) {
        await openPath(path);
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      setError(message);
    }
  }, [openPath]);

  const handleRemove = useCallback(
    async (path: string) => {
      const updated = await removeRecentFile(path);
      setRecentFiles(updated);
      if (activePath === path) {
        setActivePath(null);
        setContent(null);
        setError(null);
      }
    },
    [activePath],
  );

  return (
    <div className="app-shell">
      <RecentFiles
        files={recentFiles}
        activePath={activePath}
        theme={theme}
        onThemeChange={setTheme}
        onOpen={() => void handleOpen()}
        onSelect={(path) => void openPath(path)}
        onRemove={(path) => void handleRemove(path)}
      />
      <div className="preview-wrap">
        {loading ? <div className="loading-banner">Loading…</div> : null}
        <MarkdownPreview
          content={content}
          filePath={activePath}
          error={error}
          theme={theme}
        />
      </div>
    </div>
  );
}

export default App;
