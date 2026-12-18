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

const commandState = vi.hoisted(() => ({
  session: { sessionId: "a".repeat(32), kind: "amg" }, busy: null as string | null,
}));
const commands = vi.hoisted(() => ({
  state: commandState, workspaceGeneration: 0, importFonts: vi.fn(),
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
    expect(await connection.run({ name: "export_project", args: { revision: await revision() } })).toHaveProperty("error");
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
