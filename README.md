# MD Viewer

A lightweight desktop markdown viewer for local `.md` files.

Made by **DB009**.

## Features

- Open markdown files (`.md`, `.markdown`, `.mdown`, `.mkd`) via the native file dialog
- **Open Workspace file** — pick a folder (or workspace root) and import discovered markdown into a new or existing file group
- **Drag and drop** files or folders onto the window — a single document opens directly; folders and multi-file drops (including `.code-workspace` files) go to the import window, which also reports referenced images found / missing on disk. Grouping is optional when only one document is found
- GitHub Flavored Markdown preview — tables, task lists, strikethrough, footnotes, and more
- Safe inline HTML — `<details>` / `<summary>`, `<kbd>`, `<mark>`, `<sub>` / `<sup>`, sized images (scripts and unsafe attributes are stripped)
- YouTube / Vimeo video embeds with an **Open video in browser** fallback link; image links render as link cards
- Mermaid diagrams (follow the light / dark mode)
- Document styling matches the MDStash web viewer (tables, blockquotes, code, details), tinted by the accent colour
- Optional per-document **Break on every newline** mode (single newlines render as hard breaks; standard Markdown soft breaks otherwise)
- Syntax-highlighted code blocks (light and dark styles)
- Local images resolved relative to the open file (remote and `data:` URLs supported)
- External links open in your default browser
- **Export as PDF** — saves the rendered preview with selectable text (no print dialog; no page headers/footers)
- Light / dark / system mode toggle, plus an **Appearance** window (palette button next to the toggle) with accent colours (presets or custom) and app colour palettes — all persisted
- Open documents **auto-reload** when changed on disk, with a brief status toast
- Missing files (deleted on disk) are marked with a red **Deleted** status in recent, pinned, and group views
- Default browser/webview right-click menu is suppressed; custom menus appear only where actions exist
- **Rename** files from context menus (prompts for a new name, renames on disk, and updates recent / pins / groups)

### Layout

- Three-column shell: library sidebar, left-aligned document viewer, document panel
- Document fills the center column and scales with the window (no fixed centered container)
- Drag handles to resize the left and right sidebars
- Collapse / expand either sidebar; widths and collapse state are persisted
- Collapsed left rail: expand, theme, appearance, open file, open workspace, pinned / recent / file-group popups (with hover tooltips)
- Collapsed right rail: expand-only strip

### Library (left)

- Tabs for **File Groups** (first) and **Recent Files**
- On first launch, if there are no file groups but there are recent files, the sidebar opens on **Recent Files** (one-time boot check)
- Recent list (up to 25), with pin-to-top and thumbtack markers
- Recent order stays put when you open a file from Recent, a group, or a linked doc — it only auto-updates when you use **Open**
- **Right-click** a recent file for Open / Rename / Remove from recent
- File groups you can create, delete, and open
- Opening a group shows a Google Docs–style card grid — each card renders a miniature first-page preview; the label under each card is the **filename** (long names truncate with `…`)
- Group card previews load progressively (cached between visits) with a loading status in the header
- On the group card grid, **right-click** a card for Open / Rename / Add to group / Remove from this group (remove asks for confirmation)
- Opening a document from a group shows a **Back to \<group\>** control in the preview bar

### Document panel (right)

- **Export as PDF** — writes the current preview to a PDF file you choose
- **Break on every newline** — toggles soft-break rendering for the current file only (persisted per path)
- **Mark as recent** — adds the open document to Recent or moves it to the top
- Pin / unpin the open document
- Add the document to an existing group, or create a new group
- Accordions with live counts (disabled when empty):
  - **On this page** — heading outline (H1–H3); click to jump to a section
  - **In groups** — membership; open a group’s card view or remove from a group
  - **Linked documents** — local `.md` links in the file; open them directly
  - **Images** — thumbnails from the rendered preview; click to scroll to that image in the document
- Opening a doc from a group card expands this panel and opens **In groups**

## Tech stack

Tauri 2 · React 19 · TypeScript · Vite · `react-markdown` · `remark-gfm` · `remark-breaks` · `rehype-raw` / `rehype-sanitize` · `rehype-highlight` · Mermaid

## Prerequisites

- Node.js 20+
- Rust (`rustup`)
- Windows WebView2 (usually preinstalled)
- Visual Studio Build Tools with the C++ workload (for compiling Tauri on Windows)

## Develop

```bash
npm install
npm run dev:app
```

Use the **MD Viewer** desktop window that opens — not the `http://localhost:1420` browser tab (file dialogs only work in the app).

`npm run dev:app` also puts Rust/`cargo` on PATH, so it works even if your terminal was opened before Rust was installed.

## Build

```bash
npm run tauri build
```
