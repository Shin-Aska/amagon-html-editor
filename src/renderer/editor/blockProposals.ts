import type { BlockChange, EditorRequest } from "../../shared/editor/tools";
import { useEditorStore } from "../store/editorStore";
import { useProjectStore } from "../store/projectStore";
import type { Block, Page } from "../store/types";
import { blockToHtml } from "../utils/blockToHtml";
import { acceptsChildren, canEditType, proposeBlocks } from "./blockChanges";
import { checkText } from "../../shared/editor/validation";
import { findBlockById, insertBlockInTree } from "./blockTree";
import { preparePageChange } from "./pageTransaction";
import type { Proposal } from "./proposals";
import {
  assertWritablePage, componentList, containsLocked, copyInstance, detachRoot, editablePath,
  linkedRoots, planLinkedEdits, replaceBlock, validateTree, type PageEdit,
} from "./sharedComponents";

type BlockRequest = Extract<EditorRequest, { name:
  "add_block" | "update_block" | "move_block" | "remove_block" | "edit_blocks" |
  "create_component" | "insert_component" | "detach_component"
}>;
type Placement = Pick<Extract<BlockRequest, { name: "insert_component" }>["args"], "parentId" | "index" | "replaceId">;

function requireShareable(root: Block) {
  function check(block: Block) {
    if (!canEditType(block.type) || block.content || Object.keys(block.events ?? {}).length) {
      throw new Error("Only native widgets without embeds or event scripts can be linked through MCP.");
    }
    if (block.locked) throw new Error("A shared component cannot include locked widgets.");
    // Tab panels can have their own independent editor and nested block identities.
    if (Array.isArray(block.props.tabs) && block.props.tabs.some(tab => Array.isArray(tab?.blocks) && tab.blocks.length)) {
      throw new Error("A widget with nested tab documents cannot be linked.");
    }
    block.children.forEach(check);
  }
  check(root);
}

function place(tree: Block[], source: Block, position: Placement) {
  const { parentId, index, replaceId } = position;
  if (replaceId) {
    if (parentId !== undefined || index !== undefined) throw new Error("Use replaceId by itself.");
    const path = editablePath(tree, replaceId);
    const previous = path[path.length - 1];
    if (containsLocked(previous)) throw new Error("The replacement would remove a locked widget.");
    if (path.some(b => b.sharedComponent) || linkedRoots(previous.children).length) {
      throw new Error("Detach existing shared components before replacing them.");
    }
    const instance = copyInstance(source, { replacement: previous });
    return { blocks: replaceBlock(tree, replaceId, instance), id: instance.id };
  }
  const path = parentId ? editablePath(tree, parentId) : [];
  const parent = path[path.length - 1];
  if (path.some(b => b.sharedComponent)) throw new Error("Shared components cannot be nested.");
  if (parent && (!acceptsChildren(parent.type) || (parent.type === "navbar" && parent.props.usePages))) {
    throw new Error("Choose an editable container as the parent.");
  }
  const count = (parent?.children ?? tree).length;
  if (index !== undefined && index > count) throw new Error("Destination index is out of range.");
  const instance = copyInstance(source);
  return { blocks: insertBlockInTree(tree, instance, parentId ?? null, index ?? count), id: instance.id };
}

export function reviewedPages(label: string, edits: PageEdit[], summary: string[], added: string[], componentId?: string): Proposal {
  for (const { page, blocks } of edits) {
    assertWritablePage(page);
    validateTree(blocks);
    try { blockToHtml(blocks); }
    catch { throw new Error(`Cannot render the proposed changes on “${page.title}”.`); }
  }
  return {
    label, language: "json", added, componentId, ...preparePageChange(label, edits),
    summary: [...edits.map(({ page }) => `Page · ${page.title} (${page.slug})`), ...summary],
  };
}

