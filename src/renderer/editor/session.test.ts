import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { EditorRequest, ToolName } from "../../shared/editor/tools";
import { parseProjectSessionId } from "../../shared/projects/projectIpcContract";
import { registerBlocks } from "../registry/registerBlocks";
import { componentRegistry } from "../registry/ComponentRegistry";
import { useEditorStore } from "../store/editorStore";
import { useProjectStore } from "../store/projectStore";
import { createBlock, createDefaultTheme } from "../store/types";
import { createEditorSession, type Review } from "./session";
import { proposeBlocks } from "./blockChanges";
import { portableText } from "./readProject";
import { setInvalidHtmlDraft } from "../utils/codeEditingSession";
import { clearDeletedMedia } from "../project/clearDeletedMedia";
import { useAppSettingsStore } from "../store/appSettingsStore";
import { BUILTIN_APP_THEMES } from "../themes/appThemes";
import { blockToHtml } from "../utils/blockToHtml";
import { htmlToBlocks } from "../utils/htmlToBlocks";
import { widgetTypeSchema } from "../../shared/editor/widgetTypes";
import { LegacyProjectDocumentSchema } from "../../shared/projects/projectDocumentSchema";

const commandState = vi.hoisted(() => ({
  session: { sessionId: "a".repeat(32), kind: "amg" }, busy: null as string | null, dirty: false,
}));
const commands = vi.hoisted(() => ({
  state: commandState, workspaceGeneration: 0, importFonts: vi.fn(), importAsset: vi.fn(), save: vi.fn(),
}));
vi.mock("../project/projectCommands", () => ({ projectCommands: commands }));

const sessionId = parseProjectSessionId(commandState.session.sessionId);
const editor = useEditorStore.getState;
const project = useProjectStore.getState;
let connection: ReturnType<typeof createEditorSession>;
let review: Review | null = null;
const openExport = vi.fn();
const report = vi.fn();
const context = { sessionId, openExport, report, showReview: (next: Review | null) => { review = next; } };

async function read(request: EditorRequest) {
  const result = await connection.run(request);
  if ("data" in result) return result.data;
  throw new Error("error" in result ? result.error : "Unexpected image");
}

async function revision() {
  return (await read({ name: "get_project", args: {} })).revision as string;
}

async function decide(accept = true) {
  if (!review) throw new Error("Expected a change for review");
  await review.decide(accept);
}

beforeAll(registerBlocks);
beforeEach(() => {
  commandState.session.sessionId = sessionId;
  commandState.session.kind = "amg";
  commandState.busy = null;
  commands.workspaceGeneration = 0;
  setInvalidHtmlDraft("p", false);
  vi.clearAllMocks();
  Object.defineProperty(window, "api", { configurable: true, value: {
    assets: { listPaths: async () => ({ success: true, sessionId, paths: ["assets/a b.png"] }) },
  } });
  project().setProject({
    customCss: "", projectSettings: {
      name: "Example", theme: createDefaultTheme(), framework: "bootstrap-5", globalStyles: {},
    },
    pages: [{ id: "p", slug: "index", title: "Home", blocks: [], meta: {} }], userBlocks: [],
  }, "C:\\private\\site.amg");
  editor().loadPageBlocks([]);
  editor().setCustomCss("");
  connection = createEditorSession({ ...context, mode: "review" });
});
afterEach(() => {
  connection.dispose();
  Reflect.deleteProperty(window, "api");
});

