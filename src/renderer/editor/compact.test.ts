import { beforeAll, beforeEach, afterEach, expect, it, vi, describe } from "vitest";
import { allEditorTools, type EditorRequest, type OperationName } from "../../shared/editor/tools";
import { parseProjectSessionId } from "../../shared/projects/projectIpcContract";
import { sectionIds } from "../../shared/editor/compact";
import { createWelcomeBlocks } from "../../shared/welcomeBlocks";
import { pairedPalettes } from "../../shared/editor/palettes";
import { designThemes } from "../../shared/editor/designThemes";
import { recipes } from "../../shared/editor/recipes";
import { useEditorStore } from "../store/editorStore";
import { useProjectStore } from "../store/projectStore";
import { createBlock, createDefaultTheme, type Block } from "../store/types";
import { registerBlocks } from "../registry/registerBlocks";
import { blockToHtml, pageToHtml } from "../utils/blockToHtml";
import { htmlToBlocks } from "../utils/htmlToBlocks";
import { commitPageCodeBlocks } from "../utils/codePageCommit";
import { setInvalidHtmlDraft } from "../utils/codeEditingSession";
import { subscribeRendererEdits } from "../project/rendererEdits";
import { createEditorSession, type Review } from "./session";

const sessionId = parseProjectSessionId("a".repeat(32));
const commands = vi.hoisted(() => ({
  workspaceGeneration: 0, state: { session: { sessionId: "a".repeat(32), kind: "amg" }, busy: null as "save" | null, dirty: false },
}));
vi.mock("../project/projectCommands", () => ({ projectCommands: commands }));
const editor = useEditorStore.getState;
const project = useProjectStore.getState;
let connection: ReturnType<typeof createEditorSession>;
let pending: Review | null;
let stop: () => void;
let paths: string[];
const connect = (mode: "read" | "review" | "yolo" = "yolo") => {
  connection?.dispose();
  connection = createEditorSession({ sessionId, mode, openExport() {}, showReview(review) { pending = review; }, report() {} });
};
async function call(name: OperationName, args: Record<string, unknown> = {}) {
  const handler = allEditorTools[name];
  if (handler.write && !("revision" in args)) {
    const current = await connection.run({ name: "get_project", args: {} });
    if (!("data" in current)) throw new Error("Missing live revision");
    args = { ...args, revision: current.data.revision };
  }
  return connection.run({ name, args: handler.inputSchema.parse(args), compact: true } as EditorRequest);
}
async function run(name: OperationName, args: Record<string, unknown> = {}) {
  const res = await call(name, args);
  if (!("data" in res)) throw new Error(name + " " + JSON.stringify(res).slice(0, 300));
  return res.data;
}
const items = async (args: Record<string, unknown> = {}) => (await run("inspect", args)).items as { ref: string; label: string; type: string }[];
const set = (blocks: Block[]) => { editor().loadPageBlocks(blocks); project().updatePage("p", { blocks }); };
beforeAll(registerBlocks);
beforeEach(() => {
  paths = ["assets/one.png", "assets/second art.webp", "assets/three.jpg"];
  Object.defineProperty(window, "api", { configurable: true, value: { assets: {
    listPaths: async () => ({ success: true, sessionId, paths }),
  } } });
  project().setProject({ customCss: "", projectSettings: {
    name: "Example", framework: "bootstrap-5", theme: createDefaultTheme(), globalStyles: {},
  }, pages: [{ id: "p", title: "Home", slug: "index", blocks: [], meta: {} },
    { id: "other", title: "Contact", slug: "contact", blocks: [createBlock("heading", { props: { text: "Contact", level: 1 } })], meta: {} }], userBlocks: [] }, "C:\\private\\site.amg");
  editor().loadPageBlocks([]);
  editor().setCustomCss("");
  setInvalidHtmlDraft("p", false);
  setInvalidHtmlDraft("other", false);
  stop = subscribeRendererEdits(() => {});
  connect();
});
afterEach(() => { stop(); connection.dispose(); Reflect.deleteProperty(window, "api"); });

