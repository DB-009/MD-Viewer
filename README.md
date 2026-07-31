# MD Viewer

A lightweight desktop markdown viewer for local `.md` files.

Made by **DB009**.

## Features

- Open markdown files (`.md`, `.markdown`, `.mdown`, `.mkd`) via the native file dialog
- GitHub Flavored Markdown preview — tables, task lists, strikethrough, and more
- Syntax-highlighted code blocks (light and dark styles)
- Local images resolved relative to the open file (remote and `data:` URLs supported)
- Recent files sidebar (persisted, up to 25) with reopen and remove
- Light / dark theme toggle (persisted; falls back to system preference)
- Split layout: recent files on the left, preview with path header on the right

## Tech stack

Tauri 2 · React 19 · TypeScript · Vite · `react-markdown` · `remark-gfm` · `rehype-highlight`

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
