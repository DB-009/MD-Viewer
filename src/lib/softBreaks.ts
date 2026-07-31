import { load } from "@tauri-apps/plugin-store";

const STORE_FILE = "app-prefs.json";
const STORE_KEY = "softBreakPaths";

async function getStore() {
  return load(STORE_FILE, { autoSave: true });
}

export async function getSoftBreakPaths(): Promise<string[]> {
  const store = await getStore();
  return (await store.get<string[]>(STORE_KEY)) ?? [];
}

export async function setSoftBreakPaths(paths: string[]): Promise<string[]> {
  const store = await getStore();
  await store.set(STORE_KEY, paths);
  return paths;
}

export async function toggleSoftBreakPath(path: string): Promise<string[]> {
  const current = await getSoftBreakPaths();
  const next = current.includes(path)
    ? current.filter((p) => p !== path)
    : [path, ...current.filter((p) => p !== path)];
  return setSoftBreakPaths(next);
}