describe("compact sessions", () => {
  it("searches deeply, pages descendants, resolves short refs across reorder and refuses cross-page targets", async () => {
    const children = Array.from({ length: 95 }, (_, i) => createBlock("paragraph", { props: { text: "Row " + i } }));
    set([createBlock("section", { children })]);
    expect(await run("inspect", { limit: 4 })).toMatchObject({ total: 96, nextOffset: 4 });
    expect(await run("inspect", { depth: 0 })).toMatchObject({ total: 1 });
    expect(await run("inspect", { offset: 94 })).toMatchObject({ items: [{ label: "Row 93" }, { label: "Row 94" }] });
    expect(await run("inspect", { view: "block", query: "Row 23" })).toMatchObject({ type: "paragraph", props: { text: "Row 23" } });
    expect(await run("inspect", { view: "block", query: "Row 2" })).toMatchObject({ total: 11, hint: expect.any(String) });
    const [{ ref }] = await items({ query: "Row 23" });
    const [section] = await items();
    const [home, contact] = await items({ view: "pages" });
    expect(await run("inspect_section", { id: section.ref })).toMatchObject({ total: 96 });
    await run("move_block", { id: ref, parentId: section.ref, index: 0 });
    expect((await items({ pageId: home.ref }))[1].ref).toBe(ref);
    expect(await call("update_block", { pageId: contact.ref, id: ref, props: { text: "bad" } })).toMatchObject({ recovery: { code: "unknown_target" } });
    project().setCurrentPage("other");
    await run("update_block", { id: ref, props: { text: ref } });
    expect(await run("inspect", { id: ref, view: "block" })).toMatchObject({ pageId: "p", props: { text: ref } });
    expect(editor().blocks[0].props.text).toBe("Contact");
    connect();
    expect(await call("inspect", { id: ref })).toMatchObject({ recovery: { code: "unknown_target" } });
  });
  it("does not reveal private data or reprocess user text", async () => {
    set([createBlock("paragraph", { props: { text: "C:\\private\\site.html", password: "private-value" } })]);
    const [{ ref }] = await items();
    const output = JSON.stringify(await run("inspect", { id: ref, view: "block" }));
    expect(output).not.toContain("private");
    expect(await run("inspect", { view: "assets" })).toMatchObject({ items: ["assets/one.png", "assets/second%20art.webp", "assets/three.jpg"] });
    editor().setCustomCss("body { color: red; }");
    expect(await run("read_css", { offset: 7, length: 5 })).toMatchObject({ css: "color" });
  });

  it("refuses a compact edit while saving and allows a fresh decision once the save completes", async () => {
    const { revision } = await run("get_project");
    commands.state.busy = "save";
    try {
      expect(await call("create_section", { revision, template: "hero-centered" })).toMatchObject({
        recovery: { code: "busy", next: expect.stringContaining("get_project") },
      });
      expect(editor().blocks).toHaveLength(0);
    } finally {
      commands.state.busy = null;
    }
    const fresh = await run("get_project");
    expect(fresh.revision).toBe(revision);
    expect(await run("create_section", { revision: fresh.revision, template: "hero-centered" }))
      .toMatchObject({ status: "applied" });
    expect(editor().blocks).toHaveLength(1);
  });

  it("reports revision causes while selection alone keeps the revision", async () => {
    set([createBlock("paragraph")]);
    const { revision } = await run("get_project");
    editor().selectBlock(editor().blocks[0].id);
    expect((await run("get_project")).revision).toBe(revision);
    editor().setCustomCss("p { color: blue }");
    const result = await call("create_section", { revision, template: "hero-split" });
    expect(result).toMatchObject({ recovery: { code: "stale_revision", changes: ["website CSS"] } });
    expect(editor().blocks).toHaveLength(1);
    expect(await connection.run({ name: "undo", args: { revision: String(revision) } })).toEqual({ error: "Stale revision. Read the project again." });
  });
  it("guides unscoped block inspection and accepts page refs only for read-only inspection", async () => {
    set([createBlock("heading", { props: { level: 1, text: "Home" } })]);
    const [first, second] = await items({ view: "pages" });
    expect(await run("inspect", { view: "block" })).toMatchObject({
      view: "outline", total: 1, items: [{ label: "Home" }], hint: expect.stringContaining("block ref"),
    });
    expect(await run("inspect", { id: second.ref })).toMatchObject({ pageId: "other", items: [{ label: "Contact" }] });
    expect(await run("inspect", { view: "block", id: second.ref, query: "Contact" })).toMatchObject({ type: "heading" });
    expect(await call("inspect", { pageId: first.ref, id: second.ref })).toHaveProperty("error");
    expect(await call("update_block", { id: second.ref, props: { text: "Wrong" } })).toHaveProperty("error");
    expect(project().pages[1].blocks[0].props.text).toBe("Contact");
  });
  it("preserves the review boundary, reports contention and refuses stale approvals", async () => {
    connect("read");
    expect(await call("create_section", { template: "hero-split" })).toMatchObject({ error: "This project is read-only." });
    expect(await call("create_checkpoint", { name: "test" })).toMatchObject({ error: "This project is read-only." });
    connect("review");
    const { proposalId } = await run("create_section", { template: "hero-centered" });
    expect(editor().blocks).toHaveLength(0);
    expect(await call("undo")).toMatchObject({ recovery: { code: "pending" } });
    editor().setCustomCss("/* mine */");
    await pending!.decide(true);
    expect(await run("get_change_status", { proposalId })).toMatchObject({
      status: "stale", recovery: { code: "stale_revision", changes: ["website CSS"] },
    });
    const next = await run("create_section", { template: "hero-centered" });
    await pending!.decide(false);
    expect(await run("get_change_status", { proposalId: next.proposalId })).toMatchObject({
      status: "rejected", recovery: { code: "rejected" },
    });
    expect(editor().blocks).toHaveLength(0);
  });
  it("builds privately marked browser documents without modifying rendered HTML", async () => {
    set([createBlock("heading", { props: { level: 1, text: "Example" } })]);
    const [{ ref }] = await items();
    const reply = await call("visual_audit", { id: ref, theme: "dark" });
    expect("browser" in reply && reply.browser.html).toContain("data-amagon-audit");
    expect("browser" in reply && reply.browser.auditTarget).toBe(editor().blocks[0].id);
    expect((await run("get_page_html")).html).not.toContain("data-amagon-audit");
    expect(await call("visual_audit", { screenshot: true, viewport: "all" })).toHaveProperty("browser");
    const [home] = await items({ view: "pages" });
    const test = await call("test_page", { steps: [{ action: "assert_page", pageId: home.ref }] });
    expect("browser" in test && test.browser.resolvedPageIds).toEqual(["p"]);
  });
});