describe("live editor connection", () => {
  it("keeps edits pending and applies a whole batch as one undo step", async () => {
    const base = await revision();
    const pending = await read({ name: "edit_blocks", args: { revision: base, changes: [
      { op: "add", type: "container", ref: "box" },
      { op: "add", type: "heading", parentId: "$box", props: { text: "Heading here" } },
      { op: "add", type: "paragraph", ref: "sub" },
      { op: "move", id: "$sub", parentId: "$box", index: 0 },
      { op: "update", id: "$sub", props: { text: "Intro" } },
    ] } });
    expect(editor().blocks).toHaveLength(0);
    expect(pending.status).toBe("pending");
    expect(await connection.run({ name: "add_block", args: { type: "row", revision: base } })).toHaveProperty("error");
    await decide();
    const outcome = await read({ name: "get_change_status", args: { proposalId: String(pending.proposalId) } });
    expect(outcome.status).toBe("applied");
    expect(outcome.revision).not.toBe(base);
    expect(project().pages[0].blocks).toEqual(editor().blocks);
    expect(editor().blocks[0].children.map(b => b.props.text)).toEqual(["Intro", "Heading here"]);
    expect(editor().historyIndex).toBe(1);
    editor().undo();
    expect(editor().blocks).toHaveLength(0);
    editor().redo();
    expect(editor().blocks[0].children).toHaveLength(2);
  });

  it("ignores rejected edits, prevents stale writes and closes pending work on disconnect", async () => {
    const args = { revision: await revision(), type: "column" };
    await read({ name: "add_block", args });
    await decide(false);
    expect(editor().blocks).toHaveLength(0);
    const change = await read({ name: "add_block", args });
    editor().addBlock(createBlock("link"));
    await decide();
    expect((await read({ name: "get_change_status", args: { proposalId: String(change.proposalId) } })).status).toBe("stale");
    expect(editor().blocks.map(b => b.type)).toEqual(["link"]);
    expect(await connection.run({ name: "add_block", args })).toHaveProperty("error");
    await read({ name: "add_block", args: { ...args, revision: await revision() } });
    const abandoned = review!;
    connection.dispose();
    await abandoned.decide(true);
    expect(editor().blocks.map(b => b.type)).toEqual(["link"]);
  });

  it("hides file paths and runtime IDs and accepts only known asset references", async () => {
    const refs = await read({ name: "list_assets", args: {} });
    expect(refs.items).toEqual(["assets/a%20b.png"]);
    const add = (src: string): EditorRequest => ({ name: "add_block", args: { revision: String(refs.revision), type: "image", props: { src } } });
    expect(await connection.run(add("assets/absent.png"))).toHaveProperty("error");
    await read(add("assets/a%20b.png"));
    await decide();
    expect(editor().blocks[0].props.src).toContain(sessionId);
    for (const name of ["get_project", "get_blocks", "get_page_html"] as const) {
      const result = JSON.stringify(await read({ name, args: {} }));
      expect(result).not.toContain(sessionId);
      expect(result).not.toContain("private");
    }
    expect(portableText("file:///C:/private/my photo.jpg")).toBe("[local path]");
    expect(portableText("app-media://absolute/path/to/file.jpg")).toBe("[local path]");
    expect(portableText("app-media://project-asset/assets/example.jpg")).toBe("assets/example.jpg");
    expect(portableText("https://user:password@example.org/")).toBe("https://[redacted]@example.org/");
  });

  it("rejects the wrong project, busy state and writes when read-only", async () => {
    connection.dispose();
    connection = createEditorSession({ ...context, mode: "read" });
    const { revision: base } = await read({ name: "list_ui_themes", args: {} });
    expect(await read({ name: "get_ui_theme", args: { themeId: "classic" } })).toMatchObject({
      builtin: true, theme: BUILTIN_APP_THEMES.find(theme => theme.id === "classic"), revision: base,
    });
    expect(await connection.run({ name: "set_ui_mode", args: { revision: String(base), mode: "light" } })).toHaveProperty("error");
    expect(await connection.run({ name: "delete_widget_type", args: { revision: String(base), type: "custom-offer" } })).toHaveProperty("error");
    expect(await connection.run({ name: "export_project", args: { revision: await revision() } })).toHaveProperty("error");
    expect(await connection.run({ name: "save_project", args: { revision: await revision() } })).toHaveProperty("error");
    expect(await connection.run({ name: "update_page", args: { revision: await revision(), title: "Other" } })).toHaveProperty("error");
    expect(await connection.run({ name: "import_asset", args: { revision: await revision(), kind: "images",
      file: { name: "icon.png", dataBase64: "iVBORw0KGgo=" } } })).toHaveProperty("error");
    commandState.busy = "save";
    await expect(revision()).rejects.toThrow(/busy/);
    commandState.busy = null;
    commandState.session.sessionId = "x".repeat(32);
    await expect(revision()).rejects.toThrow(/no longer shared/);
    expect(openExport).not.toHaveBeenCalled();
  });

  it("keeps discovery, schemas and review permissions consistent for every registered widget", async () => {
    const catalog = await read({ name: "list_block_types", args: {} });
    const definitions = componentRegistry.getAll();
    expect(definitions.length).toBeGreaterThan(0);
    expect(catalog.types).toHaveLength(definitions.length);
    const base = await revision();
    for (const { type } of definitions) {
      const { editable } = await read({ name: "get_block_schema", args: { type } });
      expect(catalog.types).toContainEqual(expect.objectContaining({ type, editable }));
      const result = await connection.run({ name: "add_block", args: { revision: base, type } });
      if (editable) {
        expect(result, type).toMatchObject({ data: { status: "pending" } });
        await decide(false);
      } else {
        expect(result, type).toHaveProperty("error");
      }
    }
    expect(editor().blocks).toHaveLength(0);
    expect(await revision()).toBe(base);
  });

  it("accepts a registry container and protects page-generated navigation", () => {
    const hero = createBlock("hero");
    const nav = createBlock("navbar", { props: { usePages: true } });
    const added = proposeBlocks([hero], [{ op: "add", type: "heading", parentId: hero.id }], sessionId, new Set());
    expect(added.blocks[0].children[0].type).toBe("heading");
    expect(() => proposeBlocks([nav], [{ op: "add", type: "link", parentId: nav.id }], sessionId, new Set())).toThrow(/navigation/);
  });

  it("uses live blocks for inspection, selection and validation", async () => {
    const block = createBlock("image", { props: { src: "example.jpg", alt: "" } });
    editor().addBlock(block);
    const result = await read({ name: "validate_project", args: {} });
    expect(JSON.stringify(result.findings)).toContain("alternative text");
    await read({ name: "select_block", args: { id: block.id, revision: await revision() } });
    expect((await read({ name: "get_selection", args: {} })).path).toEqual([block.id]);
    expect((await read({ name: "get_blocks", args: { outline: true } })).blocks).toEqual([
      { id: block.id, type: "image", children: [] },
    ]);
  });

  it("requires approval before showing export options or creating a page", async () => {
    await read({ name: "export_project", args: { revision: await revision() } });
    expect(openExport).not.toHaveBeenCalled();
    await decide();
    expect(openExport).toHaveBeenCalledOnce();
    await read({ name: "create_page", args: { revision: await revision(), title: "News" } });
    await decide();
    expect(project().getCurrentPage()?.title).toBe("News");
  });

  it("preserves manual work across undo and redo of reviewed theme and CSS edits", async () => {
    const original = project().settings.theme.colors.primary;
    await read({ name: "update_theme", args: { revision: await revision(), colors: { primary: "#123456" } } });
    await decide();
    expect(project().settings.theme.colors.primary).toBe("#123456");
    await read({ name: "update_css", args: { revision: await revision(), css: "body { margin: 1em }" } });
    await decide();
    expect(editor().customCss).toContain("1em");
    editor().undo();
    expect(editor().customCss).toBe("");
    editor().undo();
    expect(project().settings.theme.colors.primary).toBe(original);
    editor().redo();
    editor().redo();
    expect(editor().customCss).toContain("1em");
    editor().setCustomCss("body { margin: 0 }");
    editor().undo();
    expect(editor().customCss).toContain("margin: 0");
  });

  it("keeps the rest of a stylesheet undoable after deleting its background in an AMG project", async () => {
    editor().setCustomCss(`body { color: red; background: url(app-media://project-asset/${sessionId}/assets/a%20b.png) }`);
    await read({ name: "update_css", args: { revision: await revision(), css: "body { color: blue }" } });
    await decide();
    clearDeletedMedia(sessionId, "assets/a b.png");
    editor().undo();
    expect(editor().customCss).toBe("body { color: red; background: none }");
    editor().redo();
    expect(editor().customCss).toBe("body { color: blue }");
  });

  it("protects invalid HTML drafts and checks assets again when applying a proposal", async () => {
    const base = await revision();
    setInvalidHtmlDraft("p", true);
    expect(await read({ name: "get_project", args: {} })).toHaveProperty("hasInvalidDraft", true);
    expect(await connection.run({ name: "add_block", args: { type: "heading", revision: base } })).toHaveProperty("error");
    expect(JSON.stringify(await read({ name: "validate_project", args: {} }))).toContain("draft errors");
    setInvalidHtmlDraft("p", false);
    const proposal = await read({ name: "add_block", args: { type: "image", revision: base, props: { src: "assets/a%20b.png" } } });
    commands.workspaceGeneration++;
    await decide();
    commandState.busy = "save";
    const outcome = await read({ name: "get_change_status", args: { proposalId: String(proposal.proposalId) } });
    expect(outcome.status).toEqual("stale");
    expect(editor().blocks).toHaveLength(0);
  });

  it("shows portability findings without returning local paths, and captures a single block", async () => {
    const photo = createBlock("image", { props: { src: "file:///C:/private/secret.jpg", alt: "Private photo" } });
    const title = createBlock("heading", { props: { text: "Only this heading", level: 1 } });
    editor().loadPageBlocks([photo, title]);
    const issue = await read({ name: "validate_project", args: {} });
    expect(JSON.stringify(issue)).toContain("external-local");
    expect(JSON.stringify(issue)).not.toContain("secret.jpg");
    const result = await connection.run({ name: "capture_preview", args: { id: title.id, viewport: "tablet" } });
    if (!("preview" in result)) throw new Error("Missing preview");
    expect(result.preview.html).toContain("Only this heading");
    expect(result.preview.html).not.toContain("secret.jpg");
    expect(result.preview.viewport).toBe("tablet");
  });

  it("changes a named stylesheet and skips a superseded step when undoing a block", async () => {
    const { id } = project().addCssFile("colors.css");
    editor().addBlock(createBlock("heading"));
    const css = "/* Main color */ body { color: #123456 }";
    await read({ name: "update_css", args: { revision: await revision(), css, fileId: id } });
    await decide();
    const file = () => project().settings.theme.customCssFiles?.find(f => f.id === id);
    expect(file()?.css).toBe(css);
    expect(editor().customCss).toBe("");
    editor().undo();
    expect(file()?.css).toBe("");
    editor().redo();
    expect(file()?.css).toBe(css);
    project().updateCssFile(id, { css: "p { color: blue }" });
    await read({ name: "undo", args: { revision: await revision() } });
    await decide();
    expect(editor().blocks).toHaveLength(0);
    expect(file()?.css).toContain("color: blue");
    expect(await connection.run({ name: "update_css", args: { revision: await revision(), css, fileId: "stale" } })).toHaveProperty("error");
  });

  it("only registers files returned by the user-approved font picker", async () => {
    const font = { id: "font", name: "Test", fileName: "my font.woff2", format: "woff2", source: "imported", relativePath: "assets/fonts/my font.woff2" };
    commands.importFonts.mockResolvedValue({ ok: true, value: [font] });
    await read({ name: "import_asset", args: { revision: await revision(), kind: "fonts" } });
    expect(commands.importFonts).not.toHaveBeenCalled();
    await decide();
    expect(project().fonts).toContainEqual(font);
    const result = await connection.run({ name: "capture_preview", args: {} });
    if (!("preview" in result)) throw new Error("Missing preview");
    expect(result.preview.html).toContain("app-media://project-asset/" + sessionId + "/assets/fonts/my%20font.woff2");
    const html = (await read({ name: "get_page_html", args: {} })).html;
    expect(html).toContain("assets/fonts/my%20font.woff2");
    expect(html).not.toContain(sessionId);
  });

  it("accepts ordinary text, quoted words and CSS comments without allowing embedded markup", async () => {
    const text = 'Metadata: "A title"';
    await read({ name: "add_block", args: { revision: await revision(), type: "heading", props: { text } } });
    await decide();
    expect(editor().blocks[0].props.text).toBe(text);
  });

  it.each([
    ["add_block", { type: "raw-html" }],
    ["add_block", { type: "image", props: { src: "/private/path.png" } }],
    ["add_block", { type: "image", props: { src: "https://user:secret@localhost/image" } }],
    ["add_block", { type: "link", props: { href: "%2e%2e/private" } }],
    ["add_block", { type: "link", props: { href: "javascript&colon;alert(1)" } }],
    ["add_block", { type: "table", props: { rows: [true] } }],
    ["add_block", { type: "tabs", props: { tabs: [{ label: "New", blocks: [] }] } }],
    ["update_css", { css: "@im/**/port 'style.css'" }],
    ["update_css", { css: "/* </style> */" }],
    ["add_block", { type: "heading", props: { level: 12 } }],
    ["add_block", { type: "heading", props: { text: "<script>alert(1)</script>" } }],
    ["add_block", { type: "button", props: { onclick: "test" } }],
    ["add_block", { type: "image", props: { src: "file:///private" } }],
    ["add_block", { type: "image", props: { src: "javascript:alert(1)" } }],
    ["add_block", { type: "paragraph", props: { text: { invalid: true } } }],
    ["update_theme", { borders: { unknown: "value" } }],
    ["update_css", { css: "body { background: url(file:///secret) }" }],
    ["update_css", { css: "</style><script>alert(1)</script>" }],
  ] as const)("rejects unsafe or invalid %s arguments %j", async (name: ToolName, args) => {
    const result = await connection.run({ name, args: { ...args, revision: await revision() } } as EditorRequest);
    expect(result).toHaveProperty("error");
    expect(review).toBeNull();
  });

  it("rejects cycles, nested forms, locked blocks and unknown targets without partial changes", () => {
    const root = createBlock("form", { children: [createBlock("container")] });
    const child = root.children[0];
    const frozen = createBlock("container", { locked: true });
    const wrapper = createBlock("container", { children: [frozen] });
    const tree = [root, wrapper];
    const before = JSON.stringify(tree);
    for (const operation of [
      { op: "add", type: "form", parentId: child.id },
      { op: "update", id: child.id, props: { isForm: true } },
      { op: "move", id: root.id, parentId: child.id },
      { op: "remove", id: frozen.id },
      { op: "remove", id: wrapper.id },
      { op: "move", id: wrapper.id, parentId: child.id },
      { op: "remove", id: "missing" },
    ] as const) {
      expect(() => proposeBlocks(tree, [{ op: "add", type: "button" }, operation], sessionId, new Set())).toThrow();
      expect(JSON.stringify(tree)).toBe(before);
    }
  });
});

