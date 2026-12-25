# Connect a client to Amagon

Amagon 2 can share one open desktop project over the [Model Context Protocol](https://modelcontextprotocol.io/specification/latest/basic/transports/streamable-http). The client supplies the conversation, model, and model credentials. You keep editing and reviewing changes in Amagon.

The server runs inside the desktop app. It starts off and stays off until you turn it on. The web editor does not start a server.

Working with a smaller model? Try the [compact client guide](mcp-compact.md). Both catalogs use the same open project, session token, permissions and review queue.

## Try the tour

The sample tour starts once when you first open a desktop project with startup tutorials enabled. If you took it in 2.0, your progress carries over. Replay it from **Global Settings → General → Explore MCP** or **MCP Server → Take the MCP tour**. The [six sample lessons](tutorial.md#try-the-new-tools-on-loopform) cover all three access modes, a mobile FAQ test, a change to another page, shared footers and revoking access. You can practice before opening a project. The lessons leave live connections and the clipboard untouched.

## Start with read-only access

1. Open a project in Amagon and choose **Global Settings → MCP Server**.
2. Confirm the project name. Leave **Read only** selected. Use the default port `38241` or choose another available port from 1024 through 65535.
3. Click **Start sharing**. Copy the configuration for your client, then click **Done**. The MCP button in the status bar shows the current access mode and opens the sharing controls.
4. Connect your client using the instructions below. Ask it to “Use Amagon to list the pages, check for missing image descriptions, and show the mobile preview of the home page.”

The client can read unsaved content, including code, project widget definitions and Amagon’s saved UI color palettes. It may send that information to a model provider. Only connect a client you trust. Keep secrets out of page content and theme names. The tools do not expose saved app credentials, project file paths, the recent-project list, or publishing controls.

## Edit without review in YOLO mode

Use **YOLO mode** when you want a trusted client to build or revise a site without waiting for each approval. **The client can change or remove content across linked pages. It can also change and delete app-wide UI themes, which save immediately outside project undo.**

1. In **Global Settings → MCP Server**, stop any current session, select **YOLO mode** and choose **Start sharing in YOLO mode**.
2. Copy the new configuration and reconnect the client. The status bar shows **MCP · YOLO mode**. The client sees `mode: "yolo"` in `get_project`.
3. Ask for a change. For example, “Make a pricing section with three editable cards. Check the mobile layout.” You can keep editing on the canvas. The client must read again if your edits make its revision stale.
4. Click the status bar indicator and **Stop sharing** to revoke access. The selector returns to **Read only**.

![YOLO mode selected before starting a sharing session](images/mcp-yolo.png)

Both editing modes use the same tools, input checks, revision guard and project history. In YOLO mode a successful edit returns `status: "applied"`, `proposalId`, the new `revision` and any result fields such as `added`, `componentId`, `widgetType` or `themeId`. Use that revision for the next write. With **Review edits**, wait for local approval and read those fields from `get_change_status`.

In YOLO mode the client can also upload assets, save all current changes to the open `.amg` project and create HTML or ZIP files in Downloads. See [Build and export without file dialogs](#build-and-export-without-file-dialogs).

## Connect Codex

Choose **Copy Codex config**. Paste the block into your local Codex configuration, usually `~/.codex/config.toml` or `%USERPROFILE%\.codex\config.toml` on Windows. Replace an existing Amagon section instead of adding a duplicate. Leave your other settings intact. See the [Codex MCP guide](https://learn.chatgpt.com/docs/extend/mcp?surface=cli) for client configuration options.

```toml
[mcp_servers.amagon]
url = "http://127.0.0.1:38241/mcp"
http_headers = { Authorization = "Bearer REPLACE_WITH_SESSION_TOKEN" }
```

The copied block includes the actual port and a private session token. Keep it out of repositories and shared logs. If you prefer to supply the token through the process environment, use `bearer_token_env_var = "AMAGON_MCP_TOKEN"` in place of the `http_headers` line. Set that variable to the value from **Copy token** before starting the client.

Reload your MCP configuration or restart the client. Run `codex mcp list` to check that the entry is configured. A successful `get_project` call confirms that the client can access the open document.

## Connect another local client

Choose **Copy JSON config** for clients that support an `mcpServers` object with HTTP headers. Merge the `amagon` entry with any servers already configured. Other clients may have separate fields for the endpoint, transport, and token. Select **Streamable HTTP** and use the exact loopback URL shown by Amagon. **Copy token** copies the raw token. For a custom header, use `Authorization: Bearer <token>`.

```json
{
  "mcpServers": {
    "amagon": {
      "type": "http",
      "url": "http://127.0.0.1:38241/mcp",
      "headers": {
        "Authorization": "Bearer REPLACE_WITH_SESSION_TOKEN"
      }
    }
  }
}
```

A cloud-hosted connector cannot reach this local endpoint. The server accepts authenticated MCP requests on `127.0.0.1` only. Do not forward the port to the internet.

## Propose a change

Stop sharing, select **Review edits**, start again and refresh the client's configuration. Ask it to “Add a pricing section to this page using native widgets. Show me the proposed change in Amagon.”

1. The client reads `get_project` and obtains the active page and current `revision`. It can inspect widget definitions with `list_block_types` and `get_block_schema`.
2. The client submits one change or a batch. The project stays unchanged while the request is pending. Only one proposal may be open at a time.
3. Choose **Review changes** to inspect the summary and diff, then apply or reject the change. Escape rejects an open review. Changing the underlying project can make a proposal stale. Ask the client to read again and prepare a fresh proposal.
4. The client checks `get_change_status` with the returned `proposalId`. Wait for `applied` before reporting success.
5. Inspect the result in the editor. An accepted block batch creates one undo step. Use Save, autosave or `save_project` to persist edits.

![Review of two proposed widgets with the summary, diff and approval controls](images/mcp-review.png)

An example `edit_blocks` call uses a local reference to put a new heading inside its container. Replace the revision with the value returned by a live read.

```json
{
  "revision": "CURRENT_REVISION",
  "changes": [
    { "op": "add", "type": "container", "ref": "pricing" },
    {
      "op": "add",
      "type": "heading",
      "parentId": "$pricing",
      "props": { "level": 2, "text": "Pricing" }
    }
  ]
}
```

## Build and export without file dialogs

Start with an open desktop project and a sharing session. **YOLO mode** runs these operations without local interaction. **Review edits** shows a proposal before each change, including writing the project or an export. The read-only tool list excludes all four operations. The client never needs a system file path.

For each write, supply the latest `revision` from `get_project`, another read, or the previous applied change. When a response says `pending` or `applying`, poll `get_change_status` with its `proposalId`. Wait for `applied` before using the result. If the change is stale, read the current project again.

### Import an asset

Call `import_asset` with `kind` and a `file` object. This example uploads a one-pixel PNG.

```json
{
  "revision": "CURRENT_REVISION",
  "kind": "images",
  "file": {
    "name": "pixel.png",
    "dataBase64": "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII="
  }
}
```

An applied upload returns `asset`, for example `assets/pixel.png`. Use that reference as an image source. Fonts appear in `get_theme` under the file’s base name. Use a fresh name for each file. Imports never overwrite a project asset.

| Kind | Direct upload formats |
| --- | --- |
| `images` | PNG, JPG/JPEG, GIF, WebP, AVIF, BMP, ICO |
| `videos` | MP4, WebM, MOV, M4V, OGV |
| `fonts` | TTF, OTF, WOFF, WOFF2 |

The limit is 5 MiB per file and 344,064 decoded bytes per request. For a larger file within that limit, split the bytes and base64-encode each part separately. Omit any data URL prefix.

1. Set `file.totalBytes` to the entire file size in bytes. Send the first chunk with the file name and kind.
2. While the response says `status: "uploading"`, send the next chunk with the same revision, name and kind. Copy the returned `uploadId` to `file.uploadId` and `nextOffset` to `file.offset`.
3. Only the final chunk proposes the import. Starting another upload, changing the revision or ending the session discards an unfinished upload.

Omit `file` to ask the user to choose files in Amagon. This keeps the native picker available for other formats.

### Set page properties

Call `list_pages` to see the current values. Then use `update_page`. Omit `pageId` to edit the active page. The editor name is `title`. The browser tab uses `pageTitle` and falls back to the editor name if you clear it.

```json
{
  "revision": "CURRENT_REVISION",
  "pageTitle": "Astra — Your AI creative partner",
  "meta": { "description": "Explore examples of writing, building and planning with Astra." }
}
```

The tool merges `meta` by key. Pass `null` for a key to remove it. You can also set a unique `slug`, replace `tags` or change `fullWidthFormControls`. The change is one undo step. Editing another page leaves the canvas in place.

### Save and export

- Call `save_project` with just `revision` to save all current edits to the open `.amg` file. Check `saved` and `dirty` in the applied result. New edits made during the save can leave the project dirty. Save As and legacy JSON conversion stay in the editor.
- Call `export_project` with `revision` and `mode: "single"` for HTML with inline project assets and fonts. Optional `pageId` selects a different page. Use `mode: "multi"` for a ZIP with every page, styles and referenced assets. The defaults are `includeJs: true` and `minify: false`. External services and links still require network access.
- Each direct export creates a new file in the system **Downloads** folder. The applied result includes `export.fileName`, `entryPoint`, `fileCount` and `bytes` inside the `export` object. Extract the ZIP before opening its entry page. Export uses the current content and leaves the saved project unchanged.
- Omit `mode` and all export options to open the normal export dialog. For this form, `applied` means the dialog opened. The user chooses the destination and confirms.

## Define a project widget type

Choose **Review edits** and ask the client to “Create a project widget called Price card with an editable title, price and call to action. After I approve it, add two cards with different prices.”

Use `create_widget_type` for the definition. It appears in **Widgets → Project widgets** after approval and stays available when sharing stops. Save the project to keep the type alongside its instances. Each instance has its own values. For synchronized content across multiple pages, use [shared components](#share-a-footer-across-pages).

The review shows the definition beside a preview using the default field values. This example shows a Spotlight widget with three editable fields. The preview blocks scripts and network requests, so Tailwind utilities, external fonts and images can look different on the canvas.

![Review of a Spotlight widget with a live example of its default content](images/mcp-widget-review.png)

For the Price card, send the following definition.

```json
{
  "revision": "CURRENT_REVISION",
  "widget": {
    "type": "custom-price-card",
    "label": "Price card",
    "classes": ["price-card"],
    "styles": { "padding": "1.5rem", "borderRadius": "1rem", "backgroundColor": "var(--theme-surface)" },
    "props": {
      "title": { "type": "text", "label": "Plan name", "default": "Starter" },
      "price": { "type": "text", "label": "Monthly price", "default": "$12" },
      "action": { "type": "text", "label": "Link text", "default": "View details" },
      "destination": { "type": "url", "label": "Link target", "default": "#details" }
    },
    "parts": [
      { "tag": "h3", "textProp": "title" },
      { "tag": "p", "textProp": "price", "styles": { "fontSize": "2rem" } },
      { "tag": "a", "textProp": "action", "hrefProp": "destination" }
    ]
  }
}
```

Wait for `get_change_status` to return `applied`. Use the returned `revision` and `widgetType` for `add_block` or `edit_blocks`.

```json
{
  "revision": "REVISION_AFTER_APPROVAL",
  "changes": [
    { "op": "add", "type": "custom-price-card" },
    { "op": "add", "type": "custom-price-card", "props": { "title": "Team", "price": "$39" } }
  ]
}
```

- Use a unique `custom-` type followed by a lowercase letter, then lowercase letters, digits or hyphens. A project can hold 100 definitions. Each definition supports up to 40 fields, 64 parts and 64,000 serialized characters.
- Each field has a `label`, `type` and typed `default`. Supported controls are `text`, `textarea`, `number`, `boolean`, `select`, `color`, `url` and `image`. A select takes `options` of the form `{ "label": "Small", "value": "sm" }`. Assign an empty string as the default for an image, then use an asset from `list_assets` on an instance.
- Parts render in order. Nest a part inside an earlier container by setting `parent` to its zero-based index. Use `text` for a fixed label or `textProp` for a bound field. Links use `hrefProp`. Bind colors with `colorProp` or `backgroundProp`. Use `"visibleWhen": { "prop": "featured", "equals": true }` to show a part conditionally. Native child widgets follow the parts.
- Images use `srcProp` and `altProp`. Omit `altProp` only for decorative images. `validate_project` checks visible headings and flags empty image descriptions in bound fields.
- Use self-contained styles and classes. Parts support a fixed set of HTML elements, including headings, paragraphs, links, images and expandable `details`. The server rejects scripts, raw markup and invalid bindings. Exports contain the rendered HTML and omit the editor’s field metadata.
- Discover definitions with `list_block_types` and read the complete `widget` with `get_block_schema`. Submit a full replacement to `update_widget_type`. Keep existing property types and accepted values. Changed parts render on all instances. Root styles, classes and property defaults initialize new instances. Use `update_block` for individual overrides.
- `delete_widget_type` accepts `revision` and `type`. Remove all instances and saved copies first. If the editor clipboard holds a copy, copy another block. Undo and redo follow the page’s history.

## Customize Amagon’s UI colors

Try “Make a custom Amagon UI theme called Orchid with purple accents in both modes. Show me the proposed palettes, then activate it if I approve.”

`list_ui_themes` returns the active theme ID, current mode and available themes. `get_ui_theme` reads the active theme, or accepts `themeId` for a specific theme. Its `theme.light` and `theme.dark` contain the editable colors, including sidebar, text, selection, status and syntax highlighting. Website styling uses `get_theme` and `update_theme` separately.

In **Review edits**, submit `create_ui_theme` with a name and any color overrides. Both palettes inherit unspecified colors from `baseThemeId`, which defaults to the current theme. Use six-digit hex values. Omit `activate` to save a theme for later.

```json
{
  "revision": "CURRENT_REVISION",
  "name": "Orchid",
  "baseThemeId": "classic",
  "light": { "accent": "#7330aa" },
  "dark": { "bgPrimary": "#20142d", "accent": "#dbadef" },
  "activate": true
}
```

Review the two palettes, text contrast and diff before accepting. **These changes save immediately in App Settings and apply across projects.** They leave website colors, project files and page undo history unchanged. A project must stay open for the local MCP connection.

![Review of the Orchid theme with light and dark color samples and contrast ratios](images/mcp-ui-theme-review.png)

After approval, use `themeId` and the new `revision` from `get_change_status` for further proposals. For example, ask the client to change Orchid’s dark-mode HTML tag color with `update_ui_theme` and `"dark": { "syntaxTag": "#ee9cf7" }`. The other colors stay in place. Each operation needs its own review.

| Tool | Arguments in addition to `revision` |
| --- | --- |
| `update_ui_theme` | `themeId` and any combination of `name`, `light` and `dark` to patch a custom theme. |
| `apply_ui_theme` | `themeId` and an optional `mode` of `light` or `dark`. Omitting it preserves the active mode. |
| `set_ui_mode` | `mode` switches the active family between `light` and `dark`. |
| `delete_ui_theme` | `themeId` removes a custom theme. Removing the active one restores Amagon Classic. |

The default `amagon-2` family uses Prism for dark mode and Overprint for light mode. All six previous built-in families, including `classic`, remain available. Make a copy with `create_ui_theme` to customize one. Amagon keeps up to 50 custom themes in [App Settings → Appearance](app-appearance-and-code-editor.md).

## Build a multi-page site

Use MCP for responsive pages, reusable styles, native components and local assets. The client can assemble a detailed schedule, for example, and visitors can expand an FAQ in the exported site. Accounts, payments and live data need application code and services outside this toolset.

![The home page of Loopform, a fictional festival site built with native widgets](images/mcp-loopform.png)

1. Use `list_pages` for page IDs, slugs and draft status. `create_page` creates and opens a page. For an existing page, pass `pageId` to a block tool to work on it while leaving the canvas where it is.
2. Read `get_theme` and set shared colors, typography and responsive rules. Use `list_block_types` to find editable native widgets. Submit related changes as one `edit_blocks` proposal.
3. Link repeated sections such as navigation or footers. Inspect every affected page in the review, then check `get_change_status` for the result and the new revision.
4. Exercise the main visitor journeys with `test_page` at each viewport. Run `validate_project`, save and export. Test the exported files in a full browser for keyboard behavior, external services and custom scripts.

[See how the 245-block festival site and a 2,035-block catalog performed](releases/2.0.0/validation.md#multi-page-site)

### Edit another page

Pass `pageId` at the top level of `add_block`, `update_block`, `move_block`, `remove_block` or `edit_blocks`. Omit it to use the current page. Use `get_blocks` with that same ID to find widgets. Moves stay within that page. `select_block` works on the visible page.

```json
{
  "revision": "CURRENT_REVISION",
  "pageId": "PROGRAM_PAGE_ID",
  "changes": [
    { "op": "update", "id": "PROGRAM_HEADING_ID", "props": { "text": "Sunday shows" } }
  ]
}
```

This `edit_blocks` request leaves the visitor guide open if that is what you were editing. A draft with HTML errors blocks changes to that page and to components linked to it. You can still work on unrelated pages.

### Share a footer across pages

Use `create_component` to link an existing block and its children. This example takes the home page footer and replaces two other footers in place. The capitalized values stand for IDs from the live project. Check the diff carefully because `replaceId` replaces the entire target subtree.

```json
{
  "revision": "CURRENT_REVISION",
  "pageId": "HOME_PAGE_ID",
  "id": "HOME_FOOTER_ID",
  "name": "Festival footer",
  "targets": [
    { "pageId": "PROGRAM_PAGE_ID", "replaceId": "PROGRAM_FOOTER_ID" },
    { "pageId": "VISIT_PAGE_ID", "replaceId": "VISIT_FOOTER_ID" }
  ]
}
```

![Review of a linked footer across three Loopform pages](images/mcp-shared-review.png)

- Use `get_change_status` with the returned `proposalId`. Once applied, `componentId` identifies the group, `pageIds` lists affected pages and `added` lists placed root IDs in target order. `list_components` gives you the `pageId` and `blockId` of each instance.
- Add a copy with `insert_component` using `revision`, `componentId` and `pageId`. A placement can append at the page root, specify `parentId` and a zero-based `index`, or use `replaceId` alone. `create_component` accepts up to 50 placements in one review.
- Edit the root or a child with ordinary block tools. Changes inside a component propagate to all linked copies, including edits in the inspector. Edit one instance per group in a batch. A single undo reverses the whole operation while that history is available. Moving a root moves just that copy. Removing a root removes just that copy.
- To customize one instance, choose **Detach** in the inspector or call `detach_component` with its root block `id`, `pageId` and `revision`. The blocks stay in place. A component disappears from the list when its last instance is gone.
- Choose editable native widgets without locked descendants, embeds, custom event scripts, nested shared components or nested tab documents. Resolve conflicting or locked copies before updating a group. Sharing relationships are stored in the project. Exported pages work independently of Amagon.

### Test an interaction

`test_page` works in all three access modes. Each call starts with a fresh, offline Chromium window and leaves the canvas and project unchanged. Here a visitor opens the program from Loopform’s home page and jumps to the Sunday schedule.

```json
{
  "pageId": "HOME_PAGE_ID",
  "viewport": "mobile",
  "screenshot": true,
  "steps": [
    { "action": "assert_no_overflow", "selector": "html" },
    { "action": "click", "selector": ".lf-actions .lf-cta" },
    { "action": "assert_page", "pageId": "PROGRAM_PAGE_ID" },
    { "action": "click", "selector": ".lf-jumps a[href='#sun']" },
    { "action": "assert_page", "pageId": "PROGRAM_PAGE_ID", "fragment": "sun" },
    { "action": "assert_count", "selector": "#sun .lf-sess", "count": 6 }
  ]
}
```

Use the CSS selectors you see in `get_page_html`. Choose a unique match or supply a zero-based `index`. Each call accepts 1–30 steps, has a 25-second browser time limit and uses one viewport, `desktop` (1366 × 900), `tablet` (768 × 1024) or `mobile` (390 × 844).

| Action | What to supply or check |
| --- | --- |
| `click` | Operate a visible control, follow a local page link such as `./visit.html#plan` or jump to `#sun`. |
| `fill`, `select` | Supply a field or option `value`. Use sample data. |
| `assert_visible`, `assert_hidden` | Confirm an element appears or is hidden or absent. |
| `assert_text` | Match visible `text` with case preserved and whitespace collapsed. |
| `assert_value`, `assert_attribute` | Match an exact `value`. For attributes, include `attribute`, such as `aria-expanded`. |
| `assert_count` | Count every match and compare with `count`. |
| `assert_no_overflow` | Check horizontal overflow on a container or the whole page with `html`. |
| `assert_page` | Verify `pageId` and optionally a `fragment` without the hash. |

Inspect `passed` even if the tool call succeeds. The report includes the revision, final page, fragment and individual step outcomes. A failed step stops the run and sets `failedStep` to its one-based position. With `screenshot: true` the response includes the final viewport as a PNG, even after a failed assertion.

Tests allow the bundled Bootstrap runtime and local styles. They block authored JavaScript, inline event handlers, external requests, embedded pages, file pickers, password entry, form submissions and downloads. Use the exported site in a full browser to test those integrations.

## Available tools

The following list describes the default `/mcp` catalog. For `/mcp/compact`, check **Copy compact configuration** after starting sharing, copy a fresh configuration, and reconnect the client. The [compact tools](mcp-compact.md#choose-an-operation) also provide access to these operations through `read` and `edit`.

**Read only** provides 16 tools. **Review edits** and **YOLO mode** each add the same 26 tools for a total of 42.

| Task | Read-only tools |
| --- | --- |
| Inspect project and pages | `get_project`, `list_pages`, `get_blocks`, `get_selection`, `list_components` |
| Discover built-in and project widgets | `list_block_types`, `get_block_schema` |
| Inspect app color themes | `list_ui_themes`, `get_ui_theme` |
| Inspect styles and project assets | `get_theme`, `list_assets` |
| Check output and pending requests | `get_page_html`, `capture_preview`, `test_page`, `validate_project`, `get_change_status` |

| Task | Additional tools in Review edits and YOLO mode |
| --- | --- |
| Highlight a widget immediately | `select_block` |
| Edit any page | `add_block`, `update_block`, `move_block`, `remove_block`, `edit_blocks` |
| Link or detach widgets | `create_component`, `insert_component`, `detach_component` |
| Define project widget types | `create_widget_type`, `update_widget_type`, `delete_widget_type` |
| Customize app-wide appearance | `create_ui_theme`, `update_ui_theme`, `apply_ui_theme`, `set_ui_mode`, `delete_ui_theme` |
| Create a page or change page properties and styles | `create_page`, `update_page`, `update_theme`, `update_css` |
| Move through history | `undo`, `redo` |
| Import assets, save the project and export files | `import_asset`, `save_project`, `export_project` |

- All tools in the second table require a current revision. Selection changes the highlight immediately. **Review edits** requires approval for every other action. **YOLO mode** applies those actions without a review.
- Undo and redo use the visible page’s history. Apply them before switching pages. A multi-page undo stops if a target page has a newer edit.
- Use `outline: true`, an `id`, or pagination for large documents. Batches accept up to 100 changes. The request body limit is 512 KiB. For oversized diffs, split the work into smaller proposals.
- Use references from `list_assets` such as `assets/cover%20photo.jpg`. Supply asset bytes or use the native file picker. The client cannot supply a filesystem path.
- `update_css` replaces the whole stylesheet. Read it first. Pass a `fileId` from `get_theme` to edit a named CSS file. Use the manual editors for event scripts, HTML embeds, and CSS that needs external resources.
- `capture_preview` returns a static PNG of a desktop, tablet, or mobile viewport. Pass a block `id` to isolate a subtree. Scripts, external downloads and embedded pages are disabled. Images or fonts hosted elsewhere, interactive content and layout inherited from a parent can look different from a live browser.
- `validate_project` checks structure, inconsistent shared copies, asset portability and common accessibility issues. Findings are suggestions for review. It does not save the project or certify accessibility.

See [the tool schemas](../src/shared/editor/tools.ts) for exact arguments.

## Stop sharing and troubleshoot

Select the MCP status bar button and click **Stop sharing**. Closing or switching projects, reloading the editor, or quitting Amagon also ends access. Pending reviews are discarded. Each start generates a new token, even on the same port. Remove old configuration entries when you finish. Stopping sharing cannot retract content a client has already received.

| Symptom | What to check |
| --- | --- |
| Connection refused or port in use | Keep the desktop project open, choose an available port, and copy the new endpoint. |
| HTTP 401 | Replace the old token and reconnect. Use the raw token in a bearer-token field and include the `Bearer ` prefix in a header. |
| HTTP 403 or 405 | Use the displayed `127.0.0.1` host and a local Streamable HTTP client. Browser origins are restricted. Opening the URL in a browser does not perform an MCP tool call. |
| Only inspection tools appear | Restart sharing in Review edits or YOLO mode and refresh the client's tool list and token. |
| Editor busy, draft errors or stale revision | Finish the current edit, resolve invalid HTML, exit tab editing, then read the current project before trying again. |

## Upgrading from 1.x

In-app chat, model discovery, AI provider settings and generation shortcuts have been removed. Visual editing, manual code editing, media search and publishing remain available. Existing project formats are unchanged by this integration. Older provider settings in `ai-config.json` stay on disk and are no longer read by Amagon. No keys or conversations are transferred to the client. Revoke unused provider keys with their issuer if you no longer need them.
