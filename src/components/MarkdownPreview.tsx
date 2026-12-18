import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  type AnchorHTMLAttributes,
  type HTMLAttributes,
  type ImgHTMLAttributes,
} from "react";
import ReactMarkdown from "react-markdown";
import remarkBreaks from "remark-breaks";
import remarkGfm from "remark-gfm";
import githubLight from "highlight.js/styles/github.css?url";
import githubDark from "highlight.js/styles/github-dark.css?url";
import { openInDefaultBrowser } from "../lib/openExternal";
import { resolveImageSrc } from "../lib/resolveImageSrc";
import { documentRehypePlugins } from "../lib/markdown/plugins";
import type { DocImageRef } from "../lib/parseDocMeta";
import type { Theme } from "../lib/theme";
import { MermaidBlock, mermaidSourceFromPre } from "./MermaidBlock";
import "./MarkdownPreview.css";

const rehypePlugins = documentRehypePlugins;

/** A heading in the open document, for the "On this page" outline. */
export type DocHeading = { id: string; text: string; level: number };

export type MarkdownPreviewHandle = {
  scrollToImage: (index: number) => void;
  scrollToHeading: (id: string) => void;
};

type BackToGroup = {
  groupName: string;
  onBack: () => void;
};

type MarkdownPreviewProps = {
  content: string | null;
  filePath: string | null;
  error: string | null;
  theme: Theme;
  /** When true, single newlines render as hard breaks. */
  softBreaks?: boolean;
  onImagesChange?: (images: DocImageRef[]) => void;
  onHeadingsChange?: (headings: DocHeading[]) => void;
  /** Shown when the document was opened from a file group. */
  backToGroup?: BackToGroup | null;
};

function MarkdownImage({
  src,
  alt,
  markdownFilePath,
  ...props
}: ImgHTMLAttributes<HTMLImageElement> & {
  markdownFilePath: string | null;
}) {
  const resolved = resolveImageSrc(
    typeof src === "string" ? src : undefined,
    markdownFilePath,
  );

  return (
    <img
      {...props}
      src={resolved}
      alt={alt ?? ""}
      loading="lazy"
      onError={(event) => {
        event.currentTarget.classList.add("img-broken");
      }}
    />
  );
}

