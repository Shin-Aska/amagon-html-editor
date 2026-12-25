# Amagon 2

<p align="center">
  <img src="docs/images/logo.png" alt="Amagon 2" width="112" />
</p>

**Design visually. Own the HTML.** Amagon is a local-first desktop editor for building websites with a visual canvas and editable HTML and CSS.

[amagon.app](https://amagon.app) · [What’s new in 2.1](docs/releases/2.1.0/notes.md) · [Open the Tide Atlas sample](docs/releases/2.1.0/Tide-Atlas.amg)

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/releases/2.1.0/editor-prism.png">
  <img src="docs/releases/2.1.0/editor-overprint.png" alt="Amagon editing the Tide Atlas homepage with a selected heading and a lighthouse illustration">
</picture>

In **Tide Atlas**, use the sun and moon in the bottom bar to change the website preview. The lighthouse illustration and its alternative text switch together. For an assistant with a small context window, try the [compact MCP guide](docs/mcp-compact.md).

## Welcome to Amagon 2

On the [welcome screen](docs/images/welcome-2.png), choose **New Project**, open an existing file, or start directly with Bootstrap 5, Tailwind CSS, or vanilla HTML and CSS. After you open a project, switch between a gallery and a list of recent files. Search by name, path, or framework, and use the project menu to pin a favorite or remove an entry.

Use the sun or moon on the welcome screen or in the editor to switch modes. The default theme pairs **Prism** in dark mode with **Overprint** in light mode. Pick another theme, including Amagon Classic, or create your own in **Settings → Appearance**. The welcome artwork follows your palette. Your website keeps its own colors.

<picture>
  <source media="(prefers-color-scheme: light)" srcset="docs/images/editor-2-light.png">
  <img src="docs/images/editor-2.png" alt="Amagon 2 in Split view with a selected heading, its properties and the matching HTML">
</picture>

Choose **Canvas**, **Split**, or **Code** to change how you work. **Preview** shows the current page at desktop, tablet, or phone width. Use the page selector to inspect other pages. This visual preview keeps custom scripts and navigation disabled. Open an exported site in a browser to test its interactions.

## Features

- **Local MCP server** — Connect a trusted client to define project widgets, customize Amagon’s palettes, edit pages, link shared sections and test navigation or forms. Choose read-only access, review each change or allow immediate edits for one session.
- **Visual editing**: Build pages with drag and drop, inline text editing, reusable blocks, and responsive preview modes.
- **Code integration**: Switch to Monaco at any time and keep the visual canvas and HTML in sync in both directions.
- **Theme system**: Edit colors, typography, spacing, borders, and custom CSS from one place, backed by CSS variables.
- **Publish to web**: Publish directly to GitHub Pages, Cloudflare Pages, Neocities, or AWS S3, or add your own provider through `PublisherExtension`.
- **Project workflow**: Manage multi-page projects, assets, reusable blocks, and exports, with an interactive tutorial for first-time users.

## Project files

New desktop projects use the portable `.amg` format: one ZIP64-capable file containing the project document and its imported assets. Existing `.json` projects remain supported. On desktop, Save or Save As opens a guided `.amg` conversion dialog: repair any missing assets with Locate file or Recheck assets, then choose where to save the bundle. The original JSON is not replaced. Conversion never silently replaces the legacy source.

Legacy projects with missing images still open for editing and identify the missing asset paths in a notice that stays until dismissed. Restore the files or replace their references before converting to `.amg`. Media imports preserve filenames containing spaces, Unicode, `#`, and literal `%` characters. Autosave keeps a pending tick through imports and in-flight saves so newly imported assets and font metadata are saved after the current operation settles.

**Asset Manager**, media pickers, and **Web Search** adjust the number of thumbnails per page to fit the window. You can resize the window or change pages without losing your selection.

In an `.amg` project, deleting a file in **Asset Manager** clears its references throughout the project. The blocks stay in place so you can choose replacement media. Undo won’t restore a deleted file.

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

## Take the Amagon 2 tour

Select **Tutorials** on the welcome screen to learn how to start a project, find recent work and switch between Prism and Overprint. With a project open, choose **Explore the editor** to try the canvas, inspector, Split view and Preview. Replay it from **Settings → General → Restart Tutorial** or the **?** in the status bar.

On desktop, **Explore MCP** also offers offline practice on a sample site. It leaves sharing off. Open **Settings → General → Tutorial topics** to see which topics you’ve completed. See the [illustrated tutorial](docs/tutorial.md).

## Connect an MCP client

The desktop editor works offline on its own. For assistance from a client such as Codex, open a project and go to **Global Settings → MCP Server**.

1. Choose **Read only** to inspect pages and run offline browser checks, or **Review edits** to approve changes individually. [YOLO mode](docs/mcp.md#edit-without-review-in-yolo-mode) lets a trusted client edit or delete content, import assets, save the open project, export files and change app-wide UI themes without review.
2. Select **Start sharing**. Copy the Codex or JSON configuration into your local client and reconnect it.
3. Ask the client to inspect the project. In review mode, Amagon shows a diff before applying a proposed change.

For a small model or a short context window, check **Copy compact configuration** before copying. The [compact endpoint](docs/mcp-compact.md) starts with six read-only tools or eight editing tools. It offers searchable recipes, paired website themes, editable sections, visual checks and temporary checkpoints. Existing clients can keep using `/mcp`.

To [build and export without file dialogs](docs/mcp.md#build-and-export-without-file-dialogs), ask the client to upload an image, set the browser title and SEO description, save the open `.amg` and export a single HTML file or a website ZIP to Downloads. The client can also request the regular file picker or export dialog.

Try asking your client to “Test the mobile navigation and tell me where the page overflows.” In review mode, try “Link the footer across the site, then update its text on every page in one review.” The [MCP guide](docs/mcp.md#share-a-footer-across-pages) includes examples and browser test limits.

You can also [create a new widget type](docs/mcp.md#define-a-project-widget-type) with its own inspector fields and reusable layout. Save the project to keep it in **Widgets → Project widgets**. [Custom UI themes](docs/mcp.md#customize-amagons-ui-colors) pair light and dark palettes for Amagon and its code editor. Approving an appearance change saves it across projects and leaves website styling unchanged.

Sharing is off by default. The endpoint listens on `127.0.0.1`. Stopping sharing or closing the project revokes the token. Copy a fresh configuration each time you start sharing. A connected client can read unsaved content and saved UI palettes and may send them to its model provider.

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
| `Ctrl+E` | Toggle Split view |
| `Ctrl+Shift+E` | Export site |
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

The main process authenticates each request and checks its input against the [tool schemas](src/shared/editor/tools.ts). The [editor commands](src/renderer/editor/) recheck the revision before applying either a reviewed or automatic change. YOLO returns the result and current revision directly. For pending reviews or file operations still in progress, check `get_change_status`.

## Export

Projects export to clean HTML:
- No editor artifacts
- Optional inlined or external CSS
- Multi-page site or single self-contained HTML file
- Minification support and asset consolidation
- Standalone output ready for deployment

## License

This project is licensed under the **GNU General Public License v3.0**. See the [LICENSE.txt](LICENSE.txt) file for details.
