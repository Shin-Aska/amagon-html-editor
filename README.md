# Amagon HTML Editor

<p align="center">
  <img src="docs/images/logo.png" alt="Amagon Logo" width="200" />
</p>

Amagon is an offline desktop HTML editor for building block-based pages visually, then dropping to raw code when you need it.

[amagon.app](https://amagon.app)

![Amagon 2 project launcher](docs/images/welcome-2.png)

## Features

- **Local MCP server** — Connect a trusted client to test navigation and forms, edit any page by ID, and keep shared sections in sync across pages. Review document changes in the editor.
- **Visual editing**: Build pages with drag and drop, inline text editing, reusable blocks, and responsive preview modes.
- **Code integration**: Switch to Monaco at any time and keep the visual canvas and HTML in sync in both directions.
- **Theme system**: Edit colors, typography, spacing, borders, and custom CSS from one place, backed by CSS variables.
- **Publish to web**: Publish directly to GitHub Pages, Cloudflare Pages, Neocities, or AWS S3, or add your own provider through `PublisherExtension`.
- **Project workflow**: Manage multi-page projects, assets, reusable blocks, and exports, with an interactive tutorial for first-time users.

## Project files

New desktop projects use the portable `.amg` format: one ZIP64-capable file containing the project document and its imported assets. Existing `.json` projects remain supported. On desktop, Save or Save As opens a guided `.amg` conversion dialog: repair any missing assets with Locate file or Recheck assets, then choose where to save the bundle. The original JSON is not replaced. Conversion never silently replaces the legacy source.

Legacy projects with missing images still open for editing and identify the missing asset paths in a notice that stays until dismissed. Restore the files or replace their references before converting to `.amg`. Media imports preserve filenames containing spaces, Unicode, `#`, and literal `%` characters. Autosave keeps a pending tick through imports and in-flight saves so newly imported assets and font metadata are saved after the current operation settles.

For large projects, **Locate multiple files** repairs matching filenames in batches, and searchable lists show 25 entries at a time. The conversion dialog and **Asset Manager → Review unused assets** offer cleanup of unused files and unused missing font entries. Review the selection, confirm, and use **Undo cleanup** to restore it before leaving or converting the project. Files move to project trash and are excluded from the saved bundle; assets with uncertain usage are kept.

Browser development continues to use legacy JSON projects. Version 1 intentionally does not add OS file association, double-click/command-line opening, browser-side `.amg` reading, signing, or encryption. See [the AMG v1 format specification](docs/amg-format-v1.md) for package layout, hashes, limits, migration rules, errors, and security boundaries.

## Getting Started

```bash
npm install
npm run dev
```

See [docs/development.md](docs/development.md) for the full development guide, build commands, and Linux sandbox setup.

New to the codebase? Start with [docs/getting-started-contributing.md](docs/getting-started-contributing.md) for a contributor-friendly tour of the architecture, conventions, and where to find things. For the one-worker test command and cross-platform backend checks, see [Backend test portability](docs/development.md#backend-test-portability).

## System Requirements & Compatibility

Amagon targets standard Windows 10/11 and mainstream Linux distributions. See [docs/post-install.md](docs/post-install.md) for known compatibility issues and fixes (ReviOS, Ubuntu 24.04+ sandbox crash, etc.).

## Take the Amagon 2.0 tour

Open a project and choose **Explore the editor** to learn the canvas, inspector, responsive previews, saving and export. On desktop, choose **What’s new in 2.0** to practice an FAQ test, an edit on another page and a shared footer on a sample site. The sample works offline and leaves your project and sharing settings untouched.

Replay either tour from **Global Settings → General**. The [illustrated tutorial](docs/tutorial.md) walks through each exercise.

## Connect an MCP client

The desktop editor works offline on its own. For assistance from a client such as Codex, open a project and go to **Global Settings → MCP Server**.

1. Choose **Read only** to inspect pages and run offline browser checks, or **Review edits** to allow proposals.
2. Select **Start sharing**. Copy the Codex or JSON configuration into your local client and reconnect it.
3. Ask the client to inspect the project. In review mode, Amagon shows a diff before applying a proposed change. Save your project as usual.

Try asking your client to “Test the mobile navigation and tell me where the page overflows.” In review mode, try “Link the footer across the site, then update its text on every page in one review.” The [MCP guide](docs/mcp.md#share-a-footer-across-pages) includes examples and browser test limits.

Sharing is off by default. The endpoint listens on `127.0.0.1`. Stopping sharing or closing the project revokes the token. Copy a fresh configuration each time you start sharing. A connected client can read unsaved content and may send it to its model provider.

Version 2 replaces in-app chat, model setup, and generation shortcuts with [the MCP integration](docs/mcp.md). Manual HTML, CSS, JavaScript, and visual editing remain available without a client.

## Keyboard Shortcuts

| Shortcut | Action |
|----------|--------|
| `Ctrl+S` | Save project |
| `Ctrl+Shift+S` | Save As |
| `Ctrl+O` | Open project |
| `Ctrl+Z` | Undo |
| `Ctrl+Y` / `Ctrl+Shift+Z` | Redo |
| `Ctrl+C` | Copy selected block |
| `Ctrl+X` | Cut selected block |
| `Ctrl+V` | Paste block |
| `Ctrl+D` | Duplicate selected block |
| `Delete` / `Backspace` | Delete selected block |
| `Escape` | Deselect / Cancel drag |
| `Ctrl+E` | Toggle code editor |
| `Ctrl+\` | Toggle left sidebar |
| `Ctrl+/` | Toggle right sidebar |
| `Ctrl+K` | Open command palette |
| `Ctrl+?` | Show keyboard shortcuts |

## Project Structure

```text
src/
├── main/                 # Electron main process
│   ├── mcp/              # Local transport, project access and offline browser tests
│   ├── credentialCatalog.ts  # Credential definition registry
│   └── publishCredentials.ts # Publish credential storage
├── preload/              # Electron preload scripts
├── preview/              # Canvas runtime (iframe content)
├── publish/              # Publish-to-web extension system
│   ├── registry.ts       # Publisher registration
│   ├── types/            # Extension API types
│   ├── providers/        # GitHub Pages, Cloudflare Pages, Neocities, AWS S3
│   └── validators/       # Per-provider validators
├── renderer/             # React app
│   ├── components/       # React components
│   │   ├── Mcp/          # Sharing controls and change review
│   │   ├── Canvas/       # Visual canvas
│   │   ├── CodeEditor/   # Monaco code editor
│   │   ├── ThemeEditor/  # Theme editing UI
│   │   ├── PublishDialog/ # Publish UI
│   │   └── ...           # Inspector, Toolbar, Sidebar, Tutorial, etc.
│   ├── hooks/            # Custom React hooks
│   ├── registry/         # Block definitions (50+ types)
│   ├── store/            # Zustand stores (includes tutorialStore)
│   ├── styles/           # CSS styles
│   └── utils/            # Utility functions
└── types/                # TypeScript types
```

## Tech Stack

- **App shell**: Electron
- **Build**: Vite
- **UI**: React, TypeScript, Zustand
- **Editing**: Monaco Editor, parse5, highlight.js
- **Interaction**: dnd-kit, react-resizable-panels
- **Styling**: Bootstrap 5, Lucide React

## Architecture

### State Management
- **EditorStore**: Current page blocks, selection, history (undo/redo), clipboard
- **ProjectStore**: Project settings, pages, user blocks, file paths, theme
- **MCP session** — Holds the active revision and pending review in memory while a project is shared.

### Canvas Rendering
The canvas runs in an isolated iframe. Blocks are rendered to HTML, sent with `postMessage`, and user interactions are relayed back.

### MCP requests

The main process authenticates each request and checks its input against the [tool schemas](src/shared/editor/tools.ts). The [editor commands](src/renderer/editor/) read the live project or prepare a proposed change. Applying a proposal rechecks the project revision and uses the same stores as manual editing. The client can check the outcome with `get_change_status`.

## Export

Projects export to clean HTML:
- No editor artifacts
- Optional inlined or external CSS
- Multi-page site or single self-contained HTML file
- Minification support and asset consolidation
- Standalone output ready for deployment

## License

This project is licensed under the **GNU General Public License v3.0**. See the [LICENSE.txt](LICENSE.txt) file for details.


## Widget editing

Every widget uses a searchable inspector with Content, Design, and Advanced tabs. Design includes widget presets, theme color references, shadows, opacity, sizing, grid controls, and image fitting. Reset individual properties or style overrides without replacing content; repeated items can be duplicated and reordered. Closed inspector sections mount their editors only when opened.


## Application appearance and code editing

App Settings → Appearance provides six light/dark color families plus custom app themes with live preview, contrast feedback, and JSON sharing. These preferences never change the website’s project theme. The lazy code editor uses locally bundled Monaco, app-matched colors, page-specific drafts, a six-model LRU, HTML/CSS formatting, find/replace, editor preferences, clickable diagnostics, canvas navigation, and on-demand project suggestions. Minimap defaults off; no new dependencies or background indexing services. See [app appearance and code editor](docs/app-appearance-and-code-editor.md) for formats, memory limits, and draft lifetime.


The **Canvas + Code** layout places a resizable canvas on the left and code editor on the right, with the sidebar and inspector hidden. Select it from Change Layout or as the default in App Settings → General. It opens code automatically; the code toggle switches between this layout and Canvas Only. App color themes remain in App Settings → Appearance; the toolbar color-theme shortcut has been removed.


Canvas widget clicks switch an open code editor to HTML, scroll to the widget’s opening tag, and highlight its complete markup. Re-clicking the same widget reveals it again. Source-only widget identities preserve export markup; a single-version source-range cache uses the existing HTML parser and preserves code drafts.


Release 1.11.1 combines the widget, theme, and code-editor improvements with the legacy-project and media-import corrections. The npm manifest and lockfile record compatible upstream updates; bundled Bootstrap 5.3.8, Bootstrap Icons 1.13.2, and Highlight.js 11.12.0 assets match previews and exports. Font catalog generation fetches validated, pinned upstream data instead of installing an unused generation CLI. See [release validation](docs/releases/1.11.1/validation.md).

Bundled framework fonts and icons use the CORS-enabled `app-framework` protocol, registered together with `app-media` in one call before Electron is ready.

Release builds run the full regression suite and desktop workflow checks before packaging. Use `npm test -- --maxWorkers=1` and `npm run test:e2e:release` to run these checks locally after building the app.

Monaco 0.54 word-highlighter cancellation is handled by a scoped build/development transform in `scripts/monacoCancellation.ts`. Real errors remain reported, and rapid page switching is covered by desktop tests. Both Vite configurations use `scripts/monacoSanitizer.ts` to load the installed DOMPurify dependency in place of the copy embedded in Monaco.

Imported font filenames use raw paths at native mutation boundaries and current-session URLs in the renderer. Save encodes new font paths once; font deletion decodes only the current session, and export reads the original scoped URL while writing safe, distinct output filenames. Regression coverage includes font import/save/reopen/export/delete alongside media filename cases.

Linux launchers use `assets/icons/` with transparent square PNGs at 16, 22, 24, 32, 48, 64, 96, 128, 192, 256, 512, 1024 and 2048 pixels. Regenerate them with `npm run generate:icons`, which reuses the existing square artwork embedded in `assets/app.ico`; sizes above its 512px source are upscaled. Keep `desktopName` and `linux.syncDesktopName` aligned with the installed launcher for X11/Wayland window association. `npm run check:linux-package -- path/to/package.deb` validates the actual Debian desktop entry, installed icon dimensions, executable and packaged Electron identity; the release workflow runs this check for Linux packages.
