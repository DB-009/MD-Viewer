import { convertFileSrc } from "@tauri-apps/api/core";
import { isTauri } from "./tauriEnv";

function isRemoteOrEmbedded(src: string): boolean {
  return /^(https?:|data:|blob:|asset:|http:\/\/asset\.localhost)/i.test(src);
}

function isAbsoluteLocalPath(src: string): boolean {
  return (
    /^[a-zA-Z]:[\\/]/.test(src) ||
    src.startsWith("\\\\") ||
    (src.startsWith("/") && !src.startsWith("//"))
  );
}

function fileUrlToPath(src: string): string {
  let path = decodeURIComponent(src.replace(/^file:\/\//i, ""));
  // Windows file URLs look like /C:/Users/...
  if (/^\/[A-Za-z]:/.test(path)) {
    path = path.slice(1);
  }
  return path;
}

function parentDir(filePath: string): string {
  const index = Math.max(filePath.lastIndexOf("/"), filePath.lastIndexOf("\\"));
  return index >= 0 ? filePath.slice(0, index) : filePath;
}

function joinPaths(baseDir: string, relative: string): string {
  const useBackslash = baseDir.includes("\\");
  const sep = useBackslash ? "\\" : "/";
  const normalizedRelative = relative.replace(/\\/g, "/");
  const baseParts = baseDir.split(/[/\\]/).filter(Boolean);
  const relParts = normalizedRelative.split("/").filter((part) => part && part !== ".");

  const stack = [...baseParts];
  for (const part of relParts) {
    if (part === "..") {
      if (stack.length > 1 || (stack.length === 1 && !/^[a-zA-Z]:$/.test(stack[0]))) {
        stack.pop();
      }
    } else {
      stack.push(part);
    }
  }

  if (/^[a-zA-Z]:$/.test(stack[0] ?? "")) {
    return `${stack[0]}\\${stack.slice(1).join("\\")}`;
  }

  if (baseDir.startsWith("/")) {
    return `/${stack.join("/")}`;
  }

  return stack.join(sep);
}

/** Resolve a markdown image src to something the webview can load. */
export function resolveImageSrc(
  src: string | undefined,
  markdownFilePath: string | null,
): string {
  if (!src) {
    return "";
  }

  let trimmed = src.trim();
  if (!trimmed) {
    return "";
  }

  // GFM / commonmark: ![alt](<path with spaces.png>)
  if (trimmed.startsWith("<") && trimmed.endsWith(">")) {
    trimmed = trimmed.slice(1, -1).trim();
  }
  // Strip wrapping quotes sometimes left by exporters.
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    trimmed = trimmed.slice(1, -1).trim();
  }

  try {
    trimmed = decodeURIComponent(trimmed);
  } catch {
    // keep original if malformed % sequences
  }

  if (!trimmed) {
    return "";
  }

  if (isRemoteOrEmbedded(trimmed)) {
    return trimmed;
  }

  if (!isTauri()) {
    return trimmed;
  }

  let absolutePath = trimmed;

  if (/^file:/i.test(trimmed)) {
    absolutePath = fileUrlToPath(trimmed);
  } else if (!isAbsoluteLocalPath(trimmed)) {
    if (!markdownFilePath) {
      return trimmed;
    }
    absolutePath = joinPaths(parentDir(markdownFilePath), trimmed);
  }

  try {
    return convertFileSrc(absolutePath);
  } catch {
    return trimmed;
  }
}
