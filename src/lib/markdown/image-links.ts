// Ported from markdownViewer_web (MDStash) src/lib/image-links.ts. Keep in sync with the source.
import type { Element, ElementContent, Root, RootContent } from "hast";

/**
 * Hosts that only serve images, so a link to them can be shown as one without
 * asking the server first. ChatGPT's copied answers link to images this way.
 */
const IMAGE_HOSTS = new Set([
  "images.openai.com",
  "oaidalleapiprodscus.blob.core.windows.net",
]);
const FAVICON_HOSTS = new Set(["google.com", "www.google.com"]);

function parseHttpUrl(raw: string): URL | null {
  try {
    const url = new URL(raw);
    return url.protocol === "https:" || url.protocol === "http:" ? url : null;
  } catch {
    return null;
  }
}

/** Google's favicon service, which ChatGPT uses for the icon beside a source. */
export function isFaviconUrl(raw: string): boolean {
  const url = parseHttpUrl(raw);
  return Boolean(
    url &&
      FAVICON_HOSTS.has(url.hostname.toLowerCase()) &&
      url.pathname === "/s2/favicons",
  );
}

export function isKnownImageUrl(raw: string): boolean {
  const url = parseHttpUrl(raw);
  if (!url) return false;
  return IMAGE_HOSTS.has(url.hostname.toLowerCase()) || isFaviconUrl(raw);
}

function textOf(node: ElementContent): string {
  if (node.type === "text") return node.value;
  if (node.type === "element") return node.children.map(textOf).join("");
  return "";
}

/** The link in a paragraph that holds nothing else, if there is one. */
function soleLink(paragraph: Element): Element | null {
  const content = paragraph.children.filter(
    (c) => !(c.type === "text" && !c.value.trim()),
  );
  const link = content[0];
  return content.length === 1 && link.type === "element" && link.tagName === "a"
    ? link
    : null;
}

function imageElement(src: string, alt: string): Element {
  return {
    type: "element",
    tagName: "img",
    properties: { src, alt },
    children: [],
  };
}

function promoteLinks(parent: Root | Element) {
  for (const child of parent.children) {
    if (child.type !== "element") continue;
    const link = child.tagName === "p" ? soleLink(child) : null;
    const href = link?.properties.href;
    const holdsImage = link?.children.some(
      (c) => c.type === "element" && c.tagName === "img",
    );
    if (link && !holdsImage && typeof href === "string" && isKnownImageUrl(href)) {
      const img = imageElement(href, textOf(link).trim());
      // Same shape as a saved link image, [![alt](url)](url), so it becomes
      // a thumbnail too. Favicons stay plain icons.
      child.children = isFaviconUrl(href)
        ? [img]
        : [{ ...link, properties: { href }, children: [img] }];
      continue;
    }
    promoteLinks(child);
  }
}

/** Saving writes images that were links as [![alt](url)](url). */
function thumbnailLink(paragraph: Element): Element | null {
  const link = soleLink(paragraph);
  const img = link?.children.filter(
    (c) => !(c.type === "text" && !c.value.trim()),
  );
  if (!link || img?.length !== 1) return null;
  const only = img[0];
  return only.type === "element" &&
    only.tagName === "img" &&
    only.properties.src === link.properties.href
    ? link
    : null;
}

/** The paragraphs a card holds beside its thumbnail. */
const MAX_CARD_PARAGRAPHS = 6;

/**
 * Lays out each thumbnail with the paragraphs after it, up to the next
 * heading, list, table, or thumbnail, like a search result card.
 */
function buildCards(parent: Root | Element) {
  const out: (RootContent | ElementContent)[] = [];
  const children = parent.children as (RootContent | ElementContent)[];
  for (let i = 0; i < children.length; i++) {
    const child = children[i];
    const link =
      child.type === "element" && child.tagName === "p"
        ? thumbnailLink(child)
        : null;
    if (!link) {
      if (child.type === "element") buildCards(child);
      out.push(child);
      continue;
    }

    const body: ElementContent[] = [];
    let paragraphs = 0;
    let j = i + 1;
    for (; j < children.length && paragraphs < MAX_CARD_PARAGRAPHS; j++) {
      const next = children[j];
      if (next.type === "text" && !next.value.trim()) continue;
      if (next.type !== "element" || next.tagName !== "p" || thumbnailLink(next)) {
        break;
      }
      body.push(next);
      paragraphs++;
    }
    // Leave trailing whitespace for the next block.
    while (j > i + 1 && body.length && children[j - 1] !== body[body.length - 1]) {
      j--;
    }

    out.push({
      type: "element",
      tagName: "div",
      properties: { className: ["link-card"] },
      children: [
        { ...link, properties: { ...link.properties, className: ["link-card-thumb"] } },
        {
          type: "element",
          tagName: "div",
          properties: { className: ["link-card-body"] },
          children: body,
        },
      ],
    });
    i = j - 1;
  }
  parent.children = out as typeof parent.children;
}

/**
 * Shows a link alone on its line as an image when it points at a known image
 * host. Saving rewrites these in the markdown too; this covers documents saved
 * before that, and guests, whose documents aren't checked over the network.
 * Then lays out images that were links as thumbnail cards.
 * Runs after the sanitizer, so the href is already a vetted URL.
 */
export function rehypeImageLinks() {
  return (tree: Root) => {
    promoteLinks(tree);
    buildCards(tree);
  };
}
