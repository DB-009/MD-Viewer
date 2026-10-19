import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type MouseEvent,
  type PointerEvent as ReactPointerEvent,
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
  onReorder: (orderedPaths: string[]) => void;
};

function insertAt(
  list: GroupCardInfo[],
  path: string,
  index: number,
): GroupCardInfo[] {
  const fromIndex = list.findIndex((card) => card.path === path);
  if (fromIndex < 0) {
    return list;
  }
  const next = [...list];
  const [moved] = next.splice(fromIndex, 1);
  const clamped = Math.max(0, Math.min(index, next.length));
  next.splice(clamped, 0, moved);
  return next;
}

function insertIndexFromPoint(
  grid: HTMLElement,
  clientX: number,
  clientY: number,
): number {
  const cards = [
    ...grid.querySelectorAll<HTMLElement>("[data-group-card-path]"),
  ];
  if (cards.length === 0) {
    return 0;
  }

  const rowGap = parseFloat(
    getComputedStyle(grid).rowGap || getComputedStyle(grid).gap || "18",
  );
  const items = cards.map((el, index) => ({
    index,
    box: el.getBoundingClientRect(),
  }));

  const rows: { top: number; items: typeof items }[] = [];
  for (const item of items) {
    const row = rows.find((entry) => Math.abs(entry.top - item.box.top) < 8);
    if (row) {
      row.items.push(item);
    } else {
      rows.push({ top: item.box.top, items: [item] });
    }
  }
  for (const row of rows) {
    row.items.sort((a, b) => a.box.left - b.box.left);
  }
  rows.sort((a, b) => a.top - b.top);

  const rowBounds = (row: (typeof rows)[number]) => ({
    top: Math.min(...row.items.map((item) => item.box.top)),
    bottom: Math.max(...row.items.map((item) => item.box.bottom)),
  });

  const firstTop = rowBounds(rows[0]).top;
  const lastBottom = rowBounds(rows[rows.length - 1]).bottom;
  if (clientY < firstTop - rowGap / 2) {
    return 0;
  }
  if (clientY > lastBottom + rowGap / 2) {
    return cards.length;
  }

  const overlapping = rows.filter((row) => {
    const { top, bottom } = rowBounds(row);
    return clientY >= top - rowGap / 2 && clientY <= bottom + rowGap / 2;
  });
  const pool = overlapping.length > 0 ? overlapping : rows;
  const row = pool.reduce((best, candidate) => {
    const bestMid = (rowBounds(best).top + rowBounds(best).bottom) / 2;
    const candidateMid =
      (rowBounds(candidate).top + rowBounds(candidate).bottom) / 2;
    return Math.abs(clientY - candidateMid) < Math.abs(clientY - bestMid)
      ? candidate
      : best;
  });

  for (const item of row.items) {
    if (clientX < item.box.left + item.box.width / 2) {
      return item.index;
    }
  }
  return row.items[row.items.length - 1].index + 1;
}

function uniquifyCloneIds(root: HTMLElement): void {
  const prefix = `ghost-${Math.random().toString(36).slice(2, 8)}-`;
  const mapped = new Map<string, string>();
  root.querySelectorAll("[id]").forEach((node) => {
    const id = node.getAttribute("id");
    if (!id) {
      return;
    }
    const next = `${prefix}${id}`;
    mapped.set(id, next);
    node.setAttribute("id", next);
  });
  if (mapped.size === 0) {
    return;
  }
  const rewrite = (value: string) => {
    let next = value;
    for (const [from, to] of mapped) {
      next = next.split(`url(#${from})`).join(`url(#${to})`);
      next = next.split(`#${from}`).join(`#${to}`);
    }
    return next;
  };
  root.querySelectorAll("*").forEach((node) => {
    for (const attr of Array.from(node.attributes)) {
      if (attr.value.includes("#")) {
        node.setAttribute(attr.name, rewrite(attr.value));
      }
    }
  });
}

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
  onPointerDown: (event: ReactPointerEvent<HTMLButtonElement>, path: string) => void;
  shouldOpenOnClick: () => boolean;
  shouldOpenContextMenu: () => boolean;
};

