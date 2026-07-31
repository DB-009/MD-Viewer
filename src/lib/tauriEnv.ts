/** True when running inside the Tauri desktop webview (not a normal browser). */
export function isTauri(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

export function tauriMissingMessage(): string {
  return "This page is running in a browser, not the desktop app. Close this tab and run: npm run dev:app — then use the Markdown Viewer window that opens.";
}
