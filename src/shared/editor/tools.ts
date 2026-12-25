import { z } from "zod";
import { compactOperations, type Recovery } from "./compact";
import type { AccessMode } from "./access";
import { APP_TOKEN_LABELS, type AppToken } from "../uiTheme";
import { widgetTypeId, widgetTypeSchema } from "./widgetTypes";
import { assetKind, uploadChunk, type ExportDownload, type ExportReceipt, type UploadedAsset } from "./files";
import type { MutationResult, SessionRequest } from "../projects/projectIpcContract";
import type { FontAsset } from "../../renderer/store/types";

const id = z.string().min(1).max(256);
const revision = id.describe("Current revision from get_project or another live read. Read again after edits.");
const index = z.int().min(0).optional().describe("Zero-based position in the destination after removal. Omit to append.");
const parentId = id.nullable().optional().describe("Container ID. Omit or use null for the page root.");
const props = z.record(z.string(), z.unknown()).optional().describe("Native properties from get_block_schema.");
const classes = z.array(z.string().regex(/^[^\s<>"'&]+$/).max(160)).max(80).optional();
const styles = z.record(z.string().regex(/^(--)?[a-zA-Z][\w-]*$/), z.string().max(1024)).optional();
const patch = { props, classes, styles };
const add = { type: id, ...patch, parentId, index };
const update = { id, ...patch };
const move = { id, parentId, index };
const change = z.discriminatedUnion("op", [
  z.strictObject({ op: z.literal("add"), ...add, ref: z.string().regex(/^[a-zA-Z][\w-]{0,39}$/).optional() }),
  z.strictObject({ op: z.literal("update"), ...update }),
  z.strictObject({ op: z.literal("move"), ...move }),
  z.strictObject({ op: z.literal("remove"), id }),
]);
export type BlockChange = z.infer<typeof change>;
const empty = z.strictObject({});
const edit = z.strictObject({ revision });
const page = { pageId: id.optional().describe("Defaults to the current page.") };
const position = {
  parentId, index,
  replaceId: id.optional().describe("Replace this existing block in place instead of inserting. Omit parentId and index."),
};
const viewport = z.enum(["desktop", "tablet", "mobile"]).optional();
const element = {
  selector: z.string().trim().min(1).max(400).describe("CSS selector in the project preview."),
  index: z.int().min(0).max(9999).optional().describe("Zero-based match. Omit for a unique selector."),
};
const testStep = z.discriminatedUnion("action", [
  z.strictObject({ action: z.literal("click"), ...element }),
  z.strictObject({ action: z.literal("fill"), ...element, value: z.string().max(2000) }),
  z.strictObject({ action: z.literal("select"), ...element, value: z.string().max(500) }),
  z.strictObject({ action: z.literal("assert_visible"), ...element }),
  z.strictObject({ action: z.literal("assert_no_overflow"), ...element })
    .describe("Check for horizontal overflow. Use selector html to check the full page."),
  z.strictObject({ action: z.literal("assert_hidden"), ...element }),
  z.strictObject({ action: z.literal("assert_text"), ...element, text: z.string().min(1).max(2000) }),
  z.strictObject({ action: z.literal("assert_value"), ...element, value: z.string().max(2000) }),
  z.strictObject({ action: z.literal("assert_attribute"), ...element,
    attribute: z.string().regex(/^[a-zA-Z][\w:-]{0,100}$/), value: z.string().max(500) }),
  z.strictObject({ action: z.literal("assert_count"), selector: element.selector, count: z.int().min(0).max(100000) }),
  z.strictObject({ action: z.literal("assert_page"), pageId: id, fragment: z.string().max(256).optional() }),
]);
export type BrowserStep = z.infer<typeof testStep>;
const fields = z.record(z.string(), z.string().min(1).max(500)).optional();
const uiMode = z.enum(["light", "dark"]);
const mode = uiMode.optional();
const uiName = z.string().trim().min(1).max(60);
const hex = z.string().regex(/^#[0-9a-fA-F]{6}$/);
const palette = z.strictObject(Object.fromEntries(
  Object.keys(APP_TOKEN_LABELS).map(key => [key, hex]),
) as Record<AppToken, typeof hex>).partial().optional();
const uiColors = { light: palette, dark: palette };
const slice = { offset: z.int().min(0).optional(), limit: z.int().min(1).max(200).optional() };

function tool<T extends z.ZodObject>(description: string, inputSchema: T, write = false) {
  return { description, inputSchema, write };
}

// One schema drives MCP discovery, validation and the typed main-to-renderer bridge.
export const editorTools = {
  get_project: tool("Read the shared project's name, projectKind, framework, access mode, active page, revision, unsaved state and history availability. Start here.", empty),
  list_pages: tool("List page IDs, editor titles, document titles, slugs, tags, metadata and draft status.", z.strictObject(slice)),
  list_components: tool("List shared components and their linked instances. Read each blockId with get_blocks. Editing a linked subtree updates all instances.", z.strictObject({
    componentId: id.optional(), ...slice,
  })),
  get_blocks: tool("Read native blocks on a page, or a subtree by ID. Use outline for just IDs and types. Paginate top-level results with offset/limit.", z.strictObject({
    ...page, id: id.optional(), outline: z.boolean().optional(), ...slice,
  })),
  get_selection: tool("Read the selected block and its path on the active page.", empty),
  list_block_types: tool("Discover built-in and project-defined widget types and their categories.", empty),
  get_block_schema: tool("Read editable properties and defaults. Project-defined types include the complete widget definition.", z.strictObject({ type: id })),
  get_theme: tool("Read website theme values, variants, fonts, named stylesheets and project CSS. For Amagon appearance use get_ui_theme.", empty),
  list_ui_themes: tool("List Amagon app and code editor color themes, active theme ID and light/dark mode. Website themes use get_theme.", empty),
  get_ui_theme: tool("Read both application palettes and color keys for one UI theme. Defaults to the active theme.", z.strictObject({
    themeId: id.optional(),
  })),
  list_assets: tool("List the shared project's asset references. No local system paths or file contents.", z.strictObject(slice)),
  get_page_html: tool("Render a page's HTML with theme CSS. Offset and length are in characters.", z.strictObject({
    ...page, offset: z.int().min(0).optional(), length: z.int().min(1).max(250000).optional(),
  })),
  capture_preview: tool("Capture a static, offline viewport image of a page or a single block subtree by ID. Scripts and external network resources are disabled.", z.strictObject({
    ...page, id: id.optional(), viewport,
  })),
  test_page: tool("Test the live project in a fresh offline browser. Follow local links, operate controls and assert results. Only bundled framework scripts run. Check passed, failedStep and steps. Optional final screenshot.", z.strictObject({
    ...page, viewport, steps: z.array(testStep).min(1).max(30), screenshot: z.boolean().optional(),
  })),
  validate_project: tool("Check the live document, block structure and basic accessibility. Returns findings without saving.", empty),
  get_change_status: tool("Check the outcome and current revision of a change. Poll pending or applying changes until they finish.", z.strictObject({ proposalId: id })),
  select_block: tool("Select a block in the active page or pass null to deselect. Changes only the editor selection.", z.strictObject({ revision, id: id.nullable() }), true),
  create_widget_type: tool("Create a project widget type with inspector properties and a declarative layout. Once applied, use add_block with its type. No scripts or raw HTML.", z.strictObject({
    revision, widget: widgetTypeSchema,
  }), true),
  update_widget_type: tool("Replace a project widget definition. Read widget from get_block_schema first. Preserve existing property types and options. Layout changes affect all instances.", z.strictObject({
    revision, widget: widgetTypeSchema,
  }), true),
  delete_widget_type: tool("Delete an unused project widget type. Remove all instances and saved copies first.", z.strictObject({
    revision, type: widgetTypeId,
  }), true),
  add_block: tool("Add a built-in or project-defined widget on any page without switching the canvas. Defaults come from the registry.", z.strictObject({ revision, ...page, ...add }), true),
  update_block: tool("Merge props/styles or replace classes on any page. Changes inside a shared component apply to every linked copy.", z.strictObject({ revision, ...page, ...update }), true),
  move_block: tool("Move a block within the specified page. Edits inside shared components propagate.", z.strictObject({ revision, ...page, ...move }), true),
  remove_block: tool("Remove a block and its children. Removing a shared root removes only that instance.", z.strictObject({ revision, ...page, id }), true),
  edit_blocks: tool("Edit one page in a batch as one undo step. Additions can use ref then $ref as id or parentId. Shared edits propagate.", z.strictObject({
    revision, ...page, changes: z.array(change).min(1).max(100),
  }), true),
  create_component: tool("Link an existing block subtree as a shared component. Optionally insert or replace matching sections on other pages in the same change. The applied result includes componentId.", z.strictObject({
    revision, ...page, id, name: z.string().trim().min(1).max(100),
    targets: z.array(z.strictObject({ pageId: id, ...position })).max(50).optional(),
  }), true),
  insert_component: tool("Place a linked component on a page. Edit the root or any child with ordinary block tools to update all copies.", z.strictObject({
    revision, ...page, componentId: id, ...position,
  }), true),
  detach_component: tool("Unlink one shared root by block ID. Its content stays in place as independent editable blocks.", z.strictObject({
    revision, ...page, id,
  }), true),
  create_page: tool("Create and open a new native page.", z.strictObject({
    revision, title: z.string().trim().min(1).max(160), slug: z.string().regex(/^[a-z0-9-]{1,120}$/).optional(),
  }), true),
  update_page: tool("Patch page properties without switching pages. title is the editor name. Set pageTitle for the HTML title and meta.description for SEO. Omitted keys are preserved.", z.strictObject({
    revision, ...page,
    title: z.string().trim().min(1).max(160).optional(),
    pageTitle: z.string().trim().max(512).optional().describe("Empty string restores the editor title as fallback."),
    slug: z.string().regex(/^[a-z0-9][a-z0-9-]{0,119}$/).optional(),
    tags: z.array(z.string().trim().min(1).max(80)).max(80).optional(),
    fullWidthFormControls: z.boolean().optional(),
    meta: z.record(z.string().regex(/^[a-zA-Z][\w.:-]{0,99}$/), z.string().max(4096).nullable()).optional()
      .describe("Merge metadata by name. Set a value to null to remove that key."),
  }), true),
  update_theme: tool("Update website color, typography and border tokens. Defaults to light. App colors use update_ui_theme.", z.strictObject({
    revision, mode, colors: fields, typography: fields, borders: fields,
  }), true),
  create_ui_theme: tool("Create an app-wide UI theme. Copy baseThemeId (defaults to active) and override light and/or dark #RRGGBB colors. Set activate to apply it. The applied result includes themeId.", z.strictObject({
    revision, name: uiName, baseThemeId: id.optional(), ...uiColors, activate: z.boolean().optional(),
  }), true),
  update_ui_theme: tool("Rename or patch the light and dark #RRGGBB colors of a custom application theme. Built-ins are immutable.", z.strictObject({
    revision, themeId: id, name: uiName.optional(), ...uiColors,
  }), true),
  apply_ui_theme: tool("Activate an Amagon UI theme across projects, optionally switching light/dark mode.", z.strictObject({
    revision, themeId: id, mode,
  }), true),
  set_ui_mode: tool("Switch the app and code editor between the active UI theme's light and dark palettes.", z.strictObject({
    revision, mode: uiMode,
  }), true),
  delete_ui_theme: tool("Delete a custom app-wide UI theme. Deleting the active theme restores the Amagon 2 default (Prism and Overprint).", z.strictObject({
    revision, themeId: id,
  }), true),
  update_css: tool("Replace styles.css, or provide fileId for a named theme stylesheet from get_theme.", z.strictObject({
    revision, fileId: id.optional(), css: z.string().max(100000),
  }), true),
  undo: tool("Undo one editor history step, including all pages changed together. Switching the canvas resets history.", edit, true),
  redo: tool("Redo one editor history step, including all pages changed together.", edit, true),
  import_asset: tool("Supply file for direct upload (5 MiB max). Repeat with uploadId and nextOffset as offset while status is uploading. Only the final chunk proposes an edit. Omit file for the native picker. Never send a filesystem path.", z.strictObject({
    revision, kind: assetKind, file: uploadChunk.optional(),
  }), true),
  save_project: tool("Save all current edits to the open .amg project in place without a dialog. No Save As or legacy conversion.", edit, true),
  export_project: tool("Supply mode for a new file in Downloads without a dialog. single embeds one page into HTML, multi builds a ZIP of all pages. The applied result includes export.fileName. Omit mode for the editor dialog.", z.strictObject({
    revision, mode: z.enum(["single", "multi"]).optional(),
    pageId: id.optional().describe("Single mode only. Defaults to the current page."),
    includeJs: z.boolean().optional(), minify: z.boolean().optional(),
  }), true),
};
export type ToolName = keyof typeof editorTools;
// Classic registration deliberately uses only editorTools. Compact requests share this typed bridge.
export const allEditorTools = { ...editorTools, ...compactOperations };
export type OperationName = keyof typeof allEditorTools;
export type EditorRequest = {
  [K in OperationName]: { name: K; args: z.infer<typeof allEditorTools[K]["inputSchema"]>; compact?: true }
}[OperationName];

export type EditorReply =
  | { data: Record<string, unknown> }
  | { error: string; recovery?: Recovery }
  | { browser: BrowserDocument }
  | { preview: { html: string; tailwind: boolean; viewport: "desktop" | "tablet" | "mobile" } };

export interface BrowserDocument {
  resolvedPageIds?: (string | null)[];
  auditRefs?: Record<string, string>;
  auditTarget?: string;
  html: string;
  framework: "bootstrap-5" | "tailwind" | "vanilla";
  revision: string;
  pageId: string;
  pages: { id: string; slug: string }[];
}

export type { AccessMode };
export type McpStatus = { running: false } | { running: true; url: string; mode: AccessMode };
export type CopyKind = "json" | "codex" | "token" | "compact-json" | "compact-codex";
export type EditorCall = { id: string; sessionId: string; request: EditorRequest };

export interface McpBridge {
  status(): Promise<McpStatus>;
  start(options: { mode: AccessMode; port: number; sessionId: string }): Promise<McpStatus>;
  stop(): Promise<void>;
  copy(kind: CopyKind): Promise<void>;
  importAsset(request: SessionRequest & UploadedAsset): Promise<MutationResult<{ relativePath: string; font?: FontAsset }>>;
  writeExport(request: ExportDownload): Promise<ExportReceipt>;
  onStatus(callback: (status: McpStatus) => void): () => void;
  onRequest(callback: (call: EditorCall) => void): () => void;
  reply(id: string, reply: EditorReply): void;
}
