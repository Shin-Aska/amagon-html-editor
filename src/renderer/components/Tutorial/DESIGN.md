# Amagon 2.0 tutorial design

For user-facing instructions, see the [illustrated tutorial](../../../../docs/tutorial.md). This document describes the shipped flow and the contracts for adding lessons.

## Entry points

| Entry | Editor tour | Loopform practice | Updates startup completion |
| --- | --- | --- | --- |
| Welcome screen → Tutorials | Getting started, before opening a project | What’s new in 2.0 on desktop | No |
| First desktop project in 2.0 | Explore the editor | Starts automatically when tutorials are enabled | Yes |
| Welcome after a project opens | Explore the editor | What’s new in 2.0 | Yes |
| Global Settings → General | Restart Tutorial | What’s new in 2.0 or Tutorial topics | No |
| Global Settings → MCP Server | — | Take the MCP tour | No |
| Status bar | Restart tutorial | Available at the topic picker | No |

[`startWelcomeTutorial(recent)`](tutorialSteps.ts) introduces project actions, the framework choices or recent project controls, the app appearance switch and the footer. Choosing New Project, Open Project or a framework ends the walkthrough. The browser starts these four lessons directly. Desktop users can also choose the six offline Loopform lessons.

The editor tour requires a project. The first desktop introduction offers **Explore the editor** above the sample. In the browser, the editor tour finishes without offering desktop topics.

[App.tsx](../../App.tsx) evaluates startup once after a project and app settings are ready. A project close ends the tour. The next open evaluates the preference again.

- With `tutorialEnabled` and a desktop bridge, [`startMcpTour`](tutorialSteps.ts) opens the first lesson once per `lastWhatsNewVersion`, including for users who completed an earlier tutorial. A manual launch also records this version. Sharing remains under user control.
- When the introduction has already appeared and the editor welcome is still enabled and incomplete, [WelcomeTourDialog](WelcomeTourDialog.tsx) offers both choices. **Skip for now**, the close button and Escape leave startup preferences unchanged.
- **Don’t show again** sets `tutorialEnabled` to false and `tutorialCompleted` to true in a single settings update.
- Finishing a first-run tour sets `tutorialCompleted`. Replays pass `{ rememberCompletion: false }`. App Settings records `completedTopicIds` independently, including on replay.
- **Show Tutorial on Startup** is checked when enabled and incomplete. Turning it back on clears completion. **Show Restart Tutorial Button** affects only the status bar.

## Editor sequence

[`getTutorialSteps()`](tutorialSteps.ts) resolves desktop capabilities at launch. Each row below follows the sequence in the store. Markers refer to `data-tutorial` attributes.

| Steps | Purpose | Markers |
| --- | --- | --- |
| 1–2 | Introduction and canvas | `canvas` |
| 3–4 | Pages and page options | `sidebar-tab-pages`, `sidebar-content`, `page-options` or `page-list-item` |
| 5–7 | Search for a widget, optional drag and optional selection | `sidebar-tab-widgets`, `widget-search`, `sidebar-content`, `canvas` |
| 8–9 | Inspector and layers | `inspector`, `sidebar-tab-layers`, `sidebar-content` |
| 10 | Canvas, Split and Code | `editor-views` |
| 11–13 | Project actions, saving and exporting | `project-actions`, `toolbar-save`, `toolbar-export` |
| 14–16 | Screen widths, zoom, outlines and Preview | `toolbar-viewport`, `toolbar-zoom`, `layout-outlines`, `page-preview` |
| 17–19 | Workspace appearance, page color scheme and motion | `app-mode`, `page-color-scheme`, `toolbar-motion-preview` |
| 20 | Undo and redo | `toolbar-undo-redo` or `project-actions` |
| 21 | Layout and panels | `toolbar-layout`, `toggle-sidebar`, `toggle-inspector` |
| 22 | Keyboard shortcuts | `help-menu-btn` |
| 23 | Desktop topic picker or browser finish | Centered |

The editor tour uses the standard layout temporarily. Restoring the initial layout on exit leaves an explicit switch away from standard intact. The practice tour alone never requests a layout change. A lesson’s `panel` selects the sidebar tab or inspector temporarily. Narrow windows show that panel as a drawer and hide it during drag without unmounting the drag source.

## Desktop topics

### What’s new in 2.0

[`mcpSteps`](branches/mcpTutorial.ts) is shared by the direct shortcut and the topic picker. Each lesson has a null target and a React example. [McpExamples](branches/McpExamples.tsx) keeps interaction state within the lesson. Leaving an example discards that state.

