import { resolveImageSrc } from "./resolveImageSrc";

export type DocImageRef = {
  index: number;
  alt: string;
  rawSrc: string;
  resolvedSrc: string;
};

export type LinkedDocRef = {
  label: string;
  href: string;
  absolutePath: string;
};

function parentDir(filePath: string): string {
  const index = Math.max(filePath.lastIndexOf("/"), filePath.lastIndexOf("\\"));
  return index >= 0 ? filePath.slice(0, index) : filePath;
}

function joinPaths(baseDir: string, relative: string): string {
  const useBackslash = baseDir.includes("\\");
  const sep = useBackslash ? "\\" : "/";
  const normalizedRelative = relative.replace(/\\/g, "/").split("#")[0].split("?")[0];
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

function isAbsoluteLocalPath(src: string): boolean {
  return (
    /^[a-zA-Z]:[\\/]/.test(src) ||
    src.startsWith("\\\\") ||
    (src.startsWith("/") && !src.startsWith("//"))
  );
}

function isMarkdownHref(href: string): boolean {
  const clean = href.split("#")[0].split("?")[0].toLowerCase();
  return /\.(md|markdown|mdown|mkd)$/.test(clean);
}

function isRemoteHref(href: string): boolean {
  return /^(https?:|mailto:|data:|blob:|#)/i.test(href);
}

/** Extract markdown / HTML images in document order. */
export function extractDocImages(
  content: string,
  filePath: string | null,
): DocImageRef[] {
  const images: DocImageRef[] = [];

  const push = (alt: string, rawSrc: string) => {
    const cleaned = rawSrc.trim();
    if (!cleaned) {
      return;
    }
    images.push({
      index: images.length,
      alt,
      rawSrc: cleaned,
      resolvedSrc: resolveImageSrc(cleaned, filePath),
    });
  };

  // Combined scan so markdown and HTML imgs keep source order.
  // Supports: ![a](u), ![a](<u>), ![a]("u"), ![a]('u'), and <img src>
  const combinedRe =
    /!\[([^\]]*)\]\(\s*(?:<([^>\n]+)>|"([^"]+)"|'([^']+)'|((?:\\.|[^)\s])+))\s*(?:"[^"]*"|'[^']*')?\s*\)|<img\b[^>]*?\bsrc\s*=\s*(?:"([^"]+)"|'([^']+)'|([^\s>]+))[^>]*>/gi;

  let match: RegExpExecArray | null;
  while ((match = combinedRe.exec(content)) !== null) {
    if (match[0].startsWith("![")) {
      push(match[1] ?? "", match[2] || match[3] || match[4] || match[5] || "");
    } else {
      push("", match[6] || match[7] || match[8] || "");
    }
  }

  return images;
}

/** Extract local markdown file links (relative or absolute paths). */
export function extractLinkedDocs(
  content: string,
  filePath: string | null,
): LinkedDocRef[] {
  if (!filePath) {
    return [];
  }
  const links: LinkedDocRef[] = [];
  const seen = new Set<string>();
  const re = /(?<!!)\[([^\]]+)\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g;
  let match: RegExpExecArray | null;
  const base = parentDir(filePath);

  while ((match = re.exec(content)) !== null) {
    const label = match[1] ?? "";
    const href = (match[2] ?? "").trim();
    if (!href || isRemoteHref(href) || !isMarkdownHref(href)) {
      continue;
    }
    const absolutePath = isAbsoluteLocalPath(href)
      ? href.split("#")[0].split("?")[0]
      : joinPaths(base, href);
    if (seen.has(absolutePath.toLowerCase())) {
      continue;
    }
    seen.add(absolutePath.toLowerCase());
    links.push({ label, href, absolutePath });
  }
  return links;
}

/** First heading text for card titles. */
export function extractDocTitle(content: string, fallback: string): string {
  const match = content.match(/^#{1,6}\s+(.+)$/m);
  if (match?.[1]) {
    return match[1].trim();
  }
  const firstLine = content
    .split(/\r?\n/)
    .map((l) => l.trim())
    .find((l) => l.length > 0 && !l.startsWith("!["));
  return firstLine?.slice(0, 80) || fallback;
}
