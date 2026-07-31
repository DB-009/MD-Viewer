import { useEffect, useMemo, type ImgHTMLAttributes } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import rehypeHighlight from "rehype-highlight";
import githubLight from "highlight.js/styles/github.css?url";
import githubDark from "highlight.js/styles/github-dark.css?url";
import { resolveImageSrc } from "../lib/resolveImageSrc";
import type { Theme } from "../lib/theme";
import "./MarkdownPreview.css";

type MarkdownPreviewProps = {
  content: string | null;
  filePath: string | null;
  error: string | null;
  theme: Theme;
};

function MarkdownImage({
  src,
  alt,
  markdownFilePath,
  ...props
}: ImgHTMLAttributes<HTMLImageElement> & { markdownFilePath: string | null }) {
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

export function MarkdownPreview({
  content,
  filePath,
  error,
  theme,
}: MarkdownPreviewProps) {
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

  const components = useMemo(
    () => ({
      img: (props: ImgHTMLAttributes<HTMLImageElement>) => (
        <MarkdownImage {...props} markdownFilePath={filePath} />
      ),
    }),
    [filePath],
  );

  if (error) {
    return (
      <section className="preview pane">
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
      {filePath ? <header className="preview-path">{filePath}</header> : null}
      <article className="markdown-body">
        <ReactMarkdown
          remarkPlugins={[remarkGfm]}
          rehypePlugins={[rehypeHighlight]}
          components={components}
          urlTransform={(url) => url}
        >
          {content}
        </ReactMarkdown>
      </article>
    </section>
  );
}