export function blockProposal(request: BlockRequest, sessionId: string, assets: ReadonlySet<string>): Proposal {
  const project = useProjectStore.getState();
  const pages = project.pages.map(page => page.id === project.currentPageId
    ? { ...page, blocks: useEditorStore.getState().getFullBlocks() }
    : page);
  function lookup(pageId: string | null): Page {
    const matches = pages.filter(p => p.id === pageId);
    if (matches.length !== 1) throw new Error("Unknown or ambiguous page ID. Use list_pages.");
    return matches[0];
  }
  const page = lookup(request.args.pageId ?? project.currentPageId);
  assertWritablePage(page);

  function edit(changes: BlockChange[]) {
    const { blocks, added, summary } = proposeBlocks(page.blocks, changes, sessionId, assets);
    const edits = planLinkedEdits(pages, page, blocks);
    for (const root of linkedRoots(blocks)) {
      const previous = findBlockById(page.blocks, root.id);
      if (JSON.stringify(previous) !== JSON.stringify(root)) requireShareable(root);
    }
    const label = edits.length > 1 ? `Update shared content on ${edits.length} pages`
      : `${changes.length} block edit${changes.length === 1 ? "" : "s"} on “${page.title}”`;
    return reviewedPages(label, edits, summary, added);
  }

  switch (request.name) {
    case "add_block": return edit([{ op: "add", ...request.args }]);
    case "update_block": return edit([{ op: "update", ...request.args }]);
    case "move_block": return edit([{ op: "move", ...request.args }]);
    case "remove_block": return edit([{ op: "remove", ...request.args }]);
    case "edit_blocks": return edit(request.args.changes);
    case "create_component": {
      const { id, name, targets = [] } = request.args;
      checkText(name);
      if (componentList(pages).some(c => c.name.toLowerCase() === name.toLowerCase())) {
        throw new Error("A component with this name already exists. Use insert_component.");
      }
      const path = editablePath(page.blocks, id);
      const block = path[path.length - 1];
      if (path.some(b => b.sharedComponent) || linkedRoots(block.children).length) {
        throw new Error("This subtree already contains or belongs to a shared component.");
      }
      requireShareable(block);
      const componentId = crypto.randomUUID();
      const source = { ...block, sharedComponent: { id: componentId, name } };
      const edits = new Map<string, PageEdit>([[page.id, { page, blocks: replaceBlock(page.blocks, id, source) }]]);
      const added: string[] = [];
      const summary = [`Link “${name}” on ${page.title}`];
      for (const target of targets) {
        const other = lookup(target.pageId);
        const placed = place(edits.get(other.id)?.blocks ?? other.blocks, source, target);
        edits.set(other.id, { page: other, blocks: placed.blocks });
        added.push(placed.id);
        summary.push(`${target.replaceId ? "Replace a section" : "Insert a copy"} on ${other.title}`);
      }
      return reviewedPages(`Share “${name}” across ${edits.size} page${edits.size === 1 ? "" : "s"}`,
        [...edits.values()], summary, added, componentId);
    }
    case "insert_component": {
      const { componentId } = request.args;
      const source = pages.flatMap(p => linkedRoots(p.blocks)).find(b => b.sharedComponent.id === componentId);
      if (!source) throw new Error("Unknown shared component. Use list_components.");
      requireShareable(source);
      const { blocks, id } = place(page.blocks, source, request.args);
      return reviewedPages(`Insert “${source.sharedComponent.name}” on “${page.title}”`, [{ page, blocks }],
        [request.args.replaceId ? "Replace a section with a linked copy" : "Insert a linked copy"], [id], componentId);
    }
    case "detach_component": {
      const path = editablePath(page.blocks, request.args.id);
      const root = path[path.length - 1];
      const blocks = replaceBlock(page.blocks, root.id, detachRoot(root));
      return reviewedPages(`Detach “${root.sharedComponent?.name}” on “${page.title}”`,
        [{ page, blocks }], ["Keep this copy and edit it independently"], []);
    }
  }
}
