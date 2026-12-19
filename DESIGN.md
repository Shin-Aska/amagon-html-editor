# Amagon Design System

## 1. Atmosphere & Identity

The Amagon 2 wordmark joins a folded A to a raised 2. Prism pairs blue glass with ink-colored panels in dark mode. Overprint pairs warm paper and layered red ink in light mode. Use the full wordmark and folded artwork at launch, the symbol in the editor, and the square icon for the desktop and browser. Keep the site canvas faithful to its own theme.

## 2. Color

### Palette

| Role | Token | Overprint (light) | Prism (dark) | Usage |
|------|-------|-------|------|-------|
| Surface/base | `--color-bg-primary` | `#FBF7EE` | `#0D111B` | Main app background |
| Surface/sidebar | `--color-bg-secondary` | `#F3EEE4` | `#131925` | Sidebar and inspector bodies |
| Surface/elevated | `--color-bg-surface` | `#FFFDF8` | `#1D2534` | Headers, panels, inputs |
| Surface/hover | `--color-bg-hover` | `#ECE6DB` | `#29364B` | Hover state fills |
| Text/primary | `--color-text-primary` | `#201D19` | `#F5FAFF` | Main labels and content |
| Text/secondary | `--color-text-secondary` | `#504C44` | `#CAD6E8` | Secondary labels and group titles |
| Text/muted | `--color-text-muted` | `#686158` | `#9FAFC6` | Disabled and helper text |
| Border/default | `--color-border` | `#D6CFC1` | `#324259` | Panel and control borders |
| Accent/default | `--color-accent` | `#BF3011` | `#78C8FF` | Selected controls, focus, primary action |
| Accent/hover | `--color-accent-hover` | `#A1250C` | `#A3D9FF` | Secondary accent hover |
| Status/danger | `--color-danger` | `#AE1541` | `#FF91A0` | Destructive actions |
| Status/success | `--color-success` | `#216243` | `#74E3C2` | Success state |
| Status/warning | `--color-warning` | `#835300` | `#FDD589` | Warning state |

### Rules

- Choose colors from the active app palette. Use `--color-on-accent` for text or icons on a solid accent fill.
- Accent is for selection, focus, and primary action state.
- Exported page theme variables use `--theme-*`; editor UI uses `--color-*`.

## 3. Typography

### Scale

| Level | Size | Weight | Line Height | Tracking | Usage |
|-------|------|--------|-------------|----------|-------|
| Welcome wordmark | Up to 388px wide | SVG | Intrinsic | Fixed | Original Prism and Overprint colors by default, tinted for other palettes |
| Welcome promise | 14–24px | 445 | 1.38 | -0.036em | Design visually. Own the HTML. |
| Panel title | 14px | 600 | 1.3 | 0 | Inspector and toolbar headings |
| Control text | 13px | 400 | 1.4 | 0 | Inputs and selects |
| Field label | 12px | 400 | 1.4 | 0 | Inspector labels |
| Group title | 12px | 600 | 1.3 | 0.5px | Uppercase inspector groups |
| Micro label | 11px | 500 | 1.4 | 0 | Helper text and preset buttons |
| Tiny control | 10px | 600 | 1.2 | 0 | Mode toggles and badges |
| Beacon code | 9px | 500 | 1.2 | 0 | Decorative code strip and live state |
| Beacon annotation | 8px | 700 | 1.2 | 0 | Decorative selection and inspector labels |

CSS type primitives: `--font-size-panel-title`, `--font-size-control`, and `--font-size-field-label` expose the 14px, 13px, and 12px application levels. `--font-size-tiny`, `--welcome-beacon-code-size`, and `--welcome-beacon-label-size` expose the 10px, 9px, and 8px launcher levels.

### Font Stack

- Primary: `Inter, -apple-system, BlinkMacSystemFont, Segoe UI, Roboto, Oxygen, Ubuntu, Cantarell, Fira Sans, Droid Sans, Helvetica Neue, sans-serif`
- Mono: `Fira Code, Cascadia Code, JetBrains Mono, Consolas, Courier New, monospace`

### Rules

- Inspector UI is compact and readable; do not use display-scale type inside panels.
- Monospace is reserved for IDs, code, and generated technical labels.

## 4. Spacing & Layout

### Base Unit

All spacing derives from 4px.

| Token | Value | Usage |
|-------|-------|-------|
| `--space-1` | 4px | Field internals, small gaps |
| `--space-2` | 8px | Inline control gaps |
| `--space-3` | 12px | Group label spacing, compact padding |
| `--space-4` | 16px | Inspector panel padding |
| `--space-5` | 20px | Welcome card rhythm and comfortable control gaps |
| `--space-6` | 24px | Inspector group separation |
| `--space-7` | 28px | Welcome section separation |
| `--space-8` | 32px | Welcome card padding and desktop grid gap |

