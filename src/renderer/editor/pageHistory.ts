import { portableText } from "../../shared/editor/portableText";
import { clearMediaReferences } from "../../shared/projects/projectPortability";
import type { Block, HistoryChange, Page } from "../store/types";
import { hasInvalidHtmlDraft } from "../utils/codeEditingSession";
import type { PageEdit } from "./sharedComponents";

interface PageAccess {
  pages(): Page[];
  replace(replacements: ReadonlyMap<string, Block[]>): void;
}

function entries(blocks: Block[]) {
  const result = new Map<string, { parentId: string | null; index: number; block: Omit<Block, "children"> }>();
  function visit(nodes: Block[], parentId: string | null) {
    nodes.forEach(({ children, ...block }, index) => {
      if (result.has(block.id)) throw new Error("Duplicate block ID on this page. Fix the page before editing.");
      result.set(block.id, { parentId, index, block });
      visit(children, block.id);
    });
  }
  visit(blocks, null);
  return result;
}

// An insertion or deletion shifts every following index. Compare relative
// positions among siblings that still have the same parent on both sides.
function relativePositions(tree: ReturnType<typeof entries>, other: ReturnType<typeof entries>) {
  const counts = new Map<string | null, number>();
  const order = new Map<string, number>();
  for (const [id, { parentId }] of tree) {
    if (other.get(id)?.parentId !== parentId) continue;
    const position = counts.get(parentId) ?? 0;
    order.set(id, position);
    counts.set(parentId, position + 1);
  }
  return order;
}

/** Compare only changed nodes, ignoring index shifts caused by insertions and deletions. */
export function changedPageEntries(edits: PageEdit[]) {
  return edits.map(({ page, blocks }) => {
    const before = entries(page.blocks);
    const after = entries(blocks);
    const ids = new Set([...before.keys(), ...after.keys()]);
    const oldOrder = relativePositions(before, after);
    const newOrder = relativePositions(after, before);
    const changed = [...ids].filter(id => {
      const a = before.get(id);
      const b = after.get(id);
      return !a || !b || a.parentId !== b.parentId || oldOrder.get(id) !== newOrder.get(id)
        || JSON.stringify(a.block) !== JSON.stringify(b.block);
    });
    return { title: page.title, pageId: page.id,
      before: changed.flatMap(id => before.get(id) ?? []),
      after: changed.flatMap(id => after.get(id) ?? []) };
  });
}

/** Review the exact changed nodes, including their positions, without sending the entire site to Monaco. */
export function pageDiff(edits: PageEdit[]) {
  const changes = changedPageEntries(edits);
  function format(side: "before" | "after") {
    return JSON.stringify(changes.map(c => ({ page: c.title, pageId: c.pageId, blocks: c[side] })),
      (_, v) => typeof v === "string" ? portableText(v) : v, 2);
  }
  return { before: format("before"), after: format("after") };
}

export function pageHistory(
  label: string, edits: PageEdit[], currentPageId: string, access: PageAccess,
): HistoryChange {
  const diff = pageDiff(edits);
  const old = new Map(edits.map(e => [e.page.id, e.page.blocks]));
  const next = new Map(edits.map(e => [e.page.id, e.blocks]));
  const pageIds = [...old.keys()];
  const matches = (candidate: Map<string, Block[]>) => {
    const pages = access.pages();
    return pageIds.every(id => {
      const page = pages.find(p => p.id === id);
      if (!page || hasInvalidHtmlDraft(id)) return false;
      // The current canvas has its own snapshots in the editor history.
      return id === currentPageId || page.blocks === candidate.get(id)
        || JSON.stringify(page.blocks) === JSON.stringify(candidate.get(id));
    });
  };
  return {
    ...diff, pageIds, label, language: "json", preserveCanvas: !old.has(currentPageId),
    withoutMedia(url) {
      const updated = clearMediaReferences(edits, url);
      return updated === edits ? this : pageHistory(label, updated, currentPageId, access);
    },
    current() {
      if (matches(next)) return diff.after;
      if (matches(old)) return diff.before;
      return undefined;
    },
    apply(direction) {
      const undo = direction === "undo";
      if (!matches(undo ? next : old)) throw new Error("A target page has changed.");
      access.replace(undo ? old : next);
    },
  };
}
