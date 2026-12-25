# Compact MCP implementation plan

Keep the original client contract at `/mcp`. Add a second catalog at `/mcp/compact` on the same authenticated loopback listener. The sharing session, active document, review decision, pending work, uploads, revision and undo stack remain authoritative for both. Changing a catalog never grants access. Keep the project format and the app version unchanged.

## Milestones and acceptance checks

1. **Progressive discovery.** Route the second catalog through `src/main/mcp/server.ts`. Reuse strict native schemas from `src/shared/editor/tools.ts` after resolving a requested operation. Keep the original 16 inspection and 42 editing tools and stateless POST behavior. Target eight or fewer initial tools and under 8 KiB of editing definitions. Support clients with only tools as well as clients with resources.
2. **Compact inspection.** Build a bounded, searchable view of live pages, subtrees, shared instances, website tokens and assets in the renderer session. Reuse the current canvas snapshot, redact private fields and keep references stable across reordering. Test duplicate titles, page switches, edits to linked copies and a stale reference after disconnect.
3. **Recovery.** Add structured, actionable failures to the new route. Keep revision checks at submission and application, including after async work. Test stale, busy, rejected, invalid, locked, missing-asset and pending states. Never replay a write automatically.
4. **Higher-level edits.** Map native section factories, image fields, responsive layouts, palettes and design tokens to validated candidates. Share the existing proposal and history path. Verify that one accepted action is one undo step, that rejection changes nothing, and that all three frameworks remain editable.
5. **Theme variants.** Support distinct artwork and visual styles per website theme. Respect explicit light and dark preview modes ahead of the device preference. Preserve user CSS and ordinary editable project blocks. Verify both themes after save, reopen and HTML/ZIP export.
6. **Visual audit.** Run fixed measurements in the existing offline preview. Attribute findings to editable blocks, distinguish uncertain contrast from measured failures, and support a focused screenshot. Cover all viewport presets, multiple themes, timeouts, stale results and cancellation.
7. **Checkpoints.** Keep bounded, session-local snapshots of editable document state. Compare first and restore through the regular proposal flow. Preserve locked content, user edits during review and current file identity. Never restore external files, publishing settings or Amagon appearance.
8. **Recipes and agent trials.** Ship tested examples as bundled guidance with progressive lookup. Compare independent Luna trials on equivalent disposable projects, collect concrete failure cases, refine the tools and rerun. Keep test tokens, project contents and private paths out of tracked evidence.

## Where changes live

| Concern | Implementation | What to preserve |
| --- | --- | --- |
| Client setup | [Settings](../src/renderer/components/Mcp/McpSettings.tsx) and [HTTP server](../src/main/mcp/server.ts) | The check box changes the copied URL. The standard catalog remains the default. |
| Discovery and validation | [Compact catalog](../src/main/mcp/compact.ts), [operation schemas](../src/shared/editor/compact.ts) and [original tools](../src/shared/editor/tools.ts) | Bind the revision map to the shared listener. Validate both the wrapper and the native operation before dispatch. |
| Inspection and errors | [Compact session](../src/renderer/editor/compactSession.ts) and [project reads](../src/renderer/editor/readProject.ts) | Resolve references only in structural fields. Treat project text and custom properties as data. |
| Edits and review | [Editor session](../src/renderer/editor/session.ts), [section and token proposals](../src/renderer/editor/designProposals.ts) and [appearance proposals](../src/renderer/editor/appearanceProposal.ts) | Build changes from the live canvas and recheck the revision when the user approves. |
| Theme rendering | [Artwork](../src/renderer/utils/themeArtwork.ts), [section styles](../src/renderer/utils/sectionPresentation.ts) and [theme definitions](../src/shared/editor/designThemes.ts) | Render one editable block on the canvas. Keep mode-specific sources on that block through source editing and export. |
| Visual checks | [Main process bridge](../src/main/mcp/registerMcpIpc.ts) and [offline audit](../src/main/mcp/visualAudit.ts) | Use temporary markers and discard the result if the document or sharing session changed. |
| Recovery and undo | [Checkpoints](../src/renderer/editor/checkpoints.ts) and [website history](../src/renderer/editor/websiteChange.ts) | Discard snapshots on disconnect. Restore only compatible document state and keep unrelated edits intact. |
| Recipes and evaluation | [Guides](../src/shared/editor/recipes.ts), [contract tests](../src/main/mcp/server.test.ts), [live editor tests](../src/renderer/editor/compact.test.ts) and [desktop tests](../tests/electron/mcp-server.spec.ts) | Check actual rendered output and saved documents in addition to schema validity. |

## Regression gates

