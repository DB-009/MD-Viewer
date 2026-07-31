import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { GroupCardsView } from "./components/GroupCards";
import { LeftSidebar, type LeftTab } from "./components/LeftSidebar";
import {
  MarkdownPreview,
  type MarkdownPreviewHandle,
} from "./components/MarkdownPreview";
import { ResizeHandle } from "./components/ResizeHandle";
import { RightSidebar } from "./components/RightSidebar";
import {
  addPathToGroup,
  createFileGroup,
  deleteFileGroup,
  getFileGroups,
  groupsForPath,
  removePathFromGroup,
  type FileGroup,
} from "./lib/groupsStore";
import {
  getLayoutPrefs,
  LEFT_COLLAPSED_W,
  LEFT_MAX,
  LEFT_MIN,
  RIGHT_COLLAPSED_W,
  RIGHT_MAX,
  RIGHT_MIN,
  saveLayoutPrefs,
  type LayoutPrefs,
} from "./lib/layoutStore";
import { pickMarkdownFile, readMarkdown } from "./lib/openMarkdown";
import {
  extractDocImages,
  extractLinkedDocs,
  type DocImageRef,
} from "./lib/parseDocMeta";
import {
  getPinnedPaths,
  sortWithPins,
  togglePinnedPath,
} from "./lib/pinsStore";
import {
  addRecentFile,
  getRecentFiles,
  removeRecentFile,
  type RecentFile,
} from "./lib/recentStore";
import { isTauri, tauriMissingMessage } from "./lib/tauriEnv";
import { applyTheme, getStoredTheme, type Theme } from "./lib/theme";
import "./App.css";

type CenterMode =
  | { kind: "document" }
  | { kind: "group"; groupId: string };

