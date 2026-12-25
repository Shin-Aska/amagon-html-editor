// @vitest-environment node
import { request } from "node:http";
import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client";
import { startServer, type ServerOptions } from "./server";
import { withRevisionRefs } from "./compact";
import { recipes } from "../../shared/editor/recipes";
import { allEditorTools, type OperationName } from "../../shared/editor/tools";

const servers: Awaited<ReturnType<typeof startServer>>[] = [];
const clients: Client[] = [];

async function setup(mode: ServerOptions["mode"] = "read") {
  const run = vi.fn<ServerOptions["run"]>(async request => ({
    content: [{ type: "text", text: request.name }],
  }));
  const isActive = vi.fn(() => true);
  const server = await startServer({ port: 0, mode, version: "2.0.0", run, isActive });
  servers.push(server);
  const url = new URL(server.url);
  const headers = { Authorization: "Bearer " + server.config("token") };
  const client = new Client({ name: "amagon-test", version: "1" });
  clients.push(client);
  await client.connect(new StreamableHTTPClientTransport(url, { requestInit: { headers } }));
  return { server, run, isActive, client, url, headers };
}

afterEach(async () => {
  for (const client of clients.splice(0)) await client.close();
  for (const server of servers.splice(0)) server.close();
});

async function compactSetup(mode: ServerOptions["mode"]) {
  const base = await setup(mode);
  const client = new Client({ name: "compact-client", version: "1" });
  clients.push(client);
  const url = new URL(base.url + "/compact");
  await client.connect(new StreamableHTTPClientTransport(url, { requestInit: { headers: base.headers } }));
  const call = (name: string, args: Record<string, unknown> = {}) => client.callTool({ name, arguments: args });
  return { ...base, compact: client, compactUrl: url, call };
}

