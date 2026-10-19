import type { Theme } from "./theme";

type MermaidApi = typeof import("mermaid").default;

let loader: Promise<MermaidApi> | null = null;
let queue: Promise<unknown> = Promise.resolve();
let nextId = 0;

function loadMermaid(): Promise<MermaidApi> {
  if (!loader) {
    loader = import("mermaid").then((mod) => mod.default);
  }
  return loader;
}

/** Render a mermaid definition to an SVG string. Renders are serialized because mermaid config is global. */
export function renderMermaid(code: string, theme: Theme): Promise<string> {
  const run = async () => {
    const mermaid = await loadMermaid();
    mermaid.initialize({
      startOnLoad: false,
      securityLevel: "strict",
      suppressErrorRendering: true,
      theme: theme === "dark" ? "dark" : "default",
      themeVariables: {
        xyChart: {
          plotColorPalette:
            theme === "dark"
              ? "#4493f8, #3fb950, #d29922, #db61a2, #a371f7, #f85149"
              : "#0969da, #1a7f37, #9a6700, #bf3989, #8250df, #cf222e",
        },
      },
    });
    const id = `mermaid-chart-${nextId++}`;
    try {
      const { svg } = await mermaid.render(id, code);
      return svg;
    } finally {
      document.getElementById(id)?.remove();
      document.getElementById(`d${id}`)?.remove();
    }
  };
  const result = queue.then(run, run);
  queue = result.catch(() => undefined);
  return result;
}