describe("YOLO mode", () => {
  beforeEach(() => {
    connection.dispose();
    connection = createEditorSession({ ...context, mode: "yolo" });
  });

  it("returns the applied result immediately and preserves status, undo and redo", async () => {
    const projectInfo = await read({ name: "get_project", args: {} });
    expect(projectInfo.mode).toBe("yolo");
    const base = String(projectInfo.revision);
    const batch = await read({ name: "edit_blocks", args: { revision: base, changes: [
      { op: "add", type: "container", ref: "box" },
      { op: "add", type: "heading", parentId: "$box", props: { text: "Sunday" } },
    ] } });
    const [box] = editor().blocks;
    expect(review).toBeNull();
    expect(batch).toMatchObject({ status: "applied", revision: await revision(), added: [box.id, box.children[0].id], pageIds: ["p"] });
    expect(batch.revision).not.toBe(base);
    const status = await read({ name: "get_change_status", args: { proposalId: String(batch.proposalId) } });
    expect(status).toMatchObject({ status: "applied", revision: batch.revision, added: batch.added });
    await expect(read({ name: "undo", args: { revision: base } })).rejects.toThrow(/Stale revision/);
    const undone = await read({ name: "undo", args: { revision: String(batch.revision) } });
    expect(editor().blocks).toEqual([]);
    await read({ name: "redo", args: { revision: String(undone.revision) } });
    expect(editor().blocks).toEqual([box]);
    const linked = await read({ name: "create_component", args: { id: box.id, name: "Title", revision: await revision() } });
    expect(linked).toMatchObject({ status: "applied", componentId: expect.any(String) });
    expect(review).toBeNull();
  });

  it("rejects invalid, busy, disconnected and conflicting writes without applying partial changes", async () => {
    const base = await revision();
    const insert: EditorRequest = { name: "add_block", args: { type: "heading", revision: base } };
    await expect(read({ name: "edit_blocks", args: { revision: base, changes: [
      { op: "add", type: "paragraph" }, { op: "add", type: "raw-html" },
    ] } })).rejects.toThrow();
    setInvalidHtmlDraft("p", true);
    await expect(read(insert)).rejects.toThrow(/draft errors/);
    setInvalidHtmlDraft("p", false);
    commandState.busy = "save";
    await expect(read(insert)).rejects.toThrow(/busy/);
    commandState.busy = null;
    expect(editor().blocks).toEqual([]);
    const writes = await Promise.all([connection.run(insert), connection.run(insert)]);
    expect(writes.filter(r => "error" in r)).toHaveLength(1);
    expect(editor().blocks).toHaveLength(1);
    const pending = connection.run({ name: "add_block", args: { type: "paragraph", revision: await revision() } });
    connection.dispose();
    expect(await pending).toHaveProperty("error");
    expect(editor().blocks).toHaveLength(1);
    expect(review).toBeNull();
  });

  it("opens native dialogs without a review and keeps a slow file picker pollable", async () => {
    const base = await revision();
    let finish!: () => void;
    commands.importFonts.mockReturnValueOnce(new Promise(resolve => { finish = () => resolve({ ok: true, value: [] }); }));
    const response = await read({ name: "import_asset", args: { kind: "fonts", revision: base } });
    expect(response.status).toBe("applying");
    expect(commands.importFonts).toHaveBeenCalledOnce();
    const status = () => read({ name: "get_change_status", args: { proposalId: String(response.proposalId) } });
    expect((await status()).status).toBe("applying");
    await expect(read({ name: "export_project", args: { revision: base } })).rejects.toThrow(/in progress/);
    finish();
    await vi.waitFor(async () => expect((await status()).status).toBe("applied"));
    expect(await read({ name: "export_project", args: { revision: base } })).toMatchObject({ status: "applied" });
    expect(openExport).toHaveBeenCalledOnce();
    expect(review).toBeNull();
  });
});

async function approve(request: EditorRequest) {
  const { proposalId } = await read(request);
  await decide();
  const outcome = await read({ name: "get_change_status", args: { proposalId: String(proposalId) } });
  expect(outcome.status).toBe("applied");
  return outcome;
}

