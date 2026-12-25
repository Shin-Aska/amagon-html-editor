// @vitest-environment node
import { request } from "node:http";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client";
import { startServer, type ServerOptions } from "./server";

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