describe("compact contract", () => {
  it.each(["read", "review", "yolo"] as const)("shares permissions but keeps %s catalogs distinct", async mode => {
    const { compact, compactUrl, client, server, call, run } = await compactSetup(mode);
    const original = (await client.listTools()).tools;
    const small = (await compact.listTools()).tools;
    expect(original).toHaveLength(mode === "read" ? 16 : 42);
    expect(small).toHaveLength(mode === "read" ? 6 : 8);
    const setupBytes = Buffer.byteLength(JSON.stringify(small)) + Buffer.byteLength(compact.getInstructions() ?? "");
    expect(setupBytes).toBeLessThan(mode === "read" ? 5120 : 8192);
    expect(compact.getInstructions()?.includes("save_project")).toBe(mode !== "read");
    expect(small.filter(t => !t.annotations?.readOnlyHint).map(t => t.name).sort()).toEqual(mode === "read" ? [] : ["create_section", "edit"]);
    expect(JSON.parse(server.config("compact-json")).mcpServers.amagon.url).toBe(compactUrl.href);
    expect(server.config("compact-codex").includes(compactUrl.href)).toBe(true);
    expect((await fetch(compactUrl)).status).toBe(401);
    const operations = (await call("discover")).structuredContent;
    expect(operations).toMatchObject({ read: expect.arrayContaining(["test_page", "get_blocks"]) });
    for (const input of [{ list: "operations" }, { operations: true }, { operation: "list" }])
      expect((await call("discover", input)).structuredContent).toEqual(operations);
    expect((await call("discover", { operation: "test_page" })).structuredContent).toMatchObject({ tool: "read", input: { type: "object" } });
    expect((await call("discover", { operation: "constructor" })).isError).toBe(true);
    expect((await call("read", { operation: "update_block", args: { revision: "r", id: "x" } })).isError).toBe(true);
    if (mode === "read") {
      expect((await call("discover", { operation: "edit_blocks" })).isError).toBe(true);
      expect((await call("discover", { recipe: "landing" })).isError).toBe(true);
      expect((await call("edit", { revision: "r", operation: "save_project" }).catch(() => ({ isError: true }))).isError).toBe(true);
    }
    expect(run).not.toHaveBeenCalled();
    await call("read", { operation: "get_blocks", args: { outline: true } });
    expect(run).toHaveBeenCalledWith({ compact: true, name: "get_blocks", args: { outline: true } });
    await client.callTool({ name: "get_blocks", arguments: { outline: true } });
    expect(run).toHaveBeenLastCalledWith({ name: "get_blocks", args: { outline: true } });
  });

  it.each(["read", "review", "yolo"] as const)("discovers every allowed %s operation and routes each example correctly", async mode => {
    const { compact, call, run } = await compactSetup(mode);
    const tools = (await compact.listTools()).tools.map(t => t.name);
    const { direct, read, edit } = (await call("discover")).structuredContent as Record<string, OperationName[]>;
    const expected = (Object.keys(allEditorTools) as OperationName[]).filter(name => mode !== "read" || !allEditorTools[name].write);
    expect([...direct, ...read, ...edit].sort()).toEqual(expected.sort());
    for (const name of expected) {
      const standalone = tools.includes(name);
      const write = allEditorTools[name].write;
      const tool = standalone ? name : write ? "edit" : "read";
      expect(standalone ? direct : write ? edit : read).toContain(name);
      const lookup = (await call("discover", { operation: name })).structuredContent as Record<string, unknown>;
      expect(lookup, name).toMatchObject({ tool, input: { type: "object" } });
      if (!standalone) {
        expect(lookup.input).toMatchObject({ properties: { operation: { const: name } } });
        expect(lookup.input).not.toHaveProperty("properties.args.properties.revision");
        expect((lookup.input as { required: string[] }).required.includes("revision")).toBe(write);
      }
      if (lookup.example) {
        const reply = await call(tool, lookup.example as Record<string, unknown>);
        expect(reply.isError, name).toBeFalsy();
        expect(run).toHaveBeenLastCalledWith(expect.objectContaining({ name, compact: true }));
      }
    }
  }, 15000);

  it("keeps revision refs exact across requests without rewriting user content or the standard catalog", async () => {
    const { client, call, run } = await compactSetup("review");
    const original = crypto.randomUUID();
    let revision = original;
    run.mockImplementation(async request => {
      const data = { revision, props: { revision: original }, recovery: { revision, code: "stale_revision" } };
      return { content: [{ type: "text", text: JSON.stringify(data) }], structuredContent: data,
        ...("revision" in request.args && request.args.revision !== revision && { isError: true }) };
    });
    const plain = await client.callTool({ name: "get_project", arguments: {} });
    expect(plain.structuredContent).toMatchObject({ revision: original });
    const first = await call("get_project");
    const ref = (first.structuredContent as { revision: string }).revision;
    expect(ref).toMatch(/^@r[0-9a-z]+-[a-f0-9]{8}$/);
    expect(first.structuredContent).toMatchObject({ props: { revision: original }, recovery: { revision: ref } });
    expect(first.content).toEqual([{ type: "text", text: JSON.stringify(first.structuredContent) }]);
    expect((await call("inspect")).structuredContent).toMatchObject({ revision: ref });
    await call("edit", { operation: "undo", revision: ref });
    expect(run).toHaveBeenLastCalledWith({ name: "undo", compact: true, args: { revision: original } });
    revision = crypto.randomUUID();
    const stale = await call("edit", { operation: "undo", revision: ref });
    expect(stale.isError).toBe(true);
    expect(run).toHaveBeenLastCalledWith({ name: "undo", compact: true, args: { revision: original } });
    const current = (stale.structuredContent as { revision: string }).revision;
    expect(current).not.toBe(ref);
    expect(stale.structuredContent).toMatchObject({ recovery: { revision: current } });
    run.mockClear();
    const other = await compactSetup("review");
    for (const [send, value] of [[call, ref + "1"], [call, ref.slice(0, -2)], [other.call, current]] as const) {
      expect((await send("edit", { operation: "undo", revision: value })).structuredContent)
        .toMatchObject({ code: "stale_revision" });
    }
    expect(run).not.toHaveBeenCalled();
    expect(other.run).not.toHaveBeenCalled();
  });

  it("expires old aliases without ever promoting a stale write to the current revision", async () => {
    const run = vi.fn<ServerOptions["run"]>(async () => ({ content: [], structuredContent: { revision: crypto.randomUUID() } }));
    const compact = withRevisionRefs({ run, mode: "review", port: 0, version: "test", isActive: () => true });
    const read = () => compact.run({ name: "get_project", args: {}, compact: true });
    const { revision: ref } = (await read()).structuredContent as { revision: string };
    for (let i = 0; i < 64; i++) await read();
    run.mockClear();
    expect(await compact.run({ name: "undo", args: { revision: ref }, compact: true })).toMatchObject({
      isError: true, structuredContent: { code: "stale_revision" },
    });
    expect(run).not.toHaveBeenCalled();
  });

  it("accepts the complete JSON examples in the compact client guide", async () => {
    const { call } = await compactSetup("review");
    const guide = readFileSync(new URL("../../../docs/mcp-compact.md", import.meta.url), "utf8");
    const examples = [...guide.matchAll(/```json\s+([\s\S]*?)```/g)];
    expect(examples.length).toBeGreaterThanOrEqual(3);
    for (const [, example] of examples) {
      const input = JSON.parse(example);
      const reply = await call(input.operation ? "edit" : "create_section", input);
      expect(reply.isError, input.operation ?? input.template).toBeFalsy();
    }
  });

  it("dispatches only validated native operations and gives compact recovery without forwarding malformed input", async () => {
    const { call, run } = await compactSetup("review");
    const invalid = await call("edit", { operation: "edit_blocks", revision: "r", args: { changes: [{ op: "add", events: {} }] } });
    expect(invalid.isError).toBe(true);
    expect(invalid.structuredContent).toMatchObject({ code: "invalid_input", next: expect.stringContaining("discover") });
    for (const args of [{ id: "x", revision: "other" }, { id: "x", events: {} }, { id: 1 }, { script: "bad" }]) {
      expect((await call("edit", { operation: "update_block", revision: "r", args })).isError).toBe(true);
    }
    expect((await call("read", { operation: "test_page", args: { steps: [{ action: "evaluate" }] } })).isError).toBe(true);
    expect(run).not.toHaveBeenCalled();
    await call("edit", { operation: "set_theme_palette", revision: "r", args: { light: { text: "#222222" } } });
    expect(run).toHaveBeenCalledWith({ name: "set_theme_palette", compact: true, args: { revision: "r", light: { text: "#222222" } } });
  });

  it("exposes the same static recipe through resources and tool-only discovery", async () => {
    const { compact, call } = await compactSetup("review");
    const resources = await compact.listResources();
    expect(resources.resources).toHaveLength(recipes.length);
    const uri = "amagon://recipes/landing";
    const content = (await compact.readResource({ uri })).contents[0];
    expect("text" in content && JSON.parse(content.text)).toEqual((await call("discover", { recipe: "landing" })).structuredContent);
    await expect((await compactSetup("read")).compact.readResource({ uri })).rejects.toThrow();
  });

  it("lists permitted token names and corrects unsupported heading font edits before submission", async () => {
    const { call, run } = await compactSetup("review");
    const lookup = (await call("discover", { operation: "apply_design_tokens" })).structuredContent;
    expect(lookup).toMatchObject({ input: { properties: { args: { properties: {
      light: { properties: { typography: { propertyNames: { enum: expect.arrayContaining(["headingFontFamily"]) } } } },
      components: { properties: { headings: { propertyNames: { enum: expect.arrayContaining(["fontWeight", "letterSpacing"]) } } } },
    } } } } });
    const invalid = await call("edit", { operation: "apply_design_tokens", revision: "r", args: {
      preset: "editorial", components: { headings: { fontFamily: "Georgia, serif" } },
    } });
    expect(invalid.structuredContent).toMatchObject({ code: "invalid_field", field: "components.headings",
      next: expect.stringContaining("light.typography.headingFontFamily") });
    expect((await call("edit", { operation: "set_theme_palette", revision: "r",
      args: { dark: { background: "#12" } } })).structuredContent).toMatchObject({
      field: "dark.background", next: expect.stringContaining("six-digit"),
    });
    expect(run).not.toHaveBeenCalled();
    await call("edit", { operation: "apply_design_tokens", revision: "r", args: { preset: "editorial",
      light: { typography: { headingFontFamily: "Georgia, serif" } } } });
    expect(run).toHaveBeenCalledTimes(1);
  });

  it("shows the actual call, including revision placement, and lets a client replay the example", async () => {
    const { call, run } = await compactSetup("review");
    const lookup = (await call("discover", { operation: "create_landing_page" })).structuredContent as Record<string, unknown>;
    expect(lookup).toMatchObject({
      tool: "edit", example: { operation: "create_landing_page", revision: "CURRENT", args: { preset: "cobalt" } },
      input: { required: ["operation", "revision", "args"], properties: {
        args: { properties: { title: { type: "string" } } },
        operation: { const: "create_landing_page" },
      } },
    });
    expect(lookup.input).not.toHaveProperty("properties.args.properties.revision");
    await call(String(lookup.tool), lookup.example as Record<string, unknown>);
    expect(run).toHaveBeenCalledWith(expect.objectContaining({ name: "create_landing_page", compact: true }));
    expect((await call("discover", { query: "product" })).structuredContent).toMatchObject({ recipes: expect.arrayContaining(["landing"]) });
    expect((await call("discover", { palette: "cobalt" })).structuredContent).toMatchObject({ light: { primary: "#2347bd" }, dark: { primary: "#92bcff" } });
    expect((await call("discover", { palette: "bogus" })).structuredContent).toMatchObject({ code: "unknown_palette" });
    expect((await call("discover", { recipe: "palette" })).structuredContent).toMatchObject({
      palettes: expect.arrayContaining([{ id: "print", title: "Warm paper and deep navy" }]),
    });
    expect((await call("discover", { theme: "list" })).structuredContent).toMatchObject({
      themes: expect.arrayContaining([expect.objectContaining({ id: "print" })]),
    });
    expect((await call("discover", { theme: "print" })).structuredContent).toMatchObject({
      light: { colors: { background: "#fff9ef" } }, dark: { colors: { background: "#070d19" } },
      components: { button: { borderRadius: "6px" } },
    });
    expect((await call("discover", { theme: "bogus" })).structuredContent).toMatchObject({ code: "unknown_theme" });
    const list = (await call("discover", { recipe: "list" })).structuredContent;
    expect(list).toMatchObject({ recipes: recipes.map(r => r.id) });
    expect(Buffer.byteLength(JSON.stringify(list))).toBeLessThan(3000);
    for (const name of ["recipe", "theme", "template", "palette"])
      expect((await call("discover", { list: name + "s" })).structuredContent)
        .toEqual((await call("discover", { [name]: "list" })).structuredContent);
    const { call: viewer } = await compactSetup("read");
    expect((await viewer("discover", { query: "product" })).structuredContent).not.toMatchObject({ recipes: expect.arrayContaining(["landing"]) });
  });

  it("keeps every example in sync with strict native inputs and read-only availability", () => {
    expect(new Set(recipes.map(r => r.id)).size).toBe(recipes.length);
    expect(recipes.length).toBeGreaterThanOrEqual(110);
    for (const recipe of recipes) {
      for (const { tool, input } of recipe.steps) {
        const wrapped = "operation" in input;
        const name = (wrapped ? input.operation : tool) as OperationName;
        const entry = allEditorTools[name];
        if (!recipe.write) expect(entry.write).toBe(false);
        const args = wrapped ? { ...input.args, ...(entry.write && { revision: "r" }) } : input;
        expect(entry.inputSchema.safeParse(args).success, recipe.id + " " + name).toBe(true);
      }
    }
  });
});

