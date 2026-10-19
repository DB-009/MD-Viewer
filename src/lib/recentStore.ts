import { load } from "@tauri-apps/plugin-store";

export type RecentFile = {
  path: string;
  lastOpened: number;
};

const STORE_FILE = "recent-files.json";
const STORE_KEY = "files";
const MAX_RECENT = 25;

async function getStore() {
  return load(STORE_FILE, { autoSave: true });
}

export async function getRecentFiles(): Promise<RecentFile[]> {
  const store = await getStore();
  return (await store.get<RecentFile[]>(STORE_KEY)) ?? [];
}

export async function addRecentFile(path: string): Promise<RecentFile[]> {
  const store = await getStore();
  const existing = (await store.get<RecentFile[]>(STORE_KEY)) ?? [];
  const next = [
    { path, lastOpened: Date.now() },
    ...existing.filter((file) => file.path !== path),
  ].slice(0, MAX_RECENT);
  await store.set(STORE_KEY, next);
  return next;
}

export async function removeRecentFile(path: string): Promise<RecentFile[]> {
  const store = await getStore();
  const existing = (await store.get<RecentFile[]>(STORE_KEY)) ?? [];
  const next = existing.filter((file) => file.path !== path);
  await store.set(STORE_KEY, next);
  return next;
}

export async function retargetRecentFile(
  from: string,
  to: string,
): Promise<RecentFile[]> {
  const store = await getStore();
  const existing = (await store.get<RecentFile[]>(STORE_KEY)) ?? [];
  const next = existing
    .map((file) => (file.path === from ? { ...file, path: to } : file))
    .filter(
      (file, index, list) =>
        list.findIndex((other) => other.path === file.path) === index,
    );
  await store.set(STORE_KEY, next);
  return next;
}

export async function addRecentFiles(paths: string[]): Promise<RecentFile[]> {
  if (paths.length === 0) {
    return getRecentFiles();
  }
  const store = await getStore();
  const existing = (await store.get<RecentFile[]>(STORE_KEY)) ?? [];
  const now = Date.now();
  const incoming = [...new Set(paths)].map((path, index) => ({
    path,
    lastOpened: now - index,
  }));
  const skip = new Set(incoming.map((file) => file.path));
  const next = [
    ...incoming,
    ...existing.filter((file) => !skip.has(file.path)),
  ].slice(0, MAX_RECENT);
  await store.set(STORE_KEY, next);
  return next;
}

/** Remove unpinned entries from Recent; pinned paths stay. */
export async function clearRecentExceptPins(
  pinnedPaths: string[],
): Promise<RecentFile[]> {
  const store = await getStore();
  const existing = (await store.get<RecentFile[]>(STORE_KEY)) ?? [];
  const pinned = new Set(pinnedPaths);
  const next = existing.filter((file) => pinned.has(file.path));
  await store.set(STORE_KEY, next);
  return next;
}
