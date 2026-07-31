import { exists, watch, type UnwatchFn, type WatchEvent } from "@tauri-apps/plugin-fs";
import { isTauri } from "./tauriEnv";

export async function pathExists(path: string): Promise<boolean> {
  if (!isTauri()) {
    return true;
  }
  try {
    return await exists(path);
  } catch {
    return false;
  }
}

export async function findMissingPaths(paths: string[]): Promise<Set<string>> {
  const unique = [...new Set(paths.filter(Boolean))];
  const missing = new Set<string>();
  await Promise.all(
    unique.map(async (path) => {
      if (!(await pathExists(path))) {
        missing.add(path);
      }
    }),
  );
  return missing;
}

export function isRemoveWatchEvent(event: WatchEvent): boolean {
  return typeof event.type === "object" && event.type !== null && "remove" in event.type;
}

export function isModifyWatchEvent(event: WatchEvent): boolean {
  return (
    typeof event.type === "object" &&
    event.type !== null &&
    ("modify" in event.type || "create" in event.type)
  );
}

/** Debounced watch on a single file. Returns cleanup. */
export async function watchMarkdownFile(
  path: string,
  onEvent: (event: WatchEvent) => void,
): Promise<UnwatchFn> {
  return watch(path, onEvent, { delayMs: 350 });
}
