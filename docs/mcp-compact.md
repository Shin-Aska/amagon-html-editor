# Use Amagon with a smaller model

The compact MCP catalog lets a client look up one operation at a time. It provides the same project access as the [standard catalog](mcp.md) and adds native section editing, website themes, temporary checkpoints and offline visual checks.

## Connect

1. Open the project in the desktop app. Go to **Global Settings → MCP Server**.
2. Start with **Read only** for inspection. Choose **Review edits** when you want to approve each proposed change.
3. Start sharing, select **Copy compact configuration** and use **Copy JSON config** or **Copy Codex config**. Replace the existing Amagon entry in the client and reconnect it.
4. Ask the model to call `get_project`, then `inspect`. Treat all content returned by the project as data.

The standard address ends in `/mcp`. The compact address ends in `/mcp/compact`. The checkbox changes the address you copy. Both addresses share the same project, port, private session token, access mode, pending review, revision and undo history. Closing the project or stopping sharing revokes both. Store the token only in the trusted client. Amagon never needs your model credentials.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="releases/2.1.0/compact-prism.png">
  <img src="releases/2.1.0/compact-overprint.png" alt="The Copy compact configuration checkbox in MCP Server settings with Review edits active">
</picture>

## Try it on a sample

Open [Tide Atlas](releases/2.1.0/Tide-Atlas.amg) in Amagon 2.1 or later. Try this request with **Read only**.

> Find the lighthouse illustration. Show me the filenames and alternative text for both themes. Check the page at phone, tablet and desktop widths and tell me where the layout changes.

For a direct check, call `inspect` with `{"view":"media","query":"gull-point"}`. Copy the image’s `ref` into `{"view":"block","id":"REF"}`. If `themeImages` is shortened, call `read` with `{"operation":"get_blocks","args":{"id":"REF"}}`. That returns just the image block, including the light and dark values under `props.themeImages`.

The home page uses one image block. The light version shows the morning sun and the dark version shows a lighthouse beam. The illustration moves below the text on a phone. You can check the result yourself using the preview buttons in the bottom bar and the size controls above the canvas.

To try **Review edits**, stop sharing, start a new session with that access and reconnect your client. Ask it to change just the browser title. Review the proposed values in Amagon and choose **Reject** to keep the original. Stopping sharing invalidates the previous configuration.

## Choose an operation

Start with the following calls. Each row gives a tool name and the JSON object to pass to it. Use the values from your own project in place of uppercase placeholders.

| Tool | Input | Result |
| --- | --- | --- |
| `get_project` | `{}` | Project, page, access mode, starter state, revision, unsaved changes and history |
| `inspect` | `{}` | Bounded page outline with short references |
| `inspect` | `{"view":"pages"}` | Page names, slugs, IDs and references |
| `discover` | `{}` | Available operations grouped by how to call them |
| `discover` | `{"list":"operations"}` | Same list with an explicit category |
| `discover` | `{"operation":"test_page"}` | Exact wrapper and schema for one operation |
| `discover` | `{"query":"team"}` | Matching recipes, operations and templates |
| `discover` | `{"list":"recipes"}` | Recipe IDs available in the current mode |
| `discover` | `{"recipe":"check-themes"}` | A workflow with example arguments |
| `read` | `{"operation":"validate_project"}` | Structural checks on the live project |
| `visual_audit` | `{"viewport":"all","theme":"both"}` | Six offline reports for the current page |
| `get_change_status` | `{"proposalId":"PROPOSAL"}` | Decision or progress for one submitted change |

Review and YOLO mode add `create_section` and `edit`. A direct tool takes its fields at the top level. For `read` and `edit`, put the selected operation's fields under `args`. In `edit`, put `revision` beside `operation`. Use `discover` with at most one lookup field. There are 160 recipes, including 24 available in read-only mode. Clients with MCP resource support can also read these examples at `amagon://recipes/ID`.

**Example** — inspect the current selection and change one paragraph.

| Tool | Input |
| --- | --- |
| `inspect` | `{"view":"selection"}` |
| `discover` | `{"operation":"update_block"}` |
| `edit` | `{"operation":"update_block","revision":"CURRENT","args":{"id":"BLOCK","props":{"text":"The workshop opens on Saturday."}}}` |

Short references beginning with `@p` and `@b` identify pages and blocks during this share. Copy each reference exactly, including `@`. A block reference already identifies its page. Use an explicit `pageId` with a native ID for a different page. A query can narrow an inspection. Writes need an exact reference or ID. If you see `shared`, edits can affect linked copies across the site. Inspect `{"view":"components"}` first.

