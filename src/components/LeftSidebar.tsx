import { useCallback, useMemo, useState, type MouseEvent } from "react";
import { ThemeToggle } from "./ThemeToggle";
import { IconPopup } from "./IconPopup";
import { ContextMenu, type ContextMenuItem } from "./ContextMenu";
import {
  ChevronIcon,
  ClockIcon,
  FolderIcon,
  NewFileIcon,
  PaletteIcon,
  PanelLeftIcon,
  PinIcon,
  PlusIcon,
} from "./icons";
import { fileNameFromPath } from "../lib/openMarkdown";
import type { FileGroup } from "../lib/groupsStore";
import type { RecentFile } from "../lib/recentStore";
import type { Theme } from "../lib/theme";
import "./LeftSidebar.css";

export type LeftTab = "recent" | "groups";
type RailPopup = "pinned" | "recent" | "groups" | null;
type RecentMenuState =
  | { kind: "file"; x: number; y: number; path: string }
  | { kind: "tab"; x: number; y: number }
  | null;

type LeftSidebarProps = {
  collapsed: boolean;
  files: RecentFile[];
  pinnedPaths: string[];
  groups: FileGroup[];
  activePath: string | null;
  activeTab: LeftTab;
  selectedGroupId: string | null;
  missingPaths: Set<string>;
  theme: Theme;
  onThemeChange: (theme: Theme) => void;
  onOpenAppearance: () => void;
  onOpen: () => void;
  onOpenWorkspace: () => void;
  onSelect: (path: string) => void;
  onRemove: (path: string) => void;
  onRename: (path: string) => void;
  onClearRecent: () => void;
  onUnpinAll: () => void;
  onTabChange: (tab: LeftTab) => void;
  onSelectGroup: (groupId: string) => void;
  onCreateGroup: () => void;
  onDeleteGroup: (groupId: string) => void;
  onToggleCollapse: () => void;
};

function PopupFileList({
  files,
  activePath,
  pinnedSet,
  missingPaths,
  onSelect,
}: {
  files: RecentFile[];
  activePath: string | null;
  pinnedSet?: Set<string>;
  missingPaths: Set<string>;
  onSelect: (path: string) => void;
}) {
  if (files.length === 0) {
    return <p className="icon-popup-empty">Nothing here yet.</p>;
  }
  return (
    <>
      {files.map((file) => {
        const missing = missingPaths.has(file.path);
        const className = [
          "icon-popup-item",
          file.path === activePath ? "active" : "",
          missing ? "missing" : "",
        ]
          .filter(Boolean)
          .join(" ");
        return (
          <button
            key={file.path}
            type="button"
            className={className}
            onClick={() => onSelect(file.path)}
            title={missing ? `Deleted — ${file.path}` : file.path}
          >
            {pinnedSet?.has(file.path) ? <PinIcon /> : <ClockIcon />}
            <span className="popup-item-label">
              {fileNameFromPath(file.path)}
              {missing ? <span className="missing-inline"> · Deleted</span> : null}
            </span>
          </button>
        );
      })}
    </>
  );
}

