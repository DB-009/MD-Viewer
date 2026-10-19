import { open } from "@tauri-apps/plugin-dialog";
import { readTextFile } from "@tauri-apps/plugin-fs";
import { isTauri, tauriMissingMessage } from "./tauriEnv";

function assertTauri(): void {
  if (!isTauri()) {
    throw new Error(tauriMissingMessage());
  }
}

const MARKDOWN_FILTER = {
  name: "Markdown",
  extensions: ["md", "markdown", "mdown", "mkd"],
};

/** Pick one or more markdown files. Empty array means cancelled. */
export async function pickMarkdownFiles(): Promise<string[]> {
  assertTauri();
  const selected = await open({
    multiple: true,
    directory: false,
    filters: [MARKDOWN_FILTER],
  });

  if (selected === null) {
    return [];
  }
  const paths = Array.isArray(selected) ? selected : [selected];
  // Native multi-select often returns last-clicked first; reverse so first picked stays first.
  return paths.length > 1 ? [...paths].reverse() : paths;
}

/** @deprecated Prefer pickMarkdownFiles — kept for single-file call sites. */
export async function pickMarkdownFile(): Promise<string | null> {
  const paths = await pickMarkdownFiles();
  return paths[0] ?? null;
}

export async function readMarkdown(path: string): Promise<string> {
  assertTauri();
  return readTextFile(path);
}

export function fileNameFromPath(path: string): string {
  const parts = path.split(/[/\\]/);
  return parts[parts.length - 1] || path;
}
