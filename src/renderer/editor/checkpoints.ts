import type { EditorRequest } from "../../shared/editor/tools";
import { checkText } from "../../shared/editor/validation";
import type { ProjectSessionId } from "../../shared/projects/projectIpcContract";
import { LegacyProjectDocumentSchema } from "../../shared/projects/projectDocumentSchema";
import { buildProjectSnapshot } from "../project/projectSnapshot";
import { projectCommands } from "../project/projectCommands";
import { useProjectStore } from "../store/projectStore";
import type { Block } from "../store/types";
import { publicData } from "./readProject";
import { changedPageEntries } from "./pageHistory";
import { assertWritablePage, linkedRoots, sameComponentContents, validateTree } from "./sharedComponents";
import { differences, same, website, websiteProposal, type Website } from "./websiteChange";
import type { Proposal } from "./proposals";

type Checkpoint = { id: string; name: string; bytes: number; site: Website };
const MAX_COUNT = 8;
const MAX_BYTES = 8 * 1024 * 1024;

function protectedBlocks(site: Website) {
  const locked: unknown[] = [];
  for (const page of site.pages) {
    function visit(nodes: Block[], parent: string[]) {
      for (const b of nodes) {
        if (b.locked) locked.push([page.id, parent, b]);
        else visit(b.children, [...parent, b.id]);
      }
    }
    visit(page.blocks, []);
  }
  return locked;
}

function describe(site: Website, target: Website) {
  const diff = differences(site, target);
  const pages = diff.affected.map(id => ({
    id, title: (diff.old.get(id) ?? diff.next.get(id))!.title,
    action: !diff.old.has(id) ? "restore" : !diff.next.has(id) ? "remove" : "update",
  }));
  return { pages: pages.slice(0, 80), total: pages.length, pageOrder: diff.order, styles: diff.css, settings: diff.keys };
}

// Compare in chronological order. Return just changed field names, never the
// checkpoint's raw HTML, project paths, CSS text, or potentially large values.
function compare(checkpoint: Website, current: Website) {
  const diff = differences(checkpoint, current);
  let remaining = 16;
  const fields = (a: object, b: object) => {
    const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
    return [...keys].filter(key => !same(Reflect.get(a, key), Reflect.get(b, key)));
  };
  const pages = diff.affected.slice(0, 80).map(id => {
    const before = diff.old.get(id), after = diff.next.get(id);
    const title = (after ?? before)!.title;
    if (!before || !after) return { id, title, change: after ? "added" : "removed" };
    const [delta] = changedPageEntries([{ page: before, blocks: after.blocks }]);
    const old = new Map(delta.before.map(entry => [entry.block.id, entry]));
    const next = new Map(delta.after.map(entry => [entry.block.id, entry]));
    const ids = [...new Set([...old.keys(), ...next.keys()])];
    const blocks = ids.slice(0, remaining).map(id => {
      const a = old.get(id), b = next.get(id);
      const type = (b ?? a)!.block.type;
      if (!a || !b) return { id, type, change: b ? "added" : "removed" };
      const changes = fields(a.block, b.block).flatMap(key =>
        key === "props" || key === "styles" ? fields(a.block[key], b.block[key]).map(field => key + "." + field) : [key]);
      if (a.parentId !== b.parentId || a.index !== b.index) changes.push("position");
      return { id, type, change: "updated", fields: changes.slice(0, 12), omittedFields: Math.max(0, changes.length - 12) };
    });
    remaining -= blocks.length;
    return { id, title, change: "updated", fields: fields(before, after).filter(key => key !== "blocks"),
      blocks, omittedBlocks: ids.length - blocks.length };
  });
  return { pages, total: diff.affected.length, pageOrder: diff.order, styles: diff.css, settings: diff.keys,
    note: "Changes since the checkpoint. Lists up to 80 pages and 16 changed blocks. Restoring undoes these changes." };
}

/** No snapshots in project files, recent projects, shared preferences or server globals. */
export class Checkpoints {
  private readonly records: Checkpoint[] = [];
  constructor(private readonly sessionId: ProjectSessionId) {}

