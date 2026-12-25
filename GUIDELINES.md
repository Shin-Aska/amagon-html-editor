# Amagon HTML Editor — Codebase Guidelines

> **Purpose:** Compact reference for AI assistants working in this codebase.
>
> **Documentation rule:** When a feature changes, update `GUIDELINES.md`, `README.md`, `docs/getting-started-contributing.md`, and `.aiassistant/rules/project-context.md` in the same PR or commit.

---

## 1. What Is This?

**Amagon HTML Editor** is an offline visual HTML editor for drag-and-drop page building, inline editing, Monaco code editing, and static-site export. Its optional desktop MCP server shares the open project with a local client.

- **Repo:** `github.com/Shin-Aska/amagon-html-editor`
- **License:** GPL v3.0
- **App ID:** `com.hoarses.editor`

---

## 2. Tech Stack

| Layer | Technology |
|-------|------------|
| Desktop shell | Electron 42 |
| Frontend | React 19, TypeScript 6.0 |
| Build | Vite 7 via electron-vite 5 |
| State | Zustand 5 |
| Code editor | Monaco Editor 0.53 |
| Drag-and-drop | @dnd-kit/core + sortable |
| HTML parsing | parse5 8 |
| Formatting | Prettier 3.8 |
| Icons | lucide-react |
| Testing | Vitest 4 + jsdom |
| Packaging | electron-builder 26 |

---

## 3. Project Structure

```
src/
├── main/                   # Electron main process (Node.js)
│   ├── index.ts            # Entry point, IPC handlers, file I/O
│   ├── mcp/                # Streamable HTTP transport, authenticated IPC and offline browser tests
│   ├── cryptoHelpers.ts    # API key encryption (safeStorage / AES-256-GCM)
│   ├── credentialCatalog.ts # Credential definition registry for all providers
│   ├── publishCredentials.ts # Publish credential storage helpers
│   ├── mediaSearchService.ts # Pexels/Pixabay image search
│   └── menu.ts             # Native app menu
│
├── preload/
│   └── index.ts            # contextBridge → exposes `window.api`
│
├── preview/
│   └── runtime.ts          # Runs inside the canvas iframe
│
├── publish/                # Publish-to-web extension system
│   ├── index.ts            # Public entry point
│   ├── registry.ts         # Publisher registration and lookup
│   ├── types/              # PublisherExtension, PublishResult, ValidationResult, etc.
│   ├── providers/
│   │   ├── github/         # GitHub Pages adapter
│   │   ├── cloudflare/     # Cloudflare Pages adapter
│   │   ├── neocities/      # Neocities adapter
│   │   └── aws-s3/         # AWS S3 static-site adapter
│   └── validators/         # Per-provider credential + file validators
│
├── renderer/               # React app (Vite-bundled)
│   ├── App.tsx             # Root component, layout orchestration
│   ├── canvas.html         # Iframe shell for live preview
│   ├── canvasRuntime.ts    # Canvas initialisation
│   │
│   ├── components/         # ~30 top-level components
│   │   ├── Mcp/            # Sharing controls, pending request and Monaco diff
│   │   ├── Canvas/         # Iframe wrapper for visual editing
│   │   ├── CodeEditor/     # Monaco editor wrapper
│   │   ├── Inspector/      # Property/style panel (~20 sub-components)
│   │   │   └── FontPickerField.tsx  # Per-block font dropdown (button trigger + portal)
│   │   ├── ThemeEditor/    # Visual theme editor (colors, typography, etc.)
│   │   │   ├── FontManager.tsx           # Import custom font files (.ttf/.otf/.woff/.woff2)
│   │   │   ├── GoogleFontBrowser.tsx     # Browse, search, and download Google Fonts from bundled catalog
│   │   │   ├── GoogleFontBrowser.css     # Styles for Google Fonts browser UI
│   │   │   └── TypographyFontPicker.tsx  # Theme-level font dropdown (button trigger + portal)
│   │   ├── Sidebar/        # Block library + page tree
│   │   ├── Toolbar/        # Action buttons
│   │   ├── CommandPalette/ # Cmd+K search
│   │   ├── ExportDialog/   # Export configuration
│   │   ├── PublishDialog/  # Publish-to-web UI (provider selection, credentials, progress)
│   │   ├── NewProjectWizard/
│   │   ├── SettingsDialog/ # Includes CredentialEditModal for per-service credential editing
│   │   ├── AssetManager/   # Media/asset UI
│   │   ├── CredentialManager/ # API key overview popover in toolbar
│   │   ├── BlockTree/      # DOM tree visualisation
│   │   ├── ContextMenu/
│   │   ├── StatusBar/      # Status bar with tutorial progress feedback
│   │   ├── Toast/          # Notifications
│   │   ├── Tutorial/       # Interactive onboarding overlay system
│   │   │   ├── TutorialOverlay.tsx   # Main overlay controller
│   │   │   ├── TutorialInfoBox.tsx   # Step info box with choices
│   │   │   ├── SpotlightMask.tsx     # Spotlight highlight mask
│   │   │   ├── TutorialArrow.tsx     # Directional pointer arrow
│   │   │   ├── WelcomeTourDialog.tsx # Initial welcome / tutorial launch dialog
│   │   │   ├── tutorialSteps.ts      # Core step definitions
│   │   │   └── branches/            # Branching tutorial paths
│   │   │       ├── mcpTutorial.ts
│   │   │       ├── publishTutorial.ts
│   │   │       └── webMediaSearchTutorial.ts
│   │   └── …others (WelcomeScreen, AboutAmagon, PageModal, etc.)
│   │
│   ├── data/               # Static data files and catalog
│   │   ├── google-fonts-catalog.json   # Bundled catalog of ~1,500 Google Fonts metadata
│   │   └── googleFontsCatalog.ts       # Typed module exporting catalog and preview URL helper
│   │
│   ├── store/              # Zustand stores
│   │   ├── editorStore.ts  # Blocks, selection, history, clipboard
│   │   ├── projectStore.ts # Project settings, pages, themes, user blocks
│   │   ├── appSettingsStore.ts # UI preferences (theme, layout, tutorial state)
│   │   ├── tutorialStore.ts    # Interactive tutorial step state and action listener
│   │   ├── toastStore.ts   # Notification state
│   │   └── types.ts        # Shared TypeScript types
│   │
│   ├── registry/
│   │   ├── ComponentRegistry.ts # Block type registry class
│   │   └── registerBlocks.ts    # 50+ block definitions
│   │
│   ├── utils/
│   │   ├── blockToHtml.ts  # Block → HTML serialisation
│   │   ├── htmlToBlocks.ts # HTML → Block parsing
│   │   ├── exportEngine.ts # Export to file(s)
│   │   ├── api.ts          # IPC bridge wrapper
│   │   └── …helpers
│   │
│   ├── constants/
│   │   └── tutorialEvents.ts # Tutorial action type constants
│   │
│   ├── hooks/
│   │   └── useKeyboardShortcuts.ts
│   │
│   └── styles/             # Component CSS files
│
└── shared/
    └── welcomeBlocks.ts    # Default welcome page template
```

