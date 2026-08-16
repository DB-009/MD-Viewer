import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type MouseEvent,
} from "react";
import { fileNameFromPath, readMarkdown } from "../lib/openMarkdown";
import { extractDocTitle } from "../lib/parseDocMeta";
import {
  getCachedPreview,
  getFileMtimeMs,
  getSessionPreview,
  setCachedPreview,
  setSessionPreview,
} from "../lib/previewCache";
import { useInView } from "../lib/useInView";
import type { FileGroup } from "../lib/groupsStore";
import { ConfirmModal } from "./ConfirmModal";
import { ContextMenu, type ContextMenuItem } from "./ContextMenu";
import { DocPagePreview, firstPageMarkdown } from "./DocPagePreview";
import { DocIcon } from "./icons";
import "./GroupCards.css";

const LOAD_CONCURRENCY = 8;
const CARD_NAME_MAX_CHARS = 27;

function displayCardFileName(path: string): string {
  const name = fileNameFromPath(path);
  if (name.length <= CARD_NAME_MAX_CHARS) return name;
  return `${name.slice(0, CARD_NAME_MAX_CHARS)}...`;
}

export type GroupCardInfo = {
  path: string;
  title: string;
  content: string | null;
  missing: boolean;
  status: "pending" | "ready" | "missing";
};

type GroupCardsViewProps = {
  groupId: string;
  groupName: string;
  paths: string[];
  activePath: string | null;
  groups: FileGroup[];
  missingPaths: Set<string>;
  onOpen: (path: string) => void;
  onRemoveFromGroup: (groupId: string, path: string) => void;
  onAddToGroup: (groupId: string, path: string) => void;
  onCreateGroupWithPath: (path: string) => void;
  onRename: (path: string) => void;
};

function pendingCard(path: string): GroupCardInfo {
  return {
    path,
    title: fileNameFromPath(path),
    content: null,
    missing: false,
    status: "pending",
  };
}

function missingCard(path: string): GroupCardInfo {
  return {
    path,
    title: fileNameFromPath(path),
    content: null,
    missing: true,
    status: "missing",
  };
}

function seedCards(paths: string[]): GroupCardInfo[] {
  return paths.map((path) => {
    const session = getSessionPreview(path);
    if (session) {
      return {
        path: session.path,
        title: session.title,
        content: session.content,
        missing: session.missing,
        status: session.status,
      };
    }
    return pendingCard(path);
  });
}

function remember(card: GroupCardInfo, mtimeMs: number | null = null): void {
  if (card.status === "pending") {
    return;
  }
  setSessionPreview({
    path: card.path,
    title: card.title,
    content: card.content,
    missing: card.missing,
    status: card.status,
    mtimeMs,
  });
}

async function loadCard(
  path: string,
  knownMissing: Set<string>,
): Promise<GroupCardInfo> {
  if (knownMissing.has(path)) {
    const card = missingCard(path);
    remember(card, null);
    return card;
  }

  const mtimeMs = await getFileMtimeMs(path);
  if (mtimeMs === null) {
    // stat failed — still try reading; don't treat as deleted yet
    try {
      const raw = await readMarkdown(path);
      const preview = firstPageMarkdown(raw);
      const title = extractDocTitle(raw, fileNameFromPath(path));
      const card: GroupCardInfo = {
        path,
        title,
        content: preview,
        missing: false,
        status: "ready",
      };
      remember(card, null);
      return card;
    } catch {
      const card = missingCard(path);
      remember(card, null);
      return card;
    }
  }

  try {
    const cached = await getCachedPreview(path, mtimeMs);
    if (cached) {
      const card: GroupCardInfo = {
        path,
        title: cached.title,
        content: cached.preview,
        missing: false,
        status: "ready",
      };
      remember(card, mtimeMs);
      return card;
    }

    const raw = await readMarkdown(path);
    const preview = firstPageMarkdown(raw);
    const title = extractDocTitle(raw, fileNameFromPath(path));
    void setCachedPreview(path, { mtimeMs, title, preview });
    const card: GroupCardInfo = {
      path,
      title,
      content: preview,
      missing: false,
      status: "ready",
    };
    remember(card, mtimeMs);
    return card;
  } catch {
    const card = missingCard(path);
    remember(card, mtimeMs);
    return card;
  }
}

async function mapPool(
  items: string[],
  concurrency: number,
  worker: (path: string) => Promise<GroupCardInfo>,
  onItemDone: (result: GroupCardInfo) => void,
  isCancelled: () => boolean,
): Promise<void> {
  if (items.length === 0) {
    return;
  }
  let nextIndex = 0;
  const runners = Array.from(
    { length: Math.min(concurrency, items.length) },
    async () => {
      while (!isCancelled() && nextIndex < items.length) {
        const index = nextIndex;
        nextIndex += 1;
        const result = await worker(items[index]);
        if (isCancelled()) {
          return;
        }
        onItemDone(result);
      }
    },
  );
  await Promise.all(runners);
}

type MenuState = {
  x: number;
  y: number;
  path: string;
} | null;

type ConfirmState = {
  path: string;
} | null;

function DocumentSkeleton() {
  return (
    <div className="group-card-doc-skeleton" aria-hidden="true">
      <div className="group-card-doc-skeleton-sheet">
        <span className="sk-title" />
        <span className="sk-rule" />
        <span className="sk-line" />
        <span className="sk-line" />
        <span className="sk-line short" />
        <span className="sk-line" />
        <span className="sk-line med" />
        <span className="sk-line" />
        <span className="sk-line short" />
        <span className="sk-line" />
        <span className="sk-line med" />
      </div>
    </div>
  );
}

