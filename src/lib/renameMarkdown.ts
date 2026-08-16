import { dirname, join } from "@tauri-apps/api/path";
import { exists, rename } from "@tauri-apps/plugin-fs";
import { fileNameFromPath } from "./openMarkdown";
import { isTauri, tauriMissingMessage } from "./tauriEnv";

export type RenameResult =
  | { ok: true; from: string; to: string }
  | {
      ok: false;
      reason: "cancelled" | "unchanged" | "invalid" | "exists" | "error";
      message?: string;
    };

const INVALID_NAME = /[<>:"/\\|?*\u0000-\u001f]/;

function assertTauri(): void {
  if (!isTauri()) {
    throw new Error(tauriMissingMessage());
  }
}

/** Prompt for a new file name and rename on disk. Paths stay in the same folder. */
export async function promptRenameMarkdownFile(
  path: string,
): Promise<RenameResult> {
  assertTauri();
  const currentName = fileNameFromPath(path);
  const entered = window.prompt("Rename file", currentName);
  if (entered === null) {
    return { ok: false, reason: "cancelled" };
  }

  const nextName = entered.trim();
  if (!nextName) {
    return {
      ok: false,
      reason: "invalid",
      message: "File name cannot be empty",
    };
  }
  if (INVALID_NAME.test(nextName) || nextName === "." || nextName === "..") {
    return {
      ok: false,
      reason: "invalid",
      message: "File name contains invalid characters",
    };
  }
  if (nextName === currentName) {
    return { ok: false, reason: "unchanged" };
  }

  const parent = await dirname(path);
  const nextPath = await join(parent, nextName);

  try {
    if (await exists(nextPath)) {
      return {
        ok: false,
        reason: "exists",
        message: `A file named “${nextName}” already exists`,
      };
    }
    await rename(path, nextPath);
    return { ok: true, from: path, to: nextPath };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return { ok: false, reason: "error", message };
  }
}
