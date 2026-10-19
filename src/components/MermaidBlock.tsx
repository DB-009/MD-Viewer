import { useEffect, useId, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { renderMermaid } from "../lib/mermaid";
import type { Theme } from "../lib/theme";
import { ExpandIcon } from "./icons";
import "./MermaidBlock.css";

type HastNode = {
  type: string;
  tagName?: string;
  value?: string;
  properties?: { className?: unknown };
  children?: HastNode[];
};

function readDocumentTheme(): Theme {
  return document.documentElement.dataset.theme === "dark" ? "dark" : "light";
}

function useDocumentTheme(): Theme {
  const [theme, setTheme] = useState<Theme>(readDocumentTheme);
  useEffect(() => {
    const observer = new MutationObserver(() => setTheme(readDocumentTheme()));
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme"],
    });
    return () => observer.disconnect();
  }, []);
  return theme;
}

function nodeText(node: HastNode): string {
  if (node.type === "text") {
    return node.value ?? "";
  }
  return (node.children ?? []).map(nodeText).join("");
}

/** Returns the mermaid source if this `<pre>` node wraps a ```mermaid code block. */
export function mermaidSourceFromPre(node: unknown): string | null {
  const pre = node as HastNode | undefined;
  const code = pre?.children?.find(
    (child) => child.type === "element" && child.tagName === "code",
  );
  const className = code?.properties?.className;
  const classes = Array.isArray(className) ? className.map(String) : [];
  if (!code || !classes.includes("language-mermaid")) {
    return null;
  }
  return nodeText(code).replace(/\n$/, "");
}

type MermaidBlockProps = {
  code: string;
  /** Show the hover fullscreen button (off inside clickable card previews). */
  allowFullscreen?: boolean;
};

export function MermaidBlock({ code, allowFullscreen = true }: MermaidBlockProps) {
  const theme = useDocumentTheme();
  const [svg, setSvg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [fullscreen, setFullscreen] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setError(null);
    renderMermaid(code, theme)
      .then((next) => {
        if (!cancelled) {
          setSvg(next);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setSvg(null);
          setError(err instanceof Error ? err.message : String(err));
        }
      });
    return () => {
      cancelled = true;
    };
  }, [code, theme]);

  if (error) {
    return (
      <div className="mermaid-block mermaid-error">
        <p className="mermaid-error-title">Could not render chart</p>
        <p className="mermaid-error-detail">{error}</p>
        <pre>
          <code>{code}</code>
        </pre>
      </div>
    );
  }

  if (!svg) {
    return <div className="mermaid-block mermaid-loading">Rendering chart…</div>;
  }

  return (
    <>
      <div className="mermaid-block">
        <div
          className="mermaid-svg"
          dangerouslySetInnerHTML={{ __html: svg }}
        />
        {allowFullscreen ? (
          <button
            type="button"
            className="mermaid-fullscreen-btn"
            aria-label="View chart full screen"
            title="Full screen"
            onClick={() => setFullscreen(true)}
          >
            <ExpandIcon />
          </button>
        ) : null}
      </div>
      {fullscreen ? (
        <ChartModal onClose={() => setFullscreen(false)}>
          <div
            className="mermaid-svg"
            dangerouslySetInnerHTML={{ __html: svg }}
          />
        </ChartModal>
      ) : null}
    </>
  );
}

function ChartModal({
  children,
  onClose,
}: {
  children: ReactNode;
  onClose: () => void;
}) {
  const labelId = useId();

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return createPortal(
    <div
      className="chart-modal-backdrop"
      role="presentation"
      onMouseDown={onClose}
    >
      <div
        className="chart-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby={labelId}
        onMouseDown={(event) => event.stopPropagation()}
      >
        <span id={labelId} className="chart-modal-label">
          Chart
        </span>
        <button
          type="button"
          className="chart-modal-close"
          aria-label="Close full screen chart"
          onClick={onClose}
        >
          ×
        </button>
        <div className="chart-modal-canvas">{children}</div>
      </div>
    </div>,
    document.body,
  );
}
