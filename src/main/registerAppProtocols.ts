import * as path from "path";
import type { Protocol } from "electron";
import type { ProjectSessionRegistry } from "./projects/projectSession";
import { APP_MEDIA_SCHEME, createProjectMediaHandler } from "./projects/projectMediaProtocol";

export interface AppProtocolContext {
  readonly isPackaged: boolean;
  readonly appPath: string;
  readonly moduleDirectory: string;
  readonly protocol: Pick<Protocol, "handle"> & Partial<Pick<Protocol, "registerFileProtocol">>;
  readonly platform?: NodeJS.Platform;
  readonly exists: (filePath: string) => boolean;
  readonly readFile: (filePath: string) => Promise<Buffer>;
  readonly sessions: ProjectSessionRegistry;
  readonly getMimeType: (filePath: string) => string;
  readonly rendererUrl?: string;
}

const frameworksDirectory = (context: AppProtocolContext): string => (
  context.isPackaged
    ? path.join(context.appPath, "out", "renderer", "frameworks")
    : path.join(context.moduleDirectory, "..", "..", "public", "frameworks")
);

function resolveFramework(context: AppProtocolContext, rawUrl: string) {
  const forbidden = { status: 403, message: "Forbidden: path traversal detected" };
  let relative: string;
  try {
    const url = new URL(rawUrl);
    if (url.host !== "asset" || url.username || url.password) return forbidden;
    relative = decodeURIComponent(url.pathname).replace(/^\/+/, "");
  } catch {
    return { status: 400, message: "Invalid asset URL" };
  }
  if (!relative) return { status: 400, message: "Missing asset path" };
  // Only bundled framework paths. Exclude Windows separators, device prefixes and streams.
  if (relative.split("/").some(part => !/^[\w.-]+$/.test(part) || part.endsWith("."))) return forbidden;
  const base = path.resolve(frameworksDirectory(context));
  const filePath = path.resolve(base, relative);
  if (!filePath.startsWith(`${base}${path.sep}`)) return forbidden;
  if (!context.exists(filePath)) return { status: 404, message: "File not found" };
  return { filePath };
}

function registerFrameworks(context: AppProtocolContext) {
  const { protocol, platform = process.platform } = context;
  // In Electron 42 on Windows, quitting during a JS-backed CSS transfer can
  // leave Mojo reading a freed buffer. Use the native ASAR loader for these
  // immutable files while available. It supplies MIME and CORS headers.
  if (platform === "win32" && protocol.registerFileProtocol) {
    const registered = protocol.registerFileProtocol("app-framework", (request, respond) => {
      const asset = resolveFramework(context, request.url);
      if ("filePath" in asset) respond({ path: asset.filePath });
      else respond({ error: asset.status === 404 ? -6 : -10 }); // File not found or access denied.
    });
    if (!registered) throw new Error("Failed to register app-framework");
    return;
  }
  protocol.handle("app-framework", async (request) => {
    const asset = resolveFramework(context, request.url);
    if ("status" in asset) return new Response(asset.message, { status: asset.status });
    const { filePath } = asset;
    try {
      const data = await context.readFile(filePath);
      return new Response(new Uint8Array(data), { headers: {
        "Content-Type": context.getMimeType(filePath),
        "Content-Length": String(data.byteLength),
        "Access-Control-Allow-Origin": "*",
      } });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      return new Response(`Error reading file: ${message}`, { status: 500 });
    }
  });
}

export const registerAppProtocols = (context: AppProtocolContext): void => {
  registerFrameworks(context);
  const rendererUrl = context.rendererUrl ?? process.env.ELECTRON_RENDERER_URL;
  context.protocol.handle(APP_MEDIA_SCHEME, createProjectMediaHandler({
    sessions: context.sessions,
    mimeType: context.getMimeType,
    rendererOrigin: rendererUrl ? new URL(rendererUrl).origin : "file://",
  }));
};
