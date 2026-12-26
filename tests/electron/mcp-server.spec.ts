import { test, expect } from "@playwright/test";
import { z } from "zod";
import { unzipSync } from "fflate";
import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { createServer } from "node:net";
import { once } from "node:events";
import os from "node:os";
import path from "node:path";
import { inspectAmgArchive } from "./archiveAssertions";
import { queueNativeDialogs, type AmagonHarness } from "./electronHarness";
import { launchPortableEditor, stopPortableEditor } from "./portableEditorHarness";
import { closeProjectThroughUi, createProjectThroughUi, openProjectThroughUi, settleEditor } from "./projectUi";
import { recipes } from "../../src/shared/editor/recipes";
import { allEditorTools } from "../../src/shared/editor/tools";

// Keep ephemeral test tokens out of Playwright traces and the user's clipboard.
test.use({ trace: "off" });

async function localPort() {
  const socket = createServer();
  socket.listen(0, "127.0.0.1");
  await once(socket, "listening");
  const addr = socket.address();
  socket.close();
  await once(socket, "close");
  if (!addr || typeof addr === "string") throw new Error("No loopback port");
  return String(addr.port);
}

function reader(client: Client) {
  return async (name: string, args: Record<string, unknown> = {}) => {
    const result = await client.callTool({ name, arguments: args });
    if (result.isError) throw new Error(JSON.stringify(result.content));
    return z.record(z.string(), z.unknown()).parse(result.structuredContent);
  };
}

async function fixture(harness: AmagonHarness) {
  const { app, page } = harness;
  const clients: Client[] = [];
  const port = await localPort();
  const url = new URL("http://127.0.0.1:" + port + "/mcp");
  const settings = page.locator(".settings-dialog");
  async function start() {
    await settings.getByLabel("Local port").fill(port);
    await settings.getByRole("button", { name: "Start sharing" }).click();
    await expect(settings.getByText(url.href, { exact: true })).toBeVisible();
    await settings.getByRole("button", { name: "Copy JSON config" }).click();
    await expect(settings.getByRole("status")).toContainText("Copied");
    const token = await app.evaluate(() => JSON.parse(String(Reflect.get(globalThis, "mcpClipboard"))).mcpServers.amagon.headers.Authorization as string);
    const client = new Client({ name: "amagon-e2e", version: "1" });
    clients.push(client);
    await client.connect(new StreamableHTTPClientTransport(url, { requestInit: { headers: { Authorization: token } } }));
    return { client, token };
  }
  async function compact(token: string) {
    const endpoint = new URL(url.href + "/compact");
    await settings.getByLabel(/Copy compact configuration/).check();
    await expect(settings.getByText(endpoint.href, { exact: true })).toBeVisible();
    await settings.getByRole("button", { name: "Copy JSON config" }).click();
    // Only return the URL to the test. Keep the actual content inside this disposable Electron process.
    await expect.poll(() => app.evaluate(() => JSON.parse(String(Reflect.get(globalThis, "mcpClipboard"))).mcpServers.amagon.url))
      .toBe(endpoint.href);
    await settings.getByRole("button", { name: "Copy Codex config" }).click();
    await expect.poll(() => app.evaluate((_, url) => String(Reflect.get(globalThis, "mcpClipboard")).includes('url = "' + url + '"'), endpoint.href))
      .toBe(true);
    await settings.getByLabel(/Copy compact configuration/).uncheck();
    const client = new Client({ name: "compact-e2e", version: "1" });
    clients.push(client);
    await client.connect(new StreamableHTTPClientTransport(endpoint, { requestInit: { headers: { Authorization: token } } }));
    return client;
  }
  await app.evaluate(({ clipboard }) => {
    clipboard.writeText = async (value: string) => { Reflect.set(globalThis, "mcpClipboard", value); };
  });
  return { app, page, clients, url, settings, start, compact };
}

