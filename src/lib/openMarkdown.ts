import { open } from "@tauri-apps/plugin-dialog";
import { readTextFile } from "@tauri-apps/plugin-fs";
import { isTauri, tauriMissingMessage } from "./tauriEnv";

function assertTauri(): void {
  if (!isTauri()) {
    throw new Error(tauriMissingMessage());
  }
}

export async function pickMarkdownFile(): Promise<string | null> {
  assertTauri();
  const selected = await open({
    multiple: false,
    directory: false,
    filters: [
      {
        name: "Markdown",
        extensions: ["md", "markdown", "mdown", "mkd"],
      },
    ],
  });

  if (selected === null || Array.isArray(selected)) {
    return null;
  }

  return selected;
}

export async function readMarkdown(path: string): Promise<string> {
  assertTauri();
  return readTextFile(path);
}

export function fileNameFromPath(path: string): string {
  const parts = path.split(/[/\\]/);
  return parts[parts.length - 1] || path;
}
