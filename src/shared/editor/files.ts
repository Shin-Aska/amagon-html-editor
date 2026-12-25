import { z } from "zod";
import { canonicalizePortablePath } from "../projects/assetReference";
import type { ProjectSessionId } from "../projects/projectIpcContract";

// Leave room for the JSON-RPC envelope within the 512 KiB HTTP limit.
// Match the desktop asset reader's limit for a complete file.
export const CHUNK_BYTES = 336 * 1024;
export const MAX_ASSET_BYTES = 5 * 1024 * 1024;
export const assetKind = z.enum(["images", "videos", "fonts"]);
export const fileName = z.string().min(1).max(120).regex(/^[\p{L}\p{N}_-][\p{L}\p{N}_. -]*\.[a-z0-9]+$/iu)
  .refine(name => {
    try { return canonicalizePortablePath(name) === name; } catch { return false; }
  }, "Use a portable file name without a path.");

export const uploadChunk = z.strictObject({
  name: fileName.describe("File name with extension, without a directory."),
  dataBase64: z.string().min(4).max(CHUNK_BYTES / 3 * 4).base64()
    .describe("Standard base64 of up to 344064 bytes. Encode each chunk independently, without a data URL prefix."),
  totalBytes: z.int().positive().max(MAX_ASSET_BYTES).optional()
    .describe("Total decoded file size. Required on the first chunk of a multi-part upload."),
  uploadId: z.string().uuid().optional().describe("For subsequent chunks, use the returned uploadId."),
  offset: z.int().nonnegative().max(MAX_ASSET_BYTES).optional().describe("Decoded byte offset from nextOffset. Start at zero."),
});

export const uploadedAsset = z.strictObject({
  kind: assetKind, name: fileName,
  bytes: z.instanceof(Uint8Array).refine(b => b.byteLength > 0 && b.byteLength <= MAX_ASSET_BYTES),
});
export type UploadedAsset = z.infer<typeof uploadedAsset>;

// Keep active documents (HTML, SVG, scripts) out of the upload surface.
// These are container signatures, not full image/video/font decoders.
export function checkAssetFile({ bytes, kind, name }: UploadedAsset) {
  const ext = name.slice(name.lastIndexOf(".") + 1).toLowerCase();
  const header = String.fromCharCode(...bytes.subarray(0, 16));
  const starts = (prefix: string) => header.startsWith(prefix);
  const signatures = {
    images: {
      png: starts("\x89PNG\r\n\x1a\n"), jpg: starts("\xff\xd8\xff"), jpeg: starts("\xff\xd8\xff"),
      gif: starts("GIF87a") || starts("GIF89a"), webp: starts("RIFF") && header.slice(8, 12) === "WEBP",
      avif: /^ftypavi[fs]/.test(header.slice(4)), bmp: starts("BM"), ico: starts("\0\0\x01\0"),
    },
    fonts: { woff: starts("wOFF"), woff2: starts("wOF2"), otf: starts("OTTO"), ttf: starts("\0\x01\0\0") || starts("true") },
    videos: {
      webm: starts("\x1a\x45\xdf\xa3"), ogv: starts("OggS"),
      mp4: header.slice(4, 8) === "ftyp", mov: header.slice(4, 8) === "ftyp", m4v: header.slice(4, 8) === "ftyp",
    },
  };
  const accepted: Record<string, boolean> = signatures[kind];
  if (accepted[ext] !== true) throw new Error("Unsupported asset or file header does not match its name and kind.");
}

export type ExportDownload = {
  expectedSessionId: ProjectSessionId;
  projectName: string;
  mode: "single" | "multi";
  files: { path: string; content: string | Uint8Array }[];
};
export type ExportReceipt = {
  destination: "downloads";
  fileName: string;
  entryPoint: string;
  fileCount: number;
  bytes: number;
};
