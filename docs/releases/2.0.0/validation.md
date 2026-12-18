# Amagon 2.0.0 local validation

Tested on Windows x64 on 18 December 2026. This is an unsigned local build. No installer was run on the host, and no release was published. The package tests launched the unpacked executable with an isolated profile and asserted the packaged version.

## What was verified

| Check | Result |
| --- | --- |
| TypeScript | Application, build configuration and changed end-to-end specs passed |
| Unit and integration tests | 1,292 passed in 124 files |
| Process ownership | Six passed |
| Windows desktop | 43 passed |
| Chromium | Five passed across the browser tutorial, web editor and Bootstrap, Tailwind and vanilla widget previews |
| Desktop and web production builds | Both passed |
| Packaged Windows executable | 22 release tests and 28 additional rapid shutdown checks passed |
| Codex client | Discovered and exercised all 30 tools through local Streamable HTTP |

The Codex check used the copied TOML in a temporary client home, an ephemeral thread and synthetic project data. It called the tools directly through Codex without a model request. No real provider keys were needed.

The initial edit proposed a container and a heading as one batch. The change stayed out of the live project until approval. Subsequent checks covered selection, moving and modifying widgets, removal, undo and redo, theme and CSS updates, a local image import, validation, preview capture, opening the export dialog and creating a page. Codex also linked a section across pages, edited a background page by ID, checked the new text in the offline browser, then detached a copy and confirmed it stayed independent. A separate SDK test inspected the saved archive and reopened it. It also checked rejection, stale revisions, read-only access, token rotation and revocation. The old provider configuration fixture stayed unchanged.

## Tutorial and replay

The [desktop walkthroughs](../../../tests/electron/tutorial.spec.ts) cover first launch, every editor lesson, switching topics, both themes, a 375 × 520 viewport and replay with no project. Opening the keyboard shortcuts and pressing Escape returns to the lesson. The publishing and media paths finished without credentials, provider requests, imports or uploads.

