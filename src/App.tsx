import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { GroupCardsView } from "./components/GroupCards";
import { LeftSidebar, type LeftTab } from "./components/LeftSidebar";
import { LoadingOverlay } from "./components/LoadingOverlay";
import {
  MarkdownPreview,
  type DocHeading,
  type MarkdownPreviewHandle,
} from "./components/MarkdownPreview";
import { ResizeHandle } from "./components/ResizeHandle";
import { RightSidebar } from "./components/RightSidebar";
import {
  WorkspaceImportModal,
  isSingleDocDrop,
  type ImportChoice,
} from "./components/WorkspaceImportModal";
import { AppearanceModal } from "./components/AppearanceModal";
import { getCurrentWebview } from "@tauri-apps/api/webview";
import { classifyDroppedPaths, scanDroppedItems } from "./lib/dropImport";
import {
  findMissingPaths,
  isModifyWatchEvent,
  isRemoveWatchEvent,
  watchMarkdownFile,
} from "./lib/fileStatus";
import {
  addPathToGroup,
  addPathsToGroup,
  createFileGroup,
  deleteFileGroup,
  getFileGroups,
  groupsForPath,
  removePathFromGroup,
  renameFileGroup,
  retargetPathInGroups,
  setGroupPaths,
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
import { defaultPdfPath, printMarkdownPreview } from "./lib/exportPdf";
import { fileNameFromPath, pickMarkdownFiles, readMarkdown } from "./lib/openMarkdown";
import { PromptModal } from "./components/PromptModal";
import {
  pickWorkspaceFile,
  scanWorkspaceMarkdown,
  type WorkspaceScanResult,
} from "./lib/workspaceScan";
import {
  extractDocImages,
  extractLinkedDocs,
  type DocImageRef,
} from "./lib/parseDocMeta";
import {
  clearAllPins,
  getPinnedPaths,
  retargetPinnedPath,
  sortWithPins,
  togglePinnedPath,
} from "./lib/pinsStore";
import {
  addRecentFile,
  addRecentFiles,
  clearRecentExceptPins,
  getRecentFiles,
  removeRecentFile,
  retargetRecentFile,
  type RecentFile,
} from "./lib/recentStore";
import { promptRenameMarkdownFile } from "./lib/renameMarkdown";
import { isTauri, tauriMissingMessage } from "./lib/tauriEnv";
import { applyTheme, getStoredAppearance, saveAppearance, type Appearance } from "./lib/theme";
import {
  getSoftBreakPaths,
  retargetSoftBreakPath,
  toggleSoftBreakPath,
} from "./lib/softBreaks";
import {
  getFileTimes,
  retargetPreviewCache,
  warmPreviewCache,
} from "./lib/previewCache";
import "./App.css";

type CenterMode =
  | { kind: "document" }
  | { kind: "group"; groupId: string };

type LoadingState =
  | { active: false }
  | {
      active: true;
      label: string;
      detail?: string;
      current?: number;
      total?: number;
      countLabel?: string;
    };

const LOADING_IDLE: LoadingState = { active: false };

function App() {
  const [appearance, setAppearance] = useState<Appearance>(() => getStoredAppearance());
  const [appearanceOpen, setAppearanceOpen] = useState(false);
  /** Files are being dragged over the window (Tauri native drag-and-drop). */
  const [dropActive, setDropActive] = useState(false);
  const theme = appearance.theme;
  const [recentFiles, setRecentFiles] = useState<RecentFile[]>([]);
  const [pinnedPaths, setPinnedPaths] = useState<string[]>([]);
  const [softBreakPaths, setSoftBreakPaths] = useState<string[]>([]);
  const [groups, setGroups] = useState<FileGroup[]>([]);
  const [activePath, setActivePath] = useState<string | null>(null);
  const [content, setContent] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState<LoadingState>(LOADING_IDLE);
  const [leftTab, setLeftTab] = useState<LeftTab>("groups");
  const [centerMode, setCenterMode] = useState<CenterMode>({ kind: "document" });
  /** Group the current document was opened from — enables "Back to group" in the preview bar. */
  const [sourceGroupId, setSourceGroupId] = useState<string | null>(null);
  const [forceOpenGroups, setForceOpenGroups] = useState(false);
  const [workspaceScan, setWorkspaceScan] = useState<WorkspaceScanResult | null>(null);
  const [workspaceImportBusy, setWorkspaceImportBusy] = useState(false);
  const [pendingGroupRename, setPendingGroupRename] = useState<{
    groupId: string;
    name: string;
    reason: "create" | "rename";
    fileCount?: number;
  } | null>(null);
  const [sortingGroup, setSortingGroup] = useState(false);
  const [docImages, setDocImages] = useState<DocImageRef[]>([]);
  const [docHeadings, setDocHeadings] = useState<DocHeading[]>([]);
  const [missingPaths, setMissingPaths] = useState<Set<string>>(() => new Set());
  const [liveNotice, setLiveNotice] = useState<string | null>(null);
  const [layout, setLayout] = useState<LayoutPrefs>({
    leftWidth: 280,
    rightWidth: 300,
    leftCollapsed: false,
    rightCollapsed: false,
  });
  const previewRef = useRef<MarkdownPreviewHandle>(null);
  const layoutRef = useRef(layout);
  const contentRef = useRef(content);
  const inTauri = isTauri();

  useEffect(() => {
    layoutRef.current = layout;
  }, [layout]);

  useEffect(() => {
    contentRef.current = content;
  }, [content]);

  useEffect(() => {
    applyTheme(appearance);
    saveAppearance(appearance);
  }, [appearance]);

  useEffect(() => {
    const blockDefaultMenu = (event: Event) => {
      event.preventDefault();
    };
    document.addEventListener("contextmenu", blockDefaultMenu);
    return () => document.removeEventListener("contextmenu", blockDefaultMenu);
  }, []);

  useEffect(() => {
    if (!inTauri) {
      setError(tauriMissingMessage());
      return;
    }
    warmPreviewCache();
    void Promise.all([
      getRecentFiles(),
      getPinnedPaths(),
      getSoftBreakPaths(),
      getFileGroups(),
      getLayoutPrefs(),
    ])
      .then(([files, pins, softBreaks, fileGroups, prefs]) => {
        setRecentFiles(files);
        setPinnedPaths(pins);
        setSoftBreakPaths(softBreaks);
        setGroups(fileGroups);
        setLayout(prefs);
        // One-time boot: prefer Recent when there are no groups yet.
        if (fileGroups.length === 0 && files.length > 0) {
          setLeftTab("recent");
        }
      })
      .catch((err: unknown) => {
        console.error(err);
      });
  }, [inTauri]);

  const trackedPaths = useMemo(() => {
    const paths = [
      ...recentFiles.map((f) => f.path),
      ...pinnedPaths,
      ...groups.flatMap((g) => g.paths),
    ];
    if (activePath) {
      paths.push(activePath);
    }
    return [...new Set(paths)];
  }, [recentFiles, pinnedPaths, groups, activePath]);

  const refreshMissing = useCallback(async () => {
    if (!isTauri() || trackedPaths.length === 0) {
      setMissingPaths(new Set());
      return;
    }
    try {
      const missing = await findMissingPaths(trackedPaths);
      setMissingPaths(missing);
    } catch (err) {
      console.error(err);
    }
  }, [trackedPaths]);

  useEffect(() => {
    void refreshMissing();
    const onFocus = () => {
      void refreshMissing();
    };
    window.addEventListener("focus", onFocus);
    const interval = window.setInterval(() => {
      void refreshMissing();
    }, 8000);
    return () => {
      window.removeEventListener("focus", onFocus);
      window.clearInterval(interval);
    };
  }, [refreshMissing]);

  useEffect(() => {
    if (!liveNotice) {
      return;
    }
    const timer = window.setTimeout(() => setLiveNotice(null), 2200);
    return () => window.clearTimeout(timer);
  }, [liveNotice]);

  useEffect(() => {
    if (!inTauri || !activePath) {
      return;
    }
    let cancelled = false;
    let unwatch: (() => void) | undefined;

    void watchMarkdownFile(activePath, (event) => {
      if (cancelled) {
        return;
      }
      void (async () => {
        if (isRemoveWatchEvent(event)) {
          setContent(null);
          setError("This file was deleted on disk.");
          setMissingPaths((prev) => new Set(prev).add(activePath));
          setLiveNotice("File deleted");
          return;
        }
        if (!isModifyWatchEvent(event) && event.type !== "any") {
          return;
        }
        try {
          const text = await readMarkdown(activePath);
          if (cancelled) {
            return;
          }
          if (text !== contentRef.current) {
            setContent(text);
            setError(null);
            setMissingPaths((prev) => {
              if (!prev.has(activePath)) {
                return prev;
              }
              const next = new Set(prev);
              next.delete(activePath);
              return next;
            });
            setLiveNotice("File updated");
          }
        } catch {
          setContent(null);
          setError("This file was deleted on disk.");
          setMissingPaths((prev) => new Set(prev).add(activePath));
          setLiveNotice("File deleted");
        }
      })();
    })
      .then((fn) => {
        if (cancelled) {
          fn();
        } else {
          unwatch = fn;
        }
      })
      .catch((err: unknown) => {
        console.error("File watch failed:", err);
      });

    return () => {
      cancelled = true;
      unwatch?.();
    };
  }, [activePath, inTauri]);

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
    async (
      path: string,
      options?: { fromGroupId?: string; addToRecent?: boolean },
    ) => {
      setLoading({ active: true, label: "Opening file…" });
      setError(null);
      setDocImages([]);
      setCenterMode({ kind: "document" });
      setSourceGroupId(options?.fromGroupId ?? null);
      try {
        const text = await readMarkdown(path);
        setContent(text);
        setActivePath(path);
        setMissingPaths((prev) => {
          if (!prev.has(path)) {
            return prev;
          }
          const next = new Set(prev);
          next.delete(path);
          return next;
        });
        if (options?.addToRecent) {
          const updated = await addRecentFile(path);
          setRecentFiles(updated);
        }
        if (options?.fromGroupId) {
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
        setMissingPaths((prev) => new Set(prev).add(path));
      } finally {
        setLoading(LOADING_IDLE);
      }
    },
    [],
  );

  const handleOpen = useCallback(async () => {
    try {
      const paths = await pickMarkdownFiles();
      if (paths.length === 0) {
        return;
      }
      if (paths.length === 1) {
        await openPath(paths[0], { addToRecent: true });
        return;
      }

      const tempName = `Opened files (${paths.length})`;
      const nextGroups = await createFileGroup(tempName, paths);
      const created = nextGroups[0];
      const recent = await addRecentFiles(paths);
      setRecentFiles(recent);
      setGroups(nextGroups);
      setLeftTab("groups");
      if (created) {
        setCenterMode({ kind: "group", groupId: created.id });
        setPendingGroupRename({
          groupId: created.id,
          name: created.name,
          reason: "create",
          fileCount: paths.length,
        });
      }
      setLiveNotice(`Opened ${paths.length} files as a group`);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      setError(message);
    }
  }, [openPath]);

  const handleConfirmGroupRename = useCallback(
    async (name: string) => {
      if (!pendingGroupRename) {
        return;
      }
      const { groupId } = pendingGroupRename;
      setPendingGroupRename(null);
      if (name === pendingGroupRename.name) {
        return;
      }
      const next = await renameFileGroup(groupId, name);
      setGroups(next);
      setLiveNotice(`Group renamed to ${name}`);
    },
    [pendingGroupRename],
  );

  const handleCancelGroupRename = useCallback(() => {
    setPendingGroupRename(null);
  }, []);

  const handleClearRecent = useCallback(async () => {
    const next = await clearRecentExceptPins(pinnedPaths);
    setRecentFiles(next);
    setLiveNotice(
      pinnedPaths.length > 0
        ? "Cleared recent files (pins kept)"
        : "Cleared recent files",
    );
  }, [pinnedPaths]);

  const handleUnpinAll = useCallback(async () => {
    if (pinnedPaths.length === 0) {
      return;
    }
    const next = await clearAllPins();
    setPinnedPaths(next);
    setLiveNotice("Unpinned all files");
  }, [pinnedPaths.length]);

  const handleOpenWorkspace = useCallback(async () => {
    try {
      setError(null);
      const path = await pickWorkspaceFile();
      if (!path) {
        return;
      }
      setLoading({
        active: true,
        label: "Scanning workspace…",
        detail: "Preparing folders…",
        current: 0,
        total: 1,
        countLabel: "folders",
      });
      const scan = await scanWorkspaceMarkdown(path, {
        onProgress: ({
          current,
          total,
          folderName,
          folderFound,
          totalFound,
        }) => {
          const overall = totalFound ?? 0;
          const inFolder = folderFound ?? 0;
          const detail = folderName
            ? `${folderName} — ${inFolder} file${inFolder === 1 ? "" : "s"} here · ${overall} total`
            : `Found ${overall} markdown file${overall === 1 ? "" : "s"}`;
          setLoading({
            active: true,
            label: "Scanning workspace…",
            detail,
            current,
            total,
            countLabel: "folders",
          });
        },
      });
      setWorkspaceScan(scan);
      setLeftTab("groups");
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      setError(message);
    } finally {
      setLoading(LOADING_IDLE);
    }
  }, []);

  /**
   * Files / folders dropped on the window. One markdown file opens directly
   * (like Open); anything else is scanned and shown in the import window.
   */
  const handleDroppedPaths = useCallback(
    async (paths: string[]) => {
      if (paths.length === 0) {
        return;
      }
      if (workspaceScan || loading.active) {
        setLiveNotice("Finish the current import first");
        return;
      }
      try {
        const items = await classifyDroppedPaths(paths);
        const usable =
          items.folders.length + items.markdownFiles.length + items.workspaceFiles.length;
        if (usable === 0) {
          setLiveNotice("Drop markdown files, folders, or a .code-workspace file");
          return;
        }
        if (
          items.markdownFiles.length === 1 &&
          items.folders.length === 0 &&
          items.workspaceFiles.length === 0
        ) {
          await openPath(items.markdownFiles[0], { addToRecent: true });
          return;
        }
        setError(null);
        setLoading({ active: true, label: "Scanning dropped items…" });
        const scan = await scanDroppedItems(items, (progress) => {
          setLoading({
            active: true,
            label: progress.label,
            detail: progress.detail,
            current: progress.current,
            total: progress.total,
            countLabel: progress.total ? "documents" : undefined,
          });
        });
        if (scan.markdownPaths.length === 0) {
          setLiveNotice("No markdown files found in what you dropped");
          return;
        }
        setWorkspaceScan(scan);
        setLeftTab("groups");
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        setError(message);
      } finally {
        setLoading(LOADING_IDLE);
      }
    },
    [loading.active, openPath, workspaceScan],
  );

  const handleDroppedPathsRef = useRef(handleDroppedPaths);
  useEffect(() => {
    handleDroppedPathsRef.current = handleDroppedPaths;
  }, [handleDroppedPaths]);

  useEffect(() => {
    if (!inTauri) {
      return;
    }
    let disposed = false;
    let unlisten: (() => void) | undefined;
    void getCurrentWebview()
      .onDragDropEvent((event) => {
        const payload = event.payload;
        if (payload.type === "enter") {
          setDropActive(true);
        } else if (payload.type === "leave") {
          setDropActive(false);
        } else if (payload.type === "drop") {
          setDropActive(false);
          void handleDroppedPathsRef.current(payload.paths);
        }
      })
      .then((fn) => {
        if (disposed) {
          fn();
        } else {
          unlisten = fn;
        }
      });
    return () => {
      disposed = true;
      unlisten?.();
    };
  }, [inTauri]);

  const handleCancelWorkspaceImport = useCallback(() => {
    if (workspaceImportBusy) {
      return;
    }
    setWorkspaceScan(null);
  }, [workspaceImportBusy]);

  const handleConfirmWorkspaceImport = useCallback(
    async (choice: ImportChoice) => {
      if (!workspaceScan || workspaceScan.markdownPaths.length === 0) {
        return;
      }
      // One dropped document: open it like Open does; a group is optional.
      if (isSingleDocDrop(workspaceScan)) {
        const [docPath] = workspaceScan.markdownPaths;
        setWorkspaceScan(null);
        try {
          if (choice.mode === "new") {
            setGroups(await createFileGroup(choice.name, [docPath]));
            setLiveNotice(`Added to new group ${choice.name}`);
          } else if (choice.mode === "existing") {
            setGroups(await addPathsToGroup(choice.groupId, [docPath]));
            setLiveNotice("Added to group");
          }
        } catch (err) {
          const message = err instanceof Error ? err.message : String(err);
          setError(message);
          return;
        }
        await openPath(docPath, { addToRecent: true });
        return;
      }
      if (choice.mode === "open") {
        return;
      }
      setWorkspaceImportBusy(true);
      setLoading({ active: true, label: "Adding files to group…" });
      try {
        let next: FileGroup[];
        let groupId: string;
        if (choice.mode === "new") {
          next = await createFileGroup(
            choice.name,
            workspaceScan.markdownPaths,
          );
          groupId = next[0]?.id ?? "";
        } else {
          next = await addPathsToGroup(
            choice.groupId,
            workspaceScan.markdownPaths,
          );
          groupId = choice.groupId;
        }
        setGroups(next);
        setWorkspaceScan(null);
        setLeftTab("groups");
        if (groupId) {
          setCenterMode({ kind: "group", groupId });
        }
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        setError(message);
      } finally {
        setWorkspaceImportBusy(false);
        setLoading(LOADING_IDLE);
      }
    },
    [openPath, workspaceScan],
  );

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

  const handleRenameFile = useCallback(async (path: string) => {
    const result = await promptRenameMarkdownFile(path);
    if (!result.ok) {
      if (
        result.reason === "invalid" ||
        result.reason === "exists" ||
        result.reason === "error"
      ) {
        setLiveNotice(result.message ?? "Rename failed");
      }
      return;
    }

    const { from, to } = result;
    const [recent, pins, softBreaks, nextGroups] = await Promise.all([
      retargetRecentFile(from, to),
      retargetPinnedPath(from, to),
      retargetSoftBreakPath(from, to),
      retargetPathInGroups(from, to),
      retargetPreviewCache(from, to),
    ]);
    setRecentFiles(recent);
    setPinnedPaths(pins);
    setSoftBreakPaths(softBreaks);
    setGroups(nextGroups);
    setMissingPaths((prev) => {
      if (!prev.has(from) && !prev.has(to)) {
        return prev;
      }
      const next = new Set(prev);
      if (next.has(from)) {
        next.delete(from);
        next.add(to);
      } else {
        next.delete(to);
      }
      return next;
    });
    setActivePath((current) => (current === from ? to : current));
    setLiveNotice(`Renamed to ${fileNameFromPath(to)}`);
  }, []);

  const handleTogglePin = useCallback(async () => {
    if (!activePath) {
      return;
    }
    const next = await togglePinnedPath(activePath);
    setPinnedPaths(next);
  }, [activePath]);

  const handleToggleSoftBreaks = useCallback(async () => {
    if (!activePath) {
      return;
    }
    const next = await toggleSoftBreakPath(activePath);
    setSoftBreakPaths(next);
  }, [activePath]);

  const handleMarkRecent = useCallback(async () => {
    if (!activePath) {
      return;
    }
    const updated = await addRecentFile(activePath);
    setRecentFiles(updated);
  }, [activePath]);

  const handleExportPdf = useCallback(async () => {
    if (centerMode.kind !== "document" || content === null || !activePath) {
      setLiveNotice("Open the document preview to export");
      return;
    }
    setLoading({
      active: true,
      label: "Saving preview PDF…",
      detail: "Rendering the preview without headers…",
    });
    try {
      const result = await printMarkdownPreview({
        defaultPath: defaultPdfPath(activePath),
      });
      if (result === "saved") {
        setLiveNotice("PDF saved");
      }
    } catch (err) {
      console.error(err);
      setLiveNotice("PDF export failed");
    } finally {
      setLoading(LOADING_IDLE);
    }
  }, [activePath, centerMode.kind, content]);

  const softBreaksForActive = Boolean(
    activePath && softBreakPaths.includes(activePath),
  );
  const isMarkedRecent = Boolean(
    activePath && recentFiles.some((f) => f.path === activePath),
  );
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

  const handleCreateGroupWithPath = useCallback(async (path: string) => {
    const name = window.prompt(`New group for “${fileNameFromPath(path)}”`);
    if (!name?.trim()) {
      return;
    }
    const next = await createFileGroup(name.trim(), [path]);
    setGroups(next);
    setLeftTab("groups");
  }, []);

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

  const handleAddPathToGroup = useCallback(async (groupId: string, path: string) => {
    const next = await addPathToGroup(groupId, path);
    setGroups(next);
  }, []);

  const handleReorderGroup = useCallback(
    async (groupId: string, orderedPaths: string[]) => {
      const group = groups.find((g) => g.id === groupId);
      if (!group || orderedPaths.length === 0) {
        return;
      }
      if (group.paths.join("\0") === orderedPaths.join("\0")) {
        return;
      }
      const next = await setGroupPaths(groupId, orderedPaths);
      setGroups(next);
    },
    [groups],
  );

  const handleSortGroup = useCallback(
    async (groupId: string, by: "name" | "mtime" | "created") => {
      const group = groups.find((g) => g.id === groupId);
      if (!group || group.paths.length < 2) {
        return;
      }
      setSortingGroup(true);
      try {
        const ranked = await Promise.all(
          group.paths.map(async (path) => {
            const times = await getFileTimes(path);
            return {
              path,
              name: fileNameFromPath(path).toLowerCase(),
              mtime: times?.mtimeMs ?? 0,
              created: times?.createdMs ?? 0,
              missing: times === null,
            };
          }),
        );
        ranked.sort((a, b) => {
          if (a.missing !== b.missing) {
            return a.missing ? 1 : -1;
          }
          if (by === "name") {
            return a.name.localeCompare(b.name, undefined, { numeric: true });
          }
          const delta = by === "mtime" ? b.mtime - a.mtime : b.created - a.created;
          if (delta !== 0) {
            return delta;
          }
          return a.name.localeCompare(b.name, undefined, { numeric: true });
        });
        const next = await setGroupPaths(
          groupId,
          ranked.map((item) => item.path),
        );
        setGroups(next);
        setLiveNotice(
          by === "name"
            ? "Sorted by name"
            : by === "mtime"
              ? "Sorted by last edited"
              : "Sorted by date created",
        );
      } catch (err) {
        console.error(err);
        setLiveNotice("Could not sort this group");
      } finally {
        setSortingGroup(false);
      }
    },
    [groups],
  );

  const handleAddFilesToGroup = useCallback(async (groupId: string) => {
    try {
      const paths = await pickMarkdownFiles();
      if (paths.length === 0) {
        return;
      }
      const existing = new Set(
        groups.find((g) => g.id === groupId)?.paths ?? [],
      );
      const addedCount = paths.filter((path) => !existing.has(path)).length;
      if (addedCount === 0) {
        setLiveNotice("Those files are already in this group");
        return;
      }
      const next = await addPathsToGroup(groupId, paths);
      setGroups(next);
      setLiveNotice(
        addedCount === 1
          ? "Added 1 file to the group"
          : `Added ${addedCount} files to the group`,
      );
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      setError(message);
    }
  }, [groups]);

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

  const handleRemovePathFromGroup = useCallback(
    async (groupId: string, path: string) => {
      const next = await removePathFromGroup(groupId, path);
      setGroups(next);
    },
    [],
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
      if (sourceGroupId === groupId) {
        setSourceGroupId(null);
      }
      if (centerMode.kind === "group" && centerMode.groupId === groupId) {
        setCenterMode({ kind: "document" });
      }
    },
    [groups, centerMode, sourceGroupId],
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
  const sourceGroup =
    sourceGroupId != null
      ? groups.find((g) => g.id === sourceGroupId) ?? null
      : null;

  const leftWidth = layout.leftCollapsed ? LEFT_COLLAPSED_W : layout.leftWidth;
  const showRightPanel = Boolean(selectedGroup || activePath);
  const rightWidth = !showRightPanel
    ? 0
    : layout.rightCollapsed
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
      className={showRightPanel ? "app-shell" : "app-shell no-right"}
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
        missingPaths={missingPaths}
        theme={theme}
        onThemeChange={(next) => setAppearance((prev) => ({ ...prev, theme: next }))}
        onOpenAppearance={() => setAppearanceOpen(true)}
        onOpen={() => void handleOpen()}
        onOpenWorkspace={() => void handleOpenWorkspace()}
        onSelect={(path) => void openPath(path)}
        onRemove={(path) => void handleRemove(path)}
        onRename={(path) => void handleRenameFile(path)}
        onClearRecent={() => void handleClearRecent()}
        onUnpinAll={() => void handleUnpinAll()}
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
        <LoadingOverlay
          active={loading.active}
          label={loading.active ? loading.label : ""}
          detail={loading.active ? loading.detail : undefined}
          current={loading.active ? loading.current : undefined}
          total={loading.active ? loading.total : undefined}
          countLabel={loading.active ? loading.countLabel : undefined}
        />
        {liveNotice ? (
          <div
            className={
              liveNotice.toLowerCase().includes("deleted")
                ? "live-banner danger"
                : "live-banner"
            }
          >
            {liveNotice}
          </div>
        ) : null}
        {selectedGroup ? (
          <GroupCardsView
            groupId={selectedGroup.id}
            groupName={selectedGroup.name}
            paths={selectedGroup.paths}
            activePath={activePath}
            groups={groups}
            missingPaths={missingPaths}
            onOpen={(path) =>
              void openPath(path, { fromGroupId: selectedGroup.id })
            }
            onRemoveFromGroup={(gid, path) =>
              void handleRemovePathFromGroup(gid, path)
            }
            onAddToGroup={(gid, path) => void handleAddPathToGroup(gid, path)}
            onCreateGroupWithPath={(path) => void handleCreateGroupWithPath(path)}
            onRename={(path) => void handleRenameFile(path)}
            onReorder={(orderedPaths) =>
              void handleReorderGroup(selectedGroup.id, orderedPaths)
            }
          />
        ) : (
          <MarkdownPreview
            ref={previewRef}
            content={content}
            filePath={activePath}
            error={error}
            theme={theme}
            softBreaks={softBreaksForActive}
            onImagesChange={handleImagesChange}
            onHeadingsChange={setDocHeadings}
            backToGroup={
              sourceGroup
                ? {
                    groupName: sourceGroup.name,
                    onBack: () => {
                      setCenterMode({
                        kind: "group",
                        groupId: sourceGroup.id,
                      });
                      setLeftTab("groups");
                    },
                  }
                : null
            }
          />
        )}
      </div>

      {showRightPanel ? (
        <>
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
            softBreaks={softBreaksForActive}
            isMarkedRecent={isMarkedRecent}
            groups={groups}
            membership={membership}
            linkedDocs={linkedDocs}
            images={images}
            headings={docHeadings}
            forceOpenGroups={forceOpenGroups}
            onToggleCollapse={() =>
              void persistLayout({
                ...layout,
                rightCollapsed: !layout.rightCollapsed,
              })
            }
            onTogglePin={() => void handleTogglePin()}
            onToggleSoftBreaks={() => void handleToggleSoftBreaks()}
            onMarkRecent={() => void handleMarkRecent()}
            onAddToGroup={(id) => void handleAddToGroup(id)}
            onCreateAndAddGroup={() => void handleCreateAndAddGroup()}
            onRemoveFromGroup={(id) => void handleRemoveFromGroup(id)}
            onOpenLinked={(path) => void openPath(path)}
            onScrollToImage={(index) => previewRef.current?.scrollToImage(index)}
            onScrollToHeading={(id) => previewRef.current?.scrollToHeading(id)}
            onOpenGroup={handleSelectGroup}
            onForceOpenGroupsConsumed={() => setForceOpenGroups(false)}
            exportingPdf={loading.active && loading.label === "Saving preview PDF…"}
            onExportPdf={() => void handleExportPdf()}
            viewingGroup={Boolean(selectedGroup)}
            groupName={selectedGroup?.name ?? null}
            groupFileCount={selectedGroup?.paths.length ?? 0}
            sortingGroup={sortingGroup}
            onSortGroup={(by) =>
              selectedGroup
                ? void handleSortGroup(selectedGroup.id, by)
                : undefined
            }
            onAddFilesToGroup={() =>
              selectedGroup
                ? void handleAddFilesToGroup(selectedGroup.id)
                : undefined
            }
            onRenameGroup={() => {
              if (!selectedGroup) {
                return;
              }
              setPendingGroupRename({
                groupId: selectedGroup.id,
                name: selectedGroup.name,
                reason: "rename",
              });
            }}
          />
        </>
      ) : null}

      {dropActive ? (
        <div className="drop-overlay" aria-hidden="true">
          <div className="drop-overlay-card">
            <strong>Drop to open</strong>
            <span>Markdown files, folders, or a .code-workspace file</span>
          </div>
        </div>
      ) : null}
      <AppearanceModal
        open={appearanceOpen}
        appearance={appearance}
        onChange={setAppearance}
        onClose={() => setAppearanceOpen(false)}
      />
      <WorkspaceImportModal
        open={Boolean(workspaceScan)}
        scan={workspaceScan}
        groups={groups}
        busy={workspaceImportBusy}
        onCancel={handleCancelWorkspaceImport}
        onConfirm={(choice) => void handleConfirmWorkspaceImport(choice)}
      />

      <PromptModal
        open={Boolean(pendingGroupRename)}
        title={
          pendingGroupRename?.reason === "rename"
            ? "Rename group"
            : "Name this group"
        }
        message={
          pendingGroupRename?.reason === "create"
            ? `Created a group with ${pendingGroupRename.fileCount} files. Rename it now, or keep the temporary name.`
            : undefined
        }
        label="Group name"
        initialValue={pendingGroupRename?.name ?? ""}
        confirmLabel="Save name"
        cancelLabel={
          pendingGroupRename?.reason === "rename"
            ? "Cancel"
            : "Keep temporary name"
        }
        onConfirm={(name) => void handleConfirmGroupRename(name)}
        onCancel={handleCancelGroupRename}
      />
    </div>
  );
}

export default App;
