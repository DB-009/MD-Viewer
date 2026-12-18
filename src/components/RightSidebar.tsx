import { useEffect, useState } from "react";
import { Accordion } from "./Accordion";
import {
  ClockIcon,
  FolderIcon,
  ImageIcon,
  LineBreakIcon,
  LinkIcon,
  PanelRightIcon,
  PinIcon,
  PlusIcon,
  PrintIcon,
  RenameIcon,
  SortIcon,
} from "./icons";
import { fileNameFromPath } from "../lib/openMarkdown";
import type { FileGroup } from "../lib/groupsStore";
import type { DocImageRef, LinkedDocRef } from "../lib/parseDocMeta";
import type { DocHeading } from "./MarkdownPreview";
import "./RightSidebar.css";

type RightSidebarProps = {
  collapsed: boolean;
  hasDocument: boolean;
  activePath: string | null;
  pinned: boolean;
  softBreaks: boolean;
  isMarkedRecent: boolean;
  groups: FileGroup[];
  membership: FileGroup[];
  linkedDocs: LinkedDocRef[];
  images: DocImageRef[];
  headings: DocHeading[];
  forceOpenGroups: boolean;
  onToggleCollapse: () => void;
  onTogglePin: () => void;
  onToggleSoftBreaks: () => void;
  onMarkRecent: () => void;
  onAddToGroup: (groupId: string) => void;
  onCreateAndAddGroup: () => void;
  onRemoveFromGroup: (groupId: string) => void;
  onOpenLinked: (path: string) => void;
  onScrollToImage: (index: number) => void;
  onScrollToHeading: (id: string) => void;
  onOpenGroup: (groupId: string) => void;
  onForceOpenGroupsConsumed: () => void;
  exportingPdf: boolean;
  onExportPdf: () => void;
  viewingGroup?: boolean;
  groupName?: string | null;
  groupFileCount?: number;
  sortingGroup?: boolean;
  onSortGroup?: (by: "name" | "mtime" | "created") => void;
  onAddFilesToGroup?: () => void;
  onRenameGroup?: () => void;
};

