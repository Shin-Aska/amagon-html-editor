import * as path from "path";
import { describe, expect, it, vi } from "vitest";
import { ProjectSessionRegistry } from "./projects/projectSession";
import { registerAppProtocols, type AppProtocolContext } from "./registerAppProtocols";

type Handler = (request: Request) => Promise<Response> | Response;

const setupProtocols = (overrides: Partial<AppProtocolContext> = {}) => {
  const handlers = new Map<string, Handler>();
  const base = path.resolve("C:/project/public/frameworks");
  const context: AppProtocolContext = {
    isPackaged: false,
    appPath: "C:/project",
    moduleDirectory: path.resolve("C:/project/out/main"),
    protocol: { handle: (scheme, handler) => handlers.set(scheme, handler) },
    exists: () => true,
    readFile: vi.fn(async () => Buffer.from("body")),
    sessions: new ProjectSessionRegistry(),
    getMimeType: () => "text/css",
    ...overrides,
  };
  registerAppProtocols(context);
  return { handlers, base, context };
};

const setup = (overrides: Partial<AppProtocolContext> = {}) => {
  const { handlers, base } = setupProtocols(overrides);
  const framework = handlers.get("app-framework");
  if (framework === undefined) throw new Error("framework handler missing");
  return { handlers, framework, base };
};

describe("app protocol registration", () => {
  it("serves framework content with the baseline MIME", async () => {
    const { framework } = setup();
    const response = await framework(new Request("app-framework://asset/bootstrap.css"));
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("text/css");
    expect(response.headers.get("content-length")).toBe("4");
    expect(response.headers.get("access-control-allow-origin")).toBe("*");
    await expect(response.text()).resolves.toBe("body");
  });

  it("registers media after the framework protocol", () => {
    const { handlers } = setup();
    expect([...handlers.keys()]).toEqual(["app-framework", "app-media"]);
    expect(handlers.get("app-media")).toEqual(expect.any(Function));
  });

  it("returns 400 for a missing framework path", async () => {
    const { framework } = setup();
    const response = await framework(new Request("app-framework://asset/"));
    expect(response.status).toBe(400);
  });

  it("returns 403 for decoded traversal", async () => {
    const { framework } = setup();
    const response = await framework(new Request("app-framework://asset/%2e%2e%2fsecret.txt"));
    expect(response.status).toBe(403);
    await expect(response.text()).resolves.toBe("Forbidden: path traversal detected");
  });

  it("returns 404 when the framework file is not found", async () => {
    const { framework } = setup({ exists: () => false });
    const response = await framework(new Request("app-framework://asset/missing.css"));
    expect(response.status).toBe(404);
    await expect(response.text()).resolves.toBe("File not found");
  });

  it("returns 500 with the read error text", async () => {
    const { framework } = setup({ readFile: async () => { throw new Error("disk failed"); } });
    const response = await framework(new Request("app-framework://asset/broken.css"));
    expect(response.status).toBe(500);
    await expect(response.text()).resolves.toBe("Error reading file: disk failed");
  });
});

describe("bundled framework transfers on Windows", () => {
  function nativeSetup(overrides: Partial<AppProtocolContext> = {}) {
    type Registrar = NonNullable<AppProtocolContext["protocol"]["registerFileProtocol"]>;
    const registerFileProtocol = vi.fn<Registrar>(() => true);
    const handle = vi.fn();
    const { context } = setupProtocols({
      platform: "win32", isPackaged: true, protocol: { handle, registerFileProtocol }, ...overrides,
    });
    const [scheme, handler] = registerFileProtocol.mock.calls[0];
    const request = (url: string) => {
      const respond = vi.fn();
      handler({ url, method: "GET", referrer: "", headers: {} }, respond);
      expect(respond).toHaveBeenCalledOnce();
      return respond.mock.calls[0][0];
    };
    return { scheme, handle, request, context };
  }

  it("passes only a validated package path to the native loader and keeps project media scoped", () => {
    const { scheme, handle, request, context } = nativeSetup();
    expect(scheme).toBe("app-framework");
    expect(handle).toHaveBeenCalledExactlyOnceWith("app-media", expect.any(Function));
    expect(request("app-framework://asset/fonts/icon.woff2?v=1")).toEqual({
      path: path.resolve(context.appPath, "out/renderer/frameworks/fonts/icon.woff2"),
    });
    expect(context.readFile).not.toHaveBeenCalled();
  });

  it("refuses alternate hosts, malformed paths, traversal and Windows streams before disk access", () => {
    const exists = vi.fn(() => true);
    const { request } = nativeSetup({ exists });
    for (const url of [
      "app-framework://other/file.css", "app-framework://asset/", "app-framework://asset/%zz",
      "app-framework://asset/..%2fsecret", "app-framework://asset/..%5csecret",
      "app-framework://asset/file.css%3Asecret", "app-framework://asset/file.css%00",
    ]) {
      expect(request(url)).toEqual({ error: -10 });
    }
    expect(exists).not.toHaveBeenCalled();
  });

  it("rejects missing native assets", () => {
    const { request } = nativeSetup({ exists: () => false });
    expect(request("app-framework://asset/missing.css")).toEqual({ error: -6 });
  });

  it("retains the response handler on other platforms", () => {
    const registerFileProtocol = vi.fn(() => true);
    const handle = vi.fn();
    setupProtocols({ platform: "linux", protocol: { handle, registerFileProtocol } });
    expect(handle).toHaveBeenCalledWith("app-framework", expect.any(Function));
    expect(registerFileProtocol).not.toHaveBeenCalled();
  });
});
