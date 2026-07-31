import { load } from "@tauri-apps/plugin-store";

export type FileGroup = {
  id: string;
  name: string;
  paths: string[];
  createdAt: number;
};

const STORE_FILE = "app-prefs.json";
const STORE_KEY = "fileGroups";

async function getStore() {
  return load(STORE_FILE, { autoSave: true });
}

function newId(): string {
  return `grp_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

export async function getFileGroups(): Promise<FileGroup[]> {
  const store = await getStore();
  return (await store.get<FileGroup[]>(STORE_KEY)) ?? [];
}

async function saveGroups(groups: FileGroup[]): Promise<FileGroup[]> {
  const store = await getStore();
  await store.set(STORE_KEY, groups);
  return groups;
}

export async function createFileGroup(
  name: string,
  paths: string[] = [],
): Promise<FileGroup[]> {
  const groups = await getFileGroups();
  const trimmed = name.trim();
  if (!trimmed) {
    return groups;
  }
  const next: FileGroup = {
    id: newId(),
    name: trimmed,
    paths: [...new Set(paths)],
    createdAt: Date.now(),
  };
  return saveGroups([next, ...groups]);
}

export async function renameFileGroup(
  id: string,
  name: string,
): Promise<FileGroup[]> {
  const groups = await getFileGroups();
  const trimmed = name.trim();
  if (!trimmed) {
    return groups;
  }
  return saveGroups(
    groups.map((g) => (g.id === id ? { ...g, name: trimmed } : g)),
  );
}

export async function deleteFileGroup(id: string): Promise<FileGroup[]> {
  const groups = await getFileGroups();
  return saveGroups(groups.filter((g) => g.id !== id));
}

export async function addPathToGroup(
  groupId: string,
  path: string,
): Promise<FileGroup[]> {
  const groups = await getFileGroups();
  return saveGroups(
    groups.map((g) =>
      g.id === groupId && !g.paths.includes(path)
        ? { ...g, paths: [...g.paths, path] }
        : g,
    ),
  );
}

export async function removePathFromGroup(
  groupId: string,
  path: string,
): Promise<FileGroup[]> {
  const groups = await getFileGroups();
  return saveGroups(
    groups.map((g) =>
      g.id === groupId
        ? { ...g, paths: g.paths.filter((p) => p !== path) }
        : g,
    ),
  );
}

export function groupsForPath(groups: FileGroup[], path: string): FileGroup[] {
  return groups.filter((g) => g.paths.includes(path));
}