export function RightSidebar({
  collapsed,
  hasDocument,
  activePath,
  pinned,
  softBreaks,
  isMarkedRecent,
  groups,
  membership,
  linkedDocs,
  images,
  headings,
  forceOpenGroups,
  onToggleCollapse,
  onTogglePin,
  onToggleSoftBreaks,
  onMarkRecent,
  onAddToGroup,
  onCreateAndAddGroup,
  onRemoveFromGroup,
  onOpenLinked,
  onScrollToImage,
  onScrollToHeading,
  onOpenGroup,
  onForceOpenGroupsConsumed,
  exportingPdf,
  onExportPdf,
  viewingGroup = false,
  groupName = null,
  groupFileCount = 0,
  sortingGroup = false,
  onSortGroup,
  onAddFilesToGroup,
  onRenameGroup,
}: RightSidebarProps) {
  const [openSections, setOpenSections] = useState<Record<string, boolean>>({
    groups: false,
    outline: false,
    linked: false,
    images: false,
  });
  const [addMenuOpen, setAddMenuOpen] = useState(false);
  const [sortMenuOpen, setSortMenuOpen] = useState(false);

  useEffect(() => {
    if (forceOpenGroups) {
      setOpenSections((prev) => ({ ...prev, groups: true }));
      onForceOpenGroupsConsumed();
    }
  }, [forceOpenGroups, onForceOpenGroupsConsumed]);

  const toggle = (key: string) => {
    setOpenSections((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  if (collapsed) {
    return (
      <aside className="right-sidebar collapsed pane">
        <button
          type="button"
          className="sidebar-icon-btn"
          aria-label="Expand document panel"
          title="Expand document panel"
          onClick={onToggleCollapse}
        >
          <PanelRightIcon />
        </button>
      </aside>
    );
  }

  return (
    <aside className="right-sidebar pane">
      <div className="right-header">
        <h2>{viewingGroup ? "Group" : "Document"}</h2>
        <button
          type="button"
          className="sidebar-icon-btn"
          aria-label="Collapse document panel"
          title="Collapse document panel"
          onClick={onToggleCollapse}
        >
          <PanelRightIcon />
        </button>
      </div>

      {viewingGroup ? (
        <div className="right-body">
          <p className="right-empty">
            {groupName ? (
              <>
                <strong>{groupName}</strong>
                <br />
                {groupFileCount} document{groupFileCount === 1 ? "" : "s"}
              </>
            ) : (
              "File group"
            )}
          </p>
          <div className="right-actions">
            <div className="add-group-wrap">
              <button
                type="button"
                className={sortMenuOpen ? "right-action-btn active" : "right-action-btn"}
                disabled={sortingGroup || groupFileCount < 2}
                aria-expanded={sortMenuOpen}
                onClick={() => setSortMenuOpen((open) => !open)}
                title="Run a one-time sort. Dragging a card afterward keeps your custom order."
              >
                <SortIcon />
                {sortingGroup ? "Sorting…" : "Sort group"}
              </button>
              {sortMenuOpen ? (
                <div className="add-group-menu">
                  <button
                    type="button"
                    className="add-group-item"
                    onClick={() => {
                      setSortMenuOpen(false);
                      onSortGroup?.("name");
                    }}
                  >
                    By name
                  </button>
                  <button
                    type="button"
                    className="add-group-item"
                    onClick={() => {
                      setSortMenuOpen(false);
                      onSortGroup?.("mtime");
                    }}
                  >
                    By last edited
                  </button>
                  <button
                    type="button"
                    className="add-group-item"
                    onClick={() => {
                      setSortMenuOpen(false);
                      onSortGroup?.("created");
                    }}
                  >
                    By date created
                  </button>
                </div>
              ) : null}
            </div>
            <button
              type="button"
              className="right-action-btn"
              onClick={() => onRenameGroup?.()}
              title="Rename this file group"
            >
              <RenameIcon />
              Rename group
            </button>
            <button
              type="button"
              className="right-action-btn"
              onClick={() => onAddFilesToGroup?.()}
              title="Pick markdown files to add to this group"
            >
              <PlusIcon />
              Add files to this group
            </button>
          </div>
        </div>
      ) : !hasDocument || !activePath ? (
        <p className="right-empty">Open a document to see actions and details.</p>
      ) : (
        <div className="right-body">
          <div className="right-actions">
            <button
              type="button"
              className="right-action-btn"
              disabled={exportingPdf}
              title="Save the rendered preview as a PDF (no print dialog; no page headers/footers)"
              aria-busy={exportingPdf}
              onClick={onExportPdf}
            >
              <PrintIcon />
              {exportingPdf ? "Saving PDF…" : "Export as PDF"}
            </button>

            <button
              type="button"
              className={
                softBreaks ? "right-action-btn active" : "right-action-btn"
              }
              title={
                softBreaks
                  ? "This document: single newlines render as line breaks. Click to use standard Markdown."
                  : "This document: standard Markdown (single newlines become spaces). Click to break on every newline."
              }
              aria-pressed={softBreaks}
              onClick={onToggleSoftBreaks}
            >
              <LineBreakIcon />
              Break on every newline
            </button>

            <button
              type="button"
              className={
                isMarkedRecent ? "right-action-btn active" : "right-action-btn"
              }
              title="Move this document to the top of the Recent list"
              onClick={onMarkRecent}
            >
              <ClockIcon />
              Mark as recent
            </button>

            <button
              type="button"
              className={pinned ? "right-action-btn active" : "right-action-btn"}
              onClick={onTogglePin}
            >
              <PinIcon />
              {pinned ? "Unpin document" : "Pin document"}
            </button>

            <div className="add-group-wrap">
              <button
                type="button"
                className={addMenuOpen ? "right-action-btn active" : "right-action-btn"}
                onClick={() => setAddMenuOpen((v) => !v)}
              >
                <PlusIcon />
                Add to group
              </button>
              {addMenuOpen ? (
                <div className="add-group-menu">
                  <button
                    type="button"
                    className="add-group-option"
                    onClick={() => {
                      onCreateAndAddGroup();
                      setAddMenuOpen(false);
                    }}
                  >
                    <PlusIcon />
                    Create new group…
                  </button>
                  {groups.length === 0 ? (
                    <p className="add-group-empty">No existing groups.</p>
                  ) : (
                    groups.map((group) => {
                      const already = group.paths.includes(activePath);
                      return (
                        <button
                          key={group.id}
                          type="button"
                          className="add-group-option"
                          disabled={already}
                          onClick={() => {
                            onAddToGroup(group.id);
                            setAddMenuOpen(false);
                            setOpenSections((prev) => ({ ...prev, groups: true }));
                          }}
                        >
                          <FolderIcon />
                          <span>
                            {group.name}
                            {already ? " (already in)" : ""}
                          </span>
                        </button>
                      );
                    })
                  )}
                </div>
              ) : null}
            </div>
          </div>

          <div className="right-accordions">
            <Accordion
              id="doc-groups"
              title="In groups"
              count={membership.length}
              open={openSections.groups}
              onToggle={() => toggle("groups")}
            >
              {membership.map((group) => (
                <div key={group.id} className="right-row">
                  <button
                    type="button"
                    className="right-row-main"
                    onClick={() => onOpenGroup(group.id)}
                  >
                    <FolderIcon />
                    <span>{group.name}</span>
                  </button>
                  <button
                    type="button"
                    className="right-row-x"
                    aria-label={`Remove from ${group.name}`}
                    onClick={() => onRemoveFromGroup(group.id)}
                  >
                    ×
                  </button>
                </div>
              ))}
            </Accordion>

            <Accordion
              id="doc-outline"
              title="On this page"
              count={headings.length}
              open={openSections.outline}
              onToggle={() => toggle("outline")}
            >
              <nav className="right-outline" aria-label="On this page">
                {headings.map((h) => (
                  <button
                    key={h.id}
                    type="button"
                    className={`right-outline-item level-${h.level}`}
                    title={h.text}
                    onClick={() => onScrollToHeading(h.id)}
                  >
                    {h.text}
                  </button>
                ))}
              </nav>
            </Accordion>

            <Accordion
              id="doc-linked"
              title="Linked documents"
              count={linkedDocs.length}
              open={openSections.linked}
              onToggle={() => toggle("linked")}
            >
              {linkedDocs.map((doc) => (
                <button
                  key={doc.absolutePath}
                  type="button"
                  className="right-link-item"
                  title={doc.absolutePath}
                  onClick={() => onOpenLinked(doc.absolutePath)}
                >
                  <LinkIcon />
                  <span className="right-link-text">
                    <span className="right-link-label">{doc.label}</span>
                    <span className="right-link-path">
                      {fileNameFromPath(doc.absolutePath)}
                    </span>
                  </span>
                </button>
              ))}
            </Accordion>

            <Accordion
              id="doc-images"
              title="Images"
              count={images.length}
              open={openSections.images}
              onToggle={() => toggle("images")}
            >
              <div className="right-thumbs">
                {images.map((img) => (
                  <button
                    key={img.index}
                    type="button"
                    className="right-thumb"
                    title={img.alt || img.rawSrc}
                    onClick={() => onScrollToImage(img.index)}
                  >
                    {img.resolvedSrc ? (
                      <img
                        src={img.resolvedSrc}
                        alt={img.alt || ""}
                        loading="eager"
                        decoding="async"
                        onError={(event) => {
                          event.currentTarget.classList.add("img-broken");
                        }}
                      />
                    ) : (
                      <span className="right-thumb-fallback">
                        <ImageIcon />
                      </span>
                    )}
                  </button>
                ))}
              </div>
            </Accordion>
          </div>
        </div>
      )}
    </aside>
  );
}