export function LeftSidebar({
  collapsed,
  files,
  pinnedPaths,
  groups,
  activePath,
  activeTab,
  selectedGroupId,
  missingPaths,
  theme,
  onThemeChange,
  onOpenAppearance,
  onOpen,
  onOpenWorkspace,
  onSelect,
  onRemove,
  onRename,
  onClearRecent,
  onUnpinAll,
  onTabChange,
  onSelectGroup,
  onCreateGroup,
  onDeleteGroup,
  onToggleCollapse,
}: LeftSidebarProps) {
  const [openPopup, setOpenPopup] = useState<RailPopup>(null);
  const [recentMenu, setRecentMenu] = useState<RecentMenuState>(null);
  const closePopup = useCallback(() => setOpenPopup(null), []);

  const pinnedSet = new Set(pinnedPaths);
  const pinnedFiles = pinnedPaths
    .map((path) => files.find((f) => f.path === path) ?? { path, lastOpened: 0 })
    .filter((f) => pinnedSet.has(f.path));
  const unpinnedRecentCount = files.filter((f) => !pinnedSet.has(f.path)).length;
  const hasPins = pinnedPaths.length > 0;

  const recentMenuItems = useMemo((): ContextMenuItem[] => {
    if (!recentMenu) {
      return [];
    }
    if (recentMenu.kind === "tab") {
      return [
        {
          id: "clear-recent",
          label: "Clear recent (keep pins)",
          disabled: unpinnedRecentCount === 0,
          danger: true,
        },
        {
          id: "unpin-all",
          label: "Unpin all",
          disabled: !hasPins,
        },
      ];
    }
    const missing = missingPaths.has(recentMenu.path);
    return [
      {
        id: "open",
        label: "Open",
        disabled: missing,
      },
      {
        id: "rename",
        label: "Rename…",
        disabled: missing,
      },
      {
        id: "sep-remove",
        label: "",
        separator: true,
      },
      {
        id: "remove",
        label: "Remove from recent",
        danger: true,
      },
    ];
  }, [recentMenu, missingPaths, unpinnedRecentCount, hasPins]);

  const handleRecentMenuSelect = useCallback(
    (id: string) => {
      if (!recentMenu) {
        return;
      }
      if (id === "clear-recent") {
        onClearRecent();
        return;
      }
      if (id === "unpin-all") {
        onUnpinAll();
        return;
      }
      if (recentMenu.kind !== "file") {
        return;
      }
      const path = recentMenu.path;
      if (id === "open") {
        onSelect(path);
        return;
      }
      if (id === "rename") {
        onRename(path);
        return;
      }
      if (id === "remove") {
        onRemove(path);
      }
    },
    [recentMenu, onSelect, onRename, onRemove, onClearRecent, onUnpinAll],
  );

  const openRecentFileMenu = useCallback((event: MouseEvent, path: string) => {
    event.preventDefault();
    setRecentMenu({ kind: "file", x: event.clientX, y: event.clientY, path });
  }, []);

  const openRecentTabMenu = useCallback((event: MouseEvent) => {
    event.preventDefault();
    setRecentMenu({ kind: "tab", x: event.clientX, y: event.clientY });
  }, []);

  const selectAndClose = useCallback(
    (path: string) => {
      onSelect(path);
      setOpenPopup(null);
    },
    [onSelect],
  );

  const selectGroupAndClose = useCallback(
    (groupId: string) => {
      onSelectGroup(groupId);
      setOpenPopup(null);
    },
    [onSelectGroup],
  );

  if (collapsed) {
    return (
      <aside className="left-sidebar collapsed pane">
        <button
          type="button"
          className="icon-rail-btn"
          aria-label="Expand sidebar"
          data-tooltip="Expand sidebar"
          onClick={onToggleCollapse}
        >
          <PanelLeftIcon />
        </button>

        <div className="left-rail-theme">
          <ThemeToggle theme={theme} onChange={onThemeChange} compact />
        </div>

        <button
          type="button"
          className="icon-rail-btn"
          aria-label="Appearance"
          data-tooltip="Appearance"
          onClick={onOpenAppearance}
        >
          <PaletteIcon />
        </button>

        <button
          type="button"
          className="icon-rail-btn"
          aria-label="Open MD file(s)"
          data-tooltip="Open MD file(s)"
          onClick={onOpen}
        >
          <NewFileIcon />
        </button>
        <button
          type="button"
          className="icon-rail-btn"
          aria-label="Open workspace file"
          data-tooltip="Open workspace file"
          onClick={onOpenWorkspace}
        >
          <FolderIcon />
        </button>

        <div className="left-rail-stack">
          <IconPopup
            id="pinned"
            label="Pinned documents"
            title="Pinned"
            icon={<PinIcon />}
            open={openPopup === "pinned"}
            active={pinnedFiles.some((f) => f.path === activePath)}
            onOpen={() => setOpenPopup("pinned")}
            onClose={closePopup}
          >
            <PopupFileList
              files={pinnedFiles}
              activePath={activePath}
              pinnedSet={pinnedSet}
              missingPaths={missingPaths}
              onSelect={selectAndClose}
            />
          </IconPopup>

          <IconPopup
            id="recent"
            label="Recent files"
            title="Recent"
            icon={<ClockIcon />}
            open={openPopup === "recent"}
            active={Boolean(activePath)}
            onOpen={() => setOpenPopup("recent")}
            onClose={closePopup}
            onContextMenu={openRecentTabMenu}
          >
            <PopupFileList
              files={files}
              activePath={activePath}
              pinnedSet={pinnedSet}
              missingPaths={missingPaths}
              onSelect={selectAndClose}
            />
          </IconPopup>

          <IconPopup
            id="groups"
            label="File groups"
            title="File Groups"
            icon={<FolderIcon />}
            open={openPopup === "groups"}
            active={activeTab === "groups"}
            onOpen={() => setOpenPopup("groups")}
            onClose={closePopup}
          >
            {groups.length === 0 ? (
              <p className="icon-popup-empty">No groups yet.</p>
            ) : (
              groups.map((group) => (
                <button
                  key={group.id}
                  type="button"
                  className={
                    selectedGroupId === group.id
                      ? "icon-popup-item active"
                      : "icon-popup-item"
                  }
                  onClick={() => selectGroupAndClose(group.id)}
                >
                  <FolderIcon />
                  <span className="popup-item-label">
                    {group.name}
                    <span className="popup-item-meta"> · {group.paths.length}</span>
                  </span>
                </button>
              ))
            )}
          </IconPopup>
        </div>
        <ContextMenu
          open={Boolean(recentMenu)}
          x={recentMenu?.x ?? 0}
          y={recentMenu?.y ?? 0}
          items={recentMenuItems}
          onClose={() => setRecentMenu(null)}
          onSelect={handleRecentMenuSelect}
        />
      </aside>
    );
  }

  return (
    <aside className="left-sidebar pane">
      <div className="sidebar-header">
        <div className="sidebar-title-row">
          <h1>Markdown Viewer</h1>
          <button
            type="button"
            className="sidebar-icon-btn"
            aria-label="Collapse sidebar"
            title="Collapse sidebar"
            onClick={onToggleCollapse}
          >
            <PanelLeftIcon />
          </button>
        </div>
        <div className="sidebar-controls">
          <div className="sidebar-theme-row">
            <ThemeToggle theme={theme} onChange={onThemeChange} />
            <button
              type="button"
              className="sidebar-icon-btn sidebar-appearance-btn"
              aria-label="Appearance"
              title="Appearance"
              onClick={onOpenAppearance}
            >
              <PaletteIcon />
            </button>
          </div>
          <div className="open-button-stack">
            <button type="button" className="open-button" onClick={onOpen}>
              <NewFileIcon />
              Open MD file(s)
            </button>
            <button
              type="button"
              className="open-button"
              onClick={onOpenWorkspace}
            >
              <FolderIcon />
              Open Workspace file
            </button>
          </div>
        </div>
      </div>

      <div className="sidebar-tabs" role="tablist" aria-label="Sidebar views">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "groups"}
          className={activeTab === "groups" ? "sidebar-tab active" : "sidebar-tab"}
          onClick={() => onTabChange("groups")}
        >
          File Groups
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "recent"}
          className={activeTab === "recent" ? "sidebar-tab active" : "sidebar-tab"}
          onClick={() => onTabChange("recent")}
          onContextMenu={openRecentTabMenu}
        >
          Recent Files
        </button>
      </div>

      {activeTab === "recent" ? (
        <div className="sidebar-list-pane">
          {files.length === 0 ? (
            <p className="sidebar-empty">No recent files yet.</p>
          ) : (
            <ul className="recent-list">
              {files.map((file) => {
                const active = file.path === activePath;
                const pinned = pinnedSet.has(file.path);
                const missing = missingPaths.has(file.path);
                const itemClass = [
                  "recent-item",
                  active ? "active" : "",
                  missing ? "missing" : "",
                ]
                  .filter(Boolean)
                  .join(" ");
                return (
                  <li key={file.path} className={itemClass}>
                    <button
                      type="button"
                      className="recent-main"
                      onClick={() => onSelect(file.path)}
                      onContextMenu={(event) => openRecentFileMenu(event, file.path)}
                      title={missing ? `Deleted — ${file.path}` : file.path}
                    >
                      <span className="recent-name-row">
                        {pinned ? <PinIcon className="recent-pin" /> : null}
                        <span className="recent-name">
                          {fileNameFromPath(file.path)}
                        </span>
                        {missing ? (
                          <span className="missing-badge">Deleted</span>
                        ) : null}
                      </span>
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
        </div>
      ) : (
        <div className="groups-pane">
          <div className="groups-toolbar">
            <button type="button" className="groups-add-btn" onClick={onCreateGroup}>
              <PlusIcon />
              New group
            </button>
          </div>
          {groups.length === 0 ? (
            <p className="sidebar-empty">No file groups yet.</p>
          ) : (
            <ul className="groups-list">
              {groups.map((group) => {
                const selected = group.id === selectedGroupId;
                return (
                  <li key={group.id} className={selected ? "group-item selected" : "group-item"}>
                    <button
                      type="button"
                      className="group-main"
                      onClick={() => onSelectGroup(group.id)}
                    >
                      <FolderIcon className="group-item-icon" />
                      <span className="group-item-text">
                        <span className="group-item-name">{group.name}</span>
                        <span className="group-item-count">
                          {group.paths.length} file{group.paths.length === 1 ? "" : "s"}
                        </span>
                      </span>
                      <ChevronIcon className="group-item-chevron" />
                    </button>
                    <button
                      type="button"
                      className="recent-remove"
                      aria-label={`Delete group ${group.name}`}
                      onClick={() => onDeleteGroup(group.id)}
                    >
                      ×
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}

      <ContextMenu
        open={Boolean(recentMenu)}
        x={recentMenu?.x ?? 0}
        y={recentMenu?.y ?? 0}
        items={recentMenuItems}
        onClose={() => setRecentMenu(null)}
        onSelect={handleRecentMenuSelect}
      />
    </aside>
  );
}
