import { useEffect, useId, useState } from "react";
import { createPortal } from "react-dom";
import type { FileGroup } from "../lib/groupsStore";
import type { WorkspaceScanResult } from "../lib/workspaceScan";
import { fileNameFromPath } from "../lib/openMarkdown";
import "./WorkspaceImportModal.css";

type Mode = "new" | "existing";

/** "open": a single dropped document opened without adding it to a group. */
export type ImportChoice =
  | { mode: "new"; name: string }
  | { mode: "existing"; groupId: string }
  | { mode: "open" };

/** A drop that found exactly one document: grouping is optional. */
export function isSingleDocDrop(scan: WorkspaceScanResult | null): boolean {
  return scan?.source === "drop" && scan.markdownPaths.length === 1;
}

type WorkspaceImportModalProps = {
  open: boolean;
  scan: WorkspaceScanResult | null;
  groups: FileGroup[];
  busy?: boolean;
  onCancel: () => void;
  onConfirm: (choice: ImportChoice) => void;
};

export function WorkspaceImportModal({
  open,
  scan,
  groups,
  busy = false,
  onCancel,
  onConfirm,
}: WorkspaceImportModalProps) {
  const titleId = useId();
  const [mode, setMode] = useState<Mode>("new");
  const [newName, setNewName] = useState("");
  const [groupId, setGroupId] = useState("");
  const [addToGroup, setAddToGroup] = useState(false);

  useEffect(() => {
    if (!open || !scan) {
      return;
    }
    setMode("new");
    setNewName(scan.workspaceName);
    setGroupId(groups[0]?.id ?? "");
    setAddToGroup(false);
  }, [open, scan, groups]);

  useEffect(() => {
    if (!open) {
      return;
    }
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !busy) {
        onCancel();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, busy, onCancel]);

  if (!open || !scan) {
    return null;
  }

  const singleDoc = isSingleDocDrop(scan);
  const choosingGroup = !singleDoc || addToGroup;
  const canSubmit =
    !busy &&
    scan.markdownPaths.length > 0 &&
    (!choosingGroup || (mode === "new" ? newName.trim().length > 0 : Boolean(groupId)));

  const previewPaths = scan.markdownPaths.slice(0, 8);

  return createPortal(
    <div
      className="workspace-modal-backdrop"
      role="presentation"
      onMouseDown={() => {
        if (!busy) {
          onCancel();
        }
      }}
    >
      <div
        className="workspace-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onMouseDown={(event) => event.stopPropagation()}
      >
        <h2 id={titleId}>
          {singleDoc
            ? "Open dropped document"
            : scan.source === "drop"
              ? "Import dropped files"
              : "Import workspace files"}
        </h2>
        <p className="workspace-modal-summary">
          Found <strong>{scan.markdownPaths.length}</strong> markdown file
          {scan.markdownPaths.length === 1 ? "" : "s"}
          {scan.rootFolders.length > 0 ? (
            <>
              {" "}across <strong>{scan.rootFolders.length}</strong> folder
              {scan.rootFolders.length === 1 ? "" : "s"}
            </>
          ) : null}
          {scan.source === "drop" ? "." : (
            <>
              {" "}in <strong>{scan.workspaceName}</strong>.
            </>
          )}
        </p>

        {scan.imageStats && scan.imageStats.referenced > 0 ? (
          <p
            className={
              scan.imageStats.missing > 0
                ? "workspace-modal-images has-missing"
                : "workspace-modal-images"
            }
            title={
              scan.imageStats.docsWithMissing.length > 0
                ? `Missing images in:\n${scan.imageStats.docsWithMissing.map(fileNameFromPath).join("\n")}`
                : undefined
            }
          >
            <strong>{scan.imageStats.found}</strong> of {scan.imageStats.referenced} linked image
            {scan.imageStats.referenced === 1 ? "" : "s"} found
            {scan.imageStats.missing > 0 ? (
              <>
                {" "}· <strong>{scan.imageStats.missing}</strong> missing in{" "}
                {scan.imageStats.docsWithMissing.length} document
                {scan.imageStats.docsWithMissing.length === 1 ? "" : "s"}
              </>
            ) : null}
          </p>
        ) : null}

        {scan.markdownPaths.length === 0 ? (
          <p className="workspace-modal-empty">No markdown files were found.</p>
        ) : (
          <ul className="workspace-modal-preview">
            {previewPaths.map((path) => (
              <li key={path} title={path}>
                {fileNameFromPath(path)}
              </li>
            ))}
            {scan.markdownPaths.length > previewPaths.length ? (
              <li className="workspace-modal-more">
                +{scan.markdownPaths.length - previewPaths.length} more
              </li>
            ) : null}
          </ul>
        )}

        {singleDoc ? (
          <label className="workspace-modal-option workspace-modal-checkbox">
            <input
              type="checkbox"
              checked={addToGroup}
              onChange={(event) => setAddToGroup(event.target.checked)}
              disabled={busy}
            />
            <span>Also add it to a file group</span>
          </label>
        ) : null}

        {choosingGroup ? (
          <fieldset className="workspace-modal-choice" disabled={busy || scan.markdownPaths.length === 0}>
            <legend>Add files to</legend>
            <label className="workspace-modal-option">
              <input
                type="radio"
                name="workspace-import-mode"
                checked={mode === "new"}
                onChange={() => setMode("new")}
              />
              <span>Create new group</span>
            </label>
            {mode === "new" ? (
              <input
                type="text"
                className="workspace-modal-input"
                value={newName}
                onChange={(event) => setNewName(event.target.value)}
                placeholder="Group name"
                autoFocus
              />
            ) : null}

            <label className="workspace-modal-option">
              <input
                type="radio"
                name="workspace-import-mode"
                checked={mode === "existing"}
                onChange={() => setMode("existing")}
                disabled={groups.length === 0}
              />
              <span>Existing group</span>
            </label>
            {mode === "existing" ? (
              groups.length === 0 ? (
                <p className="workspace-modal-hint">No groups yet — create a new one.</p>
              ) : (
                <select
                  className="workspace-modal-select"
                  value={groupId}
                  onChange={(event) => setGroupId(event.target.value)}
                >
                  {groups.map((group) => (
                    <option key={group.id} value={group.id}>
                      {group.name} ({group.paths.length})
                    </option>
                  ))}
                </select>
              )
            ) : null}
          </fieldset>
        ) : null}

        <div className="workspace-modal-actions">
          <button
            type="button"
            className="workspace-modal-cancel"
            onClick={onCancel}
            disabled={busy}
          >
            Cancel
          </button>
          <button
            type="button"
            className="workspace-modal-confirm"
            disabled={!canSubmit}
            onClick={() => {
              if (!choosingGroup) {
                onConfirm({ mode: "open" });
              } else if (mode === "new") {
                onConfirm({ mode: "new", name: newName.trim() });
              } else if (groupId) {
                onConfirm({ mode: "existing", groupId });
              }
            }}
          >
            {busy
              ? "Importing…"
              : singleDoc
                ? addToGroup
                  ? "Open & add to group"
                  : "Open document"
                : "Add to group"}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
