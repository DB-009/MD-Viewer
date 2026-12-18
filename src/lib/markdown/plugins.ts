/**
 * The rehype pipeline shared by the document preview and the group-card
 * mini-previews. Mirrors markdownViewer_web's src/lib/markdown.ts:
 * raw HTML (<details>, <kbd>, <sub>, <img width> ...) is parsed, then
 * sanitized; supported video links/iframes become players; known image-host
 * links become images; headings get ids for #anchors and the outline.
 */
import rehypeRaw from "rehype-raw";
import rehypeSanitize, { defaultSchema } from "rehype-sanitize";
import rehypeHighlight from "rehype-highlight";
import type { Element, ElementContent, Root } from "hast";
import type { Options } from "react-markdown";
import { rehypeImageLinks } from "./image-links";
import { rehypeYoutubeEmbeds } from "./youtube";

type Schema = typeof defaultSchema;

const baseSchema: Schema = {
  ...defaultSchema,
  tagNames: [...(defaultSchema.tagNames ?? []), "mark", "u"],
  attributes: {
    ...defaultSchema.attributes,
    details: [...(defaultSchema.attributes?.details ?? []), "open"],
    img: [...(defaultSchema.attributes?.img ?? []), "width", "height", "align", "title"],
  },
};

/** Iframes only get through to reach rehypeYoutubeEmbeds, which vets every one. */
const documentSchema: Schema = {
  ...baseSchema,
  tagNames: [...(baseSchema.tagNames ?? []), "iframe"],
  attributes: { ...baseSchema.attributes, iframe: ["src"] },
};

function textOf(node: Element | ElementContent): string {
  if (node.type === "text") return node.value;
  if (node.type === "element") return node.children.map(textOf).join("");
  return "";
}

export function slugify(text: string): string {
  return (
    text
      .toLowerCase()
      .replace(/[^\p{L}\p{N}\s-]/gu, "")
      .trim()
      .replace(/\s+/g, "-") || "section"
  );
}

/**
 * Gives headings ids, so `#section` links and the outline can jump to them.
 * Runs after sanitizing, which would otherwise prefix the ids.
 */
function rehypeHeadingIds() {
  return (tree: Root) => {
    const used = new Map<string, number>();
    const visit = (node: Root | Element) => {
      for (const child of node.children) {
        if (child.type !== "element") continue;
        if (/^h[1-6]$/.test(child.tagName)) {
          const base = slugify(textOf(child));
          const n = used.get(base) ?? 0;
          used.set(base, n + 1);
          child.properties.id = n ? `${base}-${n + 1}` : base;
        } else {
          visit(child);
        }
      }
    };
    visit(tree);
  };
}

/**
 * Desktop webviews can refuse some embedded players, so every video gets an
 * "Open in browser" link under it (clicks route to the default browser).
 */
function rehypeVideoOpenLinks() {
  return (tree: Root) => {
    const visit = (node: Root | Element) => {
      for (const child of node.children) {
        if (child.type !== "element") continue;
        const classes = child.properties.className;
        const isEmbed = Array.isArray(classes) && classes.includes("video-embed");
        if (!isEmbed) {
          visit(child);
          continue;
        }
        const iframe = child.children.find(
          (c): c is Element => c.type === "element" && c.tagName === "iframe",
        );
        const src = iframe?.properties.src;
        if (typeof src !== "string") continue;
        child.children.push({
          type: "element",
          tagName: "a",
          properties: { href: src, className: ["video-embed-open"] },
          children: [{ type: "text", value: "Open video in browser ↗" }],
        });
      }
    };
    visit(tree);
  };
}

const highlight: [typeof rehypeHighlight, { plainText: string[] }] = [
  rehypeHighlight,
  // Mermaid source stays plain text; MermaidBlock draws it.
  { plainText: ["mermaid"] },
];

/** Full document preview. */
export const documentRehypePlugins: Options["rehypePlugins"] = [
  rehypeRaw,
  [rehypeSanitize, documentSchema],
  rehypeYoutubeEmbeds,
  rehypeVideoOpenLinks,
  rehypeImageLinks,
  highlight,
  rehypeHeadingIds,
];

/** Group-card mini-previews: same HTML support, but no video players. */
export const cardRehypePlugins: Options["rehypePlugins"] = [
  rehypeRaw,
  [rehypeSanitize, baseSchema],
  rehypeImageLinks,
];