test("share only the open project, review native changes and revoke access", async ({}, testInfo) => {
  test.setTimeout(240000);
  const root = await mkdtemp(path.join(os.tmpdir(), "amagon-mcp-"));
  const site = path.join(root, "live.amg");
  const harness = await launchPortableEditor(root);
  const { app, page, clients, url, settings, start } = await fixture(harness);
  try {
    await expect(page.getByRole("button", { name: /New Project/ })).toBeVisible();
    await page.screenshot({ path: testInfo.outputPath("welcome.png"), scale: "css" });
    await createProjectThroughUi({ harness, filePath: site, name: "Design Studio" });
    expect(await page.evaluate(() => "ai" in window.api)).toBe(false);
    expect(await page.evaluate(() => window.api.mcp.status())).toEqual({ running: false });
    await page.getByTitle("Global Settings", { exact: true }).click();
    await settings.getByRole("button", { name: "MCP Server" }).click();
    await expect(settings.getByRole("radio", { name: /Read only/ })).toBeChecked();
    await page.screenshot({ path: testInfo.outputPath("sharing.png"), scale: "css" });
    const initial = await start();
    expect((await initial.client.listTools()).tools.every(tool => tool.annotations?.readOnlyHint)).toBe(true);
    expect((await fetch(url)).status).toBe(401);
    expect((await fetch(url, { headers: { Authorization: initial.token, Origin: "https://example.org" } })).status).toBe(403);
    await initial.client.close();
    await settings.getByRole("button", { name: "Stop sharing" }).click();
    await settings.getByRole("radio", { name: /Review edits/ }).check();
    const { client } = await start();
    expect((await fetch(url, { headers: { Authorization: initial.token } })).status).toBe(401);
    await page.screenshot({ path: testInfo.outputPath("running.png"), scale: "css" });
    await settings.getByRole("button", { name: "Done" }).click();
    await expect(page.locator(".mcp-indicator")).toBeVisible();
    const read = reader(client);
    const project = await read("get_project");
    expect(project.name).toBe("Design Studio");
    expect(project.mode).toBe("review");
    const { revision } = project;
    expect((await read("list_block_types")).types).toContainEqual(expect.objectContaining({ type: "heading", editable: true }));
    expect((await read("get_block_schema", { type: "heading" })).defaultProps).toHaveProperty("level", 2);
    const batch = [
      { op: "add", type: "container", ref: "parent" },
      { op: "add", type: "heading", parentId: "$parent", props: { text: "Pricing" } },
    ];
    const pending = await read("edit_blocks", { revision, changes: batch });
    expect(pending.status).toBe("pending");
    expect(JSON.stringify(await read("get_blocks"))).not.toContain("Pricing");
    let reviewCount = 0;
    const accept = async () => {
      await page.getByRole("button", { name: "Review changes" }).click();
      await expect(page.locator(".mcp-review .monaco-diff-editor")).toBeVisible();
      if (reviewCount++ === 0) {
        await expect(page.locator(".mcp-summary")).toContainText("Pricing");
        await page.screenshot({ path: testInfo.outputPath("review.png"), scale: "css" });
      }
      await page.locator(".mcp-review .settings-btn-primary").click();
    };
    await accept();
    const outcome = await read("get_change_status", { proposalId: pending.proposalId });
    expect(outcome.status).toBe("applied");
    expect(JSON.stringify(await read("get_blocks"))).toContain("Pricing");
    expect((await read("get_page_html")).html).toContain("Pricing");
    expect((await client.callTool({ name: "add_block", arguments: { revision, type: "heading" } })).isError).toBe(true);
    const [containerId, headingId] = z.array(z.string()).min(2).parse(outcome.added);
    await read("select_block", { id: headingId, revision: outcome.revision });
    expect((await read("get_selection")).path).toEqual([containerId, headingId]);
    const remove = await read("remove_block", { id: containerId, revision: outcome.revision });
    await page.getByRole("button", { name: "Reject", exact: true }).click();
    expect((await read("get_change_status", { proposalId: remove.proposalId })).status).toBe("rejected");
    for (const viewport of ["desktop", "mobile"]) {
      const preview = await client.callTool({ name: "capture_preview", arguments: { viewport } });
      const item = preview.content[0];
      if (item.type !== "image") throw new Error(JSON.stringify(item));
      const bytes = Buffer.from(item.data, "base64");
      expect(bytes.readUInt32BE(16)).toBeGreaterThanOrEqual(viewport === "desktop" ? 1366 : 390);
      await testInfo.attach(viewport, { body: bytes, contentType: "image/png" });
      await writeFile(testInfo.outputPath(viewport + ".png"), bytes);
    }
    await read("undo", { revision: outcome.revision });
    await accept();
    expect(JSON.stringify(await read("get_blocks"))).not.toContain("Pricing");
    const apply = async (name: string, args: Record<string, unknown> = {}) => {
      const { revision } = await read("get_project");
      const { proposalId } = await read(name, { revision, ...args });
      await accept();
      await expect.poll(async () => (await read("get_change_status", { proposalId })).status).toBe("applied");
    };
    await apply("redo");
    await apply("update_block", { id: headingId, props: { text: "Pricing plans" } });
    await apply("move_block", { id: headingId, parentId: null, index: 0 });
    expect((await read("get_blocks", { limit: 1 })).blocks).toEqual([
      expect.objectContaining({ id: headingId, props: expect.objectContaining({ text: "Pricing plans" }) }),
    ]);
    await apply("update_theme", { colors: { primary: "#3355aa" } });
    await apply("update_css", { css: "h2 { letter-spacing: 2px }" });
    expect(await read("get_theme")).toMatchObject({
      customCss: "h2 { letter-spacing: 2px }", theme: { colors: { primary: "#3355aa" } },
    });
    const picture = path.join(root, "cover.png");
    await writeFile(picture, Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=", "base64"));
    await queueNativeDialogs(app, { opens: [[picture]] });
    await apply("import_asset", { kind: "images" });
    expect((await read("list_assets")).items).toContain("assets/cover.png");
    await apply("add_block", { type: "image", props: { src: "assets/cover.png", alt: "Cover" } });
    expect((await read("get_page_html")).html).toContain("assets/cover.png");
    const validation = await read("validate_project");
    expect(JSON.stringify(validation.findings)).not.toMatch(/asset|Invalid field/i);
    await apply("export_project");
    await expect(page.locator(".export-modal")).toBeVisible();
    await page.locator(".export-close-btn").click();
    await apply("create_page", { title: "News", slug: "news" });
    expect((await read("list_pages")).items).toContainEqual(expect.objectContaining({ slug: "news" }));
    expect(JSON.stringify(await read("get_blocks", { pageId: project.currentPageId }))).toContain("Pricing");
    await page.getByRole("button", { name: "Save project", exact: true }).click();
    await expect.poll(async () => (await inspectAmgArchive(site, "mcp-site.json")).paths).toContain("assets/cover.png");
    const saved = (await inspectAmgArchive(site, "mcp-site.json")).projectText;
    for (const expected of ["Pricing plans", "#3355aa", "letter-spacing: 2px", "assets/cover.png", "News"]) {
      expect(saved).toContain(expected);
    }
    expect(saved).not.toMatch(/app-media:|Authorization|Bearer /);
    await closeProjectThroughUi(harness);
    expect(await page.evaluate(() => window.api.mcp.status())).toEqual({ running: false });
    await expect(fetch(url)).rejects.toThrow();
    await openProjectThroughUi({ harness, filePath: site });
    await page.locator('[data-tutorial="sidebar-tab-pages"]').click();
    const news = page.getByRole("button", { name: "Open News", exact: true });
    await news.click();
    await expect(news).toHaveAttribute("aria-current", "page");
    await expect(page.getByText("Saved", { exact: true })).toBeVisible();
    expect(await page.evaluate(() => window.api.mcp.status())).toEqual({ running: false });
    await page.getByTitle("Global Settings", { exact: true }).click();
    await settings.getByRole("button", { name: "MCP Server" }).click();
    const reopened = await start();
    const current = await reopened.client.callTool({ name: "get_project", arguments: {} });
    expect(current.structuredContent).toMatchObject({ dirty: false });
    const restored = await reopened.client.callTool({ name: "get_blocks", arguments: { pageId: project.currentPageId } });
    expect(JSON.stringify(restored.structuredContent)).toContain("Pricing plans");
    expect(JSON.stringify(restored.structuredContent)).toContain("assets/cover.png");
    await settings.getByRole("button", { name: "Stop sharing" }).click();
    await settings.getByRole("button", { name: "Done" }).click();
    await closeProjectThroughUi(harness);
    expect(harness.pageErrors).toEqual([]);
  } finally {
    for (const client of clients) await client.close();
    await stopPortableEditor(harness);
    await rm(root, { recursive: true, force: true });
  }
});

test("YOLO applies validated edits without a review and resets to read only after sharing stops", async ({}, info) => {
  const root = await mkdtemp(path.join(os.tmpdir(), "amagon-yolo-"));
  const site = path.join(root, "automatic.amg");
  const harness = await launchPortableEditor(root);
  const { page, clients, settings, start, url } = await fixture(harness);
  try {
    await createProjectThroughUi({ harness, filePath: site, name: "Design Studio" });
    await page.getByTitle("Global Settings", { exact: true }).click();
    await settings.getByRole("button", { name: "MCP Server" }).click();
    await expect(settings.getByRole("radio", { name: /Read only/ })).toBeChecked();
    await settings.getByRole("radio", { name: /YOLO mode/ }).check();
    await expect(settings.getByRole("button", { name: "Start sharing in YOLO mode" })).toBeVisible();
    await page.screenshot({ path: info.outputPath("yolo-settings.png"), scale: "css", animations: "disabled" });
    const { client, token } = await start();
    expect(client.getInstructions()).toContain("YOLO mode");
    await expect(settings.getByText(/apply immediately without review/)).toBeVisible();
    await settings.getByRole("button", { name: "Done" }).click();
    const indicator = page.locator(".mcp-indicator");
    await expect(indicator).toContainText("YOLO mode");
    const read = reader(client);
    const project = await read("get_project");
    expect(project.mode).toBe("yolo");
    const edit = await read("edit_blocks", { revision: project.revision, changes: [
      { op: "add", type: "container", ref: "box" },
      { op: "add", type: "heading", parentId: "$box", props: { text: "Studio news" } },
    ] });
    expect(edit).toMatchObject({ status: "applied", added: [expect.any(String), expect.any(String)] });
    expect(edit.revision).not.toBe(project.revision);
    expect(await read("get_change_status", { proposalId: edit.proposalId })).toMatchObject({ status: "applied", revision: edit.revision });
    await expect(page.locator(".canvas-iframe").contentFrame().getByText("Studio news")).toBeVisible();
    await expect(page.locator(".mcp-prompt, .mcp-review")).toHaveCount(0);
    expect((await client.callTool({ name: "undo", arguments: { revision: project.revision } })).isError).toBe(true);
    expect((await client.callTool({ name: "add_block", arguments: { type: "raw-html", revision: edit.revision } })).isError).toBe(true);
    const undo = await read("undo", { revision: edit.revision });
    expect((await read("get_page_html")).html).not.toContain("Studio news");
    const redo = await read("redo", { revision: undo.revision });
    expect((await read("get_page_html")).html).toContain("Studio news");
    const css = await read("update_css", { revision: redo.revision, css: "h2 { color: navy }" });
    expect(css.status).toBe("applied");
    const definition = await read("create_widget_type", { revision: css.revision, widget: {
      type: "custom-hours", label: "Opening hours",
      props: { hours: { type: "text", label: "Hours", default: "Weekdays" } },
      parts: [{ tag: "strong", textProp: "hours" }],
    } });
    expect(definition).toMatchObject({ status: "applied", widgetType: "custom-hours" });
    const instance = await read("add_block", { revision: definition.revision, type: definition.widgetType });
    expect((await read("get_page_html")).html).toContain("Weekdays");
    const palette = await read("create_ui_theme", { revision: instance.revision, name: "Studio", activate: true });
    expect(palette).toMatchObject({ status: "applied", themeId: expect.any(String) });
    expect((await read("get_ui_theme")).activeThemeId).toBe(palette.themeId);
    const picture = path.join(root, "poster.png");
    await writeFile(picture, Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=", "base64"));
    await queueNativeDialogs(harness.app, { opens: [[picture]] });
    const picker = await read("import_asset", { revision: palette.revision, kind: "images" });
    expect(picker.status).toBe("applying");
    await expect.poll(async () => (await read("get_change_status", { proposalId: picker.proposalId })).status).toBe("applied");
    expect((await read("list_assets")).items).toContain("assets/poster.png");
    await expect(page.locator(".mcp-prompt, .mcp-review")).toHaveCount(0);
    await indicator.click();
    await settings.getByRole("button", { name: "Stop sharing" }).click();
    await expect(indicator).toHaveCount(0);
    await expect(settings.getByRole("radio", { name: /Read only/ })).toBeChecked();
    const restarted = await start();
    expect((await fetch(url, { headers: { Authorization: token } })).status).toBe(401);
    expect((await reader(restarted.client)("get_project")).mode).toBe("read");
    expect((await restarted.client.listTools()).tools.every(tool => tool.annotations?.readOnlyHint)).toBe(true);
    await settings.getByRole("button", { name: "Stop sharing" }).click();
    // Stopping without leaving Settings must also clear the automatic access choice.
    await settings.getByRole("radio", { name: /YOLO mode/ }).check();
    await start();
    await settings.getByRole("button", { name: "Stop sharing" }).click();
    await expect(settings.getByRole("radio", { name: /Read only/ })).toBeChecked();
    await settings.getByRole("button", { name: "Done" }).click();
    await closeProjectThroughUi(harness);
    expect(harness.pageErrors).toEqual([]);
  } finally {
    for (const client of clients) await client.close();
    await stopPortableEditor(harness);
    await rm(root, { recursive: true, force: true });
  }
});

test("build, save and export a site over MCP with all file dialogs blocked", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "amagon-mcp-files-"));
  const site = path.join(root, "example.amg");
  const harness = await launchPortableEditor(root);
  const { app, page, clients, settings, start } = await fixture(harness);
  try {
    // Bootstrap only the shared project. From here all site operations go over HTTP.
    await createProjectThroughUi({ harness, filePath: site, name: "Site Demo" });
    await app.evaluate(({ app, dialog }, folder) => {
      app.setPath("downloads", folder);
      Reflect.set(globalThis, "mcpFileDialogs", 0);
      const blocked = async (): Promise<never> => {
        Reflect.set(globalThis, "mcpFileDialogs", Number(Reflect.get(globalThis, "mcpFileDialogs")) + 1);
        throw new Error("Unexpected native file dialog");
      };
      dialog.showOpenDialog = blocked;
      dialog.showSaveDialog = blocked;
    }, root);
    await page.getByTitle("Global Settings", { exact: true }).click();
    await settings.getByRole("button", { name: "MCP Server" }).click();
    await settings.getByRole("radio", { name: /YOLO mode/ }).check();
    const { client } = await start();
    await settings.getByRole("button", { name: "Done" }).click();
    const read = reader(client);
    let { revision } = await read("get_project");
    const perform = async (name: string, args: object = {}) => {
      let result = await read(name, { revision, ...args });
      if (result.status === "applying") {
        const { proposalId } = result;
        await expect.poll(async () => {
          result = await read("get_change_status", { proposalId });
          return result.status;
        }).not.toBe("applying");
      }
      expect(result.status, JSON.stringify(result)).toBe("applied");
      revision = result.revision;
      return result;
    };
    const image = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=", "base64");
    const name = "mcp-cover.png";
    const first = await read("import_asset", {
      revision, kind: "images", file: { name, dataBase64: image.subarray(0, 20).toString("base64"), totalBytes: image.length },
    });
    expect(first).toMatchObject({ revision, status: "uploading", nextOffset: 20 });
    const imported = await perform("import_asset", { kind: "images", file: {
      name, dataBase64: image.subarray(20).toString("base64"), offset: first.nextOffset, uploadId: first.uploadId,
    } });
    expect(imported.asset).toBe("assets/mcp-cover.png");
    expect((await read("list_assets")).items).toContain(imported.asset);

    await perform("update_page", { pageTitle: "Astra in Amagon", meta: { description: "An MCP demo" } });
    await perform("update_css", { css: ".tablet-probe{display:none}@media(width:768px){.tablet-probe{display:block}}" });
    const blocks = z.array(z.object({ id: z.string() })).parse((await read("get_blocks", { outline: true })).blocks);
    await perform("edit_blocks", { changes: [
      ...blocks.map(block => ({ op: "remove", id: block.id })),
      { op: "add", type: "heading", props: { level: 1, text: "Meet Astra" } },
      { op: "add", type: "paragraph", classes: ["tablet-probe"], props: { text: "Tablet" } },
      { op: "add", type: "image", props: { src: imported.asset, alt: "Astra" } },
    ] });
    expect((await read("validate_project")).valid).toBe(true);
    expect((await read("test_page", { viewport: "mobile", steps: [
      { action: "assert_text", selector: "h1", text: "Meet Astra" },
      { action: "assert_visible", selector: "img" },
      { action: "assert_hidden", selector: ".tablet-probe" },
    ] })).passed).toBe(true);
    expect((await read("test_page", { viewport: "tablet", steps: [
      { action: "assert_visible", selector: ".tablet-probe" },
    ] })).passed).toBe(true);
    expect(await perform("save_project")).toMatchObject({ saved: true, dirty: false });
    expect((await read("get_project")).dirty).toBe(false);
    const archive = await inspectAmgArchive(site, "dialog-free-site.json");
    expect(archive.paths).toContain(imported.asset);
    expect(archive.projectText).toContain("Astra in Amagon");
    expect(archive.projectText).toContain("An MCP demo");

    const download = async (mode: "single" | "multi") => {
      const result = await perform("export_project", { mode });
      const receipt = z.object({ destination: z.literal("downloads"), fileName: z.string(), bytes: z.number() }).parse(result.export);
      expect(receipt.fileName).toBe(path.basename(receipt.fileName));
      expect(JSON.stringify(result)).not.toContain(root);
      const content = await readFile(path.join(root, receipt.fileName));
      expect(content.byteLength).toBe(receipt.bytes);
      return content;
    };
    const html = (await download("single")).toString();
    expect(html).toContain("<title>Astra in Amagon</title>");
    expect(html).toContain('name="description" content="An MCP demo"');
    expect(html).toContain("data:image/png;base64," + image.toString("base64"));
    expect(html).toContain("data:font/woff2;base64,");
    expect(html).not.toContain("../fonts/bootstrap-icons.");
    expect(html).not.toContain("app-media:");
    const files = unzipSync(await download("multi"));
    expect(Buffer.from(files["index.html"]).toString()).toContain("./assets/mcp-cover.png");
    expect(Buffer.from(files["assets/mcp-cover.png"])).toEqual(image);
    expect(files["styles.css"]).toBeDefined();
    expect(await app.evaluate(() => Reflect.get(globalThis, "mcpFileDialogs"))).toBe(0);
    await expect(page.locator(".export-overlay,.mcp-prompt")).toHaveCount(0);
    expect(harness.pageErrors).toEqual([]);
  } finally {
    for (const client of clients) await client.close();
    await stopPortableEditor(harness);
    await rm(root, { recursive: true, force: true });
  }
});

