// Ported from markdownViewer_web (MDStash) src/lib/youtube.ts. Keep in sync with the source.
import type { Element, ElementContent, Root, RootContent } from "hast";

/**
 * Video embeds: YouTube, Vimeo and Loom. A bare link to a video on its own
 * line, or an <iframe> pointing at one, becomes a player. Every other iframe
 * is removed, and players are rebuilt from the validated video id alone.
 */

type YoutubeVideo = { id: string; start: number | null };

export type Video =
  | ({ provider: "youtube" } & YoutubeVideo)
  | { provider: "vimeo"; id: string; hash: string | null; start: number | null }
  | { provider: "loom"; id: string };

const VIDEO_ID_RE = /^[\w-]{11}$/;
const WATCH_HOSTS = new Set([
  "youtube.com",
  "www.youtube.com",
  "m.youtube.com",
  "music.youtube.com",
  "youtube-nocookie.com",
  "www.youtube-nocookie.com",
]);
const ID_PATH_RE = /^\/(?:embed|shorts|live|v)\/([^/]+)\/?$/;

/** Reads "90", "90s", or "1m30s" as seconds. */
function parseStart(value: string | null): number | null {
  const m = value?.match(/^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s?)?$/);
  if (!m) return null;
  const seconds =
    Number(m[1] ?? 0) * 3600 + Number(m[2] ?? 0) * 60 + Number(m[3] ?? 0);
  return seconds > 0 ? seconds : null;
}

export function parseYoutubeUrl(raw: string): YoutubeVideo | null {
  let url: URL;
  try {
    // The base only makes //host/path readable. Its host isn't on the list, so
    // other relative paths are rejected below.
    url = new URL(raw, "https://relative.invalid");
  } catch {
    return null;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return null;

  let id: string | null | undefined;
  const host = url.hostname.toLowerCase();
  if (host === "youtu.be") {
    id = url.pathname.slice(1).replace(/\/$/, "");
  } else if (WATCH_HOSTS.has(host)) {
    id =
      url.pathname === "/watch"
        ? url.searchParams.get("v")
        : url.pathname.match(ID_PATH_RE)?.[1];
  }
  if (!id || !VIDEO_ID_RE.test(id)) return null;

  const start = parseStart(
    url.searchParams.get("start") ?? url.searchParams.get("t"),
  );
  return { id, start };
}

const VIMEO_HOSTS = new Set(["vimeo.com", "www.vimeo.com", "player.vimeo.com"]);
const LOOM_HOSTS = new Set(["loom.com", "www.loom.com"]);

/** vimeo.com/123, vimeo.com/123/abcdef (unlisted), player.vimeo.com/video/123?h=abcdef. */
function parseVimeo(url: URL): Video | null {
  const m = url.pathname.match(/^\/(?:video\/)?(\d{1,12})(?:\/([0-9a-f]{6,20}))?\/?$/i);
  if (!m) return null;
  const hash = m[2] ?? url.searchParams.get("h");
  const t = url.hash.match(/^#t=(.+)$/)?.[1] ?? null;
  return {
    provider: "vimeo",
    id: m[1],
    hash: hash && /^[0-9a-f]{6,20}$/i.test(hash) ? hash : null,
    start: parseStart(t),
  };
}

/** loom.com/share/<id> or loom.com/embed/<id>. */
function parseLoom(url: URL): Video | null {
  const m = url.pathname.match(/^\/(?:share|embed)\/([0-9a-f]{32})\/?$/i);
  return m ? { provider: "loom", id: m[1].toLowerCase() } : null;
}

/** A video link or player address from one of the supported sites, or null. */
export function parseVideoUrl(raw: string): Video | null {
  const youtube = parseYoutubeUrl(raw);
  if (youtube) return { provider: "youtube", ...youtube };
  let url: URL;
  try {
    url = new URL(raw, "https://relative.invalid");
  } catch {
    return null;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return null;
  const host = url.hostname.toLowerCase();
  if (VIMEO_HOSTS.has(host)) return parseVimeo(url);
  if (LOOM_HOSTS.has(host)) return parseLoom(url);
  return null;
}

function playerFor(video: Video): { src: string; title: string; allow: string } {
  switch (video.provider) {
    case "youtube":
      return {
        src: `https://www.youtube-nocookie.com/embed/${video.id}${video.start ? `?start=${video.start}` : ""}`,
        title: "YouTube video",
        allow: "accelerometer; encrypted-media; gyroscope; picture-in-picture; web-share",
      };
    case "vimeo": {
      const query = new URLSearchParams({ dnt: "1" });
      if (video.hash) query.set("h", video.hash);
      return {
        src: `https://player.vimeo.com/video/${video.id}?${query}${video.start ? `#t=${video.start}s` : ""}`,
        title: "Vimeo video",
        allow: "autoplay; fullscreen; picture-in-picture; clipboard-write",
      };
    }
    case "loom":
      return {
        src: `https://www.loom.com/embed/${video.id}`,
        title: "Loom video",
        allow: "fullscreen; picture-in-picture",
      };
  }
}

/** Built only from the validated id, so no author-written attribute survives. */
function embedElement(video: Video): Element {
  const player = playerFor(video);
  return {
    type: "element",
    tagName: "div",
    properties: { className: ["video-embed"] },
    children: [
      {
        type: "element",
        tagName: "iframe",
        properties: {
          src: player.src,
          title: player.title,
          loading: "lazy",
          allow: player.allow,
          allowFullScreen: true,
          // YouTube's player refuses to load if it receives no referrer.
          referrerPolicy: "strict-origin-when-cross-origin",
        },
        children: [],
      },
    ],
  };
}

/** A paragraph that is nothing but a bare link, whose text is the URL itself. */
function standaloneLinkVideo(paragraph: Element): Video | null {
  const content = paragraph.children.filter(
    (c) => !(c.type === "text" && !c.value.trim()),
  );
  const link = content[0];
  if (content.length !== 1 || link.type !== "element" || link.tagName !== "a") {
    return null;
  }
  const href = link.properties.href;
  const text = link.children[0];
  if (
    typeof href !== "string" ||
    link.children.length !== 1 ||
    text.type !== "text" ||
    !href.endsWith(text.value)
  ) {
    return null;
  }
  return parseVideoUrl(href);
}

function replaceEmbeds(parent: Root | Element) {
  const children = (parent.children as (RootContent | ElementContent)[]).flatMap(
    (child): (RootContent | ElementContent)[] => {
      if (child.type !== "element") return [child];
      if (child.tagName === "iframe") {
        const src = child.properties.src;
        const video = typeof src === "string" ? parseVideoUrl(src) : null;
        return video ? [embedElement(video)] : [];
      }
      if (child.tagName === "p") {
        const video = standaloneLinkVideo(child);
        if (video) return [embedElement(video)];
      }
      replaceEmbeds(child);
      return [child];
    },
  );
  parent.children = children as typeof parent.children;
}

/**
 * Must run after the sanitizer. The sanitizer lets iframes through, and this
 * removes every one that isn't a supported video and rebuilds the rest.
 */
export function rehypeYoutubeEmbeds() {
  return (tree: Root) => replaceEmbeds(tree);
}
