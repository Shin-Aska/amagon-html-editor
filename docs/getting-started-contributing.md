# Getting Started as a Contributor

Welcome to **Amagon** (internal codename: *Hoarses*). This guide will get you from zero to productive in the codebase.

Amagon is a desktop HTML editor built with Electron, React, and TypeScript. You can drag blocks onto a canvas, edit properties in the inspector, switch to Monaco for code editing, and export standalone sites. The desktop app also serves [MCP tools](mcp.md) for the open project.

For MCP changes, start with `src/shared/editor/access.ts` and `src/shared/editor/tools.ts`. Follow a call through `src/main/mcp/registerMcpIpc.ts` to `src/renderer/editor/session.ts`. Read only exposes inspection tools. Review edits and [YOLO mode](mcp.md#edit-without-review-in-yolo-mode) share validation, revision checks and history. YOLO skips the review for that session. Keep the editor functional with sharing off and keep credentials and publishing out of the tool catalog.

For [direct imports, saves and exports](mcp.md#build-and-export-without-file-dialogs), follow the bounded upload in `src/renderer/editor/assetUpload.ts` through `fileProposals.ts` to the project commands and `src/main/mcp/files.ts`. Run `npm run build` and `npm run test:e2e:electron -- mcp-server.spec.ts`. One test blocks native file dialogs after project setup, drives the HTTP server, and inspects the saved project, HTML and ZIP in an isolated directory.

Build the desktop app and run `npm run test:e2e:electron -- mcp-server.spec.ts tutorial.spec.ts` to exercise all three modes, startup after an upgrade and returning to [tutorial topics](tutorial.md#continue-with-another-topic) in temporary profiles. The desktop sample uses local state. Keep its access selector independent of live sharing. App Settings stores the last introduction shown and the completed topic IDs separately from the startup preference.

[Project widget types](mcp.md#define-a-project-widget-type) use the schema in `src/shared/editor/widgetTypes.ts`. The project store registers them on load and clears them on close. Check the sidebar, inspector, canvas, code round trip and exported markup when changing a binding. [App UI palettes](mcp.md#customize-amagons-ui-colors) use `src/renderer/editor/uiThemes.ts` and the same app settings store as Appearance. They persist independently of the open website.

> **For AI assistants:** read `.aiassistant/rules/project-context.md` first, then come back here for the human-friendly tour.

---

## First Steps

1. **Clone and install**
   ```bash
   npm install
   npm run dev
   ```
2. **Read the dev guide** — See [`docs/development.md`](development.md) for build commands, test commands, and Linux sandbox setup.
3. **Read the architecture overview** — [`GUIDELINES.md`](../GUIDELINES.md) at the repo root is the single most important file for understanding how the codebase is organized. It covers:
   - Tech stack and project structure
   - Data models (Block, ProjectTheme, FontAsset, etc.)
   - Zustand stores and their responsibilities
   - IPC channels reference
   - Architecture diagrams
   - Conventions and patterns
4. **Skim the project context** — [`.aiassistant/rules/project-context.md`](../.aiassistant/rules/project-context.md) is written for AI agents but is also a dense, accurate cheat-sheet of the project's key systems and hard constraints.

---

## Architecture at a Glance

The app runs in three layers:

```mermaid
flowchart TB
  main["MAIN PROCESS (Node.js)<br/>File I/O, IPC handlers, local MCP server,<br/>encryption, media search, native menu, auto-save"]
  renderer["RENDERER PROCESS (React + Vite)<br/>Zustand stores -> Components -> Monaco / Canvas iframe"]
  canvas["CANVAS IFRAME (preview/runtime.ts)<br/>Isolated DOM, block rendering, click/hover/drag relay"]

  main -->|ipcRenderer.invoke / on<br/>via window.api preload bridge| renderer
  renderer -->|postMessage protocol| canvas
```

All main ↔ renderer communication goes through the typed `window.api` bridge defined in `src/preload/index.ts`. Never use `ipcRenderer` directly in renderer code.

---

## Where to Look for What

### I want to work on...

| Feature area                                              | Start with these files                                                                                                                               |
|-----------------------------------------------------------|------------------------------------------------------------------------------------------------------------------------------------------------------|
| **Visual canvas / blocks**                                | `src/renderer/components/Canvas/Canvas.tsx`, `src/preview/runtime.ts`, `src/renderer/registry/registerBlocks.ts`                                     |
| **Block definitions / adding a new block type**           | `src/renderer/registry/registerBlocks.ts`, `src/renderer/registry/ComponentRegistry.ts`                                                              |
| **Inspector panel (property editor)**                     | `src/renderer/components/Inspector/Inspector.tsx` and its sub-components                                                                             |
| **Theme editor / colors / typography**                    | `src/renderer/components/ThemeEditor/ThemeEditor.tsx`, `src/renderer/themes/themePacks.ts`, `src/renderer/themes/componentTokens.ts`                 |
| **Theme gallery / presets**                               | `src/renderer/themes/themeGalleryRegistry.ts`, `src/renderer/themes/themePacks.ts`, `src/renderer/components/ThemeGallery/ThemeMiniPreview.tsx`      |
| **Page / section templates**                              | `src/renderer/templates/pageTemplates.ts`, `src/renderer/templates/sectionTemplates.ts`, `src/renderer/templates/templateTypes.ts`                   |
| **MCP access and transport** | `src/main/mcp/`, `src/shared/editor/tools.ts` |
| **Compact catalog and recipes** | `src/main/mcp/compact.ts`, `src/shared/editor/compact.ts`, `src/shared/editor/recipes.ts`, [compact guide](mcp-compact.md), [implementation plan and model trials](mcp-compact-plan.md) |
| **Website themes and visual checks** | `src/shared/editor/designThemes.ts`, `src/renderer/editor/designProposals.ts`, `src/main/mcp/visualAudit.ts` |
| **Native edits and review** | `src/renderer/editor/`, `src/renderer/components/Mcp/` |
| **Settings dialog**                                       | `src/renderer/components/SettingsDialog/SettingsDialog.tsx`, `src/renderer/store/appSettingsStore.ts`                                                |
| **Credentials / API key management**                      | `src/main/credentialCatalog.ts`, `src/renderer/components/SettingsDialog/CredentialEditModal.tsx`                                                    |
| **Publish to web**                                        | `src/publish/registry.ts`, `src/publish/providers/`, `src/renderer/components/PublishDialog/PublishDialog.tsx`                                       |
| **Tutorial / onboarding**                                 | `src/renderer/components/Tutorial/tutorialSteps.ts`, `src/renderer/store/tutorialStore.ts`                                                           |
| **Code editor (Monaco)**                                  | `src/renderer/components/CodeEditor/CodeEditor.tsx`                                                                                                  |
| **Fonts / Google Fonts browser**                          | `src/renderer/components/ThemeEditor/FontManager.tsx`, `src/renderer/components/ThemeEditor/GoogleFontBrowser.tsx`                                   |
| **Export engine**                                         | `src/renderer/utils/exportEngine.ts`, `src/renderer/utils/blockToHtml.ts`                                                                            |
| **Keyboard shortcuts / command palette**                  | `src/renderer/hooks/useKeyboardShortcuts.ts`, `src/renderer/components/CommandPalette/CommandPalette.tsx`                                            |
| **Toolbar / status bar / sidebar**                        | `src/renderer/components/Toolbar/Toolbar.tsx`, `src/renderer/components/StatusBar/StatusBar.tsx`, `src/renderer/components/Sidebar/Sidebar.tsx`      |
| **Data models / TypeScript types**                        | `src/renderer/store/types.ts`                                                                                                                        |
| **State management**                                      | `src/renderer/store/editorStore.ts`, `src/renderer/store/projectStore.ts`, `src/renderer/store/appSettingsStore.ts` |
| **Main process IPC handlers**                             | `src/main/index.ts`                                                                                                                                  |
| **Preload / bridge**                                      | `src/preload/index.ts`                                                                                                                               |

---

## Key Patterns to Know

1. **Block-based model** — The UI is a tree of `Block` objects, not direct DOM manipulation. Blocks have `id`, `type`, `props`, `styles`, `classes`, `events`, `children`.
2. **Bidirectional sync** — `blockToHtml` and `htmlToBlocks` keep the visual canvas and code editor in sync.
3. **Zustand stores** — State is split across focused stores: `editorStore`, `projectStore`, `appSettingsStore`, `tutorialStore`.
4. **Canvas isolation** — The live preview runs in an iframe (`src/preview/runtime.ts`). The renderer and iframe communicate via `postMessage`.
5. **No direct DOM manipulation** in the renderer. All visual changes flow through the block model → `blockToHtml` → canvas iframe re-render.
6. **IPC bridge** — `window.api` is the only way renderer code talks to the main process. It is typed in `src/preload/index.ts`.
7. **Block IDs** — generated with prefix `blk_` followed by a random string.
8. **History** — 50-entry undo/redo stack managed by `editorStore`. Mutations push snapshots; undo/redo restores them.

---

## Conventions

- **Component files** use PascalCase (e.g. `ThemeEditor.tsx`) and live in their own folder under `src/renderer/components/`.
- **Store files** use camelCase (e.g. `editorStore.ts`).
- **CSS** — component-scoped CSS files in `styles/` or co-located. Theme uses CSS custom properties (`--theme-*`).
- **Never suppress types** — No `as any`, `@ts-ignore`, or `@ts-expect-error`.
- **Never use empty catch blocks** — Always handle or log errors.

---

## Testing

```bash
npm test         # Run all tests (vitest)
npm test:watch   # Watch mode
```

Tests live next to their source files (e.g. `Foo.tsx` → `Foo.test.tsx` or `__tests__/foo.test.ts`). Backend filesystem/archive tests use the Node environment and native fixture paths. The low-memory suite command and stream/transport test conventions are in [Backend test portability](development.md#backend-test-portability).

---

## Need More Context?

- **Architecture deep dive** → [`GUIDELINES.md`](../GUIDELINES.md)
- **Quick system cheat-sheet** → [`.aiassistant/rules/project-context.md`](../.aiassistant/rules/project-context.md)
- **Development / build / Linux sandbox** → [`docs/development.md`](development.md)
- **Known compatibility issues** → [`docs/post-install.md`](post-install.md)

Happy hacking.


## Working on widget editing

Start with `src/renderer/registry/ComponentRegistry.ts` and `registerBlocks.ts` for widget properties. The shared inspector groups controls into Content, Design, and Advanced; `inspectorSchema.ts` handles tab placement, visibility, and search aliases. Assign every widget a profile in `widgetDesigns.ts`. Extend existing styles rather than introducing a new project format. Run the inspector experience tests and widget-design export coverage with one Vitest worker; `tests/electron/widget-experience.spec.ts` exercises the desktop workflow.


## Application appearance and code editing

The default **Amagon 2** family (`amagon-2`) pairs Prism in dark mode with Overprint in light mode. The SVG marks in `src/renderer/brand/` follow the mode. The welcome screen colors its wordmark and CSS folds from the active app palette, including live previews. Existing custom and non-default selections survive upgrades. Settings from the previous release stored Classic by default. On upgrade, an unversioned Classic selection moves to Amagon 2. Choosing Amagon Classic again saves the preference with `appColorThemeVersion: 2`.

The launcher offers framework shortcuts on first use, then a searchable gallery or list with pins. Desktop thumbnails come from the active, saved canvas. The isolated preload measures the visible iframe. The main process checks the calling frame, active session, and capture bounds. The renderer keeps up to ten JPEGs in local storage and drops a thumbnail when the project is removed from recents. Missing previews use initials. Opening and removing desktop recents always use their opaque IDs.

Canvas, Split, and Code share the existing layout and draft controls. The responsive **Preview** dialog uses a sandboxed document with the project theme and a page selector. The status bar controls website color and motion previews independently of the app mode.

App Settings → Appearance provides seven light/dark color families plus custom app themes with live preview, contrast feedback, and JSON sharing. These preferences never change the website’s project theme. The lazy code editor uses locally bundled Monaco, app-matched colors, page-specific drafts, a six-model LRU, HTML/CSS formatting, find/replace, editor preferences, clickable diagnostics, canvas navigation, and on-demand project suggestions. Minimap defaults off; no new dependencies or background indexing services. See [app appearance and code editor](app-appearance-and-code-editor.md) for formats, memory limits, and draft lifetime.


The **Canvas + Code** layout places a resizable canvas on the left and code editor on the right, with the sidebar and inspector hidden. Select it from Change Layout or as the default in App Settings → General. It opens code automatically; the code toggle switches between this layout and Canvas Only. The app mode shortcut sits next to Settings. It moves to the toolbar when the sidebar is hidden.


Canvas widget clicks switch an open code editor to HTML, scroll to the widget’s opening tag, and highlight its complete markup. Re-clicking the same widget reveals it again. Source-only widget identities preserve export markup; a single-version source-range cache uses the existing HTML parser and preserves code drafts.


Amagon 2 bundles Bootstrap 5.3.9, Bootstrap Icons 1.13.2 and Highlight.js 11.13.0 for offline previews and exports. The asset tests compare the checked-in files with their installed npm packages. The font catalog generator fetches validated, pinned upstream data. See the [2.1 release checks](releases/2.1.0/validation.md) for packaging, upgrades and the offline sample. The [2.0 report](releases/2.0.0/validation.md) documents the dependency choices and the [1.11.1 report](releases/1.11.1/validation.md) covers earlier results.

Bundled framework fonts and icons use the CORS-enabled `app-framework` protocol, registered together with `app-media` in one call before Electron is ready.

## Legacy assets and media imports

Legacy JSON projects may open and Save with missing-asset warnings so their references can be repaired. Conversion to `.amg` requires the referenced files to exist. `projectPortability` keeps strict validation by default; only legacy open/save callers request `allowMissingLegacyAssets`, and bundle modes ignore that option.

Import results use encoded runtime URLs while retaining raw filesystem-relative paths. Exercise spaces, Unicode, `#`, literal `%`, `%20`, and `%2F` filenames through image, single-image, and video IPC handlers. Regressions belong in `registerResourceMutationSecurity.test.ts`, `legacySessionlessAssetCompatibility.test.ts`, and the renderer snapshot/command tests. Keep personal reproduction projects outside the repository and use copies when testing Save.

Regression prevention: `.github/workflows/regression.yml` runs the complete Node 22 suite and TypeScript checks on Windows/Linux for code changes on main and pull requests. Release packaging also runs the complete Windows desktop suite and the portable Linux `npm run test:e2e:release` checks, covering asset filename round trips, legacy missing-file repair/conversion, widget controls, application themes, code editing, canvas layouts, and selection. Keep checks sequential and use one worker on memory-limited machines.

Monaco 0.58 word-highlighter cancellation is handled by a scoped build/development transform in `scripts/monacoCancellation.ts`. Real errors remain reported, and rapid page switching is covered by desktop tests. Both Vite configurations use `scripts/monacoSanitizer.ts` to load the installed DOMPurify dependency in place of the copy embedded in Monaco.

Imported font filenames use raw paths at native mutation boundaries and current-session URLs in the renderer. Save encodes new font paths once; font deletion decodes only the current session, and export reads the original scoped URL while writing safe, distinct output filenames. Regression coverage includes font import/save/reopen/export/delete alongside media filename cases.

To check pagination, open Asset Manager with 13 images. The full 800 × 600 dialog shows ten cards in two rows, then three on the next page. Resize the window, try a filter, and delete the last item on a page. The visible range should always match the cards. The Electron regression lives in `tests/electron/project-assets.spec.ts`.

To test media deletion, use an image on a page in an `.amg` project. Delete it in Asset Manager, save, and reopen the file. The block and its alt text should remain, with the source cleared. Legacy JSON keeps the reference for repair.

Desktop manual Save/Save As on a legacy JSON project opens the lazy native `LegacyProjectDialog`. It explains `.amg` conversion, lists missing assets, supports exact-path Locate file repair through an explicit picker, and rechecks externally restored files. Conversion remains disabled until all references validate. Cancel preserves edits and repairs; autosave is paused while this dialog is open. Conversion creates a new owned bundle, preserves the original JSON, and copies the full project asset library (including unreferenced imported assets). Browser JSON persistence and low-level legacy Save remain supported.

Save validation uses the session-bound `assets:listPaths` inventory from the main process, including nested media, nested fonts, and non-media assets; do not infer save completeness from the filtered Asset Manager display list. Repair accepts only canonical paths under assets, denies workspace links and stale sessions, and promotes complete files without overwriting an existing asset. Backend, controller, and desktop regressions cover cancellation, edits before Save, same-path repairs from a differently named replacement, source preservation, and strict conversion after repair.

Asset maintenance is on demand and adds no dependency. The legacy conversion dialog and Asset Manager's **Review unused assets** share a searchable review with at most 25 rendered rows. **Locate multiple files** matches full folder suffixes first, then unique basenames; ambiguous names remain for manual repair, and existing files are never overwritten. Repair and cleanup use bounded batches of up to 10,000 entries. Cleanup checks all pages, themes, presets, saved blocks, templates, and custom CSS, offers both unused files and unused missing font entries, and retains uncertain/dynamic references. Selected files move outside `assets/` to `.amagon-unused-assets`; matching unused font metadata is removed. Review/confirmation and session-scoped Undo preserve recoverability without including trash in `.amg` bundles. Recheck current references and workspace generation before cleanup; preserve strict bundle conversion checks.

Autosave ticks received during an import or save acknowledgement coalesce into one session-scoped pending save. Flush it after the operation and caller metadata updates settle; discard it when its project is replaced or the controller is disposed. Keep controller-owned operations busy through their acknowledgement, and clear completed native progress without leaving a stale busy flag. There is no idle polling timer. The portable release gate includes asset-only and font-only autosave with real image/font fixtures; failures retain live UI, inventory and archive diagnostics.

Linux launchers use `assets/icons/` with transparent square PNGs at 16, 22, 24, 32, 48, 64, 96, 128, 192, 256, 512, 1024 and 2048 pixels. Regenerate them with `npm run generate:icons`, which uses the 1024px Prism master in `assets/app.png`. The 2048px variant is upscaled. electron-builder 27 derives the launcher filename from `desktopName`. Keep it aligned with the application ID used for X11/Wayland window association. `npm run check:linux-package -- path/to/package.deb` validates the actual Debian desktop entry, installed icon dimensions, executable and packaged Electron identity; the release workflow runs this check for Linux packages.
