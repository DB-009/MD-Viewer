import { load } from "@tauri-apps/plugin-store";

const STORE_FILE = "app-prefs.json";
const STORE_KEY = "pinnedPaths";

async function getStore() {
  return load(STORE_FILE, { autoSave: true });
}

export async function getPinnedPaths(): Promise<string[]> {
  const store = await getStore();
  return (await store.get<string[]>(STORE_KEY)) ?? [];
}

export async function setPinnedPaths(paths: string[]): Promise<string[]> {
  const store = await getStore();
  await store.set(STORE_KEY, paths);
  return paths;
}

export async function togglePinnedPath(path: string): Promise<string[]> {
  const current = await getPinnedPaths();
  const next = current.includes(path)
    ? current.filter((p) => p !== path)
    : [path, ...current.filter((p) => p !== path)];
  return setPinnedPaths(next);
}

export async function retargetPinnedPath(
  from: string,
  to: string,
): Promise<string[]> {
  const current = await getPinnedPaths();
  if (!current.includes(from)) {
    return current;
  }
  const next = current
    .map((path) => (path === from ? to : path))
    .filter((path, index, list) => list.indexOf(path) === index);
  return setPinnedPaths(next);
}

export async function clearAllPins(): Promise<string[]> {
  return setPinnedPaths([]);
}

export function sortWithPins<T extends { path: string }>(
  files: T[],
  pinnedPaths: string[],
): T[] {
  const pinnedSet = new Set(pinnedPaths);
  const pinned = pinnedPaths
    .map((path) => files.find((f) => f.path === path))
    .filter((f): f is T => Boolean(f));
  const unpinned = files.filter((f) => !pinnedSet.has(f.path));
  return [...pinned, ...unpinned];
}