test("review project widget types and app-wide palettes independently through MCP", async ({}, testInfo) => {
  test.setTimeout(240000);
  const root = await mkdtemp(path.join(os.tmpdir(), "amagon-mcp-design-"));
  const site = path.join(root, "studio.amg");
  const harness = await launchPortableEditor(root);
  const { page, clients, settings, start } = await fixture(harness);
  try {
    await createProjectThroughUi({ harness, filePath: site, name: "Design tools" });
    await page.getByTitle("Global Settings", { exact: true }).click();
    await settings.getByRole("button", { name: "MCP Server" }).click();
    await settings.getByRole("radio", { name: /Review edits/ }).check();
    const { client } = await start();
    await settings.getByRole("button", { name: "Done", exact: true }).click();
    const read = reader(client);
    const apply = async (name: string, args: Record<string, unknown>) => {
      const { revision } = await read("get_project");
      const { proposalId } = await read(name, { revision, ...args });
      await page.getByRole("button", { name: "Review changes" }).click();
      await expect(page.locator(".mcp-review .monaco-diff-editor")).toBeVisible();
      if (name === "create_ui_theme") {
        await expect(page.locator(".mcp-theme-preview")).toHaveCount(2);
        await expect(page.locator(".mcp-summary")).toContainText("across all projects");
        await page.screenshot({ path: testInfo.outputPath("review-ui-theme.png"), scale: "css" });
      }
      if (name === "create_widget_type") {
        const preview = page.frameLocator(".mcp-widget-preview iframe");
        await expect(preview.locator(".featured-story h2")).toHaveText("Night market");
        await expect(page.locator('.widget-item[aria-label="Spotlight"]')).toHaveCount(0);
        await page.screenshot({ path: testInfo.outputPath("review-widget.png"), scale: "css" });
      }
      await page.locator(".mcp-review .settings-btn-primary").click();
      await expect.poll(async () => (await read("get_change_status", { proposalId })).status).toBe("applied");
      return read("get_change_status", { proposalId });
    };
    const siteTheme = (await read("get_theme")).theme;
    const oldMode = (await read("list_ui_themes")).mode;
    const theme = await apply("create_ui_theme", {
      name: "Orchid", baseThemeId: "classic", activate: true,
      light: { accent: "#7330aa" }, dark: { accent: "#dbadef", bgPrimary: "#20142d" },
    });
    const mode = oldMode === "dark" ? "light" : "dark";
    await apply("set_ui_mode", { mode });
    await expect(page.locator("body")).toHaveCSS("color-scheme", mode);
    await apply("update_ui_theme", { themeId: theme.themeId, dark: { syntaxTag: "#ee9cf7" } });
    await apply("apply_ui_theme", { themeId: theme.themeId, mode: oldMode });
    expect(await read("get_ui_theme")).toMatchObject({
      activeThemeId: theme.themeId, mode: oldMode, theme: { name: "Orchid", dark: { syntaxTag: "#ee9cf7" } },
    });
    expect(await page.evaluate(() => window.api.app.getSettings())).toMatchObject({
      success: true, settings: { appColorTheme: theme.themeId, theme: oldMode,
        customAppThemes: [expect.objectContaining({ name: "Orchid", dark: expect.objectContaining({ syntaxTag: "#ee9cf7" }) })] },
    });
    expect((await read("get_theme")).theme).toEqual(siteTheme);
    expect((await read("get_project")).dirty).toBe(false);

    const widget = {
      type: "custom-spotlight", label: "Spotlight", classes: ["featured-story"],
      styles: { padding: "24px", borderRadius: "16px", backgroundColor: "var(--theme-surface)", border: "1px solid var(--theme-border)" },
      props: {
        headline: { type: "text", label: "Story headline", default: "Night market" },
        detail: { type: "textarea", label: "Description", default: "Local makers, live music and late bites at the riverfront." },
        accent: { type: "color", label: "Accent", default: "#7330aa" },
      },
      parts: [
        { tag: "small", text: "CITY GUIDE", colorProp: "accent", styles: { letterSpacing: "0.15em", fontWeight: "700" } },
        { tag: "h2", textProp: "headline", styles: { marginTop: "8px" } },
        { tag: "p", textProp: "detail", styles: { marginBottom: "0" } },
      ],
    };
    await apply("create_widget_type", { widget });
    await page.locator('[data-tutorial="sidebar-tab-widgets"]').click();
    await page.getByPlaceholder("Search widgets...").fill("Spotlight");
    await expect(page.locator('.widget-item[aria-label="Spotlight"]')).toBeVisible();
    expect((await read("get_block_schema", { type: widget.type })).widget).toEqual(widget);
    const placed = await apply("add_block", { type: widget.type, props: { headline: "Latest story" }, index: 0 });
    const [id] = z.array(z.string()).parse(placed.added);
    await read("select_block", { revision: placed.revision, id });
    const inspector = page.locator(".inspector");
    await inspector.getByRole("textbox", { name: "Story headline", exact: true }).fill("From the inspector");
    const canvas = page.frameLocator(".canvas-iframe");
    await expect(canvas.locator(".featured-story h2")).toHaveText("From the inspector");
    await apply("update_widget_type", { widget: { ...widget, parts: widget.parts.map(p => p.tag === "h2" ? { ...p, tag: "h3" } : p) } });
    await expect(canvas.locator(".featured-story h3")).toHaveText("From the inspector");
    await page.screenshot({ path: testInfo.outputPath("custom-widget.png") });
    expect(await read("test_page", { viewport: "mobile", steps: [
      { action: "assert_text", selector: ".featured-story h3", text: "From the inspector" },
    ] })).toMatchObject({ passed: true });
    expect((await client.callTool({ name: "delete_widget_type", arguments: { type: widget.type, revision: (await read("get_project")).revision } })).isError).toBe(true);
    await page.getByRole("button", { name: "Save project", exact: true }).click();
    await expect.poll(async () => (await inspectAmgArchive(site, "widget.json")).projectText).toContain("From the inspector");
    const saved = (await inspectAmgArchive(site, "widget.json")).projectText;
    expect(saved).toContain("custom-spotlight");
    expect(saved).not.toMatch(/Orchid|#dbadef|customAppThemes/);
    await closeProjectThroughUi(harness);
    await openProjectThroughUi({ harness, filePath: site });
    await expect(canvas.locator(".featured-story h3")).toHaveText("From the inspector");
    await page.getByRole("button", { name: "Export project", exact: true }).click();
    await queueNativeDialogs(harness.app, { opens: [[root]] });
    await page.locator(".export-modal").getByRole("button", { name: "Export", exact: true }).click();
    await expect(page.getByText("Export complete", { exact: true })).toBeVisible();
    const html = await readFile(path.join(root, "Design tools", "index.html"), "utf8");
    expect(html).toContain("From the inspector");
    expect(html).toContain("CITY GUIDE");
    expect(html).not.toMatch(/data-widget-props|data-widget-part|custom-spotlight|customAppThemes|#dbadef/);
    await page.locator(".export-modal").getByRole("button", { name: "Close", exact: true }).click();
    await page.getByTitle("Global Settings", { exact: true }).click();
    await settings.getByRole("button", { name: "Appearance" }).click();
    await expect(settings.getByRole("button", { name: "Orchid", exact: true })).toBeVisible();
    expect(harness.pageErrors).toEqual([]);
  } finally {
    for (const client of clients) await client.close();
    await stopPortableEditor(harness);
    await rm(root, { recursive: true, force: true });
  }
});

test("manual code editors work offline and a Tailwind preview uses local CSS", async ({}, testInfo) => {
  test.setTimeout(180000);
  const root = await mkdtemp(path.join(os.tmpdir(), "amagon-mcp-offline-"));
  const site = path.join(root, "offline.amg");
  const harness = await launchPortableEditor(root);
  const { app, page, clients, url, settings, start } = await fixture(harness);
  const network: string[] = [];
  page.on("request", req => {
    if (/^https?:/i.test(req.url())) network.push(new URL(req.url()).origin);
  });
  try {
    await queueNativeDialogs(app, { saves: [site] });
    await page.getByRole("button", { name: /New Project/ }).click();
    await page.getByLabel("Project Name").fill("Field Notes");
    await page.locator('input[name="framework"][value="tailwind"]').check();
    await page.getByRole("button", { name: "Create Project" }).click();
    await settleEditor(harness);
    const canvas = page.frameLocator(".canvas-iframe");
    await canvas.getByRole("heading", { name: "Welcome to Field Notes" }).click();
    await page.getByRole("searchbox", { name: "Search widget settings" }).fill("Event Actions");
    await page.getByRole("button", { name: "Add Event" }).click();
    await page.getByRole("button", { name: "On Click", exact: true }).click();
    const modal = page.locator(".event-editor-modal");
    await expect(modal.locator(".monaco-editor")).toBeVisible();
    await modal.locator(".monaco-editor .view-lines").click();
    await page.keyboard.press("Control+A");
    await page.keyboard.insertText("this.classList.toggle('highlight')");
    await modal.getByRole("button", { name: "Save", exact: true }).click();
    await expect(page.getByTitle("Edit code", { exact: true })).toBeVisible();

    await page.getByTitle("Theme Editor", { exact: true }).click();
    await page.getByRole("button", { name: "Custom CSS", exact: true }).click();
    await page.getByTitle("Add CSS file", { exact: true }).click();
    const stylesheet = page.locator(".css-manager-editor-body .monaco-editor");
    await expect(stylesheet).toBeVisible();
    await stylesheet.locator(".view-lines").click();
    await page.keyboard.insertText("h1 { color: #2563eb }");
    await page.getByRole("button", { name: "Done", exact: true }).click();
    expect(network.filter(origin => /monaco|jsdelivr|unpkg/i.test(origin))).toEqual([]);
    await page.getByRole("button", { name: "Save project", exact: true }).click();
    await expect(page.getByText("Saved", { exact: true })).toBeVisible();
    const saved = (await inspectAmgArchive(site, "manual.css-and-js.json")).projectText;
    expect(saved).toContain("classList.toggle");
    expect(saved).toContain("#2563eb");

    await page.getByTitle("Global Settings", { exact: true }).click();
    await settings.getByRole("button", { name: "MCP Server" }).click();
    const { client } = await start();
    await settings.getByRole("button", { name: "Done", exact: true }).click();
    const snapshot = await client.callTool({ name: "capture_preview", arguments: { viewport: "tablet" } });
    const image = snapshot.content[0];
    if (image.type !== "image") throw new Error(JSON.stringify(image));
    const bytes = Buffer.from(image.data, "base64");
    expect(bytes.readUInt32BE(16)).toBeGreaterThanOrEqual(768);
    await writeFile(testInfo.outputPath("tailwind.png"), bytes);
    await expect(page.locator(".mcp-indicator")).toContainText("Read only");
    // The click handler saved in the document must not execute in a test.
    expect(await reader(client)("test_page", { steps: [
      { action: "click", selector: "h1", index: 0 },
      { action: "assert_count", selector: ".highlight", count: 0 },
    ] })).toMatchObject({ passed: true });
    await page.reload();
    await expect(fetch(url)).rejects.toThrow();
    expect(await page.evaluate(() => window.api.mcp.status())).toEqual({ running: false });
    expect(harness.pageErrors).toEqual([]);
  } finally {
    for (const client of clients) await client.close();
    await stopPortableEditor(harness);
    await rm(root, { recursive: true, force: true });
  }
});

test("review changes across pages and test a journey in an isolated browser", async ({}, testInfo) => {
  test.setTimeout(180000);
  const root = await mkdtemp(path.join(os.tmpdir(), "amagon-mcp-browser-"));
  const site = path.join(root, "guide.amg");
  const harness = await launchPortableEditor(root);
  const { app, page, clients, settings, start } = await fixture(harness);
  try {
    await createProjectThroughUi({ harness, filePath: site, name: "Field guide" });
    await page.getByTitle("Global Settings", { exact: true }).click();
    await settings.getByRole("button", { name: "MCP Server" }).click();
    await settings.getByRole("radio", { name: /Review edits/ }).check();
    const { client } = await start();
    await settings.getByRole("button", { name: "Done", exact: true }).click();
    const read = reader(client);
    const apply = async (name: string, args: Record<string, unknown>, pages: string[] = []) => {
      const { revision } = await read("get_project");
      const pending = await read(name, { revision, ...args });
      if (pages.length) expect(pending.pageIds).toEqual(pages);
      await page.getByRole("button", { name: "Review changes" }).click();
      await expect(page.locator(".mcp-review .monaco-diff-editor")).toBeVisible();
      if (pages.length > 1) {
        await expect(page.locator(".mcp-summary")).toContainText("(index)");
        await expect(page.locator(".mcp-summary")).toContainText("(guide)");
      }
      await page.locator(".mcp-review .settings-btn-primary").click();
      const result = await read("get_change_status", { proposalId: pending.proposalId });
      expect(result.status).toBe("applied");
      return result;
    };
    const home = (await read("get_project")).currentPageId as string;
    const initial = await apply("edit_blocks", { changes: [
      { op: "add", type: "container", ref: "banner" },
      { op: "add", type: "heading", parentId: "$banner", classes: ["notice"], props: { text: "Holiday hours" } },
      { op: "add", type: "link", classes: ["to-guide"], props: { href: "guide.html", text: "Read guide" } },
    ] });
    const [banner, heading] = z.array(z.string()).min(2).parse(initial.added);
    await apply("create_page", { title: "Guide", slug: "guide" });
    const guide = (await read("get_project")).currentPageId as string;
    expect(guide).not.toBe(home);
    const component = await apply("create_component", {
      pageId: home, id: banner, name: "Hours", targets: [{ pageId: guide, index: 0 }],
    }, [home, guide]);
    const [copy] = z.array(z.string()).length(1).parse(component.added);
    const { componentId } = component;
    expect((await read("list_components", { componentId })).items).toEqual([
      expect.objectContaining({ id: componentId, name: "Hours", instances: [
        { pageId: home, blockId: banner }, { pageId: guide, blockId: copy },
      ] }),
    ]);
    const revise = (text: string, pages: string[]) =>
      apply("update_block", { id: heading, pageId: home, props: { text } }, pages);
    await revise("Open until eight", [home, guide]);
    expect((await read("get_project")).currentPageId).toBe(guide);
    expect((await read("get_page_html")).html).toContain("Open until eight");
    await apply("detach_component", { id: copy }, [guide]);
    await revise("Open daily", [home]);
    expect((await read("get_page_html")).html).toContain("Open until eight");
    await apply("insert_component", { componentId, replaceId: copy }, [guide]);
    expect((await read("get_page_html")).html).toContain("Open daily");
    await apply("edit_blocks", { changes: [
      { op: "add", type: "input", props: { type: "text", name: "nickname" } },
      { op: "add", type: "select", props: { name: "day", options: ["Sat", "Sun"] } },
      { op: "add", type: "checkbox", props: { name: "attending", label: "Attend" } },
      { op: "add", type: "input", props: { type: "password", name: "private" } },
      { op: "add", type: "newsletter", classes: ["signup"] },
      { op: "add", type: "button", classes: ["blocked"], props: { disabled: true } },
      { op: "add", type: "button", classes: ["covered"], styles: { "pointer-events": "none" } },
      { op: "add", type: "link", classes: ["outside"], props: { href: "https://example.org/", text: "More" } },
    ] });
    const { revision } = await read("get_project");
    const steps = [
      { action: "click", selector: ".to-guide" },
      { action: "assert_page", pageId: guide },
      { action: "assert_no_overflow", selector: "html" },
      { action: "assert_text", selector: ".notice", text: "Open daily" },
      { action: "assert_visible", selector: "input[name=nickname]" },
      { action: "assert_attribute", selector: "input[name=nickname]", attribute: "type", value: "text" },
      { action: "fill", selector: "input[name=nickname]", value: "Ren" },
      { action: "assert_value", selector: "input[name=nickname]", value: "Ren" },
      { action: "select", selector: "select[name=day]", value: "Sun" },
      { action: "assert_value", selector: "select[name=day]", value: "Sun" },
      { action: "click", selector: "input[name=attending]" },
      { action: "assert_count", selector: "input[name=attending]:checked", count: 1 },
      { action: "assert_hidden", selector: ".unavailable" },
    ];
    const result = await client.callTool({ name: "test_page", arguments: { pageId: home, viewport: "mobile", steps, screenshot: true } });
    expect(result.structuredContent).toMatchObject({ passed: true, revision, pageId: guide, steps: expect.any(Array) });
    const screenshot = result.content.find(item => item.type === "image");
    if (screenshot?.type !== "image") throw new Error("Missing browser screenshot");
    await writeFile(testInfo.outputPath("journey.png"), Buffer.from(screenshot.data, "base64"));
    const fresh = await read("test_page", { steps: [
      { action: "assert_value", selector: "input[name=nickname]", value: "" },
      { action: "assert_count", selector: "input[name=attending]:checked", count: 0 },
      { action: "click", selector: ".outside" },
      { action: "click", selector: ".should-never-run" },
    ] });
    expect(fresh).toMatchObject({ passed: false, failedStep: 3, pageId: guide });
    expect(fresh.steps).toHaveLength(3);
    expect(JSON.stringify(fresh)).not.toContain("example.org");
    expect(await read("test_page", { steps: [
      { action: "fill", selector: "input[name=private]", value: "ignored" },
    ] })).toMatchObject({ passed: false, failedStep: 1 });
    for (const [selector, reason] of [
      [".signup button[type=submit]", "form submission"],
      [".blocked", "disabled"],
      [".covered", "covers this control"],
      [":invalid-amagon-selector()", "Invalid CSS selector"],
      ["input", "several elements"],
    ]) {
      const denied = await read("test_page", { steps: [{ action: "click", selector }] });
      expect(denied.steps, selector).toMatchObject([{ passed: false, message: expect.stringContaining(reason) }]);
    }
    expect(await read("get_project")).toMatchObject({ revision, currentPageId: guide });
    const windows = () => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().length);
    expect(await windows()).toBe(1);

    // Stop an assertion while it is polling. Destroy the hidden window and
    // never send the requested screenshot to the now-revoked client.
    const inFlight = client.callTool({ name: "test_page", arguments: { screenshot: true, steps: [
      { action: "assert_visible", selector: ".does-not-exist" },
    ] } }).then(reply => reply.isError === true && reply.content.every(item => item.type !== "image"), () => true);
    await expect.poll(windows, { intervals: [25, 50, 100] }).toBe(2);
    await page.evaluate(() => window.api.mcp.stop());
    await expect.poll(windows).toBe(1);
    expect(await inFlight).toBe(true);
    expect(await page.evaluate(() => window.api.mcp.status())).toEqual({ running: false });
    expect(harness.pageErrors).toEqual([]);
  } finally {
    for (const client of clients) await client.close();
    await stopPortableEditor(harness);
    await rm(root, { recursive: true, force: true });
  }
});

const demo = {
  title: "Orbit", description: "Keep every project in view.", action: "Explore features",
  items: ["Plan", "Meet", "Review"].map(title => ({ title, text: "Make room to " + title.toLowerCase() + "." })),
  preset: "cobalt", replaceStarter: true,
};

async function compactCommands(client: Client) {
  const call = reader(client);
  const read = (operation: string, args: object = {}) => call("read", { operation, args });
  let { revision } = await call("get_project");
  const edit = async (operation: string, args: object = {}) => {
    let result = await call("edit", { operation, args, revision });
    if (result.status === "applying") {
      const { proposalId } = result;
      await expect.poll(async () => {
        result = await call("get_change_status", { proposalId });
        return result.status;
      }).not.toBe("applying");
    }
    expect(result.status, JSON.stringify(result)).toBe("applied");
    revision = result.revision;
    return result;
  };
  return { call, read, edit };
}

test("compact discovery shares approvals, revisions and revocation with the original client", async ({}, testInfo) => {
  const root = await mkdtemp(path.join(os.tmpdir(), "amagon-compact-review-"));
  const harness = await launchPortableEditor(root);
  const { clients, settings, start, compact, page, url } = await fixture(harness);
  try {
    await createProjectThroughUi({ harness, filePath: path.join(root, "review.amg"), name: "Orbit" });
    await page.getByTitle("Global Settings", { exact: true }).click();
    await settings.getByRole("button", { name: "MCP Server" }).click();
    const first = await start();
    const viewer = await compact(first.token);
    expect((await viewer.listTools()).tools).toHaveLength(6);
    expect((await viewer.listResources()).resources.every(r => r.name !== "landing")).toBe(true);
    expect((await viewer.callTool({ name: "discover", arguments: { operation: "save_project" } })).isError).toBe(true);
    await settings.getByRole("button", { name: "Stop sharing" }).click();
    await settings.getByRole("radio", { name: /Review edits/ }).check();
    const { client, token } = await start();
    const second = await compact(token);
    await expect(page.locator(".mcp-compact")).toBeVisible();
    await page.screenshot({ path: testInfo.outputPath("compact-sharing.png"), scale: "css" });
    await settings.getByRole("button", { name: "Done" }).click();
    expect((await fetch(url.href + "/compact", { headers: { Authorization: first.token } })).status).toBe(401);
    expect((await client.listTools()).tools).toHaveLength(42);
    expect((await second.listTools()).tools).toHaveLength(8);
    const classic = reader(client);
    const read = reader(second);
    const { revision } = await classic("get_project");
    const firstCompact = await read("get_project");
    expect(firstCompact).toMatchObject({ revision: expect.stringMatching(/^@r/), starter: "welcome" });
    // A compact client can still use an unabridged revision from a standard client.
    const pending = await read("edit", { operation: "create_landing_page", revision, args: demo });
    expect(pending).toMatchObject({ status: "pending", revision: firstCompact.revision });
    expect(await classic("get_change_status", { proposalId: pending.proposalId })).toMatchObject({ status: "pending", revision });
    expect((await classic("get_page_html")).html).toContain("Getting Started");
    await page.getByRole("button", { name: "Review changes" }).click();
    await expect(page.locator(".mcp-summary")).toContainText("Replace welcome and tips only");
    await page.locator(".mcp-review .settings-btn-primary").click();
    const applied = await read("get_change_status", { proposalId: pending.proposalId });
    expect(applied.status).toBe("applied");
    expect(applied.revision).not.toBe(firstCompact.revision);
    expect(await read("get_project")).toMatchObject({ revision: applied.revision });
    const current = (await classic("get_project")).revision;
    expect(current).not.toBe(revision);
    expect(await classic("get_change_status", { proposalId: pending.proposalId })).toMatchObject({ status: "applied", revision: current });
    expect((await classic("get_page_html")).html).toContain('href="#features"');
    for (const stale of [revision, firstCompact.revision]) {
      const invalid = await second.callTool({ name: "edit", arguments: { operation: "undo", revision: stale } });
      expect(invalid.structuredContent).toMatchObject({ code: "stale_revision", revision: applied.revision, changes: expect.any(Array) });
    }
    await page.evaluate(() => window.api.mcp.stop());
    await expect(fetch(url.href + "/compact")).rejects.toThrow();
    expect(harness.pageErrors).toEqual([]);
  } finally {
    for (const client of clients) await client.close();
    await stopPortableEditor(harness);
    await rm(root, { recursive: true, force: true });
  }
});

test("compact visual audits measure responsive columns and isolate a regression before checkpoint restore", async ({}, testInfo) => {
  const root = await mkdtemp(path.join(os.tmpdir(), "amagon-compact-audit-"));
  const harness = await launchPortableEditor(root);
  const { clients, settings, start, compact, page, app } = await fixture(harness);
  try {
    await createProjectThroughUi({ harness, filePath: path.join(root, "audit.amg"), name: "Orbit" });
    await page.getByTitle("Global Settings", { exact: true }).click();
    await settings.getByRole("button", { name: "MCP Server" }).click();
    await settings.getByRole("radio", { name: /YOLO mode/ }).check();
    const { token } = await start();
    const client = await compact(token);
    await settings.getByRole("button", { name: "Done" }).click();
    const { call, read, edit } = await compactCommands(client);
    expect((await call("discover", { recipe: "landing" })).steps).toContainEqual(expect.objectContaining({ tool: "edit" }));
    const { checkpointId } = await edit("create_checkpoint", { name: "Before homepage" });
    const { sectionId } = await edit("create_landing_page", demo);
    const outline = await call("inspect");
    expect((await read("test_page", { viewport: "mobile", steps: [
      { action: "assert_count", selector: "h1", count: 1 }, { action: "assert_text", selector: "h1", text: demo.title },
      { action: "assert_no_overflow", selector: "html" }, { action: "click", selector: 'a[href="#features"]' },
      { action: "assert_page", pageId: outline.page, fragment: "features" },
    ] })).passed).toBe(true);
    const audit = await client.callTool({ name: "visual_audit", arguments: { viewport: "all", theme: "both", screenshot: true } });
    expect(audit.structuredContent).toMatchObject({ passed: true, errors: 0,
      summary: { visible: 6, total: 6, maxOverflowPx: 0, oneH1: true, matchedAnchors: ["#features"] },
      imageFor: { viewport: "mobile", theme: "light" } });
    const shots = audit.content.filter(s => s.type === "image");
    expect(shots).toHaveLength(1);
    await writeFile(testInfo.outputPath("mobile.png"), Buffer.from(shots[0].data, "base64"));
    const reports = z.array(z.object({
      h1: z.literal(1), viewportName: z.string(), overflowPx: z.literal(0), theme: z.string(),
      background: z.string(), color: z.string(), layouts: z.array(z.object({ items: z.number(), columns: z.number() })),
    })).length(6).parse(z.object({ reports: z.unknown() }).parse(audit.structuredContent).reports);
    expect(new Set(reports.map(r => r.background)).size).toBe(2);
    expect(new Set(reports.map(r => r.color)).size).toBe(2);
    for (const r of reports.filter(r => r.viewportName !== "tablet")) {
      expect(r.layouts).toContainEqual({ items: 3, columns: r.viewportName === "desktop" ? 3 : 1 });
    }
    const [{ ref }] = z.array(z.object({ ref: z.string() })).parse((await call("inspect", { query: "Explore features" })).items);
    const crop = await client.callTool({ name: "visual_audit", arguments: { id: ref, theme: "dark", viewport: "desktop", screenshot: true } });
    expect(crop.structuredContent).toMatchObject({ passed: true, imageFor: { viewport: "desktop", theme: "dark" } });
    const shot = crop.content.find(c => c.type === "image");
    if (!shot || shot.type !== "image") throw new Error("Missing control crop");
    const image = Buffer.from(shot.data, "base64");
    expect(image.readUInt32BE(16)).toBeLessThan(1200);
    expect(image.readUInt32BE(20)).toBeLessThan(300);
    await writeFile(testInfo.outputPath("dark-button.png"), image);
    await edit("apply_design_tokens", { preset: "editorial", components: { button: { borderRadius: "19px" } } });
    const heading = z.array(z.object({ heading: z.number().optional(), ref: z.string() })).parse(outline.items)
      .find(item => item.heading === 1)!.ref;
    expect((await call("visual_audit", { id: heading, theme: "dark" })).reports).toMatchObject([{
      computed: { fontFamily: expect.stringContaining("Georgia"), fontWeight: "700" },
    }]);
    expect((await call("visual_audit", { id: ref, theme: "light" })).reports).toMatchObject([{
      computed: { borderRadius: "19px" },
    }]);
    await edit("undo");
    await edit("update_block", { id: heading, props: {
      text: "Discover our latest collection of hand-bound books, prints and illustrated field guides for the new season",
    } });
    expect((await call("visual_audit", { viewport: "mobile", theme: "light", id: heading })).reports)
      .toMatchObject([{ findings: expect.arrayContaining([expect.objectContaining({ code: "long_heading" })]) }]);
    await edit("undo");
    // The dimensions can be correct while the compositor still shows the top
    // of the page. Inspect the pixels from a distinctive block below the fold.
    const panel = await edit("add_block", { type: "paragraph", props: { text: "Scroll target" },
      styles: { height: "1100px", backgroundColor: "#00dd00", color: "#000000" } });
    const [panelId] = z.array(z.string()).parse(panel.added);
    const scrolled = await client.callTool({ name: "visual_audit", arguments: {
      viewport: "mobile", theme: "light", id: panelId, screenshot: true,
    } });
    const frame = scrolled.content.find(c => c.type === "image");
    if (!frame || frame.type !== "image") throw new Error("Missing scrolled preview");
    const green = await app.evaluate(({ nativeImage }, data) => {
      const pixels = nativeImage.createFromBuffer(Buffer.from(data, "base64")).toBitmap();
      let count = 0;
      for (let i = 0; i < pixels.length; i += 4) {
        if (pixels[i] < 32 && pixels[i + 1] > 190 && pixels[i + 2] < 32) count++;
      }
      return count / (pixels.length / 4);
    }, frame.data);
    expect(green).toBeGreaterThan(0.95);
    await edit("undo");
    const added = await edit("add_block", { type: "paragraph", props: { text: "A regression" },
      styles: { width: "1400px", backgroundColor: "#ffffff", color: "#eeeeee" } });
    const [id] = z.array(z.string()).parse(added.added);
    const broken = await call("visual_audit", { viewport: "mobile", theme: "light" });
    expect(broken.passed).toBe(false);
    expect(broken.reports).toMatchObject([{ findings: expect.arrayContaining([
      expect.objectContaining({ code: "contrast", id }), expect.objectContaining({ code: "overflow" }),
    ]) }]);
    expect(await read("compare_checkpoint", { checkpointId })).toMatchObject({ total: 1 });
    await edit("restore_checkpoint", { checkpointId });
    expect(await call("get_project")).toMatchObject({ starter: "welcome" });
    await edit("undo");
    expect((await call("inspect", { id: sectionId, view: "block" })).type).toBe("hero");
    await edit("undo");
    expect((await call("visual_audit")).passed).toBe(true);
    const row = (await call("inspect", { query: "row", view: "block" })).ref;
    // Center a short card beside a taller one. Their top edges differ, but
    // both belong to the first row and the third card wraps below them.
    const [{ children }] = z.array(z.object({ children: z.array(z.object({ id: z.string() })).length(3) }))
      .parse((await read("get_blocks", { id: row })).blocks);
    await edit("update_block", { id: children[0].id, styles: { minHeight: "400px" } });
    await edit("set_responsive_layout", {
      id: row, mobile: { columns: 1, gap: 12 }, tablet: { columns: 1 }, desktop: { columns: 2, align: "center" },
    });
    const arranged = await call("visual_audit", { viewport: "all", theme: "light" });
    expect(arranged.reports).toMatchObject([1, 1, 2].map(columns => ({
      overflowPx: 0, layouts: expect.arrayContaining([expect.objectContaining({ items: 3, columns })]),
    })));
    await edit("set_block_variants", { id: sectionId, light: { background: "#ffffff", color: "#161616" },
      dark: { background: "#000000", color: "#ffffff" } });
    expect((await call("visual_audit", { id: sectionId })).reports).toMatchObject([
      { color: "rgb(22, 22, 22)", background: "rgb(255, 255, 255)" },
      { color: "rgb(255, 255, 255)", background: "rgb(0, 0, 0)" },
    ]);
    await edit("set_block_variants", { id: sectionId, dark: null });
    expect((await call("visual_audit", { id: sectionId })).reports).toMatchObject([
      { color: "rgb(22, 22, 22)", background: "rgb(255, 255, 255)" },
      { background: "rgb(18, 37, 76)" },
    ]);
    await edit("update_block", { id: ref, props: { href: "#missing" } });
    expect((await call("visual_audit", { theme: "light" })).reports).toMatchObject([
      { findings: expect.arrayContaining([expect.objectContaining({ code: "anchor" })]) },
    ]);
    // Neither a result from the previous revision nor a screenshot after revocation
    // may reach the client. Wait for the real preview window before invalidating it.
    const windows = () => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().length);
    const scan = () => client.callTool({ name: "visual_audit", arguments: { viewport: "all", theme: "both", screenshot: true } });
    expect(await windows()).toBe(1);
    const old = scan();
    await expect.poll(windows, { intervals: [20, 30, 50] }).toBe(2);
    await edit("undo");
    const stale = await old;
    expect(stale).toMatchObject({ isError: true, structuredContent: { code: "stale_revision" } });
    expect(stale.content.some(item => item.type === "image")).toBe(false);
    const revoked = scan().then(reply => reply.isError === true && reply.content.every(item => item.type !== "image"), () => true);
    await expect.poll(windows, { intervals: [20, 30, 50] }).toBe(2);
    await page.evaluate(() => window.api.mcp.stop());
    await expect.poll(windows).toBe(1);
    expect(await revoked).toBe(true);
    expect(harness.pageErrors).toEqual([]);
  } finally {
    for (const client of clients) await client.close();
    await stopPortableEditor(harness);
    await rm(root, { recursive: true, force: true });
  }
});