Run server contract and live editor tests, both TypeScript configurations, desktop build and isolated Electron scenarios. Exercise the existing suite sequentially on memory-constrained machines. Preserve read-only defaults, review controls, stateless older clients, session revocation, legacy projects, asset portability and manual editing without MCP. Record actual measurements separately from targets. No publication or deployment is part of this work.

## Implementation and evaluation

The [compact client guide](mcp-compact.md) describes the opt-in endpoint and how to try it. The table measures the UTF-8 size of the serialized tools array returned by the SDK. The budget in `src/main/mcp/server.test.ts` also includes server instructions. The largest compact editing setup is 8,116 bytes including instructions. Transport, optional resources and subsequent calls to `discover` are separate.

| Access | Original tool count and bytes | Compact tool count and bytes |
| --- | ---: | ---: |
| Read only | 16 / 11,512 | 6 / 4,042 |
| Review edits or YOLO | 42 / 49,304 | 8 / 7,420 |

Both discovery paths returned the same examples for all 160 editing-mode recipes and the 24 available in read-only mode. The full set contains 511 example steps, including repeated inspection and verification steps. Reading a single guide averaged 692 bytes. The largest was `team-masthead` at 1,328 bytes. The entire list of IDs with a lookup hint took 2,403 bytes. The initial tool list includes none of those guides.

For the compatibility check, the original server and tool definitions were read from commit `715249c` and run beside the revised server. The standard endpoint returned the same capabilities, instructions and complete tool definitions in all three modes. Copy formats matched for the same example URL and token.

### Small-model trials

Independent agents at low reasoning effort used disposable desktop projects through a local command-line adapter to the real MCP client. GPT-6 Luna ran the homepage and Contact tasks. GPT-5.6 Luna ran the team directory task. Agents received the tool names, instructions and on-demand schemas and were instructed to use only the adapter. Each run started fresh, with editing enabled in the test profile. Counts include unsuccessful attempts and `discover` calls, and exclude the adapter's catalog and schema lookups. Bytes count the JSON replies the adapter showed the agent, excluding screenshots and those metadata lookups. An audit that returns findings is a successful API call. It can still reveal a failed design.

| Task and iteration | Calls | Failed calls | Reply bytes | Observed result |
| --- | ---: | ---: | ---: | --- |
| Homepage, original catalog | 21 | 1 | 35,679 | Saved after a stale save attempt. Button linked to a generated block ID without a matching heading anchor. |
| Homepage, first compact version | 41 | 3 | 29,118 | Ambiguous steps and repeated CSS fixes. The last mobile dark audit still found six contrast errors. |
| Homepage, guided creation | 11 | 1 | 10,977 | Working anchor and three responsive cards. One misrouted operation. |
| Homepage, revised discovery | 12 | 0 | 13,787 | Saved, validated and independently clicked the button. All six layouts passed. |
| Contact, first compact version | 27 | 2 | 26,993 | Both visible variants worked. The base fallback still referenced the shared artwork. |
| Contact, revised artwork | 29 | 2 | 31,371 | Correct fallback and modes. Two unnecessary lookups failed. |
| Contact, revised discovery | 22 | 0 | 15,725 | Kept the Home image, replaced all Contact sources and saved. Six independent checks passed. |
| Directory, first attempt | 19 | 1 | 18,573 | Preserved the original blocks. Tried an unsupported font field and inspected the outline without calling the requested checkpoint comparison. |
| Directory, explicit token fields | 23 | 2 | 23,446 | Applied the theme on the first try and compared the checkpoint. Two ambiguous inspections, three manual portrait removals and leftover introduction text exposed template issues. |
| Directory, profile defaults | 17 | 1 | 15,652 | Preserved 28 blocks. Profiles, checkpoint comparison and six views passed. One discovery lookup failed. Autosave persisted the changes without an explicit save call. |
| Directory, discovery aliases and save guidance | 22 | 3 | 22,357 | Correct profiles, design, comparison and explicit save. Recovered from a mistyped revision, a rewritten block reference and conflicting grid and flex settings. |
| Directory, short revisions and layout guidance | 12 | 0 | 13,158 | Correct profiles with no sample content. Used custom colors and typography in both modes. Compared the checkpoint and explicitly saved. The archive matched the live page. |

The homepage brief specified one H1, a working feature link, three desktop columns, a single phone column and distinct light and dark modes. The Contact brief required a checkpoint, day and night project images with alt text, preservation of the other page and copy, warm paper and navy colors, scope review, a mobile audit and saving. The target was at most 25 calls per task. The first artwork run used solid-color stand-ins. Later runs used simple drawn fixtures.

