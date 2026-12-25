import { checkAssetFile, CHUNK_BYTES, MAX_ASSET_BYTES, type UploadedAsset } from "../../shared/editor/files";
import type { EditorRequest } from "../../shared/editor/tools";

type ImportArgs = Extract<EditorRequest, { name: "import_asset" }>["args"];
type Chunk = NonNullable<ImportArgs["file"]>;
type Progress = { status: "uploading"; uploadId: string; nextOffset: number; totalBytes: number };

// At most one bounded, in-memory upload per sharing session. No project changes
// or review prompts until the complete file can be validated and proposed.
export class AssetUpload {
  private pending?: UploadedAsset & { id: string; offset: number };

  clear() { this.pending = undefined; }

  append(kind: ImportArgs["kind"], file: Chunk): UploadedAsset | Progress {
    const { name, dataBase64, uploadId, offset = 0, totalBytes } = file;
    const decoded = atob(dataBase64);
    const size = decoded.length;
    if (!size || size > CHUNK_BYTES || btoa(decoded) !== dataBase64) throw new Error("Invalid base64 chunk.");
    let current = this.pending;
    if (uploadId === undefined) {
      if (offset !== 0) throw new Error("A new upload must start at byte zero.");
      const total = totalBytes ?? size;
      if (total < size || total > MAX_ASSET_BYTES) throw new Error("Invalid uploaded file size.");
      current = { id: crypto.randomUUID(), name, kind, bytes: new Uint8Array(total), offset: 0 };
    } else if (!current || current.id !== uploadId || current.offset !== offset || name !== current.name ||
        kind !== current.kind || (totalBytes !== undefined && totalBytes !== current.bytes.length)) {
      throw new Error("Upload does not match. Use the original name, kind, uploadId and nextOffset, or restart from zero.");
    }
    if (offset + size > current.bytes.length) throw new Error("Chunk exceeds totalBytes.");
    for (let i = 0; i < size; i++) current.bytes[offset + i] = decoded.charCodeAt(i);
    current.offset += size;
    if (current.offset < current.bytes.length) {
      this.pending = current;
      return { status: "uploading", uploadId: current.id, nextOffset: current.offset, totalBytes: current.bytes.length };
    }
    this.clear();
    const asset = { name, kind, bytes: current.bytes };
    checkAssetFile(asset);
    return asset;
  }
}
