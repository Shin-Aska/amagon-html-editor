import { test, expect } from "@playwright/test";
import { z } from "zod";
import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { createServer } from "node:net";
import { once } from "node:events";
import os from "node:os";
import path from "node:path";
import { inspectAmgArchive } from "./archiveAssertions";
import { queueNativeDialogs, type AmagonHarness } from "./electronHarness";
import { launchPortableEditor, stopPortableEditor } from "./portableEditorHarness";
import { closeProjectThroughUi, createProjectThroughUi, openProjectThroughUi, settleEditor } from "./projectUi";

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
  await app.evaluate(({ clipboard }) => {
    clipboard.writeText = (value: string) => { Reflect.set(globalThis, "mcpClipboard", value); };
  });
  return { app, page, clients, url, settings, start };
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
