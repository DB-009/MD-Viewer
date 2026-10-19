import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  type HTMLAttributes,
  type ImgHTMLAttributes,
} from "react";
import ReactMarkdown, { type Options } from "react-markdown";
import remarkBreaks from "remark-breaks";
import remarkGfm from "remark-gfm";
import rehypeHighlight from "rehype-highlight";
import githubLight from "highlight.js/styles/github.css?url";
import githubDark from "highlight.js/styles/github-dark.css?url";
import { resolveImageSrc } from "../lib/resolveImageSrc";
import type { DocImageRef } from "../lib/parseDocMeta";
import type { Theme } from "../lib/theme";
import { MermaidBlock, mermaidSourceFromPre } from "./MermaidBlock";
import "./MarkdownPreview.css";

const rehypePlugins: Options["rehypePlugins"] = [
  [rehypeHighlight, { plainText: ["mermaid"] }],
];

export type MarkdownPreviewHandle = {
  scrollToImage: (index: number) => void;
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
  }));

  const components = useMemo(
    () => ({
      img: (props: ImgHTMLAttributes<HTMLImageElement>) => (
        <MarkdownImage {...props} markdownFilePath={filePath} />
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
          components={components}
          urlTransform={(url) => url}
        >
          {content}
        </ReactMarkdown>
      </article>
    </section>
  );
});