function App() {
  const [theme, setTheme] = useState<Theme>(() => getStoredTheme());
  const [recentFiles, setRecentFiles] = useState<RecentFile[]>([]);
  const [pinnedPaths, setPinnedPaths] = useState<string[]>([]);
  const [groups, setGroups] = useState<FileGroup[]>([]);
  const [activePath, setActivePath] = useState<string | null>(null);
  const [content, setContent] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [leftTab, setLeftTab] = useState<LeftTab>("recent");
  const [centerMode, setCenterMode] = useState<CenterMode>({ kind: "document" });
  const [forceOpenGroups, setForceOpenGroups] = useState(false);
  const [docImages, setDocImages] = useState<DocImageRef[]>([]);
  const [layout, setLayout] = useState<LayoutPrefs>({
    leftWidth: 280,
    rightWidth: 300,
    leftCollapsed: false,
    rightCollapsed: false,
  });
  const previewRef = useRef<MarkdownPreviewHandle>(null);
  const layoutRef = useRef(layout);
  const inTauri = isTauri();

  useEffect(() => {
    layoutRef.current = layout;
  }, [layout]);

  useEffect(() => {
    applyTheme(theme);
  }, [theme]);

  useEffect(() => {
    if (!inTauri) {
      setError(tauriMissingMessage());
      return;
    }
    void Promise.all([
      getRecentFiles(),
      getPinnedPaths(),
      getFileGroups(),
      getLayoutPrefs(),
    ])
      .then(([files, pins, fileGroups, prefs]) => {
        setRecentFiles(files);
        setPinnedPaths(pins);
        setGroups(fileGroups);
        setLayout(prefs);
      })
      .catch((err: unknown) => {
        console.error(err);
      });
  }, [inTauri]);

  const persistLayout = useCallback(async (next: LayoutPrefs) => {
    setLayout(next);
    if (!isTauri()) {
      return;
    }
    try {
      await saveLayoutPrefs(next);
    } catch (err) {
      console.error(err);
    }
  }, []);

  const openPath = useCallback(
    async (path: string, options?: { fromGroup?: boolean }) => {
      setLoading(true);
      setError(null);
      setDocImages([]);
      setCenterMode({ kind: "document" });
      try {
        const text = await readMarkdown(path);
        setContent(text);
        setActivePath(path);
        const updated = await addRecentFile(path);
        setRecentFiles(updated);
        if (options?.fromGroup) {
          setForceOpenGroups(true);
          setLayout((prev) => {
            if (prev.rightCollapsed) {
              const next = { ...prev, rightCollapsed: false };
              void saveLayoutPrefs(next);
              return next;
            }
            return prev;
          });
        }
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        setError(message);
        setContent(null);
        setActivePath(path);
      } finally {
        setLoading(false);
      }
    },
    [],
  );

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

  const handleTogglePin = useCallback(async () => {
    if (!activePath) {
      return;
    }
    const next = await togglePinnedPath(activePath);
    setPinnedPaths(next);
  }, [activePath]);

  const handleCreateGroup = useCallback(async () => {
    const name = window.prompt("Group name");
    if (!name?.trim()) {
      return;
    }
    const next = await createFileGroup(name.trim());
    setGroups(next);
    setLeftTab("groups");
  }, []);

  const handleCreateAndAddGroup = useCallback(async () => {
    if (!activePath) {
      return;
    }
    const name = window.prompt("New group name");
    if (!name?.trim()) {
      return;
    }
    const next = await createFileGroup(name.trim(), [activePath]);
    setGroups(next);
    setForceOpenGroups(true);
  }, [activePath]);

  const handleAddToGroup = useCallback(
    async (groupId: string) => {
      if (!activePath) {
        return;
      }
      const next = await addPathToGroup(groupId, activePath);
      setGroups(next);
    },
    [activePath],
  );

  const handleRemoveFromGroup = useCallback(
    async (groupId: string) => {
      if (!activePath) {
        return;
      }
      const next = await removePathFromGroup(groupId, activePath);
      setGroups(next);
    },
    [activePath],
  );

  const handleDeleteGroup = useCallback(
    async (groupId: string) => {
      const group = groups.find((g) => g.id === groupId);
      if (!group) {
        return;
      }
      const ok = window.confirm(`Delete group “${group.name}”?`);
      if (!ok) {
        return;
      }
      const next = await deleteFileGroup(groupId);
      setGroups(next);
      if (centerMode.kind === "group" && centerMode.groupId === groupId) {
        setCenterMode({ kind: "document" });
      }
    },
    [groups, centerMode],
  );

  const handleSelectGroup = useCallback((groupId: string) => {
    setLeftTab("groups");
    setCenterMode({ kind: "group", groupId });
  }, []);

  const sortedFiles = useMemo(
    () => sortWithPins(recentFiles, pinnedPaths),
    [recentFiles, pinnedPaths],
  );

  const membership = useMemo(
    () => (activePath ? groupsForPath(groups, activePath) : []),
    [groups, activePath],
  );

  const linkedDocs = useMemo(
    () => (content && activePath ? extractLinkedDocs(content, activePath) : []),
    [content, activePath],
  );

  const parsedImages = useMemo(
    () => (content ? extractDocImages(content, activePath) : []),
    [content, activePath],
  );

  const images = docImages.length > 0 ? docImages : parsedImages;

  const handleImagesChange = useCallback((next: DocImageRef[]) => {
    setDocImages(next);
  }, []);

  const selectedGroup =
    centerMode.kind === "group"
      ? groups.find((g) => g.id === centerMode.groupId) ?? null
      : null;

  const leftWidth = layout.leftCollapsed
    ? LEFT_COLLAPSED_W
    : layout.leftWidth;
  const rightWidth = layout.rightCollapsed
    ? RIGHT_COLLAPSED_W
    : layout.rightWidth;

  const onLeftResize = useCallback((deltaX: number) => {
    setLayout((prev) => {
      if (prev.leftCollapsed) {
        return prev;
      }
      const nextWidth = Math.min(
        LEFT_MAX,
        Math.max(LEFT_MIN, prev.leftWidth + deltaX),
      );
      return { ...prev, leftWidth: nextWidth };
    });
  }, []);

  const onRightResize = useCallback((deltaX: number) => {
    setLayout((prev) => {
      if (prev.rightCollapsed) {
        return prev;
      }
      const nextWidth = Math.min(
        RIGHT_MAX,
        Math.max(RIGHT_MIN, prev.rightWidth - deltaX),
      );
      return { ...prev, rightWidth: nextWidth };
    });
  }, []);

  const onResizeEnd = useCallback(() => {
    void persistLayout(layoutRef.current);
  }, [persistLayout]);

  return (
    <div
      className="app-shell"
        style={
          {
            "--left-w": `${leftWidth}px`,
            "--right-w": `${rightWidth}px`,
          } as CSSProperties
        }
    >
      <LeftSidebar
        collapsed={layout.leftCollapsed}
        files={sortedFiles}
        pinnedPaths={pinnedPaths}
        groups={groups}
        activePath={activePath}
        activeTab={leftTab}
        selectedGroupId={
          centerMode.kind === "group" ? centerMode.groupId : null
        }
        theme={theme}
        onThemeChange={setTheme}
        onOpen={() => void handleOpen()}
        onSelect={(path) => void openPath(path)}
        onRemove={(path) => void handleRemove(path)}
        onTabChange={setLeftTab}
        onSelectGroup={handleSelectGroup}
        onCreateGroup={() => void handleCreateGroup()}
        onDeleteGroup={(id) => void handleDeleteGroup(id)}
        onToggleCollapse={() =>
          void persistLayout({
            ...layout,
            leftCollapsed: !layout.leftCollapsed,
          })
        }
      />

      {!layout.leftCollapsed ? (
        <ResizeHandle
          side="left"
          onResize={onLeftResize}
          onResizeEnd={onResizeEnd}
        />
      ) : (
        <div className="resize-spacer" />
      )}

      <div className="preview-wrap">
        {loading ? <div className="loading-banner">Loading…</div> : null}
        {selectedGroup ? (
          <GroupCardsView
            groupName={selectedGroup.name}
            paths={selectedGroup.paths}
            activePath={activePath}
            onOpen={(path) => void openPath(path, { fromGroup: true })}
            onBack={() => {
              setCenterMode({ kind: "document" });
              setLeftTab("groups");
            }}
          />
        ) : (
          <MarkdownPreview
            ref={previewRef}
            content={content}
            filePath={activePath}
            error={error}
            theme={theme}
            onImagesChange={handleImagesChange}
          />
        )}
      </div>

      {!layout.rightCollapsed ? (
        <ResizeHandle
          side="right"
          onResize={onRightResize}
          onResizeEnd={onResizeEnd}
        />
      ) : (
        <div className="resize-spacer" />
      )}

      <RightSidebar
        collapsed={layout.rightCollapsed}
        hasDocument={Boolean(activePath && content !== null)}
        activePath={activePath}
        pinned={activePath ? pinnedPaths.includes(activePath) : false}
        groups={groups}
        membership={membership}
        linkedDocs={linkedDocs}
        images={images}
        forceOpenGroups={forceOpenGroups}
        onToggleCollapse={() =>
          void persistLayout({
            ...layout,
            rightCollapsed: !layout.rightCollapsed,
          })
        }
        onTogglePin={() => void handleTogglePin()}
        onAddToGroup={(id) => void handleAddToGroup(id)}
        onCreateAndAddGroup={() => void handleCreateAndAddGroup()}
        onRemoveFromGroup={(id) => void handleRemoveFromGroup(id)}
        onOpenLinked={(path) => void openPath(path)}
        onScrollToImage={(index) => previewRef.current?.scrollToImage(index)}
        onOpenGroup={handleSelectGroup}
        onForceOpenGroupsConsumed={() => setForceOpenGroups(false)}
      />
    </div>
  );
}

export default App;