### Welcome screen

Align the wordmark, controls, project grid and footer in a centered area up to 1180px wide. The header takes up about 40% of a typical desktop window. At 900 × 600, keep the primary actions, one row of projects and the footer in view. Allow longer project lists to scroll.

Draw the folds on the right with CSS. Use the active app accent for the gradients, fine lines in dark mode and halftone dots in light mode. Fade the folds behind the controls on narrow screens. The artwork and wordmark follow live palette previews in Settings.

### Grid

- App shell: fixed toolbar plus resizable left, center, and right panels.
- Inspector controls: single-column fields, two-column rows only when labels remain readable.
- The editor toolbar is 58px high. Preserve space for Canvas, Split and Code. The 42px canvas toolbar holds responsive devices, layout outlines and zoom.
- At phone widths, the Inspector overlays the canvas at a usable width instead of compressing controls into unreadable columns.
- Breakpoints follow the app shell rather than document-style section layout.

### Rules

- Controls use stable sizes and avoid layout shift between states.
- Cards are not nested in cards; inspector groups are unframed sections.

## 5. Components

### Pages and Widgets Library (1.9.2)

- Approved references: `exec-2028e82c-c899-4e7b-819b-94ad430cf810.png` (Widgets) and `exec-01c6b9bf-78b8-46c4-9bed-04e349f040ca.png` (Pages), generated September 12, 2026. Preserve the existing editor shell; reference page content is illustrative, not seeded project data.
- App Settings → General contains the “Preview mode” select with “Live” and “Classic” options for both pages and widgets. Live is the default; the preference persists with application settings, across projects. The sidebar has no mode control, preview-status text, or resource-use footer text.
- Live widget tiles use a two-column grid with real rendered component samples, a bordered thumbnail, and a separate name below. Live page cards use one column with a rendered page viewport above a caption containing name, slug, tags, and an accessible menu button. Classic retains compact widget icons and page rows.
- Local `--library-*` tokens define geometry: widget preview aspect ratio 2 / 1, page preview aspect ratio 2 / 1, 28px mode controls, 12px grid gaps, 4px preview radius, and 11px widget captions / 13px page names. Reuse `--space-*`, `--radius-*`, and `--color-*` for spacing, corners, color, and focus. Match the current project theme inside previews; editor controls retain the application theme.
- Previews are passive, isolated HTML frames, rendered by the existing block renderer. Names and actions stay outside the frames and remain keyboard accessible. Empty layout widgets use sample children or dashed boundaries to show their structure. Saved blocks and templates show their actual content.
- Widget thumbnails fit the complete visible content inside the existing 2:1 tile and center it on both axes, with a 16px inset in the virtual preview viewport. Use 220px layout width for simple controls, 480px for composite panels, and 1024px for desktop sections/templates; saved blocks follow their underlying block type. Cap magnification at the equivalent of the 220px control viewport so small icons do not fill a tile. Refit after styles, images, and fonts load. Page thumbnails retain their desktop viewport and top alignment. A nonce-authorized sizing script may run inside opaque widget frames; authored scripts, navigation, forms, and embedded frames remain disabled.
- The sidebar owns library scrolling; page creation actions stay pinned. Thumbnails scale with the resizable panel, with a 240px minimum sidebar width to keep two-column samples legible on compact desktops. Long names truncate with full titles available; tags wrap within the caption. Selection uses an accent border with a quiet surface rather than filling the screenshot.
- Only viewed previews render. App Settings → General has “Preview cache slots”, default 64; 0 disables retention. Keep recently viewed rendered frames in RAM with least-recently-used eviction, shared between Pages and Widgets. Visible frames stay usable even below the visible count; evicted active frames release when hidden. Classic and project close/switch clear the cache. Cache contents last for the project session; the slot-count preference persists across restarts. No cache-status footer in the sidebar.
- Reuse cached documents without navigation when their content and styling are unchanged. Edits coalesce over 150ms; stale cached previews refresh when shown, while visible previews update live. No autoplay, embedded third-party frames, project scripts, or editor-selection overlays run in thumbnails. No decorative preview animation.
- Validate current-page edits, nested-tab edits, theme and custom CSS updates, search, page switching, folders/reordering, saved blocks/templates, persistence, and complete frame teardown in Classic. Test the running desktop editor at normal and compact sizes plus resized sidebar widths.

### Settings Workspace

