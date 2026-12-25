// @vitest-environment node
import { mkdtemp, readFile, readdir, rm, symlink } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { unzipSync } from "fflate";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { parseProjectSessionId } from "../../shared/projects/projectIpcContract";
import { ProjectSession, ProjectSessionRegistry } from "../projects/projectSession";
import { createDefaultProjectServiceFiles } from "../projects/projectServiceFiles";
import { importAsset, writeExport } from "./files";

let root: string;
beforeEach(async () => { root = await mkdtemp(path.join(os.tmpdir(), "amagon-mcp-io-")); });
afterEach(async () => { await rm(root, { recursive: true, force: true }); });

function fixture() {
  const sessions = new ProjectSessionRegistry();
  const session = ProjectSession.createAmg({ sourcePath: path.join(root, "test.amg"), workspacePath: root });
  sessions.activate(session);
  const expectedSessionId = parseProjectSessionId(session.id);
  const control = new AbortController();
  const context = { sessions, projectFiles: createDefaultProjectServiceFiles() };
  return { expectedSessionId, context, control, signal: control.signal };
}

describe("project-only MCP file operations", () => {
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=", "base64");
  it("tracks new assets, never overwrites files and returns portable font metadata", async () => {
    const { context, expectedSessionId, signal } = fixture();
    const file = { expectedSessionId, kind: "images", name: "picture.png", bytes: png };
    expect(await importAsset(context, file, signal)).toMatchObject({
      success: true, changed: true, workspaceGeneration: 1, value: { relativePath: "assets/picture.png" },
    });
    expect(await importAsset(context, { ...file, bytes: png.subarray(0, 8) }, signal)).toMatchObject({
      success: false, changed: false, workspaceGeneration: 1,
    });
    expect(await readFile(path.join(root, "assets", file.name))).toEqual(png);
    const font = { expectedSessionId, kind: "fonts", name: "Site Font.woff2", bytes: Buffer.from("wOF2") };
    const result = await importAsset(context, font, signal);
    expect(result).toMatchObject({ success: true, workspaceGeneration: 2, value: {
      font: { name: "Site Font", relativePath: "assets/fonts/Site Font.woff2", format: "woff2", source: "imported" },
    } });
    expect(JSON.stringify(result)).not.toContain(root);
    expect(await importAsset(context, {
      expectedSessionId, kind: "videos", name: "clip.webm", bytes: Buffer.from([0x1a, 0x45, 0xdf, 0xa3]),
    }, signal)).toMatchObject({ success: true, workspaceGeneration: 3 });
  });

  it("rejects invalid names, content, kind, stale sessions and stopped transfers before creating files", async () => {
    const { context, expectedSessionId, signal, control } = fixture();
    const file = { expectedSessionId, kind: "images", name: "icon.png", bytes: png };
    for (const patch of [
      { name: "../x.png" }, { name: "nested/x.png" }, { name: "icon.svg" }, { name: "icon.html" },
      { name: "C:\\unsafe.png" }, { path: "private.png" }, { bytes: Buffer.from("<script>") },
      { kind: "fonts" }, { bytes: new Uint8Array(5 * 1024 * 1024 + 1) }, { expectedSessionId: "x".repeat(32) },
    ]) {
      expect(await importAsset(context, { ...file, ...patch }, signal)).toMatchObject({ success: false, changed: false });
    }
    control.abort();
    expect(await importAsset(context, file, signal)).toMatchObject({ success: false, changed: false });
    expect(await readdir(root)).toEqual([]);
  });

  it("refuses to import through linked directories", async () => {
    const { context, expectedSessionId, signal } = fixture();
    await symlink(root, path.join(root, "assets"), process.platform === "win32" ? "junction" : "dir");
    expect(await importAsset(context, { expectedSessionId, kind: "images", name: "icon.png", bytes: png }, signal))
      .toMatchObject({ success: false });
    expect(await readdir(root)).toEqual(["assets"]);
  });

  it("writes unique HTML and ZIP downloads with no directory or device paths", async () => {
    const { expectedSessionId, signal, control } = fixture();
    const page = { path: "index.html", content: "<h1>Démo</h1>" };
    const single = { expectedSessionId, projectName: "../../Project", mode: "single", files: [page] };
    const result = await writeExport(root, single, signal);
    expect(result.fileName).toMatch(/^Amagon-[\w-]+\.html$/);
    expect(result.bytes).toBe(Buffer.byteLength(page.content));
    expect(await readFile(path.join(root, result.fileName), "utf8")).toBe(page.content);
    const multi = { ...single, mode: "multi", files: [page, { path: "assets/cover.png", content: png }] };
    const zip = await writeExport(root, multi, signal);
    expect(zip).toMatchObject({ destination: "downloads", entryPoint: page.path, fileCount: 2 });
    const files = unzipSync(await readFile(path.join(root, zip.fileName)));
    expect(Buffer.from(files["assets/cover.png"])).toEqual(png);
    expect(Buffer.from(files[page.path]).toString()).toBe(page.content);
    for (const name of ["../other.html", "/outside", "C:\\private", "con.txt", "INDEX.html"]) {
      await expect(writeExport(root, { ...multi, files: [page, { ...page, path: name }] }, signal)).rejects.toThrow();
    }
    await expect(writeExport(root, { ...multi, mode: "single" }, signal)).rejects.toThrow();
    control.abort();
    await expect(writeExport(root, single, signal)).rejects.toThrow();
    expect((await readdir(root)).sort()).toEqual([result.fileName, zip.fileName].sort());
  });
});
