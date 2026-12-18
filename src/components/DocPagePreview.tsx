import {
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type HTMLAttributes,
  type ImgHTMLAttributes,
  type ReactNode,
} from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { resolveImageSrc } from "../lib/resolveImageSrc";
import { cardRehypePlugins } from "../lib/markdown/plugins";
import { MermaidBlock, mermaidSourceFromPre } from "./MermaidBlock";
import "./DocPagePreview.css";

const PAGE_WIDTH = 720;

type DocPagePreviewProps = {
  content: string;
  filePath: string;
};

/** Keep roughly a first-page worth of markdown for card previews. */
export function firstPageMarkdown(content: string): string {
  const lines = content.split(/\r?\n/);
  const out: string[] = [];
  let chars = 0;
  for (const line of lines) {
    out.push(line);
    chars += line.length + 1;
    if (chars >= 3200) {
      break;
    }
  }
  return out.join("\n");
}

function PreviewImage({
  src,
  alt,
  markdownFilePath,
  ...props
}: ImgHTMLAttributes<HTMLImageElement> & { markdownFilePath: string }) {
  const resolved = resolveImageSrc(
    typeof src === "string" ? src : undefined,
    markdownFilePath,
  );
  return <img {...props} src={resolved} alt={alt ?? ""} loading="lazy" />;
}

export function DocPagePreview({ content, filePath }: DocPagePreviewProps) {
  const frameRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState<number | null>(null);
  const pageContent = useMemo(() => firstPageMarkdown(content), [content]);

  // Measure before paint so we never flash the default undersized scale.
  useLayoutEffect(() => {
    const el = frameRef.current;
    if (!el) {
      return;
    }

    const update = (width: number) => {
      if (width > 0) {
        setScale(width / PAGE_WIDTH);
      }
    };

    update(el.clientWidth);

    const observer = new ResizeObserver((entries) => {
      const next = entries[0]?.contentRect.width ?? el.clientWidth;
      update(next);
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const components = useMemo(
    () => ({
      img: (props: ImgHTMLAttributes<HTMLImageElement>) => (
        <PreviewImage {...props} markdownFilePath={filePath} />
      ),
      a: ({ children }: { children?: ReactNode }) => <span>{children}</span>,
      pre: ({ node, ...props }: HTMLAttributes<HTMLPreElement> & { node?: unknown }) => {
        const mermaid = mermaidSourceFromPre(node);
        return mermaid !== null ? (
          <MermaidBlock code={mermaid} allowFullscreen={false} />
        ) : (
          <pre {...props} />
        );
      },
    }),
    [filePath],
  );

  const ready = scale != null;

  return (
    <div
      className={ready ? "doc-page-frame" : "doc-page-frame is-measuring"}
      ref={frameRef}
      aria-hidden="true"
    >
      <div className="doc-page-sheet">
        <div
          className="doc-page-scale"
          style={
            ready
              ? {
                  width: PAGE_WIDTH,
                  transform: `scale(${scale})`,
                }
              : {
                  width: PAGE_WIDTH,
                  visibility: "hidden",
                }
          }
        >
          <div className="doc-page-body">
            <ReactMarkdown
              remarkPlugins={[remarkGfm]}
              rehypePlugins={cardRehypePlugins}
              components={components}
              urlTransform={(url) => url}
            >
              {pageContent}
            </ReactMarkdown>
          </div>
        </div>
      </div>
    </div>
  );
}