- Theme Editor and App Settings share a fixed frame: 960px maximum width, 848px maximum height, and 24px viewport clearance. Header, navigation, scope label, and footer never resize when sections change; only the content pane scrolls, retaining each section's scroll position while open.
- Use the approved settings-workspace concept's sidebar, blue selection rail, outline icons, quiet dividers, and grouped fields, expressed with the existing `--color-*` and `--space-*` tokens. Desktop sidebar is 184px; body padding is 32px. Below 700px, use a horizontal navigation strip and 16px body padding; below 480px, stack fields and control rows.
- The shared stylesheet owns local `--settings-*` type, frame/control geometry, divider, focus, selection-rail, and shadow tokens; routine spacing and corner radii reuse the application tokens. Custom CSS stacks its file list above its editor below 820px. Font dropdowns keep keyboard focus within the popup until a choice or Escape, then restore focus to their trigger.
- Header identifies scope: “Theme Editor / Website theme · [project]” versus “App Settings / Applies across projects”. Sidebar scope is “Saved with this project” versus “This application”. Done closes the live editor; it does not claim the project was saved to disk.
- Theme sections: Presets, Colors, Typography, Spacing, Borders, Custom CSS. Editing target remains distinct from Page preview. Group all existing colors into Brand, Page, and Feedback; retain Secondary, Success, Warning, and Danger even though the concept omits them. Keep Reset rather than introducing a nonfunctional Undo action.
- App sections include General, Credentials, MCP Server, and Media Search. Sharing applies to one open desktop project and starts only when requested.
- Native buttons expose selected state; the dialog has an accessible name, initial focus, keyboard focus containment, and focus restoration. Existing nested dialogs and portalled font/color pickers remain operable. No content-size animation or decorative background from the concept board is used.

### Inspector Group

- **Structure**: uppercase `h4` title, optional circular help marker, then a compact control stack.
- **Variants**: property group, style group, action group.
- **Spacing**: 12px title gap, 24px group separation, 16px panel padding.
- **States**: default, hover for help affordances, focused child controls.
- **Accessibility**: title names the group; tooltips are concise title text.
- **Motion**: color and border transitions only.
- **Layout**: vertical stack inside the right sidebar scroll owner.

### Preset Radio Grid

- **Structure**: label row, grid of label-wrapped radio inputs using visually hidden native inputs.
- **Variants**: entrance, hover, and action-effect presets.
- **Spacing**: 6px grid gap, 6px by 4px button padding.
- **States**: default, hover, active, focus via native radio, disabled/ineligible note.
- **Accessibility**: `radiogroup` with labelled native radios and arrow-key support.
- **Motion**: 200ms color/background/border transitions.
- **Layout**: four compact columns when space allows.

### Welcome screen actions

- **New Project** opens the project wizard. **Open Project** uses the regular file command. With no recent files, offer Bootstrap 5, Tailwind CSS and vanilla HTML/CSS as shortcuts into the same wizard.
- **Recent projects** shows up to four thumbnails per row in grid view. Each 1.74∶1 thumbnail uses either a local raster preview or initials. The separate options button holds pin and remove commands. List view exposes the file path.
- Keep search, grid and list controls beside the section heading. Make each action keyboard accessible and give it a visible focus indicator.
- Place Settings, Tutorials and Keyboard shortcuts in the footer. Place the mode switch and version at the other end of the footer.

### Guided tours

- Use the active app mark, text, surface and accent colors throughout the tour. Keep **Prism** and **Overprint** independent of the website’s color scheme.
- Anchor the lesson to visible controls and leave interactive highlights reachable by keyboard. On narrow screens, reserve space below the editor so the lesson leaves the drawer and drop target accessible.
- Keep navigation visible when an example scrolls. Return to the same step after Preview or keyboard help closes.

### Editor

- Place project commands on the left, Canvas, Split and Code in the middle, and layout and preview controls on the right. The symbol returns to the launcher through the normal project-close flow.
- Keep Pages, Widgets and Layers on the left. Group the selected block's properties into Content, Design and Advanced tabs on the right.
- Give the canvas a dotted surface. Selection, resize handles and editing controls are editor overlays. Keep them out of the exported site.
- Match Monaco to the active application palette. Keep project appearance and motion previews in the status bar.

### MCP project sharing

- The launcher is usable as soon as it renders. Opening a project leaves sharing off.
- The MCP Server section names the project and explains which data clients can read. Read only is selected initially. The user chooses a port and starts sharing explicitly.
- During sharing, show the mode, loopback endpoint, copy actions and a prominent Stop sharing button. Never display a token on the page. The status bar opens this section from the editor.
- When a client proposes a change, show a compact request with Reject and Review changes. The user can keep editing. Opening the review presents an accessible modal with an inline, read-only Monaco diff. Escape rejects the proposal.
- If the page or the project changes, a stale proposal cannot overwrite the new state. Closing or replacing the project stops sharing and dismisses pending requests.