describe("native design actions", () => {
  it("only includes section CSS for the exact class, never for existing page copy or similar names", () => {
    const paragraph = createBlock("paragraph", {
      classes: ["amagon-responsive-example"], props: { text: "Using amagon-responsive in a project" },
    });
    const rule = ".amagon-responsive { overflow-wrap: anywhere; }";
    expect(pageToHtml([paragraph])).not.toContain(rule);
    for (const classes of [["amagon-responsive"], ["first", "amagon-responsive", "last"]]) {
      expect(pageToHtml([{ ...paragraph, classes }])).toContain(rule);
    }
  });

  it.each(sectionIds)("inserts %s as ordinary native blocks with one undo", async template => {
    const { sectionId } = await run("create_section", { template });
    expect(editor().blocks[0].id).toBe(sectionId);
    for (const framework of ["bootstrap-5", "tailwind", "vanilla"] as const)
      expect(pageToHtml(editor().blocks, { framework }), template + " " + framework).toContain(".amagon-responsive { overflow-wrap: anywhere; }");
    await run("undo");
    expect(editor().blocks).toEqual([]);
    await run("redo");
    expect(editor().blocks[0].id).toBe(sectionId);
  });
  const sectionRecipes = recipes.filter(r => !r.id.startsWith("section-") && r.steps.some(s => s.tool === "create_section"));
  it.each(sectionRecipes)("renders the $id recipe with its supplied copy in all three frameworks", async ({ steps, id }) => {
    const op = steps.find(s => s.tool === "create_section")!;
    const slots = allEditorTools.create_section.inputSchema.parse(op.input);
    const images = slots.images?.map((image, i) => ({ ...image, src: i % 2 ? "assets/one.png" : "assets/three.jpg" }));
    const { revision: _, ...args } = slots;
    await run("create_section", { ...args, images });
    const expected = [slots.title, slots.description, ...(slots.actions ?? []).flatMap(action => [action.label, action.href]),
      ...(slots.items ?? []).flatMap(item => [item.title, item.text, item.detail, ...(item.points ?? [])]),
      ...(images ?? []).flatMap(image => [image.alt, image.caption])].filter(Boolean);
    for (const framework of ["bootstrap-5", "tailwind", "vanilla"] as const) {
      const html = blockToHtml(editor().blocks, { framework, pages: project().pages });
      for (const text of expected) expect(html, id + " " + framework + " " + text).toContain(text);
      if (id === "team-text" || id === "team-departments") expect(html).not.toContain("<img");
      if (id === "small-footer" || id === "footer-groups") expect(html).not.toMatch(/Northstar|Shared template library|MCP Server/);
      if (id === "contact-form") expect(html).not.toMatch(/Northstar|Jordan Rivera|within one business day|Export-ready/);
      if (id === "photo-stories") expect(html).not.toMatch(/Maya|Growth Lead|Chris, Product Designer|Customer story/);
    }
    await run("undo");
    expect(editor().blocks).toEqual([]);
  });
  it.each(["team-3-col", "gallery-grid", "features-3-col", "process-3-steps"])(
    "keeps the gutters between Tailwind cards in %s", async template => {
      project().updateSettings({ framework: "tailwind" });
      await run("create_section", { template });
      const html = blockToHtml(editor().blocks, { framework: "tailwind" });
      for (const cls of ["grid-cols-1", "md:grid-cols-2", "lg:grid-cols-3", "gap-6"]) expect(html).toContain(cls);
      expect(html).not.toMatch(/-mx-2|(?:md|lg):w-\d+\/12/);
    },
  );
  it.each([1, 2])("keeps a short Tailwind team of %i free of empty tracks", async count => {
    project().updateSettings({ framework: "tailwind" });
    const people = Array.from({ length: count }, (_, i) => ({ title: "Writer " + i }));
    await run("create_section", { template: "team-3-col", items: people });
    const html = blockToHtml(editor().blocks, { framework: "tailwind" });
    expect(html).toContain("grid-cols-1");
    expect(html.includes("md:grid-cols-2")).toBe(count === 2);
    expect(html).not.toContain("lg:grid-cols-3");
  });
  it("stacks the split hero copy in vanilla HTML without Bootstrap utilities", async () => {
    project().updateSettings({ framework: "vanilla" });
    await run("create_section", { template: "hero-split" });
    const [text, art] = editor().blocks[0].children[0].children[0].children;
    expect(text.styles).toMatchObject({ flexDirection: "column", flexWrap: "nowrap", alignItems: "stretch" });
    expect(art.styles).not.toHaveProperty("flexDirection");
  });
  it("uses supplied carousel slides as a complete list, with asset checks, media lookup and one undo", async () => {
    const template = "testimonial-slider";
    const slots = await run("inspect_template", { template });
    expect(slots.images).toHaveLength(3);
    expect(await call("create_section", { template, images: [{ src: "assets/absent.jpg", alt: "Cabin" }] })).toHaveProperty("error");
    expect(await call("create_section", { template, images: [{ src: "https://example.com/img", alt: "Cabin" }] })).toHaveProperty("error");
    expect(editor().blocks).toEqual([]);
    await run("create_section", { template, images: [{ src: "assets/one.png", alt: "Cabin", caption: "On the lake" },
      { src: "assets/second%20art.webp", alt: "Sunset" }] });
    const html = blockToHtml(editor().blocks);
    expect(html).toContain("On the lake");
    expect(html).toContain("Sunset");
    expect(html).not.toMatch(/Customer story|launch team|Growth Lead|Marketing Director/);
    expect(await run("inspect", { view: "media", query: "second" })).toMatchObject({
      total: 1, items: [{ type: "carousel", field: "slides", index: 1, base: "assets/second%20art.webp" }],
    });
    await run("undo");
    expect(editor().blocks).toEqual([]);
  });

  it("omits an unrequested sample mark when personalizing a call to action", async () => {
    await run("create_section", { template: "cta-banner", title: "Visit the gallery",
      description: "See the full collection.", actions: [{ label: "Open gallery", href: "#gallery" }] });
    const html = blockToHtml(editor().blocks);
    expect(html).toContain("#gallery");
    expect(html).not.toMatch(/<img|Amagon mark|Talk to sales/);
  });
  it.each([1, 2, 3, 5, 12])("keeps exactly %i real team profiles and no unused sample fields", async count => {
    const existing = [createBlock("heading", { props: { level: 1, text: "Our journal" } }), createBlock("footer")];
    set(existing);
    const people = Array.from({ length: count }, (_, i) => ({ title: "Contributor " + (i + 1) }));
    await run("create_section", { template: "team-3-col", items: people });
    const tree = editor().blocks;
    expect([tree[0], tree.at(-1)]).toEqual(existing);
    const html = blockToHtml([tree[1]]);
    expect(html).not.toMatch(/<img|<p[ >]|Avery Quinn|Director|launch team|cross-functional/);
    expect(html).toContain("Our team");
    expect(html.match(/Contributor \d+/g)).toEqual(people.map(p => p.title));
    const outline = await run("inspect", { limit: 80, depth: 12 });
    const refs = (outline.items as { ref: string }[]).map(row => row.ref);
    expect(new Set(refs).size).toBe(refs.length);
    await run("undo");
    expect(editor().blocks).toEqual(existing);
  });
  it("places navigation first, respects explicit positions and keeps provided portraits and roles", async () => {
    set([createBlock("heading"), createBlock("footer")]);
    await run("create_section", { template: "navbar-branded", title: "Studio" });
    expect(editor().blocks[0].type).toBe("navbar");
    await run("create_section", { template: "team-3-col", index: 1, items: [
      { title: "Mai", detail: "Writer" }, { title: "Julian", text: "Mixes sound." },
    ], images: [{ src: "assets/one.png", alt: "Portrait of Mai" }] });
    const html = blockToHtml([editor().blocks[1]]);
    expect(html.match(/<img/g)).toHaveLength(1);
    expect(html).toContain("Portrait of Mai");
    expect(html).toContain("Writer");
    expect(html).toContain("Mixes sound.");
    expect(html).not.toMatch(/Creative Director|Jordan Lee|cross-functional/);
  });
  it("applies real slot values, retains one CTA and resolves the landing recipe anchor", async () => {
    for (const ex of recipes.filter(r => ["hero", "features"].includes(r.id)).flatMap(r => r.steps).filter(s => s.tool === "create_section")) {
      const { revision: _, ...args } = ex.input;
      await run("create_section", args);
    }
    const html = blockToHtml(editor().blocks);
    expect(html).toContain('href="#features"');
    expect(html).toContain('id="features"');
    expect(html.match(/<h1[ >]/g)).toHaveLength(1);
    expect(html).not.toMatch(/See templates|Theme-aware output/);
    expect(await run("validate_project")).toMatchObject({ valid: true });
    expect(await call("create_section", { template: "features-3-col", anchor: "features" })).toHaveProperty("error");
    expect(await call("create_section", { template: "hero-centered", actions: [{ label: "Demo", href: "file:///x" }] })).toHaveProperty("error");
    expect(editor().blocks).toHaveLength(2);
  });
  const landing = {
    title: "New public site", description: "Work together.", action: "Explore", replaceStarter: true, preset: "cobalt",
    items: ["Build", "Try", "Publish"].map(title => ({ title, text: "Details for " + title })),
  };
  it("builds the landing recipe only on blank or unchanged welcome pages and undoes site colors with content", async () => {
    const old = createWelcomeBlocks("Example");
    set(old);
    expect(await run("get_project")).toMatchObject({ starter: "welcome" });
    const settings = project().settings;
    expect(await call("create_landing_page", { ...landing, replaceStarter: false })).toHaveProperty("error");
    expect(await call("create_landing_page", { ...landing, image: { src: "assets/missing.png", alt: "Unknown" } })).toHaveProperty("error");
    expect(editor().blocks).toEqual(old);
    const result = await run("create_landing_page", landing);
    expect(result.added).toHaveLength(2);
    expect(editor().blocks[2]).toEqual(old[2]);
    expect(project().settings.theme.colors.background).toBe("#f7f9ff");
    const html = blockToHtml(editor().blocks);
    expect(html).toContain('href="#features"');
    expect(html).toContain('id="features"');
    expect(html).toContain("grid-template-columns");
    expect(html).toContain("var(--theme-button-border-radius");
    expect(html).toContain("var(--theme-card-shadow");
    expect(html).toContain("var(--theme-heading-font-weight");
    expect(html).not.toMatch(/Getting Started|Welcome to|Reusable blocks/);
    expect(await run("validate_project")).toMatchObject({ valid: true });
    expect(await call("create_landing_page", landing)).toMatchObject({ recovery: { code: "existing_content" } });
    await run("undo");
    expect(editor().blocks).toEqual(old);
    expect(project().settings).toEqual(settings);
    await run("redo");
    expect(blockToHtml(editor().blocks)).toBe(html);
  });
  it("keeps edits, locked content and extra sections safe even with replaceStarter", async () => {
    for (const kind of ["locked", "prop", "extra", "style"]) {
      const blocks: Block[] = createWelcomeBlocks("Example");
      if (kind === "locked") blocks[1].locked = true;
      if (kind === "prop") blocks[0].children[0].children[0].props.text = "My own title";
      if (kind === "style") blocks[0].styles.padding = "10px";
      if (kind === "extra") blocks.push(createBlock("section"));
      set(blocks);
      expect(await call("create_landing_page", landing)).toMatchObject({ recovery: { code: "existing_content" } });
      expect(editor().blocks).toEqual(blocks);
    }
  });
  it("recognizes a newly opened page heading without assuming customized pages are empty", async () => {
    await run("create_page", { title: "Product", slug: "product" });
    expect(await run("get_project")).toMatchObject({ starter: "header" });
    await run("create_landing_page", landing);
    expect(editor().blocks).toHaveLength(2);
    await run("undo");
    expect(editor().blocks[0].props.text).toBe("Product");
  });
  it.each(pairedPalettes)("applies $id and preserves individual overrides", async ({ id, light, dark }) => {
    await run("set_theme_palette", { preset: id, dark: { border: "#daffda" } });
    expect(project().settings.themes?.dark.colors).toMatchObject({ ...dark, border: "#daffda" });
    expect(project().settings.theme.colors).toMatchObject(light);
    expect(project().settings.themes?.light).toEqual(project().settings.theme);
  });
  it.each(designThemes)("applies the $id design, merges overrides and undoes them together", async ({ id, light, dark, components }) => {
    const before = project().settings;
    await run("apply_design_tokens", { preset: id, dark: { spacing: { baseUnit: "13px" } },
      components: { button: { fontWeight: "700" } } });
    expect(project().settings.theme).toMatchObject(light);
    expect(project().settings.themes?.dark).toMatchObject({ ...dark, spacing: { baseUnit: "13px" } });
    expect(project().settings.componentTokens).toMatchObject({ ...components, button: { ...components.button, fontWeight: "700" } });
    await run("undo");
    expect(project().settings).toEqual(before);
  });
  it("keeps all text and primary actions readable on each preset background and surface", () => {
    const luminance = (hex: string) => hex.slice(1).match(/../g)!.reduce((sum, channel, i) => {
      const c = parseInt(channel, 16) / 255;
      return sum + [0.2126, 0.7152, 0.0722][i] * (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
    }, 0);
    for (const palette of pairedPalettes) for (const mode of ["light", "dark"] as const) {
      const colors = palette[mode];
      for (const surface of ["background", "surface"] as const) for (const text of ["text", "textMuted", "primary"] as const) {
        const fg = luminance(colors[text]), bg = luminance(colors[surface]);
        expect((Math.max(fg, bg) + 0.05) / (Math.min(fg, bg) + 0.05), [palette.id, mode, surface, text].join(" ")).toBeGreaterThanOrEqual(4.5);
      }
    }
  });
  it("merges paired website palettes, spacing and component tokens without touching unrelated settings", async () => {
    const before = project().settings;
    await run("apply_design_tokens", { light: { colors: { background: "#ffeedd" }, spacing: { baseUnit: "10px" } },
      dark: { colors: { text: "#ffddcc" } }, components: { button: { padding: "8px" } } });
    expect(project().settings.theme.colors.background).toBe("#ffeedd");
    expect(project().settings.themes?.dark.colors.text).toBe("#ffddcc");
    expect(project().settings.componentTokens?.button?.padding).toBe("8px");
    await run("undo");
    expect(project().settings).toEqual(before);
    await run("redo");
    expect(project().settings.theme.spacing.baseUnit).toBe("10px");
    expect(allEditorTools.set_theme_palette.inputSchema.safeParse({ revision: "r", light: { bogus: "#112233" } }).success).toBe(false);
    expect(await call("apply_design_tokens", { components: { button: { padding: "url(example)" } } })).toHaveProperty("error");
  });
  it("reviewing layouts respects other pages, rejection, locks and shared edits as one history entry", async () => {
    set([createBlock("container", { classes: ["keep"] })]);
    const id = editor().blocks[0].id;
    expect(await call("set_responsive_layout", { id, mobile: { columns: 1, direction: "column" } })).toMatchObject({
      recovery: { code: "invalid_layout", next: expect.stringContaining("omit direction") },
    });
    await run("create_component", { id, name: "Shared", targets: [{ pageId: "other", index: 0 }] });
    connect("review");
    const layout = { id, mobile: { columns: 1 }, desktop: { columns: 3 } };
    await run("set_responsive_layout", layout);
    await pending!.decide(false);
    expect(editor().customCss).toBe("");
    await run("set_responsive_layout", layout);
    await pending!.decide(true);
    expect(editor().customCss).toContain("grid-template-columns");
    expect(editor().blocks[0].classes[0]).toBe("keep");
    expect(project().pages[1].blocks[0].classes).toEqual(editor().blocks[0].classes);
    editor().undo();
    expect(editor().blocks[0].classes).toEqual(["keep"]);
    expect(editor().customCss).toBe("");
    expect(project().pages[1].blocks[0].classes).toEqual(["keep"]);
    editor().redo();
    expect(editor().customCss).toContain("grid-template-columns");
    project().updatePage("other", { blocks: [{ ...project().pages[1].blocks[0], locked: true }] });
    expect(await call("set_responsive_layout", layout)).toHaveProperty("error");
  });
  it("uses paired native images, preserves base props in code edits and rejects unregistered assets", async () => {
    set([createBlock("image", { props: { src: "", alt: "Book", lightbox: true } }),
      createBlock("heading", { props: { text: "Art", level: 1 } })]);
    const id = editor().blocks[0].id;
    await run("replace_asset", { id, asset: "assets/one.png" });
    expect(await call("replace_asset", { id, field: "alt", asset: "assets/one.png" })).toHaveProperty("error");
    expect(await call("set_block_variants", { id, dark: { image: "assets/missing.png" } })).toHaveProperty("error");
    await run("set_block_variants", { id, light: { image: "assets/second%20art.webp", alt: "Paper" },
      dark: { image: "assets/three.jpg", alt: "Glass" } });
    const markup = blockToHtml(editor().blocks);
    expect(markup).toContain("second%20art.webp");
    expect(markup).toContain('alt="Glass"');
    expect(markup.match(/data-amagon-art=/g)).toHaveLength(2);
    expect(markup).not.toContain("themeImages");
    expect(editor().customCss).toBe("");
    expect(pageToHtml(editor().blocks)).toContain('body [data-amagon-art="dark"] { display: none !important; --amagon-active-display: none !important; }');
    const canvas = blockToHtml(editor().blocks, { artworkMode: "dark", includeDataAttributes: true });
    expect(canvas).toContain("three.jpg");
    expect(canvas).not.toContain("second%20art");
    expect(canvas.split('data-block-id="' + id + '"')).toHaveLength(2);
    expect(await run("validate_project")).toMatchObject({ valid: true });
    const art = await run("inspect", { view: "media", query: "second%20art" });
    expect(art).toMatchObject({ total: 1, items: [{ type: "image", field: "src", base: "assets/one.png",
      light: "assets/second%20art.webp", dark: "assets/three.jpg" }] });
    expect(JSON.stringify(art)).not.toMatch(/app-media|aaaaaaaa/);
    const source = blockToHtml(editor().blocks, { includeDataAttributes: true, includeEditorMetadata: true });
    commitPageCodeBlocks("p", htmlToBlocks(source).blocks);
    expect(editor().blocks[0].props.themeImages).toBeDefined();
    paths = paths.filter(path => !path.includes("second art"));
    expect(await call("set_block_variants", { id, baseFrom: "light" })).toMatchObject({ recovery: { code: "asset" } });
    paths.push("assets/second art.webp");
    await run("set_block_variants", { id, baseFrom: "light" });
    expect(editor().blocks[0].props.src).toContain("second%20art.webp");
    expect(editor().blocks[0].props.alt).toBe("Paper");
    await run("set_block_variants", { id, light: null, dark: null });
    expect(blockToHtml(editor().blocks)).not.toContain("data-amagon-art");
  });
  it("uses bounded rules for repeated layout and theme edits while keeping authored CSS and sibling blocks", async () => {
    set([createBlock("section"), createBlock("section")]);
    editor().setCustomCss("/* author */\nbody { line-height: 2; }");
    const [primary, secondary] = await items();
    const first = { light: { color: "#234567", shadow: "0 1px 5px #0002" }, dark: { color: "#fefefe" } };
    await run("set_block_variants", { id: primary.ref, ...first });
    await run("set_responsive_layout", { id: primary.ref, mobile: { columns: 1, gap: 13 }, desktop: { columns: 3 } });
    const css = editor().customCss;
    expect(css).toContain("/* author */");
    expect(css).not.toContain("#234567");
    await run("set_block_variants", { id: secondary.ref, light: { color: "#bb33cc" } });
    for (let i = 1; i < 13; i++) {
      await run("set_block_variants", { id: primary.ref, light: { color: "#" + (300000 + i) } });
      await run("set_responsive_layout", { id: primary.ref, mobile: { gap: i } });
    }
    expect(editor().customCss).toBe(css);
    expect(editor().blocks[0].styles).toMatchObject({
      "--amagon-mobile-columns": "1", "--amagon-mobile-gap": "12px", "--amagon-dark-color": "#fefefe",
      "--amagon-light-shadow": first.light.shadow,
    });
    expect(editor().blocks[1].styles["--amagon-light-color"]).toBe("#bb33cc");
    await run("set_responsive_layout", { id: primary.ref, mobile: { direction: "column" } });
    expect(editor().blocks[0].styles["--amagon-mobile-columns"]).toBeUndefined();
    await run("set_block_variants", { id: primary.ref, light: null });
    expect(editor().blocks[0].styles["--amagon-light-color"]).toBeUndefined();
    expect(editor().blocks[0].styles["--amagon-dark-color"]).toBe("#fefefe");
    expect(await call("set_block_variants", { id: primary.ref, light: { color: "url(external)" } })).toHaveProperty("error");
    await run("undo");
    expect(editor().blocks[0].styles["--amagon-light-color"]).toBe("#300012");
  });
  it("locates reused artwork on the live canvas and another page with bounded results", async () => {
    const image = () => createBlock("image", { props: { src: "assets/one.png", alt: "Desk" } });
    set([image()]);
    project().updatePage("other", { blocks: [image()] });
    const media = await run("inspect", { view: "media", query: "one.png", limit: 1 });
    expect(media).toMatchObject({ total: 2, nextOffset: 1, items: [{ title: "Home" }] });
    const [other] = await items({ view: "media", query: "one.png", offset: 1 });
    await run("replace_asset", { id: other.ref, asset: "assets/three.jpg" });
    expect(await run("inspect", { view: "media", query: "one.png" })).toMatchObject({ total: 1, items: [{ title: "Home" }] });
    await run("set_block_variants", { id: other.ref, dark: { backgroundImage: "assets/one.png" } });
    expect(await run("inspect", { view: "media", pageId: "other", query: "one.png" })).toMatchObject({
      total: 1, items: [{ field: "backgroundImage", dark: "assets/one.png" }],
    });
  });
});

describe("in-memory checkpoints", () => {
  it("reviews and restores content, styles, page metadata and palettes as an undoable edit", async () => {
    set([createBlock("heading", { props: { level: 1, text: "Before" } })]);
    const { checkpointId, compare } = await run("create_checkpoint", { name: "Starting point" });
    expect(compare).toEqual({ tool: "read", input: { operation: "compare_checkpoint", args: { checkpointId } } });
    await run("update_block", { id: editor().blocks[0].id, props: { text: "After" } });
    await run("update_page", { pageId: "other", meta: { description: "Changed" } });
    await run("set_theme_palette", { dark: { background: "#111111" } });
    await run("update_css", { css: "p { color: blue; }" });
    expect(await run("compare_checkpoint", { checkpointId })).toMatchObject({ total: 2, styles: true, pages: [
      { id: "p", blocks: [{ type: "heading", change: "updated", fields: ["props.text"] }] },
      { id: "other", fields: ["meta"], blocks: [] },
    ] });
    await run("restore_checkpoint", { checkpointId });
    expect(editor().blocks[0].props.text).toBe("Before");
    expect(editor().customCss).toBe("");
    expect(project().pages[1].meta).toEqual({});
    await run("undo");
    expect(editor().blocks[0].props.text).toBe("After");
    expect(editor().customCss).toContain("blue");
    expect(project().pages[1].meta.description).toBe("Changed");
    await run("redo");
    expect(editor().blocks[0].props.text).toBe("Before");
    connect();
    expect(await run("list_checkpoints")).toMatchObject({ checkpoints: [] });
    expect(await call("restore_checkpoint", { checkpointId })).toHaveProperty("error");
  });
  it("rolls back newly created pages even when displaying one, then undoes the restore", async () => {
    const { checkpointId } = await run("create_checkpoint", { name: "Start" });
    await run("create_page", { title: "Extra", slug: "extra" });
    expect(project().pages).toHaveLength(3);
    expect(await run("compare_checkpoint", { checkpointId })).toMatchObject({ total: 1, pageOrder: true,
      pages: [{ title: "Extra", change: "added" }] });
    await run("restore_checkpoint", { checkpointId });
    expect(project().pages).toHaveLength(2);
    expect(project().currentPageId).toBe("p");
    await run("undo");
    expect(project().pages).toHaveLength(3);
    expect(project().pages[2].title).toBe("Extra");
  });
  it("prevents invalid drafts, locked changes, expired checkpoints and stale approvals", async () => {
    connect("review");
    const result = await run("create_checkpoint", { name: "A" });
    expect(await run("list_checkpoints")).toMatchObject({ checkpoints: [] });
    await pending!.decide(true);
    const { checkpointId } = await run("get_change_status", { proposalId: result.proposalId });
    setInvalidHtmlDraft("other", true);
    expect(await call("restore_checkpoint", { checkpointId })).toHaveProperty("error");
    setInvalidHtmlDraft("other", false);
    set([createBlock("heading", { locked: true })]);
    expect(await call("restore_checkpoint", { checkpointId })).toHaveProperty("error");
    set([createBlock("heading")]);
    await run("restore_checkpoint", { checkpointId });
    editor().setCustomCss("/* keep */");
    await pending!.decide(true);
    expect(editor().customCss).toBe("/* keep */");
    expect(editor().blocks).toHaveLength(1);
  });
  it("caps memory by evicting the oldest checkpoints", async () => {
    const point = await run("create_checkpoint", { name: "First" });
    for (let i = 0; i < 9; i++) await run("create_checkpoint", { name: "Repeated label" });
    expect((await run("list_checkpoints")).checkpoints).toHaveLength(8);
    expect(await call("compare_checkpoint", { checkpointId: point.checkpointId })).toHaveProperty("error");
  });
  it("never undoes a restored widget definition out from under a new instance on another page", async () => {
    const type = "custom-note";
    const widget = { type, label: "Note", props: { title: { type: "text", label: "Title", default: "Note" } },
      parts: [{ tag: "p", textProp: "title" }] };
    await run("create_widget_type", { widget });
    const { checkpointId } = await run("create_checkpoint", { name: "Has note definition" });
    await run("delete_widget_type", { type });
    await run("restore_checkpoint", { checkpointId });
    const previous = project().pages[1].blocks;
    project().updatePage("other", { blocks: [createBlock(type)] });
    expect(await call("undo")).toHaveProperty("error");
    expect(project().settings.widgetTypes?.[0].type).toBe(type);
    project().updatePage("other", { blocks: previous });
    await run("undo");
    expect(project().settings.widgetTypes).toHaveLength(0);
  });
});