describe("dialog-free MCP operations", () => {
  const file = { name: "A star.png", dataBase64: "iVBORw0KGgo=" };
  const status = (proposalId: unknown) => read({ name: "get_change_status", args: { proposalId: String(proposalId) } });

  it("patches only the requested page, preserves its metadata and supports undo and redo", async () => {
    project().updatePage("p", { meta: { author: "Lee", description: "old", remove: "me" } });
    const other = project().addPage("News", "news");
    const blocks = editor().blocks;
    const base = await revision();
    const args = { revision: base, pageId: "p", pageTitle: "Astra & friends", meta: { description: "Hello", remove: null },
      fullWidthFormControls: false, tags: ["New"] };
    const update = await read({ name: "update_page", args });
    expect(project().pages[0].pageTitle).toBeUndefined();
    expect(review?.after).toContain("Astra & friends");
    await decide();
    expect(await status(update.proposalId)).toMatchObject({ status: "applied", pageIds: ["p"] });
    expect(project().currentPageId).toBe(other.id);
    expect(editor().blocks).toBe(blocks);
    expect((await read({ name: "list_pages", args: {} })).items).toContainEqual(expect.objectContaining({
      id: "p", title: "Home", pageTitle: args.pageTitle, meta: { author: "Lee", description: "Hello" }, tags: ["New"],
    }));
    expect((await read({ name: "get_page_html", args: { pageId: "p" } })).html).toContain("Astra &amp; friends");
    await expect(read({ name: "update_page", args })).rejects.toThrow(/Stale/);
    await approve({ name: "undo", args: { revision: await revision() } });
    expect(project().pages[0].meta).toEqual({ author: "Lee", description: "old", remove: "me" });
    await approve({ name: "redo", args: { revision: await revision() } });
    expect(project().pages[0].pageTitle).toBe(args.pageTitle);
    expect(editor().blocks).toBe(blocks);
    const current = await revision();
    for (const patch of [{ slug: "news" }, { title: "<script>" }, { meta: { token: "secret" } }, { pageId: "gone" }]) {
      await expect(read({ name: "update_page", args: { ...args, revision: current, ...patch } })).rejects.toThrow();
    }
    expect(review).toBeNull();
  });

  it("stages only matching chunks and reviews the file once without exposing binary data", async () => {
    const base = await revision();
    const send = (chunk: typeof file & { totalBytes?: number; offset?: number; uploadId?: string }) =>
      read({ name: "import_asset", args: { revision: base, kind: "images", file: chunk } });
    const first = await send({ ...file, totalBytes: 10 });
    expect(first).toMatchObject({ status: "uploading", revision: base, nextOffset: 8 });
    expect(review).toBeNull();
    const last = { ...file, dataBase64: "AAE=", offset: 8, uploadId: String(first.uploadId) };
    for (const patch of [{ name: "other.png" }, { offset: 7 }, { uploadId: "other" }, { dataBase64: "AQID" }]) {
      await expect(send({ ...last, ...patch })).rejects.toThrow();
    }
    expect(commands.importAsset).not.toHaveBeenCalled();
    const proposed = await send(last);
    expect(proposed.status).toBe("pending");
    expect(review?.after).toContain(file.name);
    expect(review?.after).not.toContain(file.dataBase64);
    expect(commands.importAsset).not.toHaveBeenCalled();
    commands.importAsset.mockImplementationOnce(async () => {
      commands.workspaceGeneration++;
      return { ok: true, value: { relativePath: "assets/A star.png" } };
    });
    await decide();
    const done = await status(proposed.proposalId);
    expect(done).toMatchObject({ status: "applied", asset: "assets/A%20star.png", revision: await revision() });
    expect(done.revision).not.toBe(base);
    expect(commands.importAsset.mock.calls[0][0].bytes).toEqual(new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, 0, 1]));
  });

  it("discards uploads across revisions, rejects mismatched headers and honors rejection", async () => {
    const base = await revision();
    const first = await read({ name: "import_asset", args: { revision: base, kind: "images", file: { ...file, totalBytes: 16 } } });
    project().updatePage("p", { title: "Changed" });
    const args = { revision: await revision(), kind: "images" as const, file };
    await expect(read({ name: "import_asset", args: { ...args, file: { ...file, offset: 8, uploadId: String(first.uploadId) } } })).rejects.toThrow(/Upload/);
    await expect(read({ name: "import_asset", args: { ...args, kind: "fonts" } })).rejects.toThrow(/header/);
    const proposed = await read({ name: "import_asset", args });
    await decide(false);
    expect(await status(proposed.proposalId)).toMatchObject({ status: "rejected" });
    expect(commands.importAsset).not.toHaveBeenCalled();
  });

  it("checks approval, stale requests, invalid drafts and legacy projects before saving", async () => {
    const base = await revision();
    const save = (revision: string) => read({ name: "save_project", args: { revision } });
    const rejected = await save(base);
    await decide(false);
    expect(await status(rejected.proposalId)).toMatchObject({ status: "rejected" });
    const stale = await save(base);
    project().updatePage("p", { title: "Changed locally" });
    await decide();
    expect(await status(stale.proposalId)).toMatchObject({ status: "stale" });
    commandState.session.kind = "legacy-json";
    await expect(save(await revision())).rejects.toThrow(/legacy/);
    commandState.session.kind = "amg";
    project().addPage("News", "news");
    setInvalidHtmlDraft("p", true);
    await expect(save(await revision())).rejects.toThrow(/draft/);
    setInvalidHtmlDraft("p", false);
    expect(commands.save).not.toHaveBeenCalled();
    commands.save.mockResolvedValueOnce({ ok: true });
    expect(await approve({ name: "save_project", args: { revision: await revision() } })).toMatchObject({ saved: true, dirty: false });
    commands.save.mockResolvedValueOnce({ ok: false, message: { detail: "C:\\private\\site.amg" } });
    const failed = await save(await revision());
    await decide();
    const result = await status(failed.proposalId);
    expect(result).toMatchObject({ status: "failed", message: expect.stringContaining("Save failed") });
    expect(JSON.stringify(result)).not.toContain("private");
  });

  it("exports a selected page after approval and refuses a snapshot changed while rendering", async () => {
    const current = project().addPage("Visible", "visible");
    const settings = { ...project().settings, framework: "vanilla" as const };
    useProjectStore.setState({ settings });
    const receipt = { destination: "downloads", fileName: "site.html", entryPoint: "site.html", fileCount: 1, bytes: 321 };
    const writeExport = vi.fn().mockResolvedValue(receipt);
    Object.assign(window.api, { mcp: { writeExport } });
    const args = { revision: await revision(), mode: "single" as const, pageId: "p", includeJs: false };
    const pending = await read({ name: "export_project", args });
    expect(writeExport).not.toHaveBeenCalled();
    await decide();
    expect(await status(pending.proposalId)).toMatchObject({ status: "applied", export: receipt });
    expect(project().currentPageId).toBe(current.id);
    expect(writeExport).toHaveBeenCalledWith(expect.objectContaining({
      expectedSessionId: sessionId, mode: "single", files: [{ path: "index.html", content: expect.stringContaining("<title>Home</title>") }],
    }));
    expect(writeExport.mock.calls[0][0].files[0].content).not.toContain("<script");
    const fresh = await read({ name: "export_project", args: { ...args, revision: await revision() } });
    const decision = decide();
    project().updatePage("p", { pageTitle: "New title" });
    await decision;
    expect(await status(fresh.proposalId)).toMatchObject({ status: "stale" });
    expect(writeExport).toHaveBeenCalledOnce();
    expect(openExport).not.toHaveBeenCalled();
  });

  it("keeps slow saves pollable and releases the edit lock when the save completes", async () => {
    connection.dispose();
    connection = createEditorSession({ ...context, mode: "yolo" });
    const base = await revision();
    let finish!: () => void;
    commands.save.mockImplementationOnce(() => new Promise(resolve => { finish = () => resolve({ ok: true }); }));
    vi.useFakeTimers();
    try {
      const operation = read({ name: "save_project", args: { revision: base } });
      await vi.advanceTimersByTimeAsync(2100);
      const response = await operation;
      expect(response.status).toBe("applying");
      expect((await status(response.proposalId)).status).toBe("applying");
      await expect(read({ name: "save_project", args: { revision: base } })).rejects.toThrow(/in progress/);
      finish();
      await vi.advanceTimersByTimeAsync(0);
      expect(await status(response.proposalId)).toMatchObject({ status: "applied", saved: true, dirty: false });
      expect(commands.save).toHaveBeenCalledOnce();
      expect((await read({ name: "update_page", args: { revision: base, title: "Updated" } })).status).toBe("applied");
    } finally { vi.useRealTimers(); }
  });

  it("does not start an export on rejection, malformed options or disconnect", async () => {
    const args = { revision: await revision() };
    await expect(read({ name: "export_project", args: { ...args, minify: true } })).rejects.toThrow(/mode/);
    await expect(read({ name: "export_project", args: { ...args, mode: "multi", pageId: "p" } })).rejects.toThrow(/single/);
    const direct = { name: "export_project", args: { ...args, mode: "single" } } as const;
    const proposal = await read(direct);
    expect(review?.after).toContain("Downloads");
    await decide(false);
    expect(await status(proposal.proposalId)).toMatchObject({ status: "rejected" });
    await read(direct);
    const old = review;
    connection.dispose();
    await old?.decide(true);
    expect(openExport).not.toHaveBeenCalled();
    expect(report).not.toHaveBeenCalled();
  });
});

