import { useEditorStore } from "../store/editorStore";
import { useProjectStore } from "../store/projectStore";
import { linkedRoots, planLinkedEdits } from "../editor/sharedComponents";
import { preparePageChange } from "../editor/pageTransaction";
import type { Block } from "../store/types";

/** Commit the visible code context while preserving the containing page during widget tab editing. */
export function commitPageCodeBlocks(pageId: string, blocks: Block[]): void {
  const project = useProjectStore.getState();
  const target = project.pages.find(page => page.id === pageId);
  if (!target) return;
  // Monaco round-trips data-block-id. Link metadata belongs to the project,
  // never to the user's HTML or the exported site.
  const previous = project.currentPageId === pageId ? useEditorStore.getState().blocks : target.blocks;
  const linked = new Map(linkedRoots(previous).map(block => [block.id, block.sharedComponent]));
  if (linked.size) {
    const restore = (tree: Block[]): Block[] => tree.map(block => {
      const link = linked.get(block.id);
      return { ...block, ...(link && { sharedComponent: link }), children: restore(block.children) };
    });
    const current = project.currentPageId;
    const editor = useEditorStore.getState();
    const pages = project.pages.map(page => page.id === current ? { ...page, blocks: editor.getFullBlocks() } : page);
    const edits = planLinkedEdits(pages, { ...target, blocks: previous }, restore(blocks));
    // A code model can finish committing after navigation. Treat that case as
    // a background edit and propagate it to every linked page in the same step.
    preparePageChange("Edit shared content in HTML", edits).apply();
    return;
  }
  if (project.currentPageId === pageId) {
    useEditorStore.getState().setPageBlocks(blocks);
    project.updatePage(pageId, {
      blocks: useEditorStore.getState().getFullBlocks(),
    });
  } else project.updatePage(pageId, { blocks });
}