function GroupCard({
  card,
  active,
  knownMissing,
  scrollRoot,
  onOpen,
  onContextMenu,
  onPointerDown,
  shouldOpenOnClick,
  shouldOpenContextMenu,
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
      data-group-card-path={card.path}
      onPointerDown={(event) => onPointerDown(event, card.path)}
      onClick={() => {
        if (!shouldOpenOnClick()) {
          return;
        }
        if (!missing && !pending) {
          onOpen(card.path);
        }
      }}
      onContextMenu={(event) => {
        event.preventDefault();
        if (!shouldOpenContextMenu()) {
          return;
        }
        onContextMenu(event, card.path);
      }}
      title={
        missing
          ? `Deleted — ${card.path}`
          : pending
            ? `Loading — ${card.path}`
            : `${card.path}\nDrag to reorder · Right-click for more actions`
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
  onReorder,
}: GroupCardsViewProps) {
  const [cards, setCards] = useState<GroupCardInfo[]>(() => seedCards(paths));
  const [loadedCount, setLoadedCount] = useState(() =>
    seedCards(paths).filter((card) => card.status !== "pending").length,
  );
  const [menu, setMenu] = useState<MenuState>(null);
  const [confirmRemove, setConfirmRemove] = useState<ConfirmState>(null);
  const [scrollRoot, setScrollRoot] = useState<Element | null>(null);
  const [dragPath, setDragPath] = useState<string | null>(null);
  const [insertIndex, setInsertIndex] = useState(0);
  const gridRef = useRef<HTMLDivElement | null>(null);
  const skipClickRef = useRef(false);
  const suppressContextMenuRef = useRef(false);
  const cardsRef = useRef(cards);
  const pathsRef = useRef(paths);
  const dragRef = useRef<{
    path: string;
    pointerId: number;
    startX: number;
    startY: number;
    dragging: boolean;
    source: HTMLElement;
    ghost: HTMLElement | null;
    offsetX: number;
    offsetY: number;
    insertIndex: number;
  } | null>(null);
  cardsRef.current = cards;
  pathsRef.current = paths;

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

  const removeGhost = useCallback(() => {
    const ghost = dragRef.current?.ghost;
    ghost?.remove();
    if (dragRef.current) {
      dragRef.current.ghost = null;
    }
  }, []);

  const endDrag = useCallback(
    (mode: "commit" | "cancel") => {
      const session = dragRef.current;
      if (!session) {
        return;
      }
      try {
        session.source.releasePointerCapture(session.pointerId);
      } catch {
        // Capture may already be gone if the source unmounted.
      }
      removeGhost();
      const wasDragging = session.dragging;
      const path = session.path;
      const index = session.insertIndex;
      dragRef.current = null;
      setDragPath(null);
      if (mode !== "commit" || !wasDragging) {
        return;
      }
      const next = insertAt(cardsRef.current, path, index);
      setCards(next);
      const ordered = next.map((card) => card.path);
      if (ordered.join("\0") !== pathsRef.current.join("\0")) {
        onReorder(ordered);
      }
    },
    [onReorder, removeGhost],
  );
  const endDragRef = useRef(endDrag);
  endDragRef.current = endDrag;

  const handleCardPointerDown = useCallback(
    (event: ReactPointerEvent<HTMLButtonElement>, path: string) => {
      if (event.button !== 0) {
        return;
      }
      skipClickRef.current = false;
      dragRef.current = {
        path,
        pointerId: event.pointerId,
        startX: event.clientX,
        startY: event.clientY,
        dragging: false,
        source: event.currentTarget,
        ghost: null,
        offsetX: 0,
        offsetY: 0,
        insertIndex: cardsRef.current.findIndex((card) => card.path === path),
      };
      event.currentTarget.setPointerCapture(event.pointerId);
    },
    [],
  );

  useEffect(() => {
    const onMove = (event: PointerEvent) => {
      const session = dragRef.current;
      if (!session || event.pointerId !== session.pointerId) {
        return;
      }
      const dist = Math.hypot(
        event.clientX - session.startX,
        event.clientY - session.startY,
      );
      if (!session.dragging) {
        if (dist < 8) {
          return;
        }
        session.dragging = true;
        skipClickRef.current = true;
        const rect = session.source.getBoundingClientRect();
        session.offsetX = event.clientX - rect.left;
        session.offsetY = event.clientY - rect.top;
        const ghost = session.source.cloneNode(true) as HTMLElement;
        ghost.removeAttribute("data-group-card-path");
        ghost.removeAttribute("data-dragging");
        ghost.classList.add("group-card-ghost");
        ghost.classList.remove("dragging", "drag-home", "active");
        uniquifyCloneIds(ghost);
        ghost.style.width = `${rect.width}px`;
        ghost.style.height = `${rect.height}px`;
        ghost.style.left = `${rect.left}px`;
        ghost.style.top = `${rect.top}px`;
        ghost.style.zIndex = "2147483000";
        ghost.style.pointerEvents = "none";
        document.body.appendChild(ghost);
        session.ghost = ghost;
        const fromIndex = cardsRef.current.findIndex(
          (card) => card.path === session.path,
        );
        session.insertIndex = Math.max(0, fromIndex);
        setInsertIndex(session.insertIndex);
        setDragPath(session.path);
      }
      event.preventDefault();
      if (session.ghost) {
        session.ghost.style.left = `${event.clientX - session.offsetX}px`;
        session.ghost.style.top = `${event.clientY - session.offsetY}px`;
      }
      const grid = gridRef.current;
      if (!grid) {
        return;
      }
      const nextIndex = insertIndexFromPoint(grid, event.clientX, event.clientY);
      if (nextIndex !== session.insertIndex) {
        session.insertIndex = nextIndex;
        setInsertIndex(nextIndex);
      }
    };
    const onUp = (event: PointerEvent) => {
      const session = dragRef.current;
      if (!session || event.pointerId !== session.pointerId) {
        return;
      }
      endDragRef.current("commit");
    };
    const swallowMenu = (event: Event) => {
      event.preventDefault();
      event.stopPropagation();
    };
    const cancelFromRightClick = (event: Event) => {
      swallowMenu(event);
      suppressContextMenuRef.current = true;
      skipClickRef.current = true;
      setMenu(null);
      endDragRef.current("cancel");
      window.setTimeout(() => {
        suppressContextMenuRef.current = false;
      }, 400);
    };
    const onAuxPointerDown = (event: PointerEvent) => {
      if (event.button !== 2) {
        return;
      }
      const session = dragRef.current;
      if (session?.dragging) {
        cancelFromRightClick(event);
        return;
      }
      if (session) {
        try {
          session.source.releasePointerCapture(session.pointerId);
        } catch {
          // Capture may already be gone.
        }
        dragRef.current = null;
      }
    };
    const onContextMenu = (event: Event) => {
      if (dragRef.current?.dragging) {
        cancelFromRightClick(event);
        return;
      }
      if (suppressContextMenuRef.current) {
        swallowMenu(event);
        suppressContextMenuRef.current = false;
      }
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
    window.addEventListener("pointerdown", onAuxPointerDown, true);
    window.addEventListener("contextmenu", onContextMenu, true);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
      window.removeEventListener("pointerdown", onAuxPointerDown, true);
      window.removeEventListener("contextmenu", onContextMenu, true);
    };
  }, []);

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
          className={
            dragPath ? "group-cards-grid is-dragging" : "group-cards-grid"
          }
          ref={(el) => {
            gridRef.current = el;
            if (el && el !== scrollRoot) {
              setScrollRoot(el);
            }
          }}
        >
          {cards
            .filter((card) => card.path !== dragPath)
            .flatMap((card, index) => {
              const tile = (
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
                  onPointerDown={handleCardPointerDown}
                  shouldOpenOnClick={() => !skipClickRef.current}
                  shouldOpenContextMenu={() =>
                    !dragRef.current?.dragging && !suppressContextMenuRef.current
                  }
                />
              );
              if (!dragPath || insertIndex !== index) {
                return [tile];
              }
              return [
                <div
                  key="group-card-placeholder"
                  className="group-card-placeholder"
                  aria-hidden="true"
                />,
                tile,
              ];
            })}
          {dragPath &&
          insertIndex >= cards.filter((card) => card.path !== dragPath).length ? (
            <div
              key="group-card-placeholder"
              className="group-card-placeholder"
              aria-hidden="true"
            />
          ) : null}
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