describe("project widget types", () => {
  const type = "custom-offer";
  const widget = widgetTypeSchema.parse({
    type, label: "Offer", classes: ["offer"], styles: { padding: "1rem" },
    props: {
      title: { type: "text", label: "Offer title", default: "A & B" },
      price: { type: "number", label: "Price", min: 1, default: 29 },
      badge: { type: "select", label: "Badge", default: "New", options: [{ label: "New", value: "New" }] },
      showBadge: { type: "boolean", label: "Display badge", default: false },
      tint: { type: "color", label: "Tint", default: "#023456" },
      picture: { type: "image", label: "Product image", default: "" },
      destination: { type: "url", label: "Link", default: "shop.html" },
    },
    parts: [
      { tag: "article", styles: { backgroundColor: "var(--theme-surface)" } },
      { parent: 0, tag: "h3", textProp: "title", colorProp: "tint" },
      { parent: 0, tag: "span", textProp: "price" },
      { parent: 0, tag: "small", textProp: "badge", visibleWhen: { prop: "showBadge", equals: true } },
      { parent: 0, tag: "img", srcProp: "picture", altProp: "title" },
      { parent: 0, tag: "a", hrefProp: "destination", text: "Shop" },
    ],
  });
  const create = async () => approve({ name: "create_widget_type", args: { revision: await revision(), widget } });

  it("prevents malformed project files from defining executable layouts or overriding built-ins", () => {
    const snapshot = project().getProjectData();
    for (const widgetTypes of [
      [widget, widget], [{ ...widget, type: "heading" }],
      [{ ...widget, parts: [{ tag: "script", text: "invalid" }] }],
      [{ ...widget, parts: [{ tag: "img", srcProp: "title" }] }],
      [{ ...widget, parts: [{ tag: "span", visibleWhen: { prop: "showBadge", equals: "yes" } }] }],
      [{ ...widget, styles: { color: "red; display: none" } }],
    ]) {
      const projectSettings = { ...snapshot.projectSettings, widgetTypes };
      expect(LegacyProjectDocumentSchema.safeParse({ ...snapshot, projectSettings }).success).toBe(false);
    }
  });

  it("registers after review, instantiates defaults, and preserves types and children in HTML and project round trips", async () => {
    const args = { revision: await revision(), widget };
    await read({ name: "create_widget_type", args });
    expect(componentRegistry.get(type)).toBeUndefined();
    await decide(false);
    expect(componentRegistry.get(type)).toBeUndefined();
    expect(await create()).toMatchObject({ widgetType: type });
    expect((await read({ name: "list_block_types", args: {} })).types).toContainEqual(
      expect.objectContaining({ type, editable: true, custom: true, acceptsChildren: true }));
    expect(await read({ name: "get_block_schema", args: { type } })).toMatchObject({ widget, defaultProps: { price: 29 } });
    await approve({ name: "edit_blocks", args: { revision: await revision(), changes: [
      { op: "add", type, ref: "card", props: { picture: "assets/a%20b.png" } },
      { op: "add", type: "paragraph", props: { text: "Details" }, parentId: "$card" },
      { op: "add", type, props: { showBadge: true, price: 45 } },
    ] } });
    const [first, second] = editor().blocks;
    expect(first.id).not.toBe(second.id);
    expect(first.props).toMatchObject({ price: 29, showBadge: false });
    expect(second.props).toMatchObject({ price: 45, showBadge: true });
    for (const framework of ["bootstrap-5", "tailwind", "vanilla"] as const) {
      const html = blockToHtml(editor().blocks, { framework });
      expect(html).toContain('style="color: #023456">A &amp; B</h3>');
      expect(html).toContain('<a href="shop.html">Shop</a>');
      expect(html).toContain("<span>45</span>");
      expect(html.match(/<small>New/g)).toHaveLength(1);
      expect(html).not.toMatch(/data-widget-|data-block-/);
      const code = blockToHtml([first], { framework, includeEditorMetadata: true });
      const parsed = htmlToBlocks(code.replace("A &amp; B</h3>", "Updated</h3>"));
      expect(parsed.diagnostics).toEqual([]);
      expect(parsed.blocks[0]).toMatchObject({ type, id: first.id, props: { ...first.props, title: "Updated" } });
      expect(parsed.blocks[0].children.map(child => child.type)).toEqual(["paragraph"]);
    }
    expect((await read({ name: "get_page_html", args: {} })).html).toContain('src="assets/a%20b.png"');
    const snapshot = structuredClone(project().getProjectData());
    expect(LegacyProjectDocumentSchema.parse(snapshot).projectSettings.widgetTypes).toEqual([widget]);
    project().closeProject();
    expect(componentRegistry.get(type)).toBeUndefined();
    project().setProject(snapshot);
    expect(componentRegistry.get(type)?.widget).toEqual(widget);
  });

  it("validates headings and bound image descriptions only for rendered widget parts", async () => {
    const banner = widgetTypeSchema.parse({ ...widget, parts: [
      { tag: "section", visibleWhen: { prop: "showBadge", equals: true } },
      { tag: "h1", parent: 0, text: "Offers" },
      { tag: "img", parent: 0, srcProp: "picture", altProp: "title" },
    ] });
    await approve({ name: "create_widget_type", args: { revision: await revision(), widget: banner } });
    await approve({ name: "add_block", args: { revision: await revision(), type,
      props: { title: "", picture: "assets/a%20b.png" } } });
    const findings = async () => (await read({ name: "validate_project", args: {} })).findings;
    expect(await findings()).toEqual([{ page: "p", message: expect.stringContaining("Found 0 level-one headings") }]);
    const id = editor().blocks[0].id;
    await approve({ name: "update_block", args: { revision: await revision(), id, props: { showBadge: true } } });
    expect(await findings()).toEqual([{ page: "p", block: id, message: "Image needs alternative text in title" }]);
    await approve({ name: "update_block", args: { revision: await revision(), id, props: { title: "Two gift boxes" } } });
    expect(await findings()).toEqual([]);
  });

  it("updates layouts with undo, rejects incompatible fields, and protects used and saved types", async () => {
    await create();
    await expect(create()).rejects.toThrow(/exists/);
    await approve({ name: "add_block", args: { revision: await revision(), type } });
    const instance = editor().blocks[0];
    const remove = async () => approve({ name: "delete_widget_type", args: { revision: await revision(), type } });
    await expect(remove()).rejects.toThrow(/in use/);
    const replacement = { ...widget, parts: [...widget.parts, { tag: "strong" as const, text: "Sale" }] };
    const patch = await approve({ name: "update_widget_type", args: { revision: await revision(), widget: replacement } });
    expect(patch.pageIds).toEqual(["p"]);
    expect(blockToHtml(editor().blocks)).toContain("<strong>Sale");
    editor().undo();
    expect(blockToHtml(editor().blocks)).not.toContain("<strong>Sale");
    editor().redo();
    expect(blockToHtml(editor().blocks)).toContain("<strong>Sale");
    await expect(approve({ name: "update_widget_type", args: { revision: await revision(),
      widget: { ...widget, props: {}, parts: [{ tag: "p", text: "New" }] } } })).rejects.toThrow(/existing property/);
    for (const props of [{ price: -2 }, { badge: "Other" }, { tint: "red" }, { destination: "ftp://example.com" }]) {
      expect(await connection.run({ name: "update_block", args: { revision: await revision(), id: instance.id, props } })).toHaveProperty("error");
    }
    await approve({ name: "remove_block", args: { revision: await revision(), id: instance.id } });
    project().addUserBlock({ id: "saved", label: "Saved", content: instance });
    await expect(remove()).rejects.toThrow(/in use/);
    project().removeUserBlock("saved");
    await remove();
    expect(componentRegistry.get(type)).toBeUndefined();
    editor().undo();
    expect(componentRegistry.get(type)?.widget).toEqual(replacement);
    editor().undo();
    expect(editor().blocks[0].type).toBe(type);
  });

  it("restores the original library order when undoing a deletion", async () => {
    await create();
    const second = { ...widget, type: "custom-second", label: "Second offer" };
    await approve({ name: "create_widget_type", args: { revision: await revision(), widget: second } });
    await approve({ name: "delete_widget_type", args: { revision: await revision(), type } });
    expect(project().settings.widgetTypes).toEqual([second]);
    editor().undo();
    expect(project().settings.widgetTypes).toEqual([widget, second]);
    editor().redo();
    expect(project().settings.widgetTypes).toEqual([second]);
  });

  it("checks inactive pages, tab documents, locks and edits made during review", async () => {
    await create();
    const updated = { ...widget, label: "Plans" };
    const page = project().getCurrentPage()!;
    const card = createBlock(type);
    const tab = createBlock("tabs", { props: { tabs: [{ label: "Plans", blocks: [card] }] } });
    const other = { ...page, id: "other", slug: "more", title: "More", blocks: [tab] };
    useProjectStore.setState({ pages: [page, other] });
    await expect(approve({ name: "delete_widget_type", args: { type, revision: await revision() } })).rejects.toThrow(/in use/);
    const update = async () => read({ name: "update_widget_type", args: { revision: await revision(), widget: updated } });
    setInvalidHtmlDraft(other.id, true);
    try { await expect(update()).rejects.toThrow(/draft/); }
    finally { setInvalidHtmlDraft(other.id, false); }
    const pending = await update();
    expect(pending.pageIds).toEqual([other.id]);
    project().updatePage(other.id, { blocks: [{ ...tab, locked: true }] });
    await decide();
    expect(await read({ name: "get_change_status", args: { proposalId: String(pending.proposalId) } })).toMatchObject({ status: "stale" });
    expect(componentRegistry.get(type)?.label).toBe("Offer");
    await expect(update()).rejects.toThrow(/locked/);
  });
});