## 6. Motion & Interaction

### Page Theme Transition

- Add a native, label-wrapped "Smooth transition" checkbox to the Theme Editor mode bar, between Editing and Page Preview. Use existing control typography, accent, and spacing tokens; allow the groups to wrap at compact widths.
- The setting belongs to the project, defaults off, and applies to both page preview and exported theme CSS. Editing Light/Dark chooses a theme to edit, not a preview destination.
- Smoothly interpolate the shared theme color tokens on the page root using registered CSS color properties, with `--theme-transition-duration: 200ms` and `ease-in-out`. This adapts beui.dev's theme-toggle state-change intent to the existing CSS-only, device-aware theme system without an overlay, animation dependency, or overriding individual widgets' transitions.
- Only palette colors interpolate; typography and layout never animate. Rapid switches retarget the native transition. Canvas follows its existing System/Full/Reduced motion preview setting; exports always follow the visitor preference via `prefers-reduced-motion: no-preference` gating. Older browsers without registered-property interpolation retain an immediate theme switch.
- Native checkbox semantics provide keyboard/Space operation and checked-state announcements. Tooltip explains that the setting affects page colors, including exports. No extra app-shell motion is introduced.

### Internet Font Preview Feedback

- The Name column identifies each font; the Preview column never shows a misleading fallback name while loading or after a failure.
- Reserve one 140px-wide, 24px-high preview slot (constrained by its column). Loading shows a 70%-width, 12px-high rounded skeleton using the muted text token; failure shows a 16px warning icon with a descriptive tooltip. Ready shows only the real 16px font sample at 1.5 line height.
- Adapt beui.dev's loader opacity feedback to CSS only: `--font-preview-pulse-duration: 1400ms`, ease-in-out, opacity 0.35–0.75. Ready samples fade in for `--font-preview-reveal-duration: 120ms` with ease-out. No layout animation, timers, or additional dependencies.
- Reduced motion freezes the skeleton at 0.55 opacity and disables the ready fade. Maintain the same slot geometry in all states, with no extra status line.
- Announce the family and status politely through an accessible label, mark only the preview slot busy, and keep the icon decorative. Preview status is separate from project download/import status and never disables the download action.

### Timing

| Type | Duration | Easing | Usage |
|------|----------|--------|-------|
| Micro | 120ms | `ease-out` | Hover and press feedback |
| Standard | 200ms | `ease-in-out` | Inspector control transitions |
| Entrance | 600ms | `ease-out` | Page-load entrance presets |

### Rules

- Hover effects are affordance feedback for interactive or media/content widgets, not decoration on every block.
- Action effects replay on pointer or keyboard activation for genuinely activatable widgets only. Presets use a short press, pop, pulse, or shake response inspired by beui.dev's spring-press button mechanism, adapted to CSS keyframes.
- The Inspector presents Entrance, Hover, and Action as subsections of one Animations group.
- Use CSS-only `transform`, `opacity`, `filter`, `box-shadow`, and color changes; never animate layout properties.
- Respect `(hover: hover) and (pointer: fine)` to avoid sticky hover on touch.
- Respect `prefers-reduced-motion: reduce` by disabling entrance, hover, action, and continuous ambient transforms/filters while keeping stable final state.
- The static launcher artwork stays behind the controls. Limit hover feedback to the active button, tile or menu.
- The status bar offers System, Full, and Reduced motion previews for the editor canvas only; exported sites always retain the visitor-facing reduced-motion media query.

## 7. Depth & Surface

### Strategy

Mixed: editor structure uses borders and tonal shifts; exported hover effects may use modest shadow/glow when selected by the user.

| Level | Value | Usage |
|-------|-------|-------|
| Control border | `1px solid var(--color-border)` | Inputs, segmented controls |
| Compact radius | `4px` | Inspector buttons and fields |
| Medium radius | `6px` | Existing compact panels |
| Large radius | `8px` | Larger repeated items only |

## 8. Accessibility Constraints & Accepted Debt

### Constraints

- WCAG target: 2.2 AA for editor UI.
- Every interactive Inspector control must be keyboard reachable.
- Honor reduced motion for transitions and hover feedback.
- Hover-only effects must not be the only indicator of meaning.

### Accepted Debt

| Item | Location | Why accepted | Owner / Exit |
|------|----------|--------------|--------------|
| Full primitive showcase absent | Existing app | The project predates this design-system file; current work preserves established components and verifies in the running editor. | Add a focused showcase when shared primitives are extracted. |