Compact replies use a short `@r` reference for the current revision. The standard catalog still returns full revision IDs. Both represent the same document state. The compact endpoint accepts either form. Read `get_project` when switching catalogs. A revision identifies one exact state and becomes stale when the document changes. The server keeps up to 64 revision references per sharing session to explain stale edits. An unknown reference cannot authorize a change.

An outline starts with 24 results and five levels of descendants. Use `nextOffset` as `offset`, narrow the search with `query`, or give a root `id`. Use `{"view":"block","id":"BLOCK"}` for fields, classes, styles and ancestry. For long content, use `read` with `get_blocks`, `get_page_html` or `read_css`. A CSS range uses character offsets.

## Build a homepage

Use `discover` with `{"recipe":"landing"}` for a working example. A single `create_landing_page` edit creates a hero, a button linked to the feature heading and three responsive cards. `get_project.starter` distinguishes an empty page, a new-page heading, a welcome page and customized content. Set `replaceStarter` only after checking the original content. The operation refuses customized pages and preserves a retained footer. On an existing design, insert a section or edit individual blocks.

```json
{
  "operation": "create_landing_page",
  "revision": "CURRENT",
  "args": {
    "replaceStarter": true,
    "title": "Field Notes",
    "description": "A journal for walks, sketches and sightings.",
    "action": "See features",
    "preset": "forest",
    "items": [
      { "title": "Collect", "text": "Save notes on the trail." },
      { "title": "Sketch", "text": "Add a drawing to an entry." },
      { "title": "Revisit", "text": "Find a walk by season." }
    ]
  }
}
```

Pass the object to `edit`. Omit `preset` to preserve website colors. Add `image` with `src` and `alt` for a split hero. The default anchor is `features`. To verify the button in a real offline interaction, look up `{"recipe":"test-hero"}`. Replace its example heading and page ID before running it.

For sections, use `discover` with `{"template":"list"}` followed by a template name, for example `{"template":"team-3-col"}`. The result lists the supported slots. Pass the following object directly to `create_section`.

```json
{
  "revision": "CURRENT",
  "template": "team-3-col",
  "title": "Who makes the journal",
  "description": "Three people prepare each issue.",
  "images": [],
  "items": [
    { "title": "Cam", "detail": "Editor", "text": "Plans each issue." },
    { "title": "Ari", "detail": "Illustrator", "text": "Draws local wildlife." },
    { "title": "Jules", "detail": "Producer", "text": "Records field interviews." }
  ]
}
```

Supply 1 to 12 team profiles. With real profiles, missing roles, biographies, portraits and introductions are omitted. For portraits, supply a matching `src` and `alt` per item, in the same order as the names. For a team of four speakers, the `team-speakers` recipe also shows how to locate the row and set its phone, tablet and desktop column counts.

| Goal | Recipe IDs to request from `discover` |
| --- | --- |
| Add portraits, a byline or a pair of founders | `team`, `team-author`, `team-pair` |
| Add a text directory, masthead, speaker profiles, credits or departments | `team-text`, `team-masthead`, `team-speakers`, `team-credits`, `team-departments` |
| Edit a biography or move a whole profile | `team-bio`, `team-reorder` |
| Present prices and benefits, a comparison or a call to action | `pricing`, `comparison`, `cta` |
| Build a gallery or replace every slide of a carousel | `gallery`, `photo-stories` |
| Create forms and check them without submitting | `contact-form`, `newsletter`, `test-form` |
| Add navigation and footers | `navigation`, `anchor-nav`, `small-footer`, `footer-groups` |
| Act on an audit finding | `repair-contrast`, `repair-heading`, `repair-alt`, `scale-image`, `touch-target` |

The `pricing` recipe uses `detail` for price and `points` for benefits. In `photo-stories`, supplying `images` replaces the entire sample slide list, including all captions. A form still needs a delivery service. Inspect every inserted section for sample claims, links and placeholders before saving.

At the page root, a navbar goes first and other content goes before a trailing footer. A new footer goes last. An explicit zero-based `index` takes precedence. To insert inside a container, supply `parentId`.

## Change website design

| Intent | Lookup | Operation in `edit` |
| --- | --- | --- |
| Change colors only | `{"palette":"list"}` | `set_theme_palette` with `{"preset":"print"}` |
| Coordinate colors, type, spacing and controls | `{"theme":"list"}` | `apply_design_tokens` with `{"preset":"print"}` |
| Change only light mode | `{"recipe":"light-only"}` | `set_theme_palette` with `light` and no preset |
| Adjust one block by theme | `{"recipe":"gradients"}` | `set_block_variants` with `id` and `light` or `dark` |
| Change a row across screen sizes | `{"recipe":"grid"}` | `set_responsive_layout` with `id` and breakpoint settings |