function handlePreviewHref(href: string | undefined, root: HTMLElement | null): void {
  if (!href) {
    return;
  }
  if (href.startsWith("#")) {
    const id = decodeURIComponent(href.slice(1));
    if (id) {
      // The sanitizer prefixes author-written ids (footnotes, <a id>) with "user-content-".
      const target =
        root?.querySelector(`#${CSS.escape(id)}`) ??
        root?.querySelector(`#${CSS.escape(`user-content-${id}`)}`);
      target?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
    return;
  }
  void openInDefaultBrowser(href);
}

export const MarkdownPreview = forwardRef<
  MarkdownPreviewHandle,
  MarkdownPreviewProps
>(function MarkdownPreview(
  {
    content,
    filePath,
    error,
    theme,
    softBreaks = false,
    onImagesChange,
    onHeadingsChange,
    backToGroup = null,
  },
  ref,
) {
  const bodyRef = useRef<HTMLElement>(null);

  const remarkPlugins = useMemo(
    () => (softBreaks ? [remarkGfm, remarkBreaks] : [remarkGfm]),
    [softBreaks],
  );

  useEffect(() => {
    let link = document.getElementById("hljs-theme") as HTMLLinkElement | null;
    if (!link) {
      link = document.createElement("link");
      link.id = "hljs-theme";
      link.rel = "stylesheet";
      document.head.appendChild(link);
    }
    link.href = theme === "dark" ? githubDark : githubLight;
  }, [theme]);

  useEffect(() => {
    const root = bodyRef.current;
    if (!root || content === null) {
      onImagesChange?.([]);
      return;
    }

    let lastKey = "";
    const report = () => {
      const imgs = Array.from(root.querySelectorAll("img"));
      imgs.forEach((img, index) => {
        img.setAttribute("data-md-img-index", String(index));
        img.id = `md-img-${index}`;
      });
      const next = imgs.map((img, index) => ({
        index,
        alt: img.getAttribute("alt") ?? "",
        rawSrc: img.getAttribute("src") ?? "",
        resolvedSrc: img.currentSrc || img.src || img.getAttribute("src") || "",
      }));
      const key = next.map((img) => img.resolvedSrc).join("\n");
      if (key === lastKey) {
        return;
      }
      lastKey = key;
      onImagesChange?.(next);
    };

    report();
    const frame = window.requestAnimationFrame(report);
    const observer = new MutationObserver(report);
    observer.observe(root, { childList: true, subtree: true });
    return () => {
      window.cancelAnimationFrame(frame);
      observer.disconnect();
    };
  }, [content, filePath, onImagesChange]);

  useEffect(() => {
    const root = bodyRef.current;
    if (!root) {
      return;
    }
    const onClick = (event: MouseEvent) => {
      const target = event.target;
      if (!(target instanceof Element)) {
        return;
      }
      const anchor = target.closest("a");
      if (!anchor || !root.contains(anchor)) {
        return;
      }
      event.preventDefault();
      event.stopPropagation();
      handlePreviewHref(anchor.getAttribute("href") ?? undefined, root);
    };
    root.addEventListener("click", onClick, true);
    root.addEventListener("auxclick", onClick, true);
    return () => {
      root.removeEventListener("click", onClick, true);
      root.removeEventListener("auxclick", onClick, true);
    };
  }, [content]);

  useImperativeHandle(ref, () => ({
    scrollToImage: (index: number) => {
      const el = bodyRef.current?.querySelector(
        `[data-md-img-index="${index}"]`,
      ) as HTMLElement | null;
      if (el) {
        el.scrollIntoView({ behavior: "smooth", block: "center" });
        el.classList.add("img-flash");
        window.setTimeout(() => el.classList.remove("img-flash"), 1200);
      }
    },
    scrollToHeading: (id: string) => {
      bodyRef.current
        ?.querySelector(`#${CSS.escape(id)}`)
        ?.scrollIntoView({ behavior: "smooth", block: "start" });
    },
  }));

  useEffect(() => {
    const root = bodyRef.current;
    if (!root || content === null) {
      onHeadingsChange?.([]);
      return;
    }
    const headings = Array.from(
      root.querySelectorAll<HTMLElement>("h1[id], h2[id], h3[id]"),
    )
      .filter((el) => !el.classList.contains("sr-only"))
      .map((el) => ({
      id: el.id,
      text: el.textContent?.trim() ?? "",
      level: Number(el.tagName.slice(1)),
    }));
    onHeadingsChange?.(headings);
  }, [content, softBreaks, onHeadingsChange]);

  const components = useMemo(
    () => ({
      img: (props: ImgHTMLAttributes<HTMLImageElement>) => (
        <MarkdownImage {...props} markdownFilePath={filePath} />
      ),
      a: ({
        href,
        children,
        node: _node,
        ...props
      }: AnchorHTMLAttributes<HTMLAnchorElement> & { node?: unknown }) => (
        <a {...props} href={href} target="_blank" rel="noopener noreferrer">
          {children}
        </a>
      ),
      pre: ({ node, ...props }: HTMLAttributes<HTMLPreElement> & { node?: unknown }) => {
        const mermaid = mermaidSourceFromPre(node);
        return mermaid !== null ? <MermaidBlock code={mermaid} /> : <pre {...props} />;
      },
    }),
    [filePath],
  );

  if (error) {
    return (
      <section className="preview pane">
        {backToGroup ? (
          <header className="preview-bar">
            <button
              type="button"
              className="preview-back-group"
              onClick={backToGroup.onBack}
              title={`Back to ${backToGroup.groupName}`}
            >
              ← {backToGroup.groupName}
            </button>
            {filePath ? (
              <span className="preview-path" title={filePath}>
                {filePath}
              </span>
            ) : null}
          </header>
        ) : null}
        <div className="preview-empty error">
          <p>Could not open file</p>
          <p className="preview-hint">{error}</p>
        </div>
      </section>
    );
  }

  if (content === null) {
    return (
      <section className="preview pane">
        <div className="preview-empty">
          <p>No file open</p>
          <p className="preview-hint">
            Open a markdown file to see a live preview here.
          </p>
        </div>
      </section>
    );
  }

  return (
    <section className="preview pane">
      {filePath || backToGroup ? (
        <header className="preview-bar">
          {backToGroup ? (
            <button
              type="button"
              className="preview-back-group"
              onClick={backToGroup.onBack}
              title={`Back to ${backToGroup.groupName}`}
            >
              ← {backToGroup.groupName}
            </button>
          ) : null}
          {filePath ? (
            <span className="preview-path" title={filePath}>
              {filePath}
            </span>
          ) : null}
        </header>
      ) : null}
      <article className="markdown-body" ref={bodyRef}>
        <ReactMarkdown
          remarkPlugins={remarkPlugins}
          rehypePlugins={rehypePlugins}
          // The sanitizer adds the "user-content-" prefix itself; don't add it twice.
          remarkRehypeOptions={{ clobberPrefix: "" }}
          components={components}
          urlTransform={(url) => url}
        >
          {content}
        </ReactMarkdown>
      </article>
    </section>
  );
});