---

## 4. Architecture Overview

```mermaid
flowchart TB
  main["MAIN PROCESS (Node.js)<br/>File I/O, IPC handlers, local MCP server,<br/>encryption, media search, native menu, auto-save"]
  renderer["RENDERER PROCESS (React + Vite)<br/>Zustand stores -> Components -> Monaco / Canvas iframe"]
  canvas["CANVAS IFRAME (preview/runtime.ts)<br/>Isolated DOM, block rendering, click/hover/drag relay"]

  main -->|ipcRenderer.invoke / on<br/>via window.api preload bridge| renderer
  renderer -->|postMessage protocol| canvas
```

**Key patterns:**
- **IPC bridge** — `preload/index.ts` exposes typed `window.api` namespaces: `project`, `assets`, `autosave`, `menu`, `app`, `mcp`, `mediaSearch`, `fonts`.
- **Block model** — The UI uses `Block` objects instead of direct DOM mutation.
- **Sync layer** — `blockToHtml` and `htmlToBlocks` keep the canvas and code editor aligned.
- **Canvas isolation** — Live preview runs in an iframe and uses `postMessage`.

---

## 5. Data Models

### Block

```typescript
interface Block {
  id: string                        // e.g. "blk_abc123"
  type: string                      // registered block type
  tag?: string                      // HTML tag override
  props: Record<string, unknown>    // component-specific properties
  styles: Record<string, string>    // inline CSS
  classes: string[]                 // CSS class names
  events?: Record<string, string>   // JS event handlers
  content?: string                  // raw HTML escape hatch
  children: Block[]                 // nested blocks
  locked?: boolean                  // prevents editing
}
```

### FontAsset

```typescript
interface FontAsset {
  id: string           // uuid generated on import
  name: string         // CSS font-family name (e.g. "MyFont")
  relativePath: string // path inside project dir (e.g. "assets/fonts/MyFont.woff2")
  format: string       // 'ttf' | 'otf' | 'woff' | 'woff2'
  weight?: string      // CSS font-weight (default '400')
  style?: string       // 'normal' | 'italic' (default 'normal')
}
```

FontAssets are stored in `state.fonts` at the top level of `projectStore`. System fonts use an empty `relativePath` and resolve by CSS name only.

### Project File (`.json`)

```typescript
{
  version?: string
  settings: {
    name: string
    framework: 'bootstrap-5' | 'tailwind' | 'vanilla'
    theme: ProjectTheme
    themeVariants?: ProjectThemeVariants
    customCss?: string
    fonts?: FontAsset[]  // persisted font definitions
  }
  pages: Page[]          // each has id, title, slug, blocks[], meta
  folders: PageFolder[]  // organisational grouping
  userBlocks: UserBlock[] // saved reusable blocks
  customPresets?: ProjectTheme[]
  publisherConfig?: PublisherConfig  // selected provider + last publish metadata
}
```

### PublisherConfig

```typescript
interface PublisherConfig {
  providerId: string          // e.g. 'github-pages', 'cloudflare-pages', 'neocities', 'aws-s3'
  encryptedCredentials?: string
  lastPublishedUrl?: string
  lastPublishedAt?: string
}
```

### Theme

```typescript
interface ProjectTheme {
  name: string
  colors: { primary, secondary, accent, background, surface, text, textMuted, border, success, warning, danger }
  typography: { fontFamily, headingFontFamily, baseFontSize, lineHeight, headingLineHeight }
  spacing: { baseUnit: string, scale: number[] }
  borders: { radius, width, color }
  customCss: string
  customCssFiles: CssFile[]
}
```

