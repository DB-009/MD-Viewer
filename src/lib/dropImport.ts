/**
 * Drag-and-drop import: files, folders and .code-workspace files dropped on the
 * window (Tauri gives real paths). Folders are walked for markdown, and every
 * document's local image references are checked on disk, so the import window
 * can report found / missing images. Images need no copying: the preview
 * resolves them relative to each markdown file.
 */
import { basename, dirname } from "@tauri-apps/api/path";
import { exists, readTextFile, stat } from "@tauri-apps/plugin-fs";
import { findLocalImageRefs } from "./markdown/image-refs";
import { resolveImageFilePath } from "./resolveImageSrc";
import { fileNameFromPath } from "./openMarkdown";
import {
  collectMarkdownRecursive,
  isMarkdownFile,
  scanWorkspaceMarkdown,
  type ImageStats,
  type WorkspaceScanResult,
} from "./workspaceScan";

const WORKSPACE_RE = /\.code-workspace$/i;

export type DroppedItems = {
  folders: string[];
  markdownFiles: string[];
  workspaceFiles: string[];
  /** Anything else (images, PDFs ...); ignored. */
  other: string[];
};

export type DropProgress = { label: string; detail?: string; current?: number; total?: number };

export async function classifyDroppedPaths(paths: string[]): Promise<DroppedItems> {
  const items: DroppedItems = { folders: [], markdownFiles: [], workspaceFiles: [], other: [] };
  for (const path of paths) {
    let isDirectory = false;
    try {
      isDirectory = (await stat(path)).isDirectory;
    } catch {
      items.other.push(path);
      continue;
    }
    const name = fileNameFromPath(path);
    if (isDirectory) items.folders.push(path);
    else if (WORKSPACE_RE.test(name)) items.workspaceFiles.push(path);
    else if (isMarkdownFile(name)) items.markdownFiles.push(path);
    else items.other.push(path);
  }
  return items;
}

/** Checks every document's local image references on disk. */
export async function checkLocalImages(
  markdownPaths: string[],
  onProgress?: (done: number, total: number) => void,
): Promise<ImageStats> {
  const stats: ImageStats = { referenced: 0, found: 0, missing: 0, docsWithMissing: [] };
  let done = 0;
  for (const mdPath of markdownPaths) {
    let refs: string[] = [];
    try {
      refs = findLocalImageRefs(await readTextFile(mdPath));
    } catch {
      // Unreadable file: counted as having no images.
    }
    let docMissing = false;
    for (const ref of refs) {
      stats.referenced += 1;
      let decoded = ref;
      try {
        decoded = decodeURI(ref);
      } catch {
        // Keep the raw ref.
      }
      const filePath = resolveImageFilePath(decoded, mdPath);
      const ok = await exists(filePath).catch(() => false);
      if (ok) {
        stats.found += 1;
      } else {
        stats.missing += 1;
        docMissing = true;
      }
    }
    if (docMissing) stats.docsWithMissing.push(mdPath);
    done += 1;
    onProgress?.(done, markdownPaths.length);
  }
  return stats;
}

/**
 * Turns dropped items into an import plan for the import window: all markdown
 * found (folders walked recursively, workspaces expanded), de-duplicated and
 * sorted, plus image stats.
 */
export async function scanDroppedItems(
  items: DroppedItems,
  onProgress?: (progress: DropProgress) => void,
): Promise<WorkspaceScanResult> {
  const found: string[] = [...items.markdownFiles];
  const rootFolders: string[] = [];

  for (const folder of items.folders) {
    const folderName = (await basename(folder)) || fileNameFromPath(folder);
    const before = found.length;
    onProgress?.({ label: "Scanning dropped folders…", detail: folderName });
    rootFolders.push(folder);
    await collectMarkdownRecursive(folder, found, () => {
      onProgress?.({
        label: "Scanning dropped folders…",
        detail: `${folderName} — ${found.length - before} markdown file(s) found`,
      });
    });
  }

  for (const workspace of items.workspaceFiles) {
    onProgress?.({ label: "Scanning workspace…", detail: fileNameFromPath(workspace) });
    const scan = await scanWorkspaceMarkdown(workspace);
    rootFolders.push(...scan.rootFolders);
    found.push(...scan.markdownPaths);
  }

  const seen = new Set<string>();
  const markdownPaths = found.filter((path) => {
    const key = path.toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  markdownPaths.sort((a, b) => a.localeCompare(b, undefined, { sensitivity: "base" }));

  const imageStats = await checkLocalImages(markdownPaths, (done, total) =>
    onProgress?.({ label: "Checking images…", detail: `${done} of ${total} documents`, current: done, total }),
  );

  return {
    workspacePath: rootFolders[0] ?? (markdownPaths[0] ? await dirname(markdownPaths[0]) : ""),
    workspaceName: await dropName(items),
    rootFolders,
    markdownPaths,
    source: "drop",
    imageStats,
  };
}

/** A default group name: the folder's (or workspace's) name when one was dropped. */
async function dropName(items: DroppedItems): Promise<string> {
  const sources = items.folders.length + items.workspaceFiles.length;
  if (sources === 1 && items.markdownFiles.length === 0) {
    if (items.folders[0]) return (await basename(items.folders[0])) || "Dropped folder";
    return fileNameFromPath(items.workspaceFiles[0]).replace(WORKSPACE_RE, "") || "Dropped workspace";
  }
  return "Dropped files";
}
