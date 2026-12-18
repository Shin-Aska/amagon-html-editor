import { generateBlockId, type Block, type Page } from "../store/types";
import { hasInvalidHtmlDraft } from "../utils/codeEditingSession";
import { findBlockById, findBlockPath, isFormBlock } from "./blockTree";

export type LinkedBlock = Block & { sharedComponent: NonNullable<Block["sharedComponent"]> };
export type PageEdit = { page: Page; blocks: Block[] };

export function linkedRoots(blocks: Block[]) {
  const roots: LinkedBlock[] = [];
  function visit(tree: Block[]) {
    for (const block of tree) {
      if (block.sharedComponent) roots.push({ ...block, sharedComponent: block.sharedComponent });
      else visit(block.children);
    }
  }
  visit(blocks);
  return roots;
}

export function componentList(pages: Page[]) {
  const components = new Map<string, {
    id: string; name: string; type: string; instances: { pageId: string; blockId: string }[];
  }>();
  for (const page of pages) {
    for (const block of linkedRoots(page.blocks)) {
      const { id, name } = block.sharedComponent;
      if (!components.has(id)) components.set(id, { id, name, type: block.type, instances: [] });
      components.get(id)!.instances.push({ pageId: page.id, blockId: block.id });
    }
  }
  return [...components.values()];
}

export function replaceBlock(tree: Block[], id: string, replacement: Block): Block[] {
  return tree.map(block => {
    if (block.id === id) return replacement;
    return block.children.length ? { ...block, children: replaceBlock(block.children, id, replacement) } : block;
  });
}

export function detachRoot(block: Block) {
  if (!block.sharedComponent) throw new Error("Choose a shared component root from list_components.");
  const { sharedComponent: _removed, ...detached } = block;
  return detached;
}

export function containsLocked(block: Block): boolean {
  return !!block.locked || block.children.some(containsLocked);
}

export function editablePath(tree: Block[], id: string) {
  const path = findBlockPath(tree, id);
  if (!path) throw new Error("Unknown block ID on this page.");
  const blocks = path.map(key => findBlockById(tree, key)!);
  if (blocks.some(block => block.locked)) throw new Error("A linked block or its parent is locked.");
  return blocks;
}

export function validateTree(blocks: Block[], inForm = false, depth = 0, inComponent = false) {
  if (depth > 64) throw new Error("Block tree is too deep.");
  for (const block of blocks) {
    if (inForm && isFormBlock(block)) throw new Error("Forms cannot be nested.");
    if (inComponent && block.sharedComponent) throw new Error("Detach a shared component before nesting it inside another.");
    validateTree(block.children, inForm || isFormBlock(block), depth + 1, inComponent || !!block.sharedComponent);
  }
}

// The editor ID belongs to the instance. Compare everything else before
// propagating an edit so an independently changed copy is never overwritten.
export function sameComponentContents(left: Block, right: Block, ids?: Map<string, string>): boolean {
  const { id: leftId, children: a, ...old } = left;
  const { id: rightId, children: b, ...other } = right;
  if (a.length !== b.length || JSON.stringify(old) !== JSON.stringify(other)) return false;
  ids?.set(leftId, rightId);
  return a.every((child, i) => sameComponentContents(child, b[i], ids));
}

// A linked instance is a complete native subtree, so exports and older readers still
// see ordinary widgets. Match the *previous* trees to preserve each peer's local IDs
// through a reorder or insertion. Never copy block identities between pages.
export function copyInstance(source: Block, match?: { previous: Block; peer: Block } | { replacement: Block }): Block {
  const ids = new Map<string, string>();
  if (match && "replacement" in match) {
    // Converting identical existing sections into linked copies should preserve
    // all local IDs. If their contents differ, only the root keeps its identity.
    if (!sameComponentContents(detachRoot(source), match.replacement, ids)) ids.clear();
    ids.set(source.id, match.replacement.id);
  } else if (match && !sameComponentContents(match.previous, match.peer, ids)) {
    throw new Error("Linked copies differ. Detach the conflicting copy before updating this component.");
  }
  function clone(block: Block): Block {
    return { ...block, id: ids.get(block.id) ?? generateBlockId(), children: block.children.map(clone) };
  }
  return clone(structuredClone(source));
}

export function assertWritablePage(page: Page) {
  if (hasInvalidHtmlDraft(page.id)) throw new Error(`Resolve the HTML draft on “${page.title}” before changing this page.`);
}

/** Pure planning, shared by the inspector, code editor and reviewed MCP actions. */
export function planLinkedEdits(pages: Page[], source: Page, next: Block[]): PageEdit[] {
  const edits = new Map<string, PageEdit>([[source.id, { page: source, blocks: next }]]);
  const changed = new Set<string>();
  validateTree(next);
  for (const previous of linkedRoots(source.blocks)) {
    const updated = findBlockById(next, previous.id);
    if (!updated || updated.sharedComponent?.id !== previous.sharedComponent.id) continue; // Removed or detached locally.
    if (JSON.stringify(previous) === JSON.stringify(updated)) continue;
    const key = previous.sharedComponent.id;
    if (changed.has(key)) throw new Error("Edit one instance of each shared component per batch.");
    changed.add(key);
    for (const page of pages) {
      for (const peer of linkedRoots(page.blocks)) {
        if (peer.sharedComponent.id !== key || (source.id === page.id && peer.id === previous.id)) continue;
        const tree = edits.get(page.id)?.blocks ?? page.blocks;
        const existing = findBlockById(tree, peer.id);
        if (!existing?.sharedComponent) continue;
        if (JSON.stringify(existing) !== JSON.stringify(peer)) {
          throw new Error("Edit one instance of each shared component per batch.");
        }
        assertWritablePage(page);
        editablePath(tree, peer.id);
        if (containsLocked(peer)) throw new Error("A linked copy contains a locked widget.");
        const blocks = replaceBlock(tree, peer.id, copyInstance(updated, { previous, peer }));
        validateTree(blocks);
        edits.set(page.id, { page, blocks });
      }
    }
  }
  return [...edits.values()];
}