Themes compile to `--theme-*` CSS custom properties. Light/dark variants are supported via `html[data-page-theme]` and `prefers-color-scheme`.

### ComponentTokens

```typescript
interface ComponentTokens {
  shadows: { sm, md, lg, xl }
  button: { borderRadius, padding, fontWeight, textTransform, shadow }
  card: { borderRadius, shadow, borderWidth, padding }
  headings: { fontWeight, letterSpacing }
  form: { inputBorderRadius, inputPadding, labelFontWeight }
}
```

Component tokens are per-theme design parameters that control shadows, button styling, card styling, heading typography, and form element defaults. They are stored in `theme.componentTokens` and referenced by UI components to maintain consistent styling across blocks. See `src/renderer/themes/componentTokens.ts` for the default token factory.

---

## 6. Zustand Stores

| Store | File | Responsibility |
|-------|------|---------------|
| `editorStore` | `store/editorStore.ts` | Current page blocks, selection, 50-step undo/redo, clipboard, drag state, layout |
| `projectStore` | `store/projectStore.ts` | Project settings, pages, folders, theme variants, user blocks, custom presets, publisher config |
| `useSharing` | `components/Mcp/McpConnection.tsx` | Ephemeral sharing status for the open desktop project |
| `appSettingsStore` | `store/appSettingsStore.ts` | App-level UI preferences (light/dark theme, default layout, tutorial enabled/completed flags, show restart-tutorial button) |
| `tutorialStore` | `store/tutorialStore.ts` | Interactive tutorial step state, branching paths, reactive action listener |
| `toastStore` | `store/toastStore.ts` | Notification display |

---

## 7. Local MCP server

See [the client guide](docs/mcp.md) for setup and the tool list. The editor makes no model requests. Client configuration, model credentials and conversations belong to the external client.