type GroupCardProps = {
  card: GroupCardInfo;
  active: boolean;
  knownMissing: boolean;
  scrollRoot: Element | null;
  onOpen: (path: string) => void;
  onContextMenu: (event: MouseEvent, path: string) => void;
};

function GroupCard({
  card,
  active,
  knownMissing,
  scrollRoot,
  onOpen,
  onContextMenu,
}: GroupCardProps) {
  // Mount preview when near the scrollport; keep it mounted after that.
  const { ref, inView } = useInView<HTMLButtonElement>({
    root: scrollRoot,
    once: true,
  });

  const missing = card.missing || knownMissing || card.status === "missing";
  const hasContent = Boolean(card.content) && !missing;
  const pending = !missing && !hasContent && card.status === "pending";
  const showPreview = hasContent && inView;
  const className = [
    "group-card",
    active ? "active" : "",
    missing ? "missing" : "",
    pending ? "pending" : "",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <button
      ref={ref}
      type="button"
      className={className}
      onClick={() => {
        if (!missing && !pending) {
          onOpen(card.path);
        }
      }}
      onContextMenu={(event) => {
        event.preventDefault();
        onContextMenu(event, card.path);
      }}
      title={
        missing
          ? `Deleted — ${card.path}`
          : pending
            ? `Loading — ${card.path}`
            : `${card.path}\nRight-click for more actions`
      }
    >
      <div className="group-card-thumb">
        {missing ? (
          <div className="group-card-fallback missing">
            <DocIcon />
            <span>File deleted</span>
          </div>
        ) : showPreview && card.content ? (
          <DocPagePreview content={card.content} filePath={card.path} />
        ) : (
          <DocumentSkeleton />
        )}
      </div>
      <div className="group-card-meta">
        <span className="group-card-name" title={fileNameFromPath(card.path)}>
          {displayCardFileName(card.path)}
        </span>
        {missing ? (
          <span className="group-card-missing-badge">Deleted</span>
        ) : null}
      </div>
    </button>
  );
}

export function GroupCardsView({
  groupId,
  groupName,
  paths,
  activePath,
  groups,
  missingPaths,
  onOpen,
  onRemoveFromGroup,
  onAddToGroup,
  onCreateGroupWithPath,
  onRename,
}: GroupCardsViewProps) {
  const [cards, setCards] = useState<GroupCardInfo[]>(() => seedCards(paths));
  const [loadedCount, setLoadedCount] = useState(() =>
    seedCards(paths).filter((card) => card.status !== "pending").length,
  );
  const [menu, setMenu] = useState<MenuState>(null);
  const [confirmRemove, setConfirmRemove] = useState<ConfirmState>(null);
  const [scrollRoot, setScrollRoot] = useState<Element | null>(null);
  const gridRef = useRef<HTMLDivElement | null>(null);

  const pathsKey = paths.join("\0");
  const missingPathsRef = useRef(missingPaths);
  missingPathsRef.current = missingPaths;

  useEffect(() => {
    setScrollRoot(gridRef.current);
  }, [pathsKey]);

  useEffect(() => {
    let cancelled = false;
    const seeded = seedCards(paths);
    setCards(seeded);
    const already = seeded.filter((card) => card.status !== "pending").length;
    setLoadedCount(already);

    const toLoad = paths.filter((path) => !getSessionPreview(path));

    if (toLoad.length === 0) {
      setLoadedCount(paths.length);
      return;
    }

    void mapPool(
      toLoad,
      LOAD_CONCURRENCY,
      (path) => loadCard(path, missingPathsRef.current),
      (result) => {
        if (cancelled) {
          return;
        }
        setCards((prev) => {
          let changed = false;
          const next = prev.map((card) => {
            if (card.path !== result.path) {
              return card;
            }
            changed = true;
            return result;
          });
          return changed ? next : prev;
        });
        setLoadedCount((count) => Math.min(paths.length, count + 1));
      },
      () => cancelled,
    );

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathsKey]);

  const loadingPreviews = loadedCount < paths.length && paths.length > 0;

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
        id: "rename",
        label: "Rename…",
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
      if (id === "rename") {
        onRename(path);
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
    [menu, onOpen, onRename, onAddToGroup, onCreateGroupWithPath],
  );

  return (
    <section className="group-cards pane">
      <header className="group-cards-header">
        <div className="group-cards-title-wrap">
          <h2>{groupName}</h2>
          <span>
            {paths.length} document{paths.length === 1 ? "" : "s"}
            {loadingPreviews
              ? ` · ${loadedCount} / ${paths.length} previews loaded`
              : ""}
          </span>
        </div>
      </header>

      {paths.length === 0 ? (
        <p className="group-cards-status">This group has no documents yet.</p>
      ) : (
        <div
          className="group-cards-grid"
          ref={(el) => {
            gridRef.current = el;
            if (el && el !== scrollRoot) {
              setScrollRoot(el);
            }
          }}
        >
          {cards.map((card) => (
            <GroupCard
              key={card.path}
              card={card}
              active={card.path === activePath}
              knownMissing={missingPaths.has(card.path)}
              scrollRoot={scrollRoot}
              onOpen={onOpen}
              onContextMenu={(event, path) => {
                setMenu({ x: event.clientX, y: event.clientY, path });
              }}
            />
          ))}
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