const sectionGuides = recipes.filter(recipe => !recipe.id.startsWith("section-") && recipe.steps.some(s => s.tool === "create_section"));
for (const framework of ["bootstrap-5", "tailwind", "vanilla"]) {
  test("compact design matrix in " + framework, async ({}, testInfo) => {
    test.setTimeout(360_000);
    const root = await mkdtemp(path.join(os.tmpdir(), "amagon-compact-design-"));
    const harness = await launchPortableEditor(root);
    const { clients, settings, start, compact, page, app } = await fixture(harness);
    try {
      await queueNativeDialogs(app, { saves: [path.join(root, "design.amg")] });
      await page.getByRole("button", { name: /New Project/ }).click();
      await page.getByLabel("Project Name").fill("Workshop");
      await page.locator('input[name="framework"][value="' + framework + '"]').check();
      await page.getByRole("button", { name: "Create Project" }).click();
      await settleEditor(harness);
      // The matrix repeatedly adds and undoes sections for longer than one autosave
      // interval. Keep background saves out of this disposable layout fixture.
      expect(await page.evaluate(() => window.api.autosave.stop())).toMatchObject({ success: true });
      await page.getByTitle("Global Settings", { exact: true }).click();
      await settings.getByRole("button", { name: "MCP Server" }).click();
      await settings.getByRole("radio", { name: /YOLO mode/ }).check();
      const { token } = await start();
      const client = await compact(token);
      await settings.getByRole("button", { name: "Done" }).click();
      const { edit, call } = await compactCommands(client);
      expect((await call("get_project")).framework).toBe(framework);
      const templates = z.array(z.string()).min(18).parse((await call("discover", { template: "list" })).templates);
      const themes = z.array(z.object({ id: z.string() })).min(24).parse((await call("discover", { theme: "list" })).themes);
      const summary: Record<string, unknown> = {};
      async function audit(key: string, id?: string) {
        const result = await call("visual_audit", { viewport: "all", theme: "both", ...(id && { id }) });
        const reports = z.array(z.object({
          viewportName: z.string(), theme: z.string(), measured: z.number(), uncertain: z.number(), overflowPx: z.number(),
          visible: z.boolean(), findings: z.array(z.unknown()),
          layouts: z.array(z.object({ columns: z.number(), items: z.number() })).optional(),
        })).length(6).parse(result.reports);
        summary[key] = reports;
        expect.soft(result, key + " " + JSON.stringify(reports.filter(r => r.findings.length))).toMatchObject({
          passed: true, errors: 0, warnings: 0,
        });
        expect.soft(reports, key).toMatchObject(reports.map(() => ({ visible: true, overflowPx: 0, uncertain: 0 })));
        return reports;
      }
      await edit("create_landing_page", demo);
      await audit("landing");
      for (const template of templates) {
        const section = await edit("create_section", { template });
        const reports = await audit(template, z.string().parse(section.sectionId));
        if (template === "footer-simple") {
          for (const { viewportName, layouts } of reports) {
            const stacked = viewportName === "mobile" || (viewportName === "tablet" && framework === "vanilla");
            expect.soft(layouts, template + " " + viewportName).toContainEqual({ items: 2, columns: stacked ? 1 : 2 });
          }
        }
        await edit("undo");
      }
      for (const { id } of themes) {
        await edit("apply_design_tokens", { preset: id });
        await audit("theme-" + id);
        await edit("undo");
      }
      // Replay the personalized section examples. Resolve sample links and image paths
      // against this fixture exactly as a client would in a real project.
      const dataBase64 = await app.evaluate(({ nativeImage }) => nativeImage.createFromBitmap(
        Buffer.alloc(120 * 80 * 4, Buffer.from([94, 61, 19, 255])), { width: 120, height: 80 }).toPNG().toString("base64"));
      await edit("import_asset", { kind: "images", file: {
        name: "sample.png", dataBase64, totalBytes: Buffer.from(dataBase64, "base64").length,
      } });
      for (const { id, steps } of sectionGuides) {
        expect((await call("discover", { recipe: id })).steps).toEqual(steps);
        const create = steps.find(s => s.tool === "create_section")!;
        const { revision: _, ...args } = allEditorTools.create_section.inputSchema.parse(create.input);
        if (args.images) args.images = args.images.map(image => ({ ...image, src: "assets/sample.png" }));
        if (args.actions) args.actions = args.actions.map(action => ({ ...action, href: "#features" }));
        if (args.anchor === "features") args.anchor = "more-features";
        const sectionId = z.string().parse((await edit("create_section", args)).sectionId);
        const layout = steps.find(s => "operation" in s.input && s.input.operation === "set_responsive_layout");
        if (layout && "args" in layout.input) {
          const items = z.array(z.object({ type: z.string(), ref: z.string() }))
            .parse((await call("inspect", { id: sectionId })).items);
          const row = items.find(item => item.type === "row");
          expect(row, id).toBeDefined();
          await edit("set_responsive_layout", { ...layout.input.args, id: row!.ref });
        }
        const reports = await audit("recipe-" + id, sectionId);
        if (["gallery", "team-credits", "features", "process"].includes(id)) {
          const items = id === "gallery" || id === "team-credits" ? 6 : 3;
          const tablet = framework === "bootstrap-5" && id !== "gallery" ? 3 : 2;
          for (const { viewportName, layouts } of reports) {
            const columns = viewportName === "mobile" ? 1 : viewportName === "tablet" ? tablet : 3;
            expect.soft(layouts, id + " " + viewportName).toContainEqual({ items, columns });
          }
        }
        if (id === "split-hero" && framework === "vanilla") {
          // The heading, description and actions must not form a wrapping row.
          for (const { viewportName, layouts } of reports) {
            expect.soft(layouts, id + " " + viewportName).toEqual([{ items: 2, columns: viewportName === "desktop" ? 2 : 1 }]);
          }
        }
        if (id === "team-speakers" || id === "team-text") {
          for (const { viewportName, layouts } of reports) {
            const columns = layouts?.find(l => l.items === args.items?.length)?.columns;
            if (viewportName === "mobile") expect.soft(columns, id).toBe(1);
            if (viewportName === "desktop") expect.soft(columns, id).toBe(args.items?.length);
            if (viewportName === "tablet" && id === "team-speakers") expect.soft(columns, id).toBe(2);
          }
        }
        if (layout) await edit("undo");
        await edit("undo");
      }
      await writeFile(testInfo.outputPath("measurements.json"), JSON.stringify(summary));
      expect(harness.pageErrors).toEqual([]);
    } finally {
      for (const client of clients) await client.close();
      await stopPortableEditor(harness);
      await rm(root, { recursive: true, force: true });
    }
  });
}

