import { openUrl } from "@tauri-apps/plugin-opener";
import { isTauri } from "./tauriEnv";

/** Open a markdown href in the OS default browser instead of the app webview. */
export async function openInDefaultBrowser(href: string): Promise<void> {
  const url = href.trim();
  if (!url || url === "#" || /^javascript:/i.test(url)) {
    return;
  }
  const normalized = url.startsWith("//") ? `https:${url}` : url;
  if (isTauri()) {
    await openUrl(normalized);
    return;
  }
  window.open(normalized, "_blank", "noopener,noreferrer");
}