| Lesson | What the example teaches |
| --- | --- |
| `mcp-intro` | The client owns chat and model settings. Amagon owns the document. |
| `mcp-access` | Read only, Review edits and YOLO mode, unsaved content, connecting a client and keeping the token private |
| `mcp-browser` | A mobile FAQ check and the offline limits of `test_page` |
| `mcp-review` | `list_pages` and `pageId`, rejecting or applying a proposed change, and undo |
| `mcp-components` | Synchronized footer copies across three pages and detaching Visit |
| `mcp-stop` | Stopping sharing, reconnecting and saving edits |

Keep these examples independent of real document values, credentials, network requests and clipboard writes. The final **Open MCP settings** button appears only when a project is loaded. It completes the tour and opens Settings. The user controls sharing there.

### Publishing and media

[Publishing](branches/publishTutorial.ts) and [media search](branches/webMediaSearchTutorial.ts) use the editor’s actual dialogs. Choosing a provider is optional. No lesson requires credentials, validation or publishing. Opening **Web Search** listens for the specific tab. External queries, imports and a carousel drop can all be skipped. When the carousel field is absent, the overlay moves to completion.

## Navigation and rendering

- [`tutorialStore`](../../store/tutorialStore.ts) holds the active steps and index. Starting another tour cleans up the previous one. Changing steps runs exit and entry hooks and replaces the action listener. Dropping a block into an existing container counts as a drag.
- `loadBranchSteps` inserts the chosen topic after the picker. A branch counts from one. **More topics** and the right arrow on the last step mark it complete and return to the picker. **Finish** marks it complete and exits. Back from the first lesson removes the branch without marking it complete. A previously satisfied action must not force a forward transition during Back.
- **Tutorial topics** starts at the picker without the editor lessons. Returning there dismisses the Publish and Asset Manager dialogs. The standalone sample without a project has no picker.
- Use `optionalAction` to allow **Skip step**. Set `autoAdvance` for actions whose successful completion should move forward. Reserve real changes for direct user interaction.
- [TutorialOverlay](TutorialOverlay.tsx) locates targets, accounts for iframe offsets and updates the cutout on scroll and resize. A new tab or dialog gets 700 ms to mount. Navigation cancels the pending skip. Untargeted lessons center with CSS and need no geometry polling.
- [tutorialPlacement](tutorialPlacement.ts) places the measured lesson card around the visible targets and calculates the arrow’s direction. Panel lessons dock below the workspace at widths up to 800 px. Asset Manager and Publish reserve space beside the dialog or below it at widths under 940 px.
- [SpotlightMask](SpotlightMask.tsx) draws the cutouts. Interaction guards cover the surrounding area. Use `highlightOnly` to keep a highlighted control informational, especially for actions that change the saved page color scheme or close the project. Keep the stacking order in [Tutorial.css](Tutorial.css).
- [TutorialInfoBox](TutorialInfoBox.tsx) renders trusted static lesson text and React examples. Never interpolate project or external data into the HTML body. For a required button action, focus goes to the highlighted button. The picker focuses the first unfinished topic or **Finish tutorial** when all are complete.
- Arrow keys navigate lessons outside editable controls. Right cannot choose a topic. Tab reaches interactive highlights and the lesson controls. Escape closes Preview or keyboard help before leaving the tour. Keep editor shortcuts out of the sample. On small screens only the example content scrolls while navigation stays visible. Honor reduced motion and the app palette.

## Verification

Run the focused store, content and keyboard tests, then exercise the two builds.

```sh
npx vitest run --maxWorkers=1 src/renderer/store/__tests__/tutorialStore.test.ts src/renderer/components/Tutorial/__tests__ src/renderer/hooks/__tests__/useKeyboardShortcuts.test.tsx
npm run build
npx playwright test --config playwright.electron.config.ts tests/electron/tutorial.spec.ts
npm run test:e2e:browser -- tests/browser/local-editor.spec.ts tests/browser/tutorial-layout.spec.ts
```

The [desktop tests](../../../../tests/electron/tutorial.spec.ts) use temporary projects and disable tracing around active sharing. Keep screenshots free of session credentials. The [browser tests](../../../../tests/browser/local-editor.spec.ts) follow the same core lessons via [the shared walkthrough](../../../../tests/tutorialUi.ts). Verify practice with and without a project, keyboard navigation, narrow windows, both themes, startup preferences, branch switching and the unchanged saved file and live session.
