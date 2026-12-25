import { frameworkAssets } from "../../shared/frameworkAssets";
import { randomBytes } from "node:crypto";
import { app, BrowserWindow, session, type Session } from "electron";
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import type { EditorReply } from "../../shared/editor/tools";
import { registerAppProtocols } from "../registerAppProtocols";
import { getMimeType } from "../mainFileHelpers";
import type { ProjectSessionRegistry } from "../projects/projectSession";

let isolated: Session | undefined;
let capturing = false;
const sizes = { desktop: [1366, 900], tablet: [768, 1024], mobile: [390, 844] };
const bootstrap = `app-framework://asset/${frameworkAssets.bootstrapJs}`;

function previewSession(sessions: ProjectSessionRegistry, moduleDirectory: string) {
  if (isolated) return isolated;
  const partition = session.fromPartition("amagon-mcp-preview", { cache: false });
  partition.setPermissionCheckHandler(() => false);
  partition.setPermissionRequestHandler((_web, _permission, respond) => respond(false));
  partition.on("will-download", event => event.preventDefault());
  partition.webRequest.onBeforeRequest((details, respond) => {
    const permitted = details.resourceType === "script"
      ? details.url === bootstrap
      : /^(?:data:|app-framework:\/\/asset\/|app-media:\/\/project-asset\/)/.test(details.url);
    respond({ cancel: !permitted });
  });
  registerAppProtocols({
    isPackaged: app.isPackaged, appPath: app.getAppPath(), moduleDirectory,
    protocol: partition.protocol,
    // The isolated data document has an opaque origin. Allow its project fonts.
    rendererUrl: "data:text/html,", exists: existsSync, readFile, sessions, getMimeType,
  });
  isolated = partition;
  return partition;
}

export async function withPreviewWindow<T>(
  sessions: ProjectSessionRegistry, moduleDirectory: string, viewport: keyof typeof sizes,
  interactive: boolean, signal: AbortSignal, run: (win: BrowserWindow) => Promise<T>,
): Promise<T> {
  if (capturing) throw new Error("Another preview is in progress.");
  if (signal.aborted) throw new Error("Sharing stopped.");
  const [width, height] = sizes[viewport];
  const win = new BrowserWindow({
    // Windows' resize border can take a CSS pixel even on a frameless
    // window, causing a 768px media query to fail in the tablet preview.
    show: false, width, height, useContentSize: true, frame: false, thickFrame: false, skipTaskbar: true,
    webPreferences: {
      session: previewSession(sessions, moduleDirectory), javascript: interactive, nodeIntegration: false,
      sandbox: true, contextIsolation: true, backgroundThrottling: false, webSecurity: true,
      disableDialogs: true, spellcheck: false, webviewTag: false, devTools: false,
    },
  });
  capturing = true;
  const destroy = () => { if (!win.isDestroyed()) win.destroy(); };
  // An evaluation in a destroyed renderer may never settle. Race it against
  // the window closing so a timeout or Stop sharing releases the preview slot.
  let onClosed: () => void;
  const closed = new Promise<never>((_, reject) => {
    onClosed = () => reject(new Error("Preview closed."));
    win.once("closed", onClosed);
  });
  const timeout = setTimeout(destroy, interactive ? 25000 : 12000);
  signal.addEventListener("abort", destroy, { once: true });
  try {
    win.setContentSize(width, height);
    win.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
    win.webContents.on("will-navigate", event => event.preventDefault());
    win.webContents.on("will-frame-navigate", event => event.preventDefault());
    const value = await Promise.race([closed, run(win)]);
    if (win.isDestroyed()) throw new Error();
    return value;
  } catch {
    if (signal.aborted) throw new Error("Sharing stopped.");
    if (win.isDestroyed()) throw new Error("Offline preview timed out or closed. Try fewer steps.");
    throw new Error("Unable to render this page in the offline preview.");
  } finally {
    capturing = false;
    clearTimeout(timeout);
    win.off("closed", onClosed!);
    signal.removeEventListener("abort", destroy);
    destroy();
  }
}

export async function loadPreview(win: BrowserWindow, html: string, tailwind: boolean, enableBootstrap = false) {
  if (html.length > 2_000_000) throw new Error("Page too large to preview.");
  // Do not authorize script tags or handlers supplied by the document. Only the
  // script we inject here can carry the fresh nonce, even on a Bootstrap page.
  const nonce = randomBytes(24).toString("base64");
  const source = enableBootstrap ? `'nonce-${nonce}'` : "'none'";
  const policy = `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src ${source}; script-src-attr 'none'; img-src data: app-media:; style-src 'unsafe-inline' app-framework:; font-src data: app-media: app-framework:; base-uri 'none'; form-action 'none'">`;
  const script = enableBootstrap ? `<script defer nonce="${nonce}" src="${bootstrap}"></script>` : "";
  let styles = "";
  if (tailwind) {
    const { tailwindPreviewStyles } = await import("./previewStyles");
    styles = "<style>" + await tailwindPreviewStyles(html) + "</style>";
  }
  const document = "<!DOCTYPE html>" + policy + script + styles + html.replace(/^<!doctype html>/i, "");
  await win.loadURL("data:text/html;charset=utf-8;base64," + Buffer.from(document).toString("base64"));
}

export async function captureViewport(win: BrowserWindow) {
  const image = await win.webContents.capturePage();
  if (image.isEmpty()) throw new Error("Empty preview.");
  return image.toPNG().toString("base64");
}

// Render only the document. Never capture the editor, other windows, or the desktop.
export async function capturePreview(
  { html, viewport, tailwind }: Extract<EditorReply, { preview: unknown }>["preview"],
  sessions: ProjectSessionRegistry, moduleDirectory: string, signal: AbortSignal,
) {
  if (html.length > 2_000_000) throw new Error("Page too large to preview.");
  return withPreviewWindow(sessions, moduleDirectory, viewport, false, signal, async win => {
    await loadPreview(win, html, tailwind);
    return captureViewport(win);
  });
}