describe("app-wide UI themes", () => {
  const app = useAppSettingsStore.getState;
  const saveSettings = vi.fn(async () => ({ success: true }));
  beforeEach(() => {
    useAppSettingsStore.setState({ theme: "light", appColorTheme: "classic", customAppThemes: [], loaded: true });
    Object.assign(window.api, { app: { saveSettings } });
  });
  afterEach(() => useAppSettingsStore.setState(useAppSettingsStore.getInitialState(), true));
  const colors = { light: { accent: "#36128a" }, dark: { bgPrimary: "#19112e", syntaxTag: "#de94ef" } };

  it("waits for YOLO appearance changes to save and reports a failure instead of claiming success", async () => {
    connection.dispose();
    connection = createEditorSession({ ...context, mode: "yolo" });
    const created = await read({ name: "create_ui_theme", args: { revision: await revision(), name: "Plum", ...colors, activate: true } });
    expect(created).toMatchObject({ status: "applied", themeId: app().appColorTheme, revision: await revision() });
    expect(saveSettings).toHaveBeenCalledOnce();
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      saveSettings.mockResolvedValueOnce({ success: false });
      await expect(read({ name: "set_ui_mode", args: { revision: String(created.revision), mode: "dark" } })).rejects.toThrow(/did not complete/);
      expect(app().theme).toBe("light");
      expect(review).toBeNull();
    } finally { log.mockRestore(); }
  });

  it("inherits both palettes from a chosen base and flags low contrast without activating the new theme", async () => {
    const base = BUILTIN_APP_THEMES.find(theme => theme.id !== "classic")!;
    const light = { textPrimary: base.light.bgPrimary };
    const pending = await read({ name: "create_ui_theme", args: {
      revision: await revision(), name: "Base copy", baseThemeId: base.id, light,
    } });
    expect(review?.summary).toContainEqual(expect.stringMatching(/Low text contrast in light/));
    await decide();
    const { themeId } = await read({ name: "get_change_status", args: { proposalId: String(pending.proposalId) } });
    expect(app().appColorTheme).toBe("classic");
    expect(await read({ name: "get_ui_theme", args: { themeId: String(themeId) } })).toMatchObject({
      builtin: false, theme: { name: "Base copy", light: { ...base.light, ...light }, dark: base.dark },
    });
    await expect(read({ name: "get_ui_theme", args: { themeId: "missing" } })).rejects.toThrow(/Unknown UI theme/);
  });

  it("reviews, saves, edits, switches and deletes paired palettes independently of project themes", async () => {
    const site = project().settings;
    const history = editor().history;
    const list = await read({ name: "list_ui_themes", args: {} });
    expect(list.themes).toHaveLength(BUILTIN_APP_THEMES.length);
    expect(list).not.toHaveProperty("codePreferences");
    const args = { revision: await revision(), name: "Plum", ...colors, activate: true };
    await read({ name: "create_ui_theme", args });
    expect(review?.uiTheme).toMatchObject(colors);
    expect(saveSettings).not.toHaveBeenCalled();
    await decide(false);
    expect(app().customAppThemes).toHaveLength(0);
    const created = await approve({ name: "create_ui_theme", args });
    const themeId = String(created.themeId);
    expect(created.revision).not.toBe(args.revision);
    expect(await read({ name: "get_ui_theme", args: {} })).toMatchObject({
      activeThemeId: themeId, mode: "light", builtin: false, theme: { id: themeId, ...colors },
    });
    expect(document.body.style.getPropertyValue("--color-accent")).toBe(colors.light.accent);
    await approve({ name: "set_ui_mode", args: { revision: await revision(), mode: "dark" } });
    expect(document.body.style.getPropertyValue("--color-bg-primary")).toBe(colors.dark.bgPrimary);
    await approve({ name: "update_ui_theme", args: { revision: await revision(), themeId, name: "Aubergine", light: { border: "#583291" } } });
    expect(app().customAppThemes[0]).toMatchObject({ id: themeId, name: "Aubergine", light: { ...colors.light, border: "#583291" }, dark: colors.dark });
    await approve({ name: "apply_ui_theme", args: { revision: await revision(), themeId: "classic", mode: "light" } });
    expect(app()).toMatchObject({ theme: "light", appColorTheme: "classic" });
    await approve({ name: "apply_ui_theme", args: { revision: await revision(), themeId } });
    await approve({ name: "delete_ui_theme", args: { revision: await revision(), themeId } });
    expect(app()).toMatchObject({ appColorTheme: "amagon-2", customAppThemes: [] });
    expect(saveSettings).toHaveBeenCalledTimes(6);
    expect(project().settings).toBe(site);
    expect(editor().history).toBe(history);
  });

  it("can change app appearance without touching an invalid website draft", async () => {
    setInvalidHtmlDraft("p", true);
    try {
      await approve({ name: "set_ui_mode", args: { revision: await revision(), mode: "dark" } });
      expect(app().theme).toBe("dark");
      expect(await read({ name: "get_project", args: {} })).toHaveProperty("hasInvalidDraft", true);
      await expect(read({ name: "update_theme", args: { revision: await revision(), colors: { primary: "#ffffff" } } }))
        .rejects.toThrow(/draft/);
    } finally { setInvalidHtmlDraft("p", false); }
  });

  it("protects built-ins, rejects stale appearance edits and rolls back failed preference saves", async () => {
    for (const name of ["update_ui_theme", "delete_ui_theme"] as const) {
      expect(await connection.run({ name, args: { revision: await revision(), themeId: "classic" } })).toHaveProperty("error");
    }
    const pending = await read({ name: "create_ui_theme", args: { revision: await revision(), name: "Night" } });
    useAppSettingsStore.setState({ theme: "dark" });
    await decide();
    expect(await read({ name: "get_change_status", args: { proposalId: String(pending.proposalId) } })).toMatchObject({ status: "stale" });
    expect(saveSettings).not.toHaveBeenCalled();
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      saveSettings.mockResolvedValueOnce({ success: false });
      const failure = await read({ name: "create_ui_theme", args: { revision: await revision(), name: "Plum", ...colors, activate: true } });
      await decide();
      expect(await read({ name: "get_change_status", args: { proposalId: String(failure.proposalId) } })).toMatchObject({ status: "failed" });
      expect(app()).toMatchObject({ appColorTheme: "classic", theme: "dark", customAppThemes: [] });
    } finally { log.mockRestore(); }
  });
});

