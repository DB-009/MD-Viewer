import { basename, dirname, isAbsolute, join, resolve } from "@tauri-apps/api/path";
import { open } from "@tauri-apps/plugin-dialog";
import { exists, readDir, readTextFile } from "@tauri-apps/plugin-fs";
import { fileNameFromPath } from "./openMarkdown";
import { isTauri, tauriMissingMessage } from "./tauriEnv";

const MD_EXTENSIONS = new Set(["md", "markdown", "mdown", "mkd"]);
const PROGRESS_THROTTLE_MS = 80;

/** Skip heavy / irrelevant trees while walking project folders. */
const SKIP_DIR_NAMES = new Set([
  ".git",
  ".svn",
  ".hg",
  ".vs",
  ".idea",
  ".next",
  ".cache",
  "node_modules",
  "Library",
  "Temp",
  "obj",
  "bin",
  "dist",
  "build",
  "target",
  "__pycache__",
  "DerivedData",
  "Logs",
]);

type WorkspaceFolder = {
  path?: string;
  name?: string;
};

type WorkspaceFile = {
  folders?: WorkspaceFolder[];
};

export type WorkspaceScanResult = {
  workspacePath: string;
  workspaceName: string;
  rootFolders: string[];
  markdownPaths: string[];
  /** Where the files came from: a .code-workspace file (default) or a drag-and-drop. */
  source?: "workspace" | "drop";
  /** Local images the markdown references, checked on disk (drops only). */
  imageStats?: ImageStats;
};

export type ImageStats = {
  /** Local image references across all documents. */
  referenced: number;
  found: number;
  missing: number;
  /** Documents with at least one missing image. */
  docsWithMissing: string[];
};

export type WorkspaceScanProgress = {
  /** Root folders completed. */
  current: number;
  /** Root folders in the workspace. */
  total: number;
  /** Absolute path of the folder currently being scanned. */
  folderPath?: string;
  /** Display name for the current folder. */
  folderName?: string;
  /** Markdown files found in the current root folder so far. */
  folderFound?: number;
  /** Markdown files found across all folders so far. */
  totalFound?: number;
};

export type ScanWorkspaceOptions = {
  onProgress?: (progress: WorkspaceScanProgress) => void;
};

function assertTauri(): void {
  if (!isTauri()) {
    throw new Error(tauriMissingMessage());
  }
}

function extensionOf(name: string): string {
  const i = name.lastIndexOf(".");
  if (i < 0) {
    return "";
  }
  return name.slice(i + 1).toLowerCase();
}

export function isMarkdownFile(name: string): boolean {
  return MD_EXTENSIONS.has(extensionOf(name));
}

export async function pickWorkspaceFile(): Promise<string | null> {
  assertTauri();
  const selected = await open({
    multiple: false,
    directory: false,
    filters: [
      {
        name: "VS Code Workspace",
        extensions: ["code-workspace"],
      },
    ],
  });

  if (selected === null || Array.isArray(selected)) {
    return null;
  }

  return selected;
}

async function resolveFolderPath(
  workspaceDir: string,
  folderPath: string,
): Promise<string> {
  const trimmed = folderPath.trim();
  if (!trimmed) {
    throw new Error("Workspace folder path is empty");
  }
  if (await isAbsolute(trimmed)) {
    return resolve(trimmed);
  }
  return resolve(workspaceDir, trimmed);
}

export async function collectMarkdownRecursive(
  dir: string,
  out: string[],
  onFileFound?: () => void,
): Promise<void> {
  let entries;
  try {
    entries = await readDir(dir);
  } catch {
    // Unreadable folders (permissions, missing) are skipped.
    return;
  }

  for (const entry of entries) {
    if (!entry.name || entry.name === "." || entry.name === "..") {
      continue;
    }
    const full = await join(dir, entry.name);
    if (entry.isDirectory) {
      if (SKIP_DIR_NAMES.has(entry.name)) {
        continue;
      }
      await collectMarkdownRecursive(full, out, onFileFound);
      continue;
    }
    if (entry.isFile && isMarkdownFile(entry.name)) {
      out.push(full);
      onFileFound?.();
    }
  }
}

export async function scanWorkspaceMarkdown(
  workspacePath: string,
  options: ScanWorkspaceOptions = {},
): Promise<WorkspaceScanResult> {
  assertTauri();

  const raw = await readTextFile(workspacePath);
  let parsed: WorkspaceFile;
  try {
    parsed = JSON.parse(raw) as WorkspaceFile;
  } catch {
    throw new Error("Workspace file is not valid JSON");
  }

  const folders = (parsed.folders ?? []).filter((folder) =>
    Boolean(folder.path?.trim()),
  );
  if (folders.length === 0) {
    throw new Error("Workspace file has no folders");
  }

  const workspaceDir = await dirname(workspacePath);
  const rootFolders: string[] = [];
  const markdownPaths: string[] = [];
  const seen = new Set<string>();
  const total = folders.length;
  let current = 0;
  let lastEmit = 0;

  const emit = (
    progress: WorkspaceScanProgress,
    force = false,
  ): void => {
    if (!options.onProgress) {
      return;
    }
    const now = Date.now();
    if (!force && now - lastEmit < PROGRESS_THROTTLE_MS) {
      return;
    }
    lastEmit = now;
    options.onProgress(progress);
  };

  emit({ current: 0, total, totalFound: 0 }, true);

  for (const folder of folders) {
    const absolute = await resolveFolderPath(workspaceDir, folder.path!);
    const folderName =
      folder.name?.trim() ||
      (await basename(absolute)) ||
      fileNameFromPath(absolute);

    emit(
      {
        current,
        total,
        folderPath: absolute,
        folderName,
        folderFound: 0,
        totalFound: markdownPaths.length,
      },
      true,
    );

    let folderFound = 0;
    if (await exists(absolute)) {
      rootFolders.push(absolute);
      const found: string[] = [];
      await collectMarkdownRecursive(absolute, found, () => {
        emit({
          current,
          total,
          folderPath: absolute,
          folderName,
          folderFound: found.length,
          totalFound: markdownPaths.length + found.length,
        });
      });
      folderFound = found.length;
      for (const path of found) {
        const key = path.toLowerCase();
        if (seen.has(key)) {
          continue;
        }
        seen.add(key);
        markdownPaths.push(path);
      }
    }

    current += 1;
    emit(
      {
        current,
        total,
        folderPath: absolute,
        folderName,
        folderFound,
        totalFound: markdownPaths.length,
      },
      true,
    );
  }

  markdownPaths.sort((a, b) =>
    a.localeCompare(b, undefined, { sensitivity: "base" }),
  );

  const baseName = fileNameFromPath(workspacePath);
  const workspaceName = baseName.replace(/\.code-workspace$/i, "") || baseName;

  return {
    workspacePath,
    workspaceName,
    rootFolders,
    markdownPaths,
  };
}
