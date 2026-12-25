import { randomUUID } from "node:crypto";
import { pathToFileURL } from "node:url";
import { join } from "node:path";
import { app, clipboard, ipcMain, type BrowserWindow, type IpcMainInvokeEvent } from "electron";
import { z } from "zod";
import type { CallToolResult } from "@modelcontextprotocol/server";
import { accessModes } from "../../shared/editor/access";
import type { EditorReply, EditorRequest, McpStatus } from "../../shared/editor/tools";
import type { ProjectSessionRegistry } from "../projects/projectSession";
import type { ResourceProjectFiles } from "../projects/projectResourceContext";
import type { startServer } from "./server";

const startOptions = z.strictObject({
  mode: z.enum(accessModes), port: z.int().min(1024).max(65535), sessionId: z.string().min(1),
});
const inactive = { running: false } as const;

export function registerMcpIpc(
  getWindow: () => BrowserWindow | null,
  sessions: ProjectSessionRegistry,
  moduleDirectory: string,
  projectFiles: ResourceProjectFiles,
) {
  type Server = Awaited<ReturnType<typeof startServer>>;
  let server: Server | undefined;
  let status: McpStatus = inactive;
  let sharedId: string | undefined;
  let generation = 0;
  let operations: AbortController | undefined;
  let detach = () => {};
  const pending = new Map<string, (reply: EditorReply) => void>();
  const renderer = process.env.ELECTRON_RENDERER_URL ??
    pathToFileURL(join(moduleDirectory, "../renderer/index.html")).href;

  function trusted(event: IpcMainInvokeEvent) {
    const web = getWindow()?.webContents;
    const frame = event.senderFrame;
    if (!web || event.sender !== web || !frame || frame !== web.mainFrame ||
        new URL(frame.url).href.split(/[?#]/)[0] !== new URL(renderer).href.split(/[?#]/)[0]) {
      throw new Error("MCP controls are available only in the editor.");
    }
    return web;
  }

  function notify() {
    const web = getWindow()?.webContents;
    if (web && !web.isDestroyed()) web.send("mcp:status-changed", status);
  }

  function stop() {
    if (!sharedId) return;
    generation++;
    operations?.abort();
    operations = undefined;
    detach();
    sharedId = undefined;
    server?.close();
    server = undefined;
    status = inactive;
    for (const resolve of pending.values()) resolve({ error: "The project is no longer shared." });
    notify();
  }

  function active() {
    if (sharedId && (sessions.active.id !== sharedId || sessions.active.state !== "active")) stop();
    return !!sharedId;
  }

  function askRenderer(sessionId: string, request: EditorRequest): Promise<EditorReply> {
    const web = getWindow()?.webContents;
    if (!web || web.isDestroyed() || pending.size >= 8) return Promise.resolve({ error: "The editor is busy." });
    return new Promise((resolve) => {
      const id = randomUUID();
      const finish = (reply: EditorReply) => {
        clearTimeout(timer);
        pending.delete(id);
        resolve(reply);
      };
      const timer = setTimeout(() => finish({ error: "The editor did not respond." }), 10000);
      pending.set(id, finish);
      web.send("mcp:request", { id, sessionId, request });
    });
  }

  ipcMain.handle("mcp:status", (event) => {
    trusted(event);
    active();
    return status;
  });
  ipcMain.handle("mcp:stop", (event) => { trusted(event); stop(); });
  ipcMain.handle("mcp:copy", (event, kind) => {
    trusted(event);
    if (!active() || !server) throw new Error("Start sharing first.");
    return clipboard.writeText(server.config(z.enum(["codex", "json", "token", "compact-json", "compact-codex"]).parse(kind)));
  });
  ipcMain.handle("mcp:reply", (event, id, reply: EditorReply) => {
    trusted(event);
    if (active()) pending.get(id)?.(reply);
  });
  ipcMain.handle("mcp:start", async (event, input) => {
    const web = trusted(event);
    const { sessionId, port, mode } = startOptions.parse(input);
    if (active()) throw new Error("Stop the current server before starting again.");
    if (sessions.active.id !== sessionId || sessions.active.state !== "active") throw new Error("Open a project first.");
    sharedId = sessionId;
    const current = ++generation;
    operations = new AbortController();
    const signal = operations.signal;
    const isActive = () => current === generation && active();
    const onNavigation = (details: Electron.Event<Electron.WebContentsDidStartNavigationEventParams>) => {
      if (details.isMainFrame && !details.isSameDocument) stop();
    };
    web.on("did-start-navigation", onNavigation);
    web.once("destroyed", stop);
    web.once("render-process-gone", stop);
    detach = () => {
      web.off("did-start-navigation", onNavigation);
      web.off("destroyed", stop);
      web.off("render-process-gone", stop);
    };
    try {
      const { startServer } = await import("./server");
      const running = await startServer({
        port, mode, version: app.getVersion(), isActive,
        async run(request): Promise<CallToolResult> {
          const reply = await askRenderer(sessionId, request);
          if (!isActive()) throw new Error("Sharing stopped.");
          if ("error" in reply) {
            if (request.compact) {
              const { failure } = await import("./compact");
              return failure(reply.error, reply.recovery ?? { code: "unavailable", next: "Read get_project when the editor is ready." });
            }
            return { isError: true, content: [{ type: "text", text: reply.error }] };
          }
          if ("preview" in reply) {
            if (request.name !== "capture_preview") throw new Error("Unexpected preview.");
            const { capturePreview } = await import("./preview");
            const data = await capturePreview(reply.preview, sessions, moduleDirectory, signal);
            if (!isActive()) throw new Error("Sharing stopped.");
            return { content: [{ type: "image", mimeType: "image/png", data }] };
          }
          if ("browser" in reply) {
            if (request.name === "visual_audit") {
              const { visualAudit } = await import("./visualAudit");
              const { failure } = await import("./compact");
              try {
                const audit = await visualAudit(request.args, reply.browser, sessions, moduleDirectory, signal);
                if (!isActive()) throw new Error("Sharing stopped.");
                const latest = await askRenderer(sessionId, { name: "get_project", args: {} });
                if (!isActive() || !("data" in latest) || latest.data.revision !== reply.browser.revision) {
                  return failure("Document changed during the audit.", { code: "stale_revision", next: "Read get_project and repeat the audit." });
                }
                const report: CallToolResult = { content: [{ type: "text", text: JSON.stringify(audit.data) }], structuredContent: audit.data };
                if (audit.image) report.content.push({ type: "image", mimeType: "image/png", data: audit.image });
                return report;
              } catch {
                if (!isActive()) throw new Error("Sharing stopped.");
                return failure("Offline audit could not complete.", { code: "audit_unavailable", next: "Finish other previews and try one viewport or a visible block." });
              }
            }
            if (request.name !== "test_page") throw new Error("Unexpected browser request.");
            const { testPage } = await import("./browserTest");
            const args = { ...request.args, steps: request.args.steps.map((step, index) => {
              if (!request.compact || step.action !== "assert_page" || !step.pageId.startsWith("@")) return step;
              return { ...step, pageId: reply.browser.resolvedPageIds?.[index] ?? step.pageId };
            }) };
            const result = await testPage(args, reply.browser, sessions, moduleDirectory, signal, async pageId => {
              if (!isActive()) return undefined;
              const next = await askRenderer(sessionId, { name: "test_page", args: { ...request.args, pageId } });
              return isActive() && "browser" in next ? next.browser : undefined;
            });
            if (!isActive()) throw new Error("Sharing stopped.");
            const latest = await askRenderer(sessionId, { name: "get_project", args: {} });
            if (!isActive() || !("data" in latest) || latest.data.revision !== reply.browser.revision) {
              throw new Error("Project changed during the browser test. Read the project again.");
            }
            const report: CallToolResult = {
              content: [{ type: "text", text: JSON.stringify(result.data) }], structuredContent: result.data,
            };
            if (result.image) report.content.push({ type: "image", mimeType: "image/png", data: result.image });
            return report;
          }
          const text = JSON.stringify(reply.data);
          if (text.length > 1_000_000) throw new Error("Result too large. Request an outline, a subtree or a smaller range.");
          return { content: [{ type: "text", text }], structuredContent: reply.data };
        },
      });
      if (!isActive()) {
        running.close();
        throw new Error("Sharing stopped.");
      }
      server = running;
      status = { running: true, mode, url: running.url };
      notify();
      return status;
    } catch (error) {
      if (current === generation) stop();
      if ((error as NodeJS.ErrnoException).code === "EADDRINUSE") throw new Error("Port in use. Choose another port.");
      throw error;
    }
  });

  function writable(event: IpcMainInvokeEvent, request: unknown) {
    trusted(event);
    if (!active() || !operations || !status.running || status.mode === "read" ||
        typeof request !== "object" || !request || !("expectedSessionId" in request) || request.expectedSessionId !== sharedId) {
      throw new Error("This project is not shared for editing.");
    }
    return operations.signal;
  }

  ipcMain.handle("mcp:importAsset", async (event, request: unknown) => {
    const signal = writable(event, request);
    const { importAsset } = await import("./files");
    signal.throwIfAborted();
    return importAsset({ sessions, projectFiles }, request, signal);
  });
  ipcMain.handle("mcp:writeExport", async (event, request: unknown) => {
    const signal = writable(event, request);
    const { writeExport } = await import("./files");
    signal.throwIfAborted();
    return writeExport(app.getPath("downloads"), request, signal);
  });
  return stop;
}