describe("page IDs and shared components", () => {
  function footer(prefix: string) {
    return createBlock("container", { id: prefix, children: [
      createBlock("heading", { id: prefix + "-title", props: { text: "Festival", level: 2 } }),
      createBlock("link", { id: prefix + "-link", props: { text: "Program", href: "program.html" } }),
    ] });
  }
  const blocks = (id: string) => id === "p" ? editor().blocks : project().pages.find(p => p.id === id)!.blocks;
  const titles = () => ["p", "news", "visit"].map(id => blocks(id)[0].children[0].props.text);
  async function apply(request: EditorRequest) {
    const response = await read(request);
    expect(response.status).toBe("pending");
    await decide();
    const outcome = await read({ name: "get_change_status", args: { proposalId: String(response.proposalId) } });
    expect(outcome.status).toBe("applied");
    return outcome;
  }
  async function link() {
    return apply({ name: "create_component", args: {
      revision: await revision(), name: "Footer", id: "home-footer",
      targets: [{ pageId: "news", replaceId: "news-footer" }, { pageId: "visit", index: 0 }],
    } });
  }
  beforeEach(() => {
    const pages = [project().pages[0], ...["news", "visit"].map(id => ({
      id, title: id, slug: id, blocks: id === "news" ? [footer("news-footer")] : [], meta: {},
    }))];
    useProjectStore.setState({ pages });
    // Only the active editor has the latest unsaved tree.
    editor().loadPageBlocks([footer("home-footer")]);
    editor().selectBlock("home-footer-title");
  });
  afterEach(() => {
    setInvalidHtmlDraft("news", false);
    setInvalidHtmlDraft("p", false);
  });

  it("allows a background edit while protecting an unrelated invalid draft", async () => {
    setInvalidHtmlDraft("p", true);
    expect((await read({ name: "list_pages", args: {} })).items).toMatchObject([
      { id: "p", hasInvalidDraft: true }, { id: "news", hasInvalidDraft: false }, { id: "visit", hasInvalidDraft: false },
    ]);
    await apply({ name: "add_block", args: { pageId: "news", type: "heading", revision: await revision() } });
    expect(blocks("news")).toHaveLength(2);
    expect(editor().selectedBlockId).toBe("home-footer-title");
    setInvalidHtmlDraft("p", false);
    await link();
    setInvalidHtmlDraft("p", true);
    await expect(read({ name: "update_block", args: { pageId: "news", id: "news-footer-title",
      props: { text: "Changed" }, revision: await revision() } })).rejects.toThrow(/draft/);
    expect(titles()).toEqual(["Festival", "Festival", "Festival"]);
  });

  it("keeps unrelated siblings out of large insertion reviews but includes real moves", async () => {
    await read({ name: "add_block", args: { type: "heading", index: 0, revision: await revision() } });
    expect(review!.after).not.toContain("home-footer");
    expect(review!.before).not.toContain("home-footer");
    await decide();
    await read({ name: "move_block", args: { id: "home-footer", index: 0, revision: await revision() } });
    expect(review!.before).toContain("home-footer");
    expect(review!.after).toContain("home-footer");
    expect(review!.after).not.toContain("home-footer-title");
    await decide();
    expect(editor().blocks[0].id).toBe("home-footer");
  });

  it("edits an inactive page by ID without replacing the live canvas or its selection", async () => {
    const canvas = editor().blocks;
    const added = await apply({ name: "add_block", args: { revision: await revision(), pageId: "news", type: "paragraph" } });
    const [id] = added.added as string[];
    await apply({ name: "update_block", args: { revision: await revision(), pageId: "news", id, props: { text: "Top story" } } });
    await apply({ name: "move_block", args: { revision: await revision(), pageId: "news", id, parentId: "news-footer", index: 0 } });
    expect(blocks("news")[0].children[0].props.text).toBe("Top story");
    await apply({ name: "remove_block", args: { revision: await revision(), pageId: "news", id } });
    expect(blocks("news")[0].children).toHaveLength(2);
    await apply({ name: "undo", args: { revision: await revision() } });
    expect(blocks("news")[0].children[0].id).toBe(id);
    await apply({ name: "redo", args: { revision: await revision() } });
    expect(blocks("news")[0].children).toHaveLength(2);
    expect(project().currentPageId).toBe("p");
    expect(editor().blocks).toBe(canvas);
    expect(editor().selectedBlockId).toBe("home-footer-title");
  });

  it("reviews each affected page and shares a tree with unique local widget IDs", async () => {
    const pending = await read({ name: "create_component", args: { revision: await revision(), id: "home-footer",
      name: "Festival footer", targets: [{ pageId: "news", replaceId: "news-footer" }, { pageId: "visit" }] } });
    expect(pending.pageIds).toEqual(["p", "news", "visit"]);
    expect(review!.after).toContain("visit");
    expect(blocks("visit")).toEqual([]);
    await decide();
    const linked = await read({ name: "list_components", args: {} });
    expect(linked.total).toBe(1);
    expect(linked.items).toMatchObject([{ name: "Festival footer", instances: [
      { pageId: "p", blockId: "home-footer" }, { pageId: "news", blockId: "news-footer" }, { pageId: "visit" },
    ] }]);
    const copies = ["p", "news", "visit"].map(pageId => blocks(pageId)[0]);
    const ids = copies.flatMap(b => [b.id, ...b.children.map(c => c.id)]);
    expect(new Set(ids).size).toBe(9);
    expect(copies[1].children.map(b => b.id)).toEqual(["news-footer-title", "news-footer-link"]);
    expect((await read({ name: "get_blocks", args: { pageId: "news", outline: true } })).blocks)
      .toMatchObject([{ sharedComponent: { name: "Festival footer" } }]);
    editor().undo();
    expect(blocks("visit")).toEqual([]);
    expect(blocks("news")[0].children[0].id).toBe("news-footer-title");
    expect(blocks("p")[0].sharedComponent).toBeUndefined();
    editor().redo();
    expect(blocks("news")[0].children[0].id).toBe(ids[4]);
  });

  it("propagates edits, insertion, removal and reordering from an off-canvas copy as one history step", async () => {
    await link();
    const remote = blocks("news")[0];
    const originalVisitLink = blocks("visit")[0].children[1].id;
    const result = await apply({ name: "edit_blocks", args: { pageId: "news", revision: await revision(), changes: [
      { op: "update", id: remote.children[1].id, props: { text: "Lineup" } },
      { op: "move", id: remote.children[1].id, parentId: remote.id, index: 0 },
      { op: "remove", id: remote.children[0].id },
      { op: "add", type: "paragraph", parentId: remote.id, props: { text: "All ages" } },
    ] } });
    expect(result.pageIds).toHaveLength(3);
    expect(titles()).toEqual(["Lineup", "Lineup", "Lineup"]);
    expect(blocks("p")[0].children[0].id).toBe("home-footer-link");
    expect(blocks("visit")[0].children[0].id).toBe(originalVisitLink);
    expect(blocks("p")[0].children[1].props.text).toBe("All ages");
    editor().undo();
    expect(titles()).toEqual(["Festival", "Festival", "Festival"]);
    editor().redo();
    expect(titles()).toEqual(["Lineup", "Lineup", "Lineup"]);
  });

  it("keeps detached widgets independent and propagates native edits with sharing stopped", async () => {
    const linked = await link();
    await apply({ name: "detach_component", args: { pageId: "news", revision: await revision(), id: "news-footer" } });
    await apply({ name: "insert_component", args: { pageId: "news", revision: await revision(),
      componentId: String(linked.componentId), index: 1 } });
    connection.dispose();
    editor().updateBlock("home-footer-title", { props: { text: "Visitor guide" } });
    expect(titles()).toEqual(["Visitor guide", "Festival", "Visitor guide"]);
    expect(blocks("news")[1].children[0].props.text).toBe("Visitor guide");
    editor().undo();
    expect(titles()).toEqual(["Festival", "Festival", "Festival"]);
    editor().redo();
    expect(blocks("visit")[0].children[0].props.text).toBe("Visitor guide");
  });

  it("rejects nested links, unknown IDs, locked destinations and invalid target drafts atomically", async () => {
    const id = "home-footer";
    const base = await revision();
    const request = { id, revision: base, name: "Footer" };
    await expect(read({ name: "create_component", args: { ...request, targets: [{ pageId: "visit" }, { pageId: "gone" }] } })).rejects.toThrow(/page ID/);
    expect(blocks("visit")).toEqual([]);
    await expect(read({ name: "remove_block", args: { revision: base, id, pageId: "news" } })).rejects.toThrow(/Unknown block/);
    setInvalidHtmlDraft("news", true);
    await expect(link()).rejects.toThrow(/draft/);
    setInvalidHtmlDraft("news", false);
    project().updatePage("news", { blocks: [{ ...footer("news-footer"), locked: true }] });
    await expect(link()).rejects.toThrow(/locked/);
    project().updatePage("news", { blocks: [footer("news-footer")] });
    const result = await link();
    await expect(read({ name: "insert_component", args: { componentId: String(result.componentId),
      revision: await revision(), parentId: id } })).rejects.toThrow(/nested/);
    setInvalidHtmlDraft("news", true);
    await expect(read({ name: "update_block", args: { id: id + "-title", revision: await revision(),
      props: { text: "No partial writes" } } })).rejects.toThrow(/draft/);
    expect(titles()).toEqual(["Festival", "Festival", "Festival"]);
  });

  it("reports divergent shared copies and lets the user detach one without losing its edits", async () => {
    await link();
    const remote = structuredClone(blocks("news"));
    remote[0].children[0].props.text = "Customized locally";
    project().updatePage("news", { blocks: remote });
    const status = await read({ name: "validate_project", args: {} });
    expect(status.findings).toContainEqual(expect.objectContaining({
      page: "news", block: "news-footer", message: expect.stringContaining("Shared copies differ"),
    }));
    const edit = async () => apply({ name: "update_block", args: { id: "home-footer-title",
      props: { text: "Shared change" }, revision: await revision() } });
    await expect(edit()).rejects.toThrow(/copies differ/);
    expect(titles()).toEqual(["Festival", "Customized locally", "Festival"]);
    await apply({ name: "detach_component", args: { id: "news-footer", pageId: "news", revision: await revision() } });
    await edit();
    expect(titles()).toEqual(["Shared change", "Customized locally", "Shared change"]);
  });

  it("updates multiple copies on one page and removes only the selected root", async () => {
    const shared = await apply({ name: "create_component", args: { revision: await revision(), id: "home-footer",
      name: "Details", targets: [{ pageId: "p" }] } });
    const copy = blocks("p")[1];
    expect(editor().selectedBlockId).toBe("home-footer-title");
    await apply({ name: "update_block", args: { id: copy.children[0].id, revision: await revision(),
      props: { text: "Two copies" } } });
    expect(blocks("p").map(b => b.children[0].props.text)).toEqual(["Two copies", "Two copies"]);
    await expect(read({ name: "edit_blocks", args: { revision: await revision(), changes: [
      { op: "update", id: "home-footer-title", props: { text: "Conflicting" } },
      { op: "update", id: copy.children[0].id, props: { text: "Updates" } },
    ] } })).rejects.toThrow(/one instance/);
    await apply({ name: "remove_block", args: { id: "home-footer", revision: await revision() } });
    expect(editor().selectedBlockId).toBeNull();
    const list = () => read({ name: "list_components", args: { componentId: String(shared.componentId) } });
    expect((await list()).items).toMatchObject([{ instances: [{ pageId: "p", blockId: copy.id }] }]);
    await apply({ name: "remove_block", args: { id: copy.id, revision: await revision() } });
    expect((await list()).total).toBe(0);
    editor().undo();
    expect((await list()).total).toBe(1);
  });

  it("rechecks drafts after review and refuses to undo over newer edits on an inactive page", async () => {
    const request = { name: "update_block", args: { pageId: "news", id: "news-footer-title",
      props: { text: "Program" }, revision: await revision() } } as const;
    const pending = await read(request);
    setInvalidHtmlDraft("news", true);
    await decide();
    expect((await read({ name: "get_change_status", args: { proposalId: String(pending.proposalId) } })).status).toBe("failed");
    expect(blocks("news")[0].children[0].props.text).toBe("Festival");
    setInvalidHtmlDraft("news", false);
    await apply(request);
    project().updatePage("news", { blocks: [footer("newer")] });
    editor().undo();
    expect(blocks("news")[0].id).toBe("newer");
  });
});
