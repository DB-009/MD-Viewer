import { save } from "@tauri-apps/plugin-dialog";
import { fileNameFromPath } from "./openMarkdown";
import { isTauri } from "./tauriEnv";

export type ExportPdfResult = "saved" | "cancelled";

export function defaultPdfPath(markdownPath: string): string {
  const file = fileNameFromPath(markdownPath);
  const dir = markdownPath.slice(0, markdownPath.length - file.length);
  const stem = file.replace(/\.(md|markdown|mdown|mkd)$/i, "");
  return `${dir}${stem || "document"}.pdf`;
}

function ensurePdfExtension(path: string): string {
  return path.toLowerCase().endsWith(".pdf") ? path : `${path}.pdf`;
}

function isWindows(): boolean {
  return /windows|win32|win64/i.test(navigator.userAgent);
}

/**
 * Save the live rendered preview as a PDF (selectable text).
 * On Windows this uses WebView2 PrintToPdf (no print dialog, no
 * tauri.localhost / page-number headers). Elsewhere falls back to window.print().
 */
export async function printMarkdownPreview(options?: {
  defaultPath?: string;
}): Promise<ExportPdfResult> {
  const root = document.querySelector(".markdown-body");
  if (!root) {
    throw new Error("Open a document preview before printing");
  }

  document.body.classList.add("print-preview");
  const cleanup = () => {
    document.body.classList.remove("print-preview");
  };

  try {
    await new Promise<void>((resolve) => {
      window.requestAnimationFrame(() => {
        window.requestAnimationFrame(() => resolve());
      });
    });

    if (isTauri() && isWindows()) {
      const chosen = await save({
        defaultPath: options?.defaultPath,
        filters: [{ name: "PDF", extensions: ["pdf"] }],
      });
      if (!chosen) {
        return "cancelled";
      }

      const { invoke } = await import("@tauri-apps/api/core");
      await invoke("print_webview_to_pdf", {
        path: ensurePdfExtension(chosen),
      });
      return "saved";
    }

    await new Promise<void>((resolve) => {
      const done = () => {
        window.removeEventListener("afterprint", done);
        resolve();
      };
      window.addEventListener("afterprint", done);
      window.print();
      window.setTimeout(done, 60_000);
    });
    return "saved";
  } finally {
    cleanup();
  }
}