  clear() { this.records.length = 0; }
  private lookup(id: string) {
    const point = this.records.find(item => item.id === id);
    if (!point) throw new Error("Unknown or expired checkpoint.");
    return point;
  }
  read(request: Extract<EditorRequest, { name: "list_checkpoints" | "compare_checkpoint" }>, revision: string) {
    if (request.name === "list_checkpoints") return publicData({ revision, limit: MAX_COUNT, maxBytes: MAX_BYTES,
      checkpoints: this.records.map(({ id, name, bytes }) => ({ checkpointId: id, name, bytes })) });
    const point = this.lookup(request.args.checkpointId);
    return publicData({ revision, checkpointId: point.id, name: point.name, ...compare(point.site, website()) });
  }

  private validate(site: Website, paths: readonly string[]) {
    const project = useProjectStore.getState();
    const current = projectCommands.state.session;
    if (!current || current.sessionId !== this.sessionId) throw new Error("Project is no longer shared.");
    const components = new Map<string, Block>();
    for (const page of site.pages) {
      assertWritablePage(page);
      validateTree(page.blocks);
      for (const root of linkedRoots(page.blocks)) {
        const previous = components.get(root.sharedComponent.id);
        if (previous && !sameComponentContents(previous, root)) throw new Error("Linked copies differ. Compare the pages.");
        components.set(root.sharedComponent.id, root);
      }
      if (page.folderId && !project.folders.some(f => f.id === page.folderId)) throw new Error("A checkpoint folder was removed.");
    }
    const data = { pages: site.pages, customCss: site.css, userBlocks: [],
      projectSettings: { ...project.settings, ...site.settings } };
    if (!LegacyProjectDocumentSchema.safeParse(data).success) throw new Error("Invalid checkpoint document.");
    const snapshot = buildProjectSnapshot({
      project: data, sessionKind: current.kind, operation: "save", sessionId: this.sessionId,
      currentPageId: null, flushedBlocks: [], customCss: site.css, availableAssetPaths: paths,
    });
    if (!snapshot.ok || snapshot.warnings?.some(issue => issue.code === "missing-asset"))
      throw new Error("Checkpoint has missing or unavailable project assets.");
  }

  propose(request: Extract<EditorRequest, { name: "create_checkpoint" | "restore_checkpoint" }>, paths: readonly string[]): Proposal {
    const current = website();
    if (request.name === "create_checkpoint") {
      const { name } = request.args;
      checkText(name);
      this.validate(current, paths);
      const bytes = new TextEncoder().encode(JSON.stringify(current)).byteLength;
      if (bytes > MAX_BYTES) throw new Error("Website too large for a checkpoint (8 MiB maximum).");
      const id = crypto.randomUUID();
      const retained = [...this.records];
      let size = retained.reduce((n, item) => n + item.bytes, bytes);
      while (retained.length >= MAX_COUNT || size > MAX_BYTES) size -= retained.shift()!.bytes;
      const point = { id, name, bytes, site: structuredClone(current) };
      const list = (points: Checkpoint[]) => JSON.stringify(points.map(p => ({ name: p.name, bytes: p.bytes, id: p.id })), null, 2);
      return {
        label: "Keep checkpoint · " + name, language: "json", checkpointId: id,
        summary: ["In memory until sharing stops. Files and application appearance are excluded.",
          ...(retained.length < this.records.length ? ["Expires the oldest checkpoints to stay within the memory budget."] : [])],
        before: list(this.records), after: list([...retained, point]),
        apply: () => { this.records.splice(0, this.records.length, ...retained, point); },
      };
    }
    const point = this.lookup(request.args.checkpointId);
    const target = structuredClone(point.site);
    current.pages.forEach(assertWritablePage);
    this.validate(target, paths);
    if (!same(protectedBlocks(current), protectedBlocks(target))) throw new Error("Checkpoint would modify locked content.");
    const delta = describe(current, target);
    const proposal = websiteProposal("Restore checkpoint · " + point.name, current, target, [
      "Replaces later website edits. Assets, exported files and application appearance stay unchanged.",
      ...delta.pages.map(p => p.action + " · " + p.title),
      ...delta.settings.map(name => "Website · " + name), ...(delta.styles ? ["Website CSS"] : []),
    ]);
    return { ...proposal, checkpointId: point.id, confirmLabel: "Restore checkpoint" };
  }
}
