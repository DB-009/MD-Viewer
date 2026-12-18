// Ported from markdownViewer_web (MDStash) src/lib/image-refs.ts. Keep in sync with the source.
import { unified } from "unified";
import remarkParse from "remark-parse";
import remarkGfm from "remark-gfm";

type MdNode = {
  type: string;
  url?: string;
  identifier?: string;
  children?: MdNode[];
  position?: { start: { offset?: number }; end: { offset?: number } };
};

type Occurrence = { ref: string; start: number; end: number };

const HTML_IMG_SRC_RE = /<img\b[^>]*?\bsrc\s*=\s*(?:"([^"]*)"|'([^']*)')/gi;

const parser = unified().use(remarkParse).use(remarkGfm);

function isLocalPath(url: string): boolean {
  if (!url) return false;
  // Files on the author's disk, even when written as absolute paths.
  if (/^(file:|[a-z]:[\\/])/i.test(url)) return true;
  // http:, data:, mailto:, and so on.
  if (/^[a-z][a-z0-9+.-]*:/i.test(url)) return false;
  if (url.startsWith("//") || url.startsWith("#") || url.startsWith("?")) {
    return false;
  }
  // Already stored by us.
  return !url.startsWith("/i/");
}

/**
 * Locates image paths through the markdown parser so that examples inside code
 * blocks are left alone. Offsets point at the path itself within the source.
 */
function findOccurrences(markdown: string): Occurrence[] {
  const root = parser.parse(markdown) as unknown as MdNode;
  const usedDefinitions = new Set<string>();
  const definitions: MdNode[] = [];
  const found: Occurrence[] = [];

  function addUrl(node: MdNode, marker: string) {
    const start = node.position?.start.offset;
    const end = node.position?.end.offset;
    const url = node.url;
    if (start == null || end == null || !url || !isLocalPath(url)) return;
    const raw = markdown.slice(start, end);
    const at = raw.indexOf(url, Math.max(raw.indexOf(marker), 0));
    if (at >= 0) {
      found.push({ ref: url, start: start + at, end: start + at + url.length });
    }
  }

  function addHtml(node: MdNode) {
    const start = node.position?.start.offset;
    const end = node.position?.end.offset;
    if (start == null || end == null) return;
    const raw = markdown.slice(start, end);
    for (const m of raw.matchAll(HTML_IMG_SRC_RE)) {
      const url = m[1] ?? m[2] ?? "";
      if (!isLocalPath(url)) continue;
      const urlEnd = m.index + m[0].length - 1;
      found.push({
        ref: url,
        start: start + urlEnd - url.length,
        end: start + urlEnd,
      });
    }
  }

  function walk(node: MdNode) {
    if (node.type === "image") addUrl(node, "](");
    else if (node.type === "html") addHtml(node);
    else if (node.type === "definition") definitions.push(node);
    else if (node.type === "imageReference" && node.identifier) {
      usedDefinitions.add(node.identifier);
    }
    node.children?.forEach(walk);
  }

  walk(root);
  for (const def of definitions) {
    if (def.identifier && usedDefinitions.has(def.identifier)) {
      addUrl(def, "]:");
    }
  }
  return found;
}

/** Unique image paths in the markdown that point at files on the author's disk. */
export function findLocalImageRefs(markdown: string): string[] {
  return [...new Set(findOccurrences(markdown).map((o) => o.ref))];
}

export function rewriteLocalImageRefs(
  markdown: string,
  replacements: Map<string, string>,
): string {
  const occurrences = findOccurrences(markdown).sort(
    (a, b) => b.start - a.start,
  );
  let body = markdown;
  for (const { ref, start, end } of occurrences) {
    const next = replacements.get(ref);
    if (next) body = body.slice(0, start) + next + body.slice(end);
  }
  return body;
}

function normalizePath(path: string): string {
  let p = path.split(/[?#]/)[0] ?? "";
  try {
    p = decodeURIComponent(p);
  } catch {
    // A stray % is fine: match the path as written.
  }
  return p
    .replace(/\\/g, "/")
    .replace(/^file:\/*/i, "")
    .replace(/^[a-z]:\//i, "")
    .replace(/^(\.{0,2}\/)+/, "")
    .toLowerCase();
}

/**
 * Pairs each image path with a chosen file. The longest path match wins, so a
 * parent folder works; a bare filename is the fallback for hand-picked files.
 * Anything ambiguous stays unmatched rather than showing the wrong image.
 */
export function matchImageFiles<T>(
  refs: string[],
  files: T[],
  pathOf: (file: T) => string,
): Map<string, T> {
  const candidates = files.map((file) => {
    const path = normalizePath(pathOf(file));
    return { file, path, base: path.split("/").pop() ?? path };
  });
  const matched = new Map<string, T>();

  for (const ref of refs) {
    const target = normalizePath(ref);
    if (!target) continue;
    const base = target.split("/").pop();
    const byPath = candidates.filter(
      (c) => c.path === target || c.path.endsWith(`/${target}`),
    );
    const hits = byPath.length
      ? byPath
      : candidates.filter((c) => c.base === base);
    if (hits.length === 1) matched.set(ref, hits[0].file);
  }
  return matched;
}