- `src/shared/editor/tools.ts` defines strict Zod inputs, tool descriptions and bridge types. `src/shared/editor/access.ts` lists the three session modes. Default to **Read only** and register only inspection tools in that mode. Never persist a YOLO selection.
- Preserve the original `/mcp` catalog. The [compact profile](docs/mcp-compact.md) at `/mcp/compact` shares its permissions and renderer session. Add compact-only operations in `src/shared/editor/compact.ts` and validate the exact native input again after unwrapping `read` or `edit`. Keep references, checkpoints and revision history scoped to this share. Serve bundled guidance without interpolating project data.
- Keep website tokens in the project and responsive styles on native blocks. Test an untouched legacy project as well as both themes after a code edit, save, reopen and export. Use `src/renderer/editor/compact.test.ts` for editor behavior and `npm run test:e2e:electron -- mcp-server.spec.ts -g "compact design matrix"` after building to check all three frameworks.
- `src/shared/editor/widgetTypes.ts` validates project-defined widget types at both the MCP and project-file boundaries. Store these in `projectSettings.widgetTypes` and refresh the project registry on each replacement. Render declarative parts as escaped HTML and keep editor metadata out of exports.
- `src/renderer/editor/uiThemes.ts` limits application settings access to UI color families and light/dark mode. Check the live revision and persist through `useAppSettingsStore`. Keep app changes separate from project theme updates and page history.
- `src/main/mcp/` serves Streamable HTTP at `127.0.0.1`, verifies the Host, Origin and bearer token, and routes calls to the current editor session. Keep the token in main-process memory. Copy it only on an explicit user action. Never log a config or include it in a test trace.
- `src/renderer/editor/` uses native block definitions and editor state. Require the live revision for writes and recheck it before applying. **Review edits** requires local approval except for selection. **YOLO mode** uses the same validation, history and result fields, applies directly and returns the current revision. Check `get_change_status` for pending reviews and long file operations.
- [Direct file operations](docs/mcp.md#build-and-export-without-file-dialogs) use session-bound upload chunks, the project mutation queue, the existing save coordinator and the shared export engine. Only the final upload chunk proposes a change. Use exclusive creation for uploaded assets and new HTML/ZIP downloads. Preserve the native picker and export dialog when the client omits `file` or `mode`. Never accept client filesystem paths.
- Keep credentials, arbitrary file paths, publishing, raw code execution, and server controls outside the tool catalog. Static captures disable scripting. Interactive tests use a sandboxed window, [Electron’s isolated world](https://www.electronjs.org/docs/latest/api/web-contents#contentsexecutejavascriptinisolatedworldworldid-scripts-usergesture) for fixed actions, a nonced Bootstrap runtime and a separate session with [permissions denied](https://www.electronjs.org/docs/latest/api/session#sessetpermissioncheckhandlerhandler). Keep arbitrary client code, project scripts and external requests disabled.
- `src/renderer/editor/sharedComponents.ts` plans changes to native block trees. Use `preparePageChange` for reviewed changes across pages and keep local block identities stable. Store link metadata only on project block roots. Keep it out of exported markup.
- Test all three modes with `src/main/mcp/server.test.ts`, `src/renderer/editor/session.test.ts`, and `tests/electron/mcp-server.spec.ts`. Include rollback or rejection, stale proposals, and session revocation.

---

## 8. IPC Channels Reference

| Namespace | Key Channels |
|-----------|-------------|
| `project` | `save`, `saveAs`, `load`, `loadFile`, `exportHtml`, `exportSite`, `openInBrowser`, `getRecent`, `new`, `getDir` |
| `assets` | `selectImage`, `selectSingleImage`, `selectVideo`, `list`, `delete`, `readAsset`, `readFileAsBase64`, `import` |
| `autosave` | `start`, `stop` + `auto-save-tick` event |
| `menu` | `setProjectLoaded` + `menu:action` event |
| `app` | `getVersion`, `canvasPreview`, `isEncryptionSecure`, `getCredentials`, `getCredentialDefinitions`, `getCredentialValues`, `saveCredential`, `deleteCredential`, `getSettings`, `saveSettings` |
| `mcp` | `status`, `start`, `stop`, `copy`, `reply`, `onStatus`, `onRequest`, `importAsset`, `writeExport` |
| `mediaSearch` | `getConfig`, `setConfig`, `search`, `downloadAndImport` |
| `publish` | `getProviders`, `getCredentials`, `saveCredentials`, `deleteCredentials`, `validate`, `publish` + `publish:progress` event |
| `fonts` | `listSystem`, `importFile`, `copySystemFont`, `deleteFont`, `listProject`, `downloadGoogleFont` |

**Canvas ↔ Renderer:** `postMessage` with `source: 'canvas-runtime'` and types: `clicked`, `contextMenu`, `moveBlock`, `updateText`, `keydown`, `hovered`.

---

## 9. Block Registry

`src/renderer/registry/registerBlocks.ts` defines **63 built-in block types** in 7 categories. Project-defined types appear separately in **Project widgets**.

**Layout (6):** `container`, `row`, `column`, `section`, `divider`, `spacer`

**Typography (5):** `heading`, `paragraph`, `blockquote`, `list`, `code-block`

**Media (4):** `image`, `video`, `icon`, `carousel`

**Components (24):** `navbar`, `hero`, `feature-card`, `footer`, `accordion`, `tabs`, `pricing-table`, `testimonial`, `cta-section`, `modal`, `page-list`, `alert`, `badge`, `progress`, `spinner`, `breadcrumb`, `pagination`, `table`, `dropdown`, `offcanvas`, `card`, `social-links`, `cookie-banner`, `back-to-top`

**Interactive (13):** `button`, `link`, `form`, `input`, `textarea`, `checkbox`, `select`, `radio`, `range`, `file-input`, `countdown`, `before-after`, `map-embed`

**Sections (9):** `stats-section`, `team-grid`, `gallery`, `timeline`, `logo-cloud`, `process-steps`, `newsletter`, `comparison-table`, `contact-card`

**Embed (2):** `raw-html`, `iframe`

Each registration defines: label, icon, default props schema, allowed children, and HTML rendering rules.

### Category Descriptions

- **Layout** — Structure and spacing elements that organize content flow
- **Typography** — Text and content presentation blocks
- **Media** — Image, video, and icon display elements
- **Components** — Complex reusable widgets (navbars, modals, tables, cards, etc.)
- **Interactive** — User interaction elements (forms, buttons, dropdowns, and interactive widgets like countdowns and sliders)
- **Sections** — Full-width composite sections with multiple sub-elements (hero sections, stats displays, team grids, galleries, etc.)
- **Embed** — Raw HTML and iframe embedding for custom content

### PropType Reference

Each block's props use these PropTypes (defined in `src/renderer/registry/ComponentRegistry.ts`):

- **text** — Plain text input
- **textarea** — Multi-line text input
- **number** — Numeric input with optional min/max
- **boolean** — Checkbox/toggle
- **select** — Dropdown with predefined options
- **color** — Color picker
- **image** — Image file upload/selection
- **video** — Video URL or upload
- **icon** — Icon picker (lucide-react)
- **url** — URL input with page link suggestions
- **carousel** — Carousel item (used for nested carousel content)
- **array** — Array of items (for collections like carousel items, nav links, etc.)
- **combobox** — Editable dropdown with auto-complete suggestions (commonly used for tag filtering)
- **multi-combobox** — Multi-select dropdown with checkboxes
- **measurement** — CSS measurement input (e.g., "10px", "1rem")
- **sortable-list** — Array with drag-and-drop reordering capability
- **object** — Structured key-value pairs
- **font-picker** — Per-block font family override; renders as `FontPickerField` (button trigger + portal dropdown showing all fonts in their own typeface)

---

## 13a. Font Management System

Provides project-level and per-block font control with automatic bundling on export.

### Data Model

Font assets are stored as `FontAsset[]` in `projectStore.fonts` (hydrated from `settings.fonts` on project load). Each font has a `relativePath` pointing to `assets/fonts/<filename>` inside the project directory. The `source` field indicates the origin: `'system'` (OS-installed), `'imported'` (uploaded by user), or `'google-fonts'` (downloaded from Google Fonts catalog). System/web fonts have an empty `relativePath` and are applied by CSS name only.

### @font-face Generation

`themeToCSS()` in `src/renderer/store/types.ts` iterates `projectStore.fonts` and generates `@font-face` declarations for all fonts that have a `relativePath`. Fonts without a path (system stacks, Google Fonts by name) are skipped — they resolve via the browser's normal font resolution mechanism.

### Font Pickers (UI)

Two visual picker components, both using a **button trigger + ReactDOM portal dropdown** pattern to escape `overflow:hidden` parent containers:

- **`ThemeEditor/TypographyFontPicker.tsx`** — Theme-wide body/heading font. Trigger shows `Aa` + font name in selected face.
- **`Inspector/FontPickerField.tsx`** — Per-block override (registered prop type `font-picker`). Same visual design.

Both components:
- Show all available fonts (imported + curated presets) immediately on click
- Have an inline search bar to filter the list
- Render each option's name in that font's own typeface
- Require no clearing to switch fonts — the trigger is always a button, never a text input

### FontManager Tab

`ThemeEditor/FontManager.tsx` provides the "Fonts" tab within the Theme Editor. It has two main features:

1. **Import local fonts** — Users import `.ttf`, `.otf`, `.woff`, or `.woff2` files. Each imported font card shows a **"✓ Included in export"** badge.
2. **Browse Google Fonts** — Users can click "Browse Google Fonts" to open the `GoogleFontBrowser` component (see next section).

System fonts and undownloaded Google Fonts are typed directly in the Typography picker by name.

### Google Fonts Browser

`ThemeEditor/GoogleFontBrowser.tsx` and `GoogleFontBrowser.css` provide a searchable, browsable interface to discover and download Google Fonts. The feature uses a **bundled static catalog** (no API key required) with the following capabilities:

- **Search & filter** — Filter ~1,500 Google Fonts by name (substring match) and category (Sans Serif, Serif, Display, Handwriting, Monospace).
- **Font previews** — Each font card renders a preview of the font in its own typeface, loaded from Google Fonts CDN (`fonts.googleapis.com`). Previews are lazily loaded per page (no stylesheet bloat).
- **Download variants** — Users select desired weight/style variants (e.g., Regular 400, Bold 700, Bold Italic 700i) and download `.woff2` files directly from `fonts.gstatic.com`.
- **Automatic registration** — Downloaded fonts are saved to `assets/fonts/` and automatically registered as `FontAsset` entries with `source: 'google-fonts'`.
- **Offline availability** — Once downloaded, fonts are fully self-hosted (no CDN dependency at runtime).

The bundled catalog lives at `src/renderer/data/google-fonts-catalog.json` (~870 KB, lazily loaded in the ThemeEditor chunk).

### Export Bundling

The export engine (`src/renderer/utils/exportEngine.ts`) handles fonts in two cases:

**Self-hosted fonts** — Fonts with a `relativePath` (imported files or downloaded Google Fonts):
1. Copies each font file to `<output>/assets/fonts/`
2. Generates `@font-face` CSS with the correct relative path

**CDN-only fonts** — Font families typed by name (not downloaded):
1. System fonts — omitted from export
2. Google Fonts by name — emitted as Google Fonts `<link>` tags when no `FontAsset` exists

Downloaded Google Fonts are self-hosted via `@font-face` and bundled `.woff2` files. Undownloaded families continue to reference the CDN.

### IPC Handlers

All font IPC handlers live in `src/main/index.ts` under the `fonts:` prefix and are exposed through `window.api.fonts`.

| Channel | Description |
|---------|-------------|
| `fonts:listSystem` | Returns system-installed font names |
| `fonts:importFile` | Opens file picker → copies font to project `assets/fonts/` |
| `fonts:copySystemFont` | Copies a system font file into the project |
| `fonts:deleteFont` | Removes a font file and its `FontAsset` entry |
| `fonts:listProject` | Lists all `FontAsset` entries for the current project |
| `fonts:downloadGoogleFont` | Downloads `.woff2` variants from Google Fonts CDN and registers as `FontAsset` entries with `source: 'google-fonts'` |

---

## 10. Build & Dev Commands

```bash
npm run dev          # Electron dev with hot reload
npm run dev:web      # Web-only dev server (Vite)
npm run build        # Production build (electron-vite)
npm run build:web    # Web-only production build
npm test             # Run tests (vitest)
npm test:watch       # Watch mode
npm run lint         # ESLint auto-fix
npm run format       # Prettier formatting
npm run dist:win     # Windows NSIS installer
npm run dist:mac     # macOS DMG (x64 + arm64)
npm run dist:linux   # Linux AppImage + deb
```

---

## 11. Conventions & Patterns

- **Component files** use PascalCase (e.g. `ThemeEditor.tsx`) and live in their own folder under `components/`.
- **Store files** use camelCase (e.g. `editorStore.ts`).
- **CSS** — component-scoped CSS files in `styles/` or co-located. Theme uses CSS custom properties (`--theme-*`).
- **IPC** — all main ↔ renderer communication goes through the typed `window.api` bridge. Never use `ipcRenderer` directly in renderer code.
- **Block IDs** — prefix `blk_` plus a random string.
- **History** — 50-entry undo/redo stack in `editorStore`.
- **DOM access** — Renderer updates flow through the block model and canvas re-render.

---

## 12. Publish-to-Web System

The publish system is a self-contained package at `src/publish/` with a versioned extension API.

**Architecture:**
- **`PublisherExtension`** interface (`src/publish/types/PublisherExtension.ts`) — contracts each provider must satisfy: `meta`, `credentialFields`, `validate()`, `publish()`.
- **Registry** (`src/publish/registry.ts`) — `registerPublisher()` / `getPublisher()` / `getAllPublishers()`. Throws on version mismatch or duplicate ID.
- **Built-in providers:** `github-pages`, `cloudflare-pages`, `neocities`, `aws-s3` — each in its own `src/publish/providers/<name>/` folder.
- **Validators** (`src/publish/validators/`) — per-provider credential and file validation returning `ValidationResult` with typed `ValidationIssue[]`.

**IPC flow:** The renderer calls `window.api.publish.*` → main process (`src/main/index.ts`) → resolves the provider via the registry → streams `publish:progress` events back to the renderer → returns `PublishResult`.

Publish credentials are encrypted by `src/main/publishCredentials.ts` with `safeStorage` or the AES-256-GCM fallback. MCP tokens are ephemeral.

**UI:** `PublishDialog` component handles provider selection, credential entry, validation display, progress tracking, and the final published URL.

---

## 13. Interactive Tutorial System

See the [tutorial implementation guide](src/renderer/components/Tutorial/DESIGN.md) and the [walkthrough for users](docs/tutorial.md).

- **Welcome screen → Tutorials** starts Getting started or offers it alongside the offline sample on desktop. The welcome tour follows the visible framework choices or recent projects. Opening a project dismisses it without changing startup preferences.
- **App** launches the desktop **Explore MCP** sample once per profile when startup tours are enabled. Its `lastWhatsNewVersion` marker stays at `2.0` so upgrading to 2.1 preserves the user’s choice. This marker is independent of `tutorialCompleted`. **WelcomeTourDialog** offers the normal choices on later opens if onboarding is incomplete.
- **`getTutorialSteps()`** chooses the desktop topics or the browser completion step at launch. Keep the browser free of actions that depend on a desktop bridge.
- **`tutorialStore`** owns navigation and action listeners. **More topics** returns to the picker and **Finish** exits. Save completed topic IDs in App Settings, preserve startup preferences on replay and leave abandoned topics unmarked. Keep real edits and external actions optional.
- **TutorialOverlay** uses `data-tutorial` markers and `tutorialPlacement.ts` to position the spotlight. **TutorialInfoBox** manages navigation, focus and optional React examples. Use `panel` to reveal a tab or drawer for the current step. Use `highlightOnly` when the user should see the control without activating it.
- **`branches/McpExamples.tsx`** demonstrates MCP using local state. Keep the exercises independent of project data, the clipboard and active sharing. The explicit settings link can navigate after completion.
- Run the [desktop scenarios](tests/electron/tutorial.spec.ts), [web scenarios](tests/browser/local-editor.spec.ts) and [responsive walkthroughs](tests/browser/tutorial-layout.spec.ts) after changing onboarding.

---

## 14. Theme Gallery & Theme Packs

The theme gallery provides pre-built themes wrapped in `ThemePack` objects with light/dark variants, component tokens, and suggested sections/pages.

**Architecture:**
- **`themeGalleryTypes.ts`** (`src/renderer/themes/themeGalleryTypes.ts`) — Type definitions for `ThemeGalleryItem`, `ThemePack`, and `ThemeGalleryFilters`. Categories include: business, creative, dark, editorial, ecommerce, landing-page, minimal, portfolio, saas, startup, wellness.
- **`themePacks.ts`** (`src/renderer/themes/themePacks.ts`) — Built-in `ThemePack` definitions (~10 packs) with complete color, typography, spacing, border, and component token configurations.
- **`themeGalleryRegistry.ts`** (`src/renderer/themes/themeGalleryRegistry.ts`) — Registry that converts `ThemePack`s into `ThemeGalleryItem`s with preview blocks and searchable metadata.
- **`ThemeMiniPreview.tsx`** (`src/renderer/components/ThemeGallery/ThemeMiniPreview.tsx`) — Renders live previews from sample blocks.
- **Dark variant support** — Each pack can define a `darkTheme`; the gallery UI allows toggling between light and dark previews.

`ThemeEditor` imports the gallery registry and presents themes as selectable cards with live previews.

---

## 15. Page & Section Templates

The template system provides reusable, theme-aware page and section layouts available from the sidebar.

**Architecture:**
- **`templateTypes.ts`** (`src/renderer/templates/templateTypes.ts`) — Type definitions for `PageTemplate` and `SectionTemplate`, with categories:
  - **Section categories:** hero, navigation, features, pricing, testimonials, cta, footer, stats, team, gallery, timeline, contact, newsletter, logos, process, comparison
  - **Page categories:** landing, portfolio, agency, restaurant, blog, event, product, documentation
- **`pageTemplates.ts`** (`src/renderer/templates/pageTemplates.ts`) — Built-in full-page templates composed of section blocks (e.g. landing page with hero, features, testimonials, cta, footer).
- **`sectionTemplates.ts`** (`src/renderer/templates/sectionTemplates.ts`) — Built-in section templates (single reusable sections) that can be inserted into any page.
- **`templateWidgets.ts`** (`src/renderer/templates/templateWidgets.ts`) — Helper widgets for template rendering and metadata.

Templates reference theme variables (colors, spacing, typography) so they adapt to the active project theme. The `Sidebar` component provides the template gallery UI.

---

## 16. Key Files to Read First

Start here for deeper context:

1. **`src/renderer/store/types.ts`** — All TypeScript interfaces (Block, Page, ProjectSettings, Theme, PublisherConfig, ComponentTokens, etc.)
2. **`src/renderer/registry/registerBlocks.ts`** — Every block type definition
3. **`src/renderer/store/editorStore.ts`** — Core editing logic
4. **`src/renderer/store/projectStore.ts`** — Project and theme management
5. **`src/main/index.ts`** — All IPC handlers and main process logic
6. **`src/shared/editor/tools.ts`** — Local editor tool contracts
7. **`src/renderer/utils/blockToHtml.ts`** + **`htmlToBlocks.ts`** — Serialisation layer
8. **`src/preload/index.ts`** — The `window.api` bridge definition
9. **`src/publish/types/index.ts`** — Publisher extension API types
10. **`src/publish/registry.ts`** — Publisher registration/lookup
11. **`src/renderer/store/tutorialStore.ts`** — Tutorial step state and action listener system
12. **`src/renderer/themes/themeGalleryRegistry.ts`** — Built-in theme packs and gallery items
13. **`src/renderer/themes/componentTokens.ts`** — Default component token definitions
14. **`src/renderer/templates/pageTemplates.ts`** + **`sectionTemplates.ts`** — Reusable page and section templates

---

*Last updated: 2026-05-02*

## Appendix: Google Fonts Browser Implementation

The Google Fonts browser provides catalog browsing and font download without an API key:

- **Catalog:** Static JSON bundled at build time (`src/renderer/data/google-fonts-catalog.json`, ~1,500 entries)
- **Type helper:** `googleFontsCatalog.ts` exports the catalog and `getGoogleFontPreviewUrl()` helper
- **UI component:** `GoogleFontBrowser.tsx` with search, category filter, pagination, and variant picker
- **Download handler:** IPC `fonts:downloadGoogleFont` fetches `.woff2` from `fonts.gstatic.com` and saves to `assets/fonts/`
- **Export distinction:** Downloaded fonts are self-hosted (`@font-face`); typed-only fonts use CDN `<link>` tags


## Widget inspector and customization

The shared inspector uses Content/Design/Advanced tabs and lazy collapsible `InspectorSection` panels. `registry/inspectorSchema.ts` controls property placement, conditional visibility, and search aliases; `registry/widgetDesigns.ts` explicitly assigns all 63 types a design profile. Presets and new appearance/layout controls use the existing `Block.styles` model. Property reset uses `buildDefaultBlockProps`; style reset preserves props/classes/events/children. Keep registry coverage and preview/export tests for Bootstrap, Tailwind, and vanilla when adding widgets. Explicit style overrides take precedence over conflicting Bootstrap utility classes during serialization.


## Application appearance and code editing

The default **Amagon 2** family (`amagon-2`) pairs Prism in dark mode with Overprint in light mode. The SVG marks in `src/renderer/brand/` follow the mode. The welcome screen colors its wordmark and CSS folds from the active app palette, including live previews. Existing custom and non-default selections survive upgrades. Settings from the previous release stored Classic by default. On upgrade, an unversioned Classic selection moves to Amagon 2. Choosing Amagon Classic again saves the preference with `appColorThemeVersion: 2`.

The launcher offers framework shortcuts on first use, then a searchable gallery or list with pins. Desktop thumbnails come from the active, saved canvas. The isolated preload measures the visible iframe. The main process checks the calling frame, active session, and capture bounds. The renderer keeps up to ten JPEGs in local storage and drops a thumbnail when the project is removed from recents. Missing previews use initials. Opening and removing desktop recents always use their opaque IDs.

Canvas, Split, and Code share the existing layout and draft controls. The responsive **Preview** dialog uses a sandboxed document with the project theme and a page selector. The status bar controls website color and motion previews independently of the app mode.

App Settings → Appearance provides seven light/dark color families plus custom app themes with live preview, contrast feedback, and JSON sharing. These preferences never change the website’s project theme. The lazy code editor uses locally bundled Monaco, app-matched colors, page-specific drafts, a six-model LRU, HTML/CSS formatting, find/replace, editor preferences, clickable diagnostics, canvas navigation, and on-demand project suggestions. Minimap defaults off; no new dependencies or background indexing services. See [app appearance and code editor](docs/app-appearance-and-code-editor.md) for formats, memory limits, and draft lifetime.


The **Canvas + Code** layout places a resizable canvas on the left and code editor on the right, with the sidebar and inspector hidden. Select it from Change Layout or as the default in App Settings → General. It opens code automatically; the code toggle switches between this layout and Canvas Only. The app mode shortcut sits next to Settings. It moves to the toolbar when the sidebar is hidden.


Canvas widget clicks switch an open code editor to HTML, scroll to the widget’s opening tag, and highlight its complete markup. Re-clicking the same widget reveals it again. Source-only widget identities preserve export markup; a single-version source-range cache uses the existing HTML parser and preserves code drafts.


Release 1.11.1 combines the widget, theme, and code-editor improvements with the legacy-project and media-import corrections. The npm manifest and lockfile record compatible upstream updates; bundled Bootstrap 5.3.8, Bootstrap Icons 1.13.2, and Highlight.js 11.12.0 assets match previews and exports. Font catalog generation fetches validated, pinned upstream data instead of installing an unused generation CLI. See [release validation](docs/releases/1.11.1/validation.md).

Bundled framework fonts and icons use the CORS-enabled `app-framework` protocol, registered together with `app-media` in one call before Electron is ready.


Backend archive streams must keep ArrayBuffer-backed `Uint8Array` chunks when calling `DecompressionStream` for Node 22 compatibility. Use the Node test environment and host-native filesystem fixture paths. Verify DNS pinning at the production HTTPS request/lookup boundary without binding privileged ports or depending on external network connectivity. See [backend test portability](docs/development.md#backend-test-portability).

## Asset compatibility

Filesystem-relative paths and encoded asset references are distinct: pass raw imported filenames through `encodeDurableAssetReference` before `buildRuntimeAssetUrl`. Keep `AssetInfo.relativePath` raw for filesystem mutations; encode literal `%` characters once, including names containing `%20` or `%2F`.

Legacy JSON open and ordinary Save opt into `allowMissingLegacyAssets`, preserving unresolved project references and reporting warnings so users can repair them. The option only affects missing files in legacy modes. Invalid paths, stale sessions, external-file restrictions, `.amg` validation, and Save As conversion remain strict. Cover backend staging/save, renderer materialization, and all three media pickers when changing these boundaries.

Regression prevention: `.github/workflows/regression.yml` runs the complete Node 22 suite and TypeScript checks on Windows/Linux for code changes on main and pull requests. Release packaging also runs the complete Windows desktop suite and the portable Linux `npm run test:e2e:release` checks, covering asset filename round trips, legacy missing-file repair/conversion, widget controls, application themes, code editing, canvas layouts, and selection. Keep checks sequential and use one worker on memory-limited machines.

Monaco 0.54 word-highlighter cancellation is handled by a scoped build/development transform in `scripts/monacoCancellation.ts`. Real errors remain reported, and rapid page switching is covered by desktop tests. Both Vite configurations use `scripts/monacoSanitizer.ts` to load the installed DOMPurify dependency in place of the copy embedded in Monaco.

Imported font filenames use raw paths at native mutation boundaries and current-session URLs in the renderer. Save encodes new font paths once; font deletion decodes only the current session, and export reads the original scoped URL while writing safe, distinct output filenames. Regression coverage includes font import/save/reopen/export/delete alongside media filename cases.

Use `useGridPagination` with `.paginated-grid` for asset, picker, web search, and Google Font cards. CSS Grid fills the available rows and columns. Keep implicit rows at zero height so a resize can reduce the page size before React removes the extra cards.

After a successful Asset Manager deletion in an `.amg` session, clear the exact session URL from the live editor and project before deferred autosave runs. Keep bundle validation strict and leave legacy JSON references available for repair.

Desktop manual Save/Save As on a legacy JSON project opens the lazy native `LegacyProjectDialog`. It explains `.amg` conversion, lists missing assets, supports exact-path Locate file repair through an explicit picker, and rechecks externally restored files. Conversion remains disabled until all references validate. Cancel preserves edits and repairs; autosave is paused while this dialog is open. Conversion creates a new owned bundle, preserves the original JSON, and copies the full project asset library (including unreferenced imported assets). Browser JSON persistence and low-level legacy Save remain supported.

Save validation uses the session-bound `assets:listPaths` inventory from the main process, including nested media, nested fonts, and non-media assets; do not infer save completeness from the filtered Asset Manager display list. Repair accepts only canonical paths under assets, denies workspace links and stale sessions, and promotes complete files without overwriting an existing asset. Backend, controller, and desktop regressions cover cancellation, edits before Save, same-path repairs from a differently named replacement, source preservation, and strict conversion after repair.

Asset maintenance is on demand and adds no dependency. The legacy conversion dialog and Asset Manager's **Review unused assets** share a searchable review with at most 25 rendered rows. **Locate multiple files** matches full folder suffixes first, then unique basenames; ambiguous names remain for manual repair, and existing files are never overwritten. Repair and cleanup use bounded batches of up to 10,000 entries. Cleanup checks all pages, themes, presets, saved blocks, templates, and custom CSS, offers both unused files and unused missing font entries, and retains uncertain/dynamic references. Selected files move outside `assets/` to `.amagon-unused-assets`; matching unused font metadata is removed. Review/confirmation and session-scoped Undo preserve recoverability without including trash in `.amg` bundles. Recheck current references and workspace generation before cleanup; preserve strict bundle conversion checks.

Autosave ticks received during an import or save acknowledgement coalesce into one session-scoped pending save. Flush it after the operation and caller metadata updates settle; discard it when its project is replaced or the controller is disposed. Keep controller-owned operations busy through their acknowledgement, and clear completed native progress without leaving a stale busy flag. There is no idle polling timer. The portable release gate includes asset-only and font-only autosave with real image/font fixtures; failures retain live UI, inventory and archive diagnostics.

Linux launchers use `assets/icons/` with transparent square PNGs at 16, 22, 24, 32, 48, 64, 96, 128, 192, 256, 512, 1024 and 2048 pixels. Regenerate them with `npm run generate:icons`, which uses the 1024px Prism master in `assets/app.png`. The 2048px variant is upscaled. electron-builder 27 derives the launcher filename from `desktopName`. Keep it aligned with the application ID used for X11/Wayland window association. `npm run check:linux-package -- path/to/package.deb` validates the actual Debian desktop entry, installed icon dimensions, executable and packaged Electron identity; the release workflow runs this check for Linux packages.