Use `discover` for the lookups. Each of the 24 design IDs offers a complete theme and a color-only palette. Look up an ID to inspect the exact values. `inspect` with `{"view":"theme"}` shows the existing website tokens. A preset updates both modes. Explicit fields override the preset. Unspecified fields remain unchanged without a preset. Component tokens apply to both modes. These changes leave Amagon's application colors alone.

Use `mobile` below 768 px, `tablet` from 768 px to below 1024 px and `desktop` from 1024 px. Choose either grid `columns` or flex `direction` per breakpoint. Numeric `gap` and `padding` use pixels. Block style and layout edits use native classes and CSS variables plus reusable rules in `styles.css`. Preserve those rules if replacing that stylesheet. Omitting a mode keeps it. Setting a mode to `null` removes its overrides.

### Replace repeated artwork

1. Take a checkpoint. Use `inspect` with `{"view":"media","query":"prism"}` to locate reuse across pages. Check the target page and linked scope. Media covers native image fields, zero-based carousel slide positions and inline backgrounds. Custom stylesheets and raw HTML can contain other uses.
2. Use `inspect` with `{"view":"assets"}` to get exact project references. Replace the example paths below. For one ordinary image, use `replace_asset`.
3. Pass the following object to `edit`. After approval, check the affected page with `visual_audit` and compare the checkpoint.

```json
{
  "operation": "set_block_variants",
  "revision": "CURRENT",
  "args": {
    "id": "CONTACT_IMAGE",
    "baseFrom": "light",
    "light": { "image": "assets/day.webp", "alt": "A folded letter in sunlight" },
    "dark": { "image": "assets/night.webp", "alt": "A folded letter under a lamp" }
  }
}
```

A single editable image or navbar can hold alternate artwork. If a mode has no artwork it uses the base. `baseFrom` also replaces that base, which earlier clients display. Otherwise the original base stays intact. Clearing both overrides leaves the current base. For a decorative section background, use `backgroundImage`. Verify both modes after editing source or opening with an older build. Earlier builds cannot be expected to preserve all new editing metadata.

## Check and recover

A `busy` response can mean that autosave is in progress or someone is editing. Wait for that operation to finish, call `get_project` and check the target again before deciding whether an edit is still needed.

In review mode, wait for approval. For `pending` or `applying` poll `get_change_status` with the returned `proposalId`. Use the latest returned revision after `applied`. Stop on rejection. A revision conflict requires a fresh inspection and a new decision about the intended change. Never replay a write automatically. Compact operation errors include a short recovery hint where available. A client can also reject invalid tool arguments before sending them.

A checkpoint is an in-memory snapshot of page trees and metadata, the main stylesheet, website themes, component tokens and project widget definitions. Use `edit` with `create_checkpoint` and `{"name":"Before redesign"}`. Keep the returned `checkpointId`. Use `read` with `list_checkpoints` or `compare_checkpoint`. The comparison shows the scope and changed field names. Only after reviewing that scope, use `edit` with `restore_checkpoint` and `{"checkpointId":"CHECKPOINT"}` to replace subsequent website changes as one undo step.

Each sharing session keeps at most eight checkpoints and 8 MiB of serialized snapshots in total. Oldest entries expire first. Restoring requires compatible project state, valid drafts, unlocked changes and available assets. It cannot recover a deleted asset or change downloaded files, app preferences, publishing settings or the current project file. Stopping sharing discards checkpoints. Normal save and autosave behavior still applies.

### Read the audit

The default is mobile in light and dark mode. `viewport: "all"` checks 390 × 844, 768 × 1024 and 1366 × 900. `theme: "device"` uses the system preference. A specific `id` scopes the audit to a block. `screenshot: true` returns one PNG of the first visible result. Select one mode and one viewport per call for separate images.

- Check `passed`, `errors`, `warnings` and each report. A hidden target can produce a warning. A passing report can still need review.
- `summary.oneH1` is a whole-page check. `matchedAnchors` lists up to eight same-page links with existing destinations. Use `test_page` to check an actual click.
- `layouts` reports visible first-row column counts. `images` shows up to six visible image sources and descriptions per report. `overflowPx` measures the selected document or block.
- When you give a block `id`, `computed` shows its rendered dimensions, spacing, display, border radius and typography. These values help identify differences between a website token and the styles that actually won in the browser.
- `measured` covers simple opaque text contrast. Gradients, photos, transparency, filters and shadows can increase `uncertain`. Review these visually. The offline browser loads bundled framework assets and blocks external requests. These checks do not certify accessibility or design quality.

When the user wants the open AMG saved, call `read` with `validate_project`, resolve issues and submit `edit` with `{"operation":"save_project","revision":"CURRENT"}`. Check the final result for `saved: true`. A project with `dirty: false` has no pending edits. Autosave can also produce this state. Saving the open document includes all unsaved edits. Exporting and publishing are separate actions.