describe("local editor server", () => {
  it("binds to loopback and requires the host, origin and session token", async () => {
    const { server, url, headers, isActive, run } = await setup();
    expect(url.hostname).toEqual("127.0.0.1");
    expect(JSON.parse(server.config("json")).mcpServers.amagon).toMatchObject({ url: url.href, headers });
    expect(server.config("codex")).toContain(headers.Authorization);
    expect((await fetch(url)).status).toBe(401);
    expect((await fetch(url, { headers: { Authorization: "Bearer invalid" } })).status).toBe(401);
    for (const origin of ["null", "https://untrusted.invalid", "http://localhost:8100", "http://127.0.0.1:1"]) {
      expect((await fetch(url, { headers: { ...headers, origin } })).status).toBe(403);
    }
    expect((await fetch(url, { headers })).status).toBe(405);
    expect((await fetch(url.origin + "/other", { headers })).status).toBe(404);
    isActive.mockReturnValue(false);
    expect((await fetch(url, { headers })).status).toBe(403);
    expect(run).not.toHaveBeenCalled();
  });
  it("rejects misdirected and oversized requests before dispatch", async () => {
    const { url, headers, run } = await setup();
    const status = (extra: Record<string, string>) => new Promise<number | undefined>((resolve, reject) => {
      const req = request(url, { method: "POST", headers: { ...headers, ...extra } }, res => {
        res.resume();
        resolve(res.statusCode);
      });
      req.once("error", reject);
      req.end();
    });
    expect(await status({ Host: "other.invalid" })).toBe(403);
    expect(await status({ "Content-Length": String(512 * 1024 + 1) })).toBe(413);
    expect(run).not.toHaveBeenCalled();
  });
  it("serves older clients using initialize and subsequent stateless POST requests", async () => {
    const { url, headers } = await setup();
    const rpc = async (method: string, params = {}) => {
      const result = await fetch(url, {
        method: "POST",
        headers: { ...headers, "Content-Type": "application/json", Accept: "application/json, text/event-stream" },
        body: JSON.stringify({ id: 1, jsonrpc: "2.0", method, params }),
      });
      expect(result.status).toBe(200);
      return (await result.json()).result;
    };
    const meta = await rpc("initialize", {
      protocolVersion: "2025-11-25", capabilities: {}, clientInfo: { name: "test", version: "1.0" },
    });
    expect(meta.serverInfo.name).toBe("amagon");
    expect((await rpc("tools/list")).tools.some((t: { name: string }) => t.name === "get_blocks")).toBe(true);
  });
  it("does not register any write tools in read-only mode", async () => {
    const { client, run } = await setup();
    const list = await client.listTools();
    expect(list.tools).toHaveLength(16);
    expect(list.tools.map(t => t.name)).toEqual(expect.arrayContaining(["get_project", "list_components", "test_page", "get_ui_theme", "list_ui_themes"]));
    expect(list.tools.map(t => t.name)).not.toContain("create_component");
    for (const name of ["update_page", "save_project", "import_asset", "export_project"]) {
      expect(list.tools.map(t => t.name)).not.toContain(name);
    }
    expect(list.tools.every(t => t.annotations?.readOnlyHint)).toBe(true);
    const result = await client.callTool({ name: "remove_block", arguments: { revision: "1", id: "x" } })
      .catch(() => ({ isError: true }));
    expect(result.isError).toBe(true);
    expect(run).not.toHaveBeenCalled();
  });
  it("advertises automatic edits only in YOLO mode and keeps the same scoped tools and schemas", async () => {
    const { client: reviewed } = await setup("review");
    const { client, run } = await setup("yolo");
    expect(reviewed.getInstructions()).toContain("requires local approval");
    expect(client.getInstructions()).toContain("YOLO mode applies edits immediately");
    expect((await client.listTools()).tools).toEqual((await reviewed.listTools()).tools);
    for (const args of [{ type: "heading" }, { revision: "r", type: "heading", mode: "yolo" }]) {
      expect((await client.callTool({ name: "add_block", arguments: args })).isError).toBe(true);
    }
    expect(run).not.toHaveBeenCalled();
    const args = { type: "heading", revision: "r" };
    await client.callTool({ name: "add_block", arguments: args });
    expect(run).toHaveBeenCalledWith({ name: "add_block", args });
  });
  it("accepts scoped page actions and blocks arbitrary scripts or URLs at the tool boundary", async () => {
    const { client, run } = await setup("review");
    const names = (await client.listTools()).tools.map(t => t.name);
    expect(names).toHaveLength(42);
    expect(names).toEqual(expect.arrayContaining(["create_component", "insert_component", "detach_component"]));
    const step = { action: "click", selector: "button" };
    for (const args of [
      { steps: [{ action: "eval", code: "document.title" }] },
      { steps: [step], url: "https://example.org/" },
      { steps: [{ ...step, script: "document.title" }] },
      { steps: Array.from({ length: 31 }, () => step) },
      { steps: [] },
    ]) {
      expect((await client.callTool({ name: "test_page", arguments: args })).isError).toBe(true);
    }
    expect(run).not.toHaveBeenCalled();
    const args = { pageId: "account", viewport: "mobile", steps: [
      step, { action: "assert_visible", selector: ".dialog" },
    ] };
    expect((await client.callTool({ name: "test_page", arguments: args })).isError).toBeFalsy();
    expect(run).toHaveBeenCalledWith({ name: "test_page", args });
    const patch = { pageId: "account", revision: "revision", id: "heading", props: { text: "Login" } };
    await client.callTool({ name: "update_block", arguments: patch });
    expect(run).toHaveBeenCalledWith({ name: "update_block", args: patch });
  });
  it("exposes dialog-free tools but rejects arbitrary paths and unbounded file inputs", async () => {
    const { client, run } = await setup("yolo");
    const invoke = (name: string, args: object) => client.callTool({ name, arguments: { revision: "r", ...args } });
    const file = { name: "hero.png", dataBase64: "iVBORw0KGgo=" };
    for (const args of [
      { path: "C:/unshared.png" }, { file: { ...file, name: "../hero.png" } },
      { file: { ...file, name: "CON.png" } }, { file: { ...file, name: "dir\\hero.png" } },
      { file: { ...file, totalBytes: 5242881 } }, { file: { ...file, dataBase64: "!!!" } },
      { file: { ...file, dataBase64: "a".repeat(458756) } },
    ]) expect((await invoke("import_asset", { kind: "images", ...args })).isError).toBe(true);
    expect((await invoke("export_project", { mode: "multi", directory: "out" })).isError).toBe(true);
    expect((await invoke("save_project", { path: "other.amg" })).isError).toBe(true);
    expect((await invoke("update_page", { slug: "../../private" })).isError).toBe(true);
    expect(run).not.toHaveBeenCalled();
    for (const [name, args] of [
      ["import_asset", { kind: "images", file }],
      ["update_page", { pageTitle: "Astra", meta: { description: "A guide" } }],
      ["save_project", {}], ["export_project", { mode: "single", pageId: "home" }],
    ] as const) {
      expect((await invoke(name, args)).isError).toBeFalsy();
      expect(run).toHaveBeenCalledWith({ name, args: { revision: "r", ...args } });
    }
  });
  it("validates definitions and paired application palettes before forwarding a proposal", async () => {
    const { client, run } = await setup("review");
    const invoke = (name: string, args: Record<string, unknown>) => client.callTool({ name, arguments: { revision: "r", ...args } });
    const widget = {
      type: "custom-notice", label: "Notice", props: { title: { type: "text", label: "Title", default: "Hello" } },
      parts: [{ tag: "strong", textProp: "title" }],
    };
    for (const invalid of [
      { type: "heading" }, { script: "alert(1)" }, { styles: { background: "url(https://example.org)" } },
      { parts: [{ tag: "script" }] }, { parts: [{ tag: "a", hrefProp: "title" }] },
      { parts: [{ tag: "span", textProp: "missing" }] }, { parts: [{ tag: "div", parent: 0 }] },
      { props: { onclick: widget.props.title } }, { props: { token: widget.props.title } },
      { props: { title: { ...widget.props.title, default: "<script>" } } },
    ]) expect((await invoke("create_widget_type", { widget: { ...widget, ...invalid } })).isError).toBe(true);
    for (const invalid of [
      { light: { accent: "url(x)" } }, { dark: { bgPrimary: "#123" } }, { light: { other: "#ff0000" } },
      { theme: "dark" }, { codePreferences: {} },
    ]) expect((await invoke("create_ui_theme", { name: "Ocean", ...invalid })).isError).toBe(true);
    expect(run).not.toHaveBeenCalled();
    expect((await invoke("create_widget_type", { widget })).isError).toBeFalsy();
    expect(run).toHaveBeenCalledWith({ name: "create_widget_type", args: { revision: "r", widget } });
    const colors = { name: "Ocean", light: { accent: "#3333ff" }, dark: { textPrimary: "#ffffee" } };
    expect((await invoke("create_ui_theme", colors)).isError).toBeFalsy();
    expect(run).toHaveBeenCalledWith({ name: "create_ui_theme", args: { revision: "r", ...colors } });
  });
  it("validates strict input before calling the editor and accepts references in batches", async () => {
    const { client, run } = await setup("review");
    const invoke = async (args: unknown) => client.callTool({ name: "edit_blocks", arguments: args as Record<string, unknown> });
    const changes = [
      { op: "add", type: "container", ref: "row_1", classes: ["settings"] },
      { op: "add", type: "heading", parentId: "$row_1", styles: { "font-size": "2em" } },
    ];
    expect((await invoke({ changes })).isError).toBe(true);
    expect((await invoke({ revision: "current", changes, extra: 1 })).isError).toBe(true);
    expect((await invoke({ revision: "current", changes: [{ op: "add", type: "button", events: {} }] })).isError).toBe(true);
    expect(run).not.toHaveBeenCalled();
    const args = { revision: "current", changes };
    expect((await invoke(args)).isError).toBeFalsy();
    expect(run).toHaveBeenCalledWith({ name: "edit_blocks", args });
  });
});