The [MCP sample](../../tutorial.md#try-the-new-tools-on-loopform) tests exercised both access modes, a mobile FAQ, rejection, acceptance, undo and detaching a footer. No exercise wrote to the clipboard or started sharing. A second run during a read-only session left the original mode and session intact. The saved project matched its initial bytes.

A separate test dropped a widget into the editor, selected it again and opened the sample with unsaved work. Undo in the sample left the widget in place. Cancel returned to the same lesson and draft. Discard closed the project and the lesson. The [browser tests](../../../tests/browser/local-editor.spec.ts) completed the editor sequence without offering the desktop topics.

The packaged build also completed all six practice lessons while the linked Loopform and Catalog projects were open in review mode. Each retained the same client session, active page, project revision, component instances and clipboard contents. The saved checks then ran on the live connection, and the project files were identical after closing.

## Multi-page site

An MCP client built Loopform, a fictional festival site, through the editor’s normal review flow. It used the project theme, shared CSS and native blocks. The client could edit 60 of the 63 widget types. Raw HTML, iframes and map embeds remained outside the write tools.

| Page | Changes in one proposal | Blocks after save and reopen |
| --- | ---: | ---: |
| Home | 93 | 90 |
| Program | 99 | 98 |
| Visit | 58 | 57 |

The changes include removing starter content. The largest proposal used 99 of the 100 allowed operations. All 245 blocks survived a save and reopen. Project validation returned zero findings before and after. The client also captured nine static previews across three viewport sizes.

A separate Chromium run opened the exported files offline at widths of 320, 390, 768 and 1,366 CSS pixels. It followed the home, program, day and venue links, checked the 12 sessions, opened the three FAQ panels and returned home. The checks found no horizontal document overflow, clipped text, script errors or HTTP requests. This exercise covers a static site with interactive widgets. It does not measure backend support or establish a maximum site size.

### Larger catalog

A second run used the packaged editor and synthetic data to test scale. The client assembled 500 catalog entries across five pages in 25 block batches. Twenty batches used all 100 operations. Each page had 407 native blocks. The client read the block tree in pages of 50 top-level items and retrieved the HTML in chunks. This first run switched pages in the editor, updated a heading, undid the change and redid it. The reopened archive contained 2,035 unique block IDs and all 500 distinct entry titles. Project validation returned zero findings.

The packaged app exported all five pages and left the saved project unchanged. Chromium opened the files offline at widths of 320, 390 and 1,366 CSS pixels. At each size the catalog displayed 500 entries and all 525 links pointed to existing pages or sections. The desktop check also followed a link from each page to a specific entry on the next page.

The catalog repeats a simple pattern. It tests document size, pagination and persistence. A database-backed catalog with search, inventory or checkout would still need separate application code.

### Linked sections and interactive checks

The packaged app opened copies of both saved projects and linked their existing sections in place. It edited a child from a background page, verified every page, undid the change, redid it, detached one instance and checked that it stayed independent. The test reconnected that copy and repeated the edit through the visual inspector. It also added, moved, edited and removed an unrelated widget by page ID without switching the canvas.

| Saved copy | Section | Pages | Main journey per viewport |
| --- | --- | ---: | --- |
| Loopform | Festival footer | 3 | 17 steps from the home page to the Sunday schedule, visitor guide and FAQ |
| Catalog | Catalog navigation | 5 | 14 steps through the catalog, including links to specific Photography and Sound records |

Each project was saved, closed and reopened in read-only sharing mode. The original text, block counts and component links survived. The six main journeys passed all 93 steps in the built-in offline browser. Additional checks followed a shared link on each page at mobile width and confirmed that Loopform hides its short footer tagline. An intentionally incorrect heading count stopped its test at step one. Browser checks left the projects clean. Replaying the saved calls from the final project folders passed all 136 steps, including the per-page mobile checks. Loopform ran six calls with 69 steps and Catalog ran eight with 67.

The exports matched the original HTML and CSS byte for byte. A separate Chromium pass checked the 34 Loopform links and 525 Catalog links at widths of 320, 390, 768 and 1,366 CSS pixels. No page had duplicate element IDs, broken local targets or horizontal overflow.

The [desktop integration test](../../../tests/electron/mcp-server.spec.ts) also covered field entry, changing a selection, toggling a checkbox and starting with a clean browser on the next call. It rejected external navigation, private fields, form submission, blocked controls and ambiguous selectors. Revoking sharing during an assertion closed the hidden window and withheld the requested screenshot.

The checks exercise local links, browser controls and bundled Bootstrap behavior. They do not establish that custom JavaScript, external resources or backend integrations work. [See the supported steps and limits](../../mcp.md#test-an-interaction).

## Unsaved changes

The desktop check edited a project, sent Close Project twice, then canceled. It tested Escape, saved and reopened the archive, discarded a second change and confirmed that the original asset was retained and the discarded one was absent. No browser confirmation appeared. Reopening, switching pages and opening Export kept a saved project clean. A second desktop check closed the project immediately after typing in Monaco. A malformed closing tag disabled Save. Cancel retained the draft, and saving the corrected HTML preserved the last keystrokes on reopen. A browser test canceled a project switch and verified the edited widget was still on the canvas.

A packaged-app check started an interactive MCP browser test, requested Close Project twice, and saw a single prompt. Cancel preserved both the unsaved project and the connection. Discard on a second attempt ended sharing and returned to the welcome screen without delivering the pending screenshot. Quitting a clean project while a browser test was active exited with code zero.

Two additional Windows runs kept the dialog open for over 30 seconds before choosing Discard. The window closed correctly in both cases, including a run with a repeated close request. Controller tests cover autosave overlap, unsaved code, invalid HTML drafts, legacy conversion, canceled saves and failed saves.

## Windows shutdown

Testing the packaged app exposed an intermittent Windows access violation when closing the editor during framework stylesheet loads. It also occurred with sharing off. On Electron 42 for Windows, the editor now uses the [native file protocol](https://www.electronjs.org/docs/latest/api/protocol#protocolregisterfileprotocolscheme-handler) for validated, bundled framework paths. This keeps the transfer out of the [JavaScript stream loader](https://github.com/electron/electron/blob/v42.11.18/shell/browser/net/node_stream_loader.cc). This Electron API is deprecated. Keep the response-based fallback and recheck fast shutdown when upgrading Electron. Project media continues to use its own session checks.

All 28 rapid shutdown runs of the Windows executable exited with code zero. They included 16 launches with ten recent projects, six project open and close cycles and six runs that started multiple preview frames immediately before quitting. Direct fetches of the bundled CSS and JavaScript succeeded, and the browser loaded both Inter and Bootstrap Icons fonts. The packaged test harness now fails on an abnormal process exit.

The full Chromium suite passed in this run. An earlier build had a startup timeout while the development server prepared dependencies. The same case passed on a rerun with the unchanged 90-second limit.

## Reproduce the checks

Use a development checkout with dependencies installed. The desktop tests require a built app. Chromium must be available to Playwright for the browser tests.

```sh
npm test -- --maxWorkers=1
npm run test:e2e:ownership
npx tsc --noEmit -p tsconfig.json
npx tsc --noEmit -p tsconfig.node.json
npm run build
npm run test:e2e:electron
npm run test:e2e:browser
npx vite build --config vite.config.ts
npm audit --omit=dev
```

To repeat the packaged release tests on Windows, run these commands in PowerShell from the repository root.

```powershell
npm run dist:win -- --publish never --config.directories.output=release/mcp-2.0.0-tutorial
$env:AMAGON_E2E_EXECUTABLE = (Resolve-Path -LiteralPath 'release/mcp-2.0.0-tutorial/win-unpacked/Amagon HTML Editor.exe').Path
$env:AMAGON_E2E_PACKAGED_VERSION = '2.0.0'
npm run test:e2e:release
```

For a manual client check, follow [the connection guide](../../mcp.md) with a disposable project. Link a section across two pages, edit the background page by ID, review the diff, then use `test_page` to verify the result. Save, reopen and check `list_components`. Stop sharing and verify that the old client loses access.

## Package and limitations

- The NSIS installer’s size and SHA-512 matched `latest.yml`. All 1,957 application output files matched their counterparts in the packaged archive. The SHA-256 for this local installer was `b0632c2ed55136f2b7b472288a80d564314d39a299052b4c1c4e32635cc05fd5`.
- Production dependency audit returned zero findings after updating Monaco’s [DOMPurify dependency](https://github.com/advisories/GHSA-hrxw-jjj6-2g2j). The emitted desktop, web and development bundles were checked for DOMPurify 3.5.1 because Monaco also includes its own older copy. The full audit still reported 12 development dependency findings in the packaging toolchain, one high and 11 moderate. The affected packages were absent from the runtime dependency tree and the application archive.
- Linux and macOS packaging, OS-level installation and signing were outside this Windows run.