The directory brief specified three named contributors with roles and biographies, no portraits or sample text, an editorial theme, comparison to a checkpoint, a responsive layout and a save. A separate check compared all 28 original blocks and their order, including the original link. The implementation accepts 1–12 profiles, omits unused sample fields and supplies an exact comparison call after creating a checkpoint. The third agent tried `{"list":"operations"}`, so discovery now accepts that form as well as `{}`. Editing instructions tell the agent to use `save_project` and check its receipt when a save is requested.

In the fourth directory run, the agent combined part of a page ID with part of a revision ID. The stale check caught the mistake. Compact replies now carry short, session-specific revision references. The server maps a reference to one exact revision before passing it through the same editor checks. The standard endpoint still returns the full revision. Layout guidance also explains how to choose between grid and flex at each breakpoint. In the fifth run, the agent used the native stacking behavior and supplied a custom design in a single token edit. All 28 original blocks matched the starting tree. The call log showed the checkpoint comparison and the explicit save.

These are individual usability observations across iterations. The tasks, adapter and tool definitions affect the counts. Bytes measure payload size. They do not measure tokens or predict performance across open-weight models. No model runs inside Amagon.

### Repeat a model trial

Start each run with a fresh conversation and a disposable AMG project. Keep the framework, settings, model, tool descriptions and tool adapter the same when comparing two catalogs. The trial runner should record tool name, operation, success and reply length. Keep credentials, user data and private paths out of the record.

- **Homepage.** Start with the default welcome page of a project named Kite SDK. Ask for a single main heading, a short description, a “See features” button and three feature cards. Ask for both color modes, a stacked phone layout and a save. Verify that a click actually reaches the visible heading, including in exported HTML.
- **Artwork.** Start with Home and Contact in a project named Copper Post. Both pages reference the same prism image. Supply two local paper-plane assets, one for each mode. Request a checkpoint, distinct Contact art with alt text, warm paper and navy website colors, a scope check and a save. Compare the original Home tree, Contact fallback and both visible image sources.
- **Directory.** Start with a Reed Journal homepage containing a hero, feature cards and footer. Ask for three text-only contributors at the end, existing copy and links preserved, newsprint and graphite colors with editorial typography, a checkpoint comparison, both themes on phone and desktop and an explicit save. Compare every original block and its order, then inspect the inserted section for images and leftover sample copy.

Independently validate the project, examine the six viewport and theme reports, and compare the saved page trees with the editor's live trees. For a requested checkpoint comparison or explicit save, verify that the agent made the call and received a successful result. A clean autosave state is insufficient evidence for the latter.

### Repeatable checks

The initial Windows verification of compact mode passed `npm run typecheck`, `npm run build` and `npm run build:web`. Running `npm test -- --maxWorkers=1` passed 1,495 tests across 131 files. All 61 Electron tests, 13 browser tests against the web preview and 10 process ownership checks passed. The full desktop run includes the visual matrix below. The report count is separate from the number of test cases. See the [2.1.0 release checks](releases/2.1.0/validation.md) for the subsequent regression added for edits during a save and the packaged builds.

1. Run `npm test -- --maxWorkers=1 src/main/mcp src/renderer/editor`. Contract tests cover visibility, catalog size, guides and exact native schemas. Editor tests apply token overrides and real section slots, compare checkpoints and exercise the normal undo and review paths.
2. Run `npm run typecheck` and `npm run build`.
3. Run `npm run test:e2e:electron -- mcp-server.spec.ts`. The portable profiles cover cross-client edits, proposals, revocation, stale audits, real navigation, undo, project reopen, assets and exported HTML and ZIP.
4. Run just the visual matrix with `npm run test:e2e:electron -- mcp-server.spec.ts -g "compact design matrix"`. Each framework run checks the landing page, 18 default sections, 24 full themes and the sections from 26 customized recipes at three viewports and two modes. The examples substitute a local image, a fixture destination and a unique anchor where needed. That gives 1,242 reports across Bootstrap, Tailwind and vanilla HTML. Each test emits `measurements.json` beside its temporary Playwright output. These are offline layout and contrast checks. Inspect screenshots separately for aesthetic quality.

| Observed framework | Reports | Measured text contrasts | Uncertain | Findings | Maximum horizontal overflow |
| --- | ---: | ---: | ---: | ---: | ---: |
| Bootstrap 5 | 414 | 3,738 | 0 | 0 | 0 px |
| Tailwind | 414 | 3,766 | 0 | 0 | 0 px |
| Vanilla HTML | 414 | 3,774 | 0 | 0 | 0 px |

The matrix uses controlled content and local assets. It covers every full theme on the sample landing page and every listed section in each framework. It does not enumerate every possible pairing of a section, a theme and user-authored CSS. A separate screenshot check compared the actual button and surface colors of one mobile hero in all 48 light and dark variants to their preset values.
