import { load } from "@tauri-apps/plugin-store";
import { stat } from "@tauri-apps/plugin-fs";
import { isTauri } from "./tauriEnv";

export type PreviewCacheEntry = {
  mtimeMs: number;
  title: string;
  /** First-page markdown only — not the full file. */
  preview: string;
};

/** In-session card results so revisiting a group paints immediately. */
export type SessionCardPreview = {
  path: string;
  title: string;
  content: string | null;
  missing: boolean;
  status: "ready" | "missing";
  mtimeMs: number | null;
};

type CacheFile = Record<string, PreviewCacheEntry>;

const STORE_FILE = "preview-cache.json";
const STORE_KEY = "entries";
const MAX_ENTRIES = 500;

const memory = new Map<string, PreviewCacheEntry>();
const session = new Map<string, SessionCardPreview>();
let diskLoaded: Promise<void> | null = null;
let persistTimer: ReturnType<typeof setTimeout> | null = null;

async function getStore() {
  return load(STORE_FILE, { autoSave: true });
}

async function ensureDiskLoaded(): Promise<void> {
  if (!isTauri()) {
    return;
  }
  if (!diskLoaded) {
    diskLoaded = (async () => {
      try {
        const store = await getStore();
        const entries = (await store.get<CacheFile>(STORE_KEY)) ?? {};
        for (const [path, entry] of Object.entries(entries)) {
          if (
            entry &&
            typeof entry.preview === "string" &&
            typeof entry.mtimeMs === "number" &&
            typeof entry.title === "string"
          ) {
            memory.set(path, entry);
          }
        }
      } catch (err) {
        console.error(err);
      }
    })();
  }
  await diskLoaded;
}

/** Warm disk cache into memory (call once at app start). */
export function warmPreviewCache(): void {
  void ensureDiskLoaded();
}

async function persistMemory(): Promise<void> {
  if (!isTauri()) {
    return;
  }
  const entries: CacheFile = {};
  for (const [path, entry] of memory) {
    entries[path] = entry;
  }
  const store = await getStore();
  await store.set(STORE_KEY, entries);
}

function schedulePersist(): void {
  if (persistTimer !== null) {
    clearTimeout(persistTimer);
  }
  persistTimer = setTimeout(() => {
    persistTimer = null;
    void persistMemory().catch((err) => console.error(err));
  }, 500);
}

function touchMemory(path: string, entry: PreviewCacheEntry): void {
  memory.delete(path);
  memory.set(path, entry);
  while (memory.size > MAX_ENTRIES) {
    const oldest = memory.keys().next().value;
    if (oldest === undefined) {
      break;
    }
    memory.delete(oldest);
  }
}

export function getSessionPreview(path: string): SessionCardPreview | undefined {
  return session.get(path);
}

export function setSessionPreview(entry: SessionCardPreview): void {
  session.set(entry.path, entry);
}

export async function getFileMtimeMs(path: string): Promise<number | null> {
  const times = await getFileTimes(path);
  return times?.mtimeMs ?? null;
}

export type FileTimes = {
  mtimeMs: number;
  createdMs: number;
};

export async function getFileTimes(path: string): Promise<FileTimes | null> {
  if (!isTauri()) {
    const now = Date.now();
    return { mtimeMs: now, createdMs: now };
  }
  try {
    const info = await stat(path);
    if (!info.isFile && !info.isSymlink) {
      return null;
    }
    const mtimeMs = info.mtime?.getTime() ?? 0;
    const createdMs = info.birthtime?.getTime() ?? mtimeMs;
    return { mtimeMs, createdMs };
  } catch {
    return null;
  }
}

/** Sync memory lookup — disk must already be warmed for cold-start hits. */
export function getCachedPreviewSync(
  path: string,
  mtimeMs: number,
): PreviewCacheEntry | null {
  const entry = memory.get(path);
  if (!entry || entry.mtimeMs !== mtimeMs) {
    return null;
  }
  touchMemory(path, entry);
  return entry;
}

export async function getCachedPreview(
  path: string,
  mtimeMs: number,
): Promise<PreviewCacheEntry | null> {
  await ensureDiskLoaded();
  return getCachedPreviewSync(path, mtimeMs);
}

export async function setCachedPreview(
  path: string,
  entry: PreviewCacheEntry,
): Promise<void> {
  await ensureDiskLoaded();
  touchMemory(path, entry);
  schedulePersist();
}

/** Move cached/session preview entries when a file is renamed on disk. */
export async function retargetPreviewCache(
  from: string,
  to: string,
): Promise<void> {
  await ensureDiskLoaded();
  const disk = memory.get(from);
  if (disk) {
    memory.delete(from);
    touchMemory(to, disk);
    schedulePersist();
  }
  const live = session.get(from);
  if (live) {
    session.delete(from);
    session.set(to, { ...live, path: to });
  }
}