test("compact artwork survives save, reopen and both exports with theme-specific accessible images", async ({}, testInfo) => {
  const root = await mkdtemp(path.join(os.tmpdir(), "amagon-compact-art-"));
  const site = path.join(root, "art.amg");
  const harness = await launchPortableEditor(root);
  const { clients, settings, start, compact, page, app } = await fixture(harness);
  try {
    await createProjectThroughUi({ harness, filePath: site, name: "Artwork" });
    const images = await app.evaluate(({ app, dialog, nativeImage }, folder) => {
      app.setPath("downloads", folder);
      const blocked = async (): Promise<never> => { throw new Error("Unexpected native dialog"); };
      dialog.showOpenDialog = blocked;
      dialog.showSaveDialog = blocked;
      return [[15, 40, 230, 255], [220, 120, 25, 255]].map(pixel =>
        nativeImage.createFromBitmap(Buffer.alloc(120 * 80 * 4, Buffer.from(pixel)), { width: 120, height: 80 }).toPNG().toString("base64"));
    }, root);
    await page.getByTitle("Global Settings", { exact: true }).click();
    await settings.getByRole("button", { name: "MCP Server" }).click();
    await settings.getByRole("radio", { name: /YOLO mode/ }).check();
    const connection = await start();
    const { call, read, edit } = await compactCommands(await compact(connection.token));
    await settings.getByRole("button", { name: "Done" }).click();
    for (const [i, name] of ["sun.png", "moon.png"].entries()) {
      await edit("import_asset", { kind: "images", file: {
        name, dataBase64: images[i], totalBytes: Buffer.from(images[i], "base64").length,
      } });
    }
    expect((await call("inspect", { view: "assets" })).items).toEqual(expect.arrayContaining(["assets/sun.png", "assets/moon.png"]));
    const { sectionId } = await edit("create_landing_page", { ...demo, image: { src: "assets/sun.png", alt: "Base image" } });
    const [card] = z.array(z.object({ ref: z.string() })).parse((await call("inspect", { query: "Base image" })).items);
    // A Bootstrap display utility plus a manual inspector setting yields inline
    // !important. It must not make both theme-specific lightbox links visible.
    await edit("update_block", { id: card.ref, props: { lightbox: true },
      classes: ["img-fluid", "d-block"], styles: { display: "block" } });
    const pair = { light: { image: "assets/sun.png", alt: "Orange sunrise" }, dark: { image: "assets/moon.png", alt: "Blue moon" } };
    await edit("set_block_variants", { id: card.ref, ...pair });
    const canvas = page.frameLocator(".canvas-iframe");
    const cardId = (await call("inspect", { id: card.ref, view: "block" })).id;
    for (const colorScheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme });
      await expect(canvas.locator('[data-block-id="' + cardId + '"]')).toHaveCount(1);
      await expect(canvas.getByAltText(colorScheme === "dark" ? "Blue moon" : "Orange sunrise")).toBeVisible();
      await expect(canvas.getByAltText(colorScheme === "light" ? "Blue moon" : "Orange sunrise")).toHaveCount(0);
    }
    const nav = await edit("add_block", { type: "navbar", index: 0, props: { brandText: "Orbit", usePages: true } });
    const [navId] = z.array(z.string()).parse(nav.added);
    await edit("set_block_variants", { id: navId, light: { image: "assets/sun.png", alt: "Day logo" },
      dark: { image: "assets/moon.png", alt: "Night logo" } });
    // Image selection is always part of the rendered document, independent of user CSS.
    await edit("update_css", { css: "body { margin: 0; }" });
    await edit("set_block_variants", { id: sectionId, light: { backgroundImage: "assets/sun.png" },
      dark: { backgroundImage: "assets/moon.png" } });
    const report = await call("visual_audit", { id: card.ref, theme: "both" });
    expect(report, JSON.stringify(report)).toMatchObject({ errors: 0, warnings: 0, reports: [
      { visible: true, images: [{ source: "assets/sun.png", alt: "Orange sunrise" }] },
      { visible: true, images: [{ source: "assets/moon.png", alt: "Blue moon" }] },
    ] });
    expect(await call("inspect", { view: "media", query: "moon.png" })).toMatchObject({ total: 3 });
    expect((await read("validate_project")).valid).toBe(true);
    expect(await edit("save_project")).toMatchObject({ saved: true, dirty: false });
    const archive = await inspectAmgArchive(site, "themed-project.json");
    expect(archive.projectText).toContain("themeImages");
    expect(archive.projectText).not.toMatch(/app-media:|data-amagon-audit|Bearer /);
    const download = async (mode: "single" | "multi") => {
      const result = await edit("export_project", { mode });
      const { fileName } = z.object({ fileName: z.string() }).parse(result.export);
      expect(path.basename(fileName)).toBe(fileName);
      return path.join(root, fileName);
    };
    const single = await download("single");
    const html = await readFile(single, "utf8");
    expect(html).not.toMatch(/app-media:|__HTML_EDITOR_ASSET_|data-amagon-audit|data-block-id|themeImages/);
    for (const data of images) expect(html.includes("data:image/png;base64," + data)).toBe(true);
    const zip = unzipSync(await readFile(await download("multi")));
    const multi = Buffer.from(zip["index.html"]).toString();
    const styles = Buffer.from(zip["styles.css"]).toString();
    for (const [i, file] of ["sun.png", "moon.png"].entries()) {
      expect(multi).toContain("./assets/" + file);
      expect(styles).toContain("./assets/" + file);
      expect(Buffer.from(zip["assets/" + file]).toString("base64")).toBe(images[i]);
    }
    expect(multi + styles).not.toMatch(/app-media:|__HTML_EDITOR_ASSET_|data-amagon-audit|data-block-id/);
    const opened = app.waitForEvent("window");
    const previewId = await app.evaluate(async ({ BrowserWindow }, filePath) => {
      const win = new BrowserWindow({ show: false, width: 1080, height: 800,
        webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false, backgroundThrottling: false } });
      await win.loadFile(filePath);
      return win.id;
    }, single);
    const preview = await opened;
    const captures: Buffer[] = [];
    for (const [i, colorScheme] of (["light", "dark"] as const).entries()) {
      await preview.emulateMedia({ colorScheme, reducedMotion: "reduce" });
      const shown = preview.getByAltText(i ? "Blue moon" : "Orange sunrise");
      await expect(shown).toBeVisible();
      await expect(preview.getByAltText(i ? "Orange sunrise" : "Blue moon")).toBeHidden();
      await expect(preview.getByAltText(i ? "Night logo" : "Day logo")).toBeVisible();
      await expect(preview.getByAltText(i ? "Day logo" : "Night logo")).toBeHidden();
      expect(await shown.evaluate((el: HTMLImageElement) => el.naturalWidth)).toBe(120);
      expect(await shown.getAttribute("src")).toBe("data:image/png;base64," + images[i]);
      expect(await shown.evaluate(el => el.closest("a")?.getAttribute("href"))).toBe("data:image/png;base64," + images[i]);
      const background = await shown.evaluate(el => getComputedStyle(el.closest("section")!).backgroundImage);
      expect(background.includes(images[i])).toBe(true);
      // Playwright can stall waiting for a hidden Electron window to paint.
      // Capture the hidden surface through Electron as the MCP preview does.
      await preview.evaluate(async () => { await document.fonts.ready; });
      const png = await app.evaluate(async ({ BrowserWindow }, id) => {
        const win = BrowserWindow.fromId(id);
        if (!win) throw new Error("Export preview closed before capture");
        const shot = await win.webContents.capturePage();
        if (shot.isEmpty()) throw new Error("Empty export preview");
        return shot.toPNG().toString("base64");
      }, previewId);
      const bytes = Buffer.from(png, "base64");
      await writeFile(testInfo.outputPath("export-" + colorScheme + ".png"), bytes);
      captures.push(bytes);
    }
    expect(captures[0].equals(captures[1])).toBe(false);
    await preview.evaluate(() => { document.documentElement.dataset.pageTheme = "light"; });
    await expect(preview.getByAltText("Orange sunrise")).toBeVisible();
    await expect(preview.getByAltText("Blue moon")).toBeHidden();
    await preview.close();
    await closeProjectThroughUi(harness);
    await openProjectThroughUi({ harness, filePath: site });
    await page.getByTitle("Global Settings", { exact: true }).click();
    await settings.getByRole("button", { name: "MCP Server" }).click();
    const reopened = await start();
    const view = reader(await compact(reopened.token));
    const result = await view("inspect", { query: "Base image" });
    const [{ ref }] = z.array(z.object({ ref: z.string() })).parse(result.items);
    const block = await view("inspect", { id: ref, view: "block" });
    expect(block.props).toMatchObject({ themeImages: { light: { src: "assets/sun.png" }, dark: { src: "assets/moon.png" } } });
    expect(await view("visual_audit", { id: ref, theme: "both" })).toMatchObject({ warnings: 0, errors: 0 });
    expect(harness.pageErrors).toEqual([]);
  } finally {
    for (const client of clients) await client.close();
    await stopPortableEditor(harness);
    await rm(root, { recursive: true, force: true });
  }
});
