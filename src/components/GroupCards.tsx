import { useCallback, useEffect, useMemo, useState } from "react";
import { fileNameFromPath, readMarkdown } from "../lib/openMarkdown";
import { extractDocTitle } from "../lib/parseDocMeta";
import { pathExists } from "../lib/fileStatus";
import type { FileGroup } from "../lib/groupsStore";
import { ConfirmModal } from "./ConfirmModal";
import { ContextMenu, type ContextMenuItem } from "./ContextMenu";
import { DocPagePreview } from "./DocPagePreview";
import { DocIcon } from "./icons";
import "./GroupCards.css";

export type GroupCardInfo = {
  path: string;
  title: string;
  content: string | null;
  missing: boolean;
};

type GroupCardsViewProps = {
  groupId: string;
  groupName: string;
  paths: string[];
  activePath: string | null;
  groups: FileGroup[];
  missingPaths: Set<string>;
  onOpen: (path: string) => void;
  onBack: () => void;
  onRemoveFromGroup: (groupId: string, path: string) => void;
  onAddToGroup: (groupId: string, path: string) => void;
  onCreateGroupWithPath: (path: string) => void;
};

async function loadCard(
  path: string,
  knownMissing: Set<string>,
): Promise<GroupCardInfo> {
  const missing =
    knownMissing.has(path) || !(await pathExists(path));
  if (missing) {
    return {
      path,
      title: fileNameFromPath(path),
      content: null,
      missing: true,
    };
  }
  try {
    const content = await readMarkdown(path);
    return {
      path,
      title: extractDocTitle(content, fileNameFromPath(path)),
      content,
      missing: false,
    };
  } catch {
    return {
      path,
      title: fileNameFromPath(path),
      content: null,
      missing: true,
    };
  }
}

type MenuState = {
  x: number;
  y: number;
  path: string;
} | null;

type ConfirmState = {
  path: string;
} | null;

export function GroupCardsView({
  groupId,
  groupName,
  paths,
  activePath,
  groups,
  missingPaths,
  onOpen,
  onBack,
  onRemoveFromGroup,
  onAddToGroup,
  onCreateGroupWithPath,
}: GroupCardsViewProps) {
  const [cards, setCards] = useState<GroupCardInfo[]>([]);
  const [loading, setLoading] = useState(true);
  const [menu, setMenu] = useState<MenuState>(null);
  const [confirmRemove, setConfirmRemove] = useState<ConfirmState>(null);

  const missingKey = paths.map((p) => (missingPaths.has(p) ? "1" : "0")).join("");

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    void Promise.all(paths.map((path) => loadCard(path, missingPaths))).then(
      (next) => {
        if (!cancelled) {
          setCards(next);
          setLoading(false);
        }
      },
    );
    return () => {
      cancelled = true;
    };
    // missingKey captures missingPaths for these group paths without Set identity churn
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paths, missingKey]);

  const menuItems = useMemo((): ContextMenuItem[] => {
    if (!menu) {
      return [];
    }
    const otherGroups = groups.filter((g) => g.id !== groupId);
    const addChildren: ContextMenuItem[] = [
      ...otherGroups.map((g) => ({
        id: `add:${g.id}`,
        label: g.name,
        disabled: g.paths.includes(menu.path),
      })),
      {
        id: "sep-create",
        label: "",
        separator: true,
      },
      {
        id: "add:new",
        label: "Create new group…",
      },
    ];

    return [
      {
        id: "open",
        label: "Open",
        disabled: missingPaths.has(menu.path),
      },
      {
        id: "add-submenu",
        label: "Add to group",
        children: addChildren,
      },
      {
        id: "sep-remove",
        label: "",
        separator: true,
      },
      {
        id: "remove",
        label: "Remove from this group",
        danger: true,
      },
    ];
  }, [menu, groups, groupId, missingPaths]);

  const handleMenuSelect = useCallback(
    (id: string) => {
      if (!menu) {
        return;
      }
      const path = menu.path;
      if (id === "open") {
        onOpen(path);
        return;
      }
      if (id === "remove") {
        setConfirmRemove({ path });
        return;
      }
      if (id === "add:new") {
        onCreateGroupWithPath(path);
        return;
      }
      if (id.startsWith("add:")) {
        const targetId = id.slice(4);
        onAddToGroup(targetId, path);
      }
    },
    [menu, onOpen, onAddToGroup, onCreateGroupWithPath],
  );

  return (
    <section className="group-cards pane">
      <header className="group-cards-header">
        <button type="button" className="group-cards-back" onClick={onBack}>
          ← Groups
        </button>
        <div className="group-cards-title-wrap">
          <h2>{groupName}</h2>
          <span>
            {paths.length} document{paths.length === 1 ? "" : "s"}
          </span>
        </div>
      </header>

      {loading ? (
        <p className="group-cards-status">Loading previews…</p>
      ) : paths.length === 0 ? (
        <p className="group-cards-status">This group has no documents yet.</p>
      ) : (
        <div className="group-cards-grid">
          {cards.map((card) => {
            const active = card.path === activePath;
            const missing = card.missing || missingPaths.has(card.path);
            const className = [
              "group-card",
              active ? "active" : "",
              missing ? "missing" : "",
            ]
              .filter(Boolean)
              .join(" ");
            return (
              <button
                key={card.path}
                type="button"
                className={className}
                onClick={() => {
                  if (!missing) {
                    onOpen(card.path);
                  }
                }}
                onContextMenu={(event) => {
                  event.preventDefault();
                  setMenu({ x: event.clientX, y: event.clientY, path: card.path });
                }}
                title={
                  missing
                    ? `Deleted — ${card.path}`
                    : `${card.path}\nRight-click for more actions`
                }
              >
                <div className="group-card-thumb">
                  {missing ? (
                    <div className="group-card-fallback missing">
                      <DocIcon />
                      <span>File deleted</span>
                    </div>
                  ) : card.content ? (
                    <DocPagePreview content={card.content} filePath={card.path} />
                  ) : (
                    <div className="group-card-fallback">
                      <DocIcon />
                      <span>{fileNameFromPath(card.path)}</span>
                    </div>
                  )}
                </div>
                <div className="group-card-meta">
                  <span className="group-card-name">{card.title}</span>
                  <span className="group-card-file">
                    <DocIcon className="group-card-file-icon" />
                    {fileNameFromPath(card.path)}
                  </span>
                  {missing ? (
                    <span className="group-card-missing-badge">Deleted</span>
                  ) : null}
                </div>
              </button>
            );
          })}
        </div>
      )}

      <ContextMenu
        open={Boolean(menu)}
        x={menu?.x ?? 0}
        y={menu?.y ?? 0}
        items={menuItems}
        onClose={() => setMenu(null)}
        onSelect={handleMenuSelect}
      />

      <ConfirmModal
        open={Boolean(confirmRemove)}
        title="Remove from group"
        danger
        confirmLabel="Remove"
        message={
          confirmRemove ? (
            <>
              Remove <strong>{fileNameFromPath(confirmRemove.path)}</strong> from{" "}
              <strong>{groupName}</strong>?
            </>
          ) : null
        }
        onCancel={() => setConfirmRemove(null)}
        onConfirm={() => {
          if (confirmRemove) {
            onRemoveFromGroup(groupId, confirmRemove.path);
          }
          setConfirmRemove(null);
        }}
      />
    </section>
  );
}
