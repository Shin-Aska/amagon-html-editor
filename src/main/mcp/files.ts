import { randomUUID } from "node:crypto";
import { mkdir, open, unlink } from "node:fs/promises";
import path from "node:path";
import { TextReader, Uint8ArrayReader, Uint8ArrayWriter, ZipWriter } from "@zip.js/zip.js";
import { z } from "zod";
import { checkAssetFile, uploadedAsset, type ExportReceipt } from "../../shared/editor/files";
import { canonicalizePortablePath } from "../../shared/projects/assetReference";
import { ProjectSessionIdSchema } from "../../shared/projects/projectIpcContract";
import { resolveMutationPath } from "../projects/mutationPath";
import { runProjectMutation } from "../projects/projectMutation";
import { runMutationBoundary } from "../projects/projectMutationBoundary";
import { importedFont, resourceMutationContext, type ProjectResourceContext } from "../projects/projectResourceContext";

// Only remove an incomplete file if this call successfully created it.
async function createFile(target: string, bytes: Uint8Array, signal: AbortSignal) {
  signal.throwIfAborted();
  const handle = await open(target, "wx", 0o600);
  try {
    try {
      await handle.writeFile(bytes, { signal });
      await handle.sync();
      signal.throwIfAborted();
    } finally {
      await handle.close();
    }
  } catch (error) {
    await unlink(target);
    throw error;
  }
}

const upload = uploadedAsset.extend({ expectedSessionId: ProjectSessionIdSchema });

export function importAsset(
  context: Pick<ProjectResourceContext, "sessions" | "projectFiles">,
  request: unknown, signal: AbortSignal,
) {
  return runMutationBoundary(context.sessions, request, async expectedSessionId => {
    const file = upload.parse(request);
    checkAssetFile(file);
    const mutation = resourceMutationContext(context, expectedSessionId);
    return runProjectMutation(mutation.context, async () => {
      signal.throwIfAborted();
      const directory = file.kind === "fonts" ? "assets/fonts" : "assets";
      const root = mutation.workspacePath;
      await mkdir(await resolveMutationPath(root, directory), { recursive: true });
      const ext = path.extname(file.name);
      const base = path.basename(file.name, ext);
      const relativePath = directory + "/" + file.name;
      await createFile(await resolveMutationPath(root, relativePath), file.bytes, signal);
      const font = file.kind === "fonts" ? importedFont({ fileName: file.name, relativePath }, base, "imported") : undefined;
      return { relativePath, font };
    });
  });
}

const download = z.strictObject({
  expectedSessionId: ProjectSessionIdSchema,
  projectName: z.string(),
  mode: z.enum(["single", "multi"]),
  files: z.array(z.strictObject({
    path: z.string(), content: z.union([z.string(), z.instanceof(Uint8Array)]),
  })).min(1),
});

export async function writeExport(downloads: string, input: unknown, signal: AbortSignal): Promise<ExportReceipt> {
  const { files, mode, projectName } = download.parse(input);
  const names = new Set<string>();
  for (const file of files) {
    const name = canonicalizePortablePath(file.path).toLowerCase();
    if (names.has(name)) throw new Error("Duplicate export filename.");
    names.add(name);
  }
  const pages = files.filter(file => /^[^/]+\.html$/i.test(file.path));
  const entry = pages.find(file => file.path === "index.html") ?? pages[0];
  if (!entry || typeof entry.content !== "string") throw new Error("Missing HTML page.");

  let bytes: Uint8Array;
  if (mode === "single") {
    if (files.length !== 1) throw new Error("Single-page export contains dependencies.");
    bytes = Buffer.from(entry.content, "utf8");
  } else {
    const zip = new ZipWriter(new Uint8ArrayWriter(), { useWebWorkers: false });
    for (const { path: name, content } of files) {
      signal.throwIfAborted();
      const reader = typeof content === "string" ? new TextReader(content) : new Uint8ArrayReader(content);
      await zip.add(name, reader, { level: typeof content === "string" ? 6 : 0, signal });
    }
    bytes = await zip.close();
  }

  // No client-provided paths, no reuse of output directories, no shell.openPath.
  const slug = projectName.replace(/[^a-zA-Z0-9_-]+/g, "-").slice(0, 60) || "site";
  const fileName = "Amagon-" + slug + "-" + randomUUID().slice(0, 8) + (mode === "single" ? ".html" : ".zip");
  await createFile(path.join(downloads, fileName), bytes, signal);
  return { destination: "downloads", fileName, entryPoint: mode === "single" ? fileName : entry.path,
    fileCount: files.length, bytes: bytes.byteLength };
}
