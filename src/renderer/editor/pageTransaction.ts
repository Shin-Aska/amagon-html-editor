import { useEditorStore } from "../store/editorStore";
import { pageAccess, useProjectStore } from "../store/projectStore";
import { pageDiff, pageHistory } from "./pageHistory";
import type { PageEdit } from "./sharedComponents";

/** Commit the reviewed trees together, keeping the visible page and selection when possible. */
export function preparePageChange(label: string, edits: PageEdit[]) {
  const current = useProjectStore.getState().currentPageId;
  if (!current) throw new Error("Open a page first.");
  const canvas = edits.find(edit => edit.page.id === current);
  const change = edits.length === 1 && canvas ? null : pageHistory(label, edits, current, pageAccess);
  const { before, after } = change ?? pageDiff(edits);
  return {
    before, after, pageIds: edits.map(edit => edit.page.id),
    apply() {
      const editor = useEditorStore.getState();
      if (useProjectStore.getState().currentPageId !== current || (canvas && editor.activeTabEditBlockId)) {
        throw new Error("The editor page or tab changed.");
      }
      if (change) change.apply("redo");
      else if (canvas) pageAccess.replace(new Map([[current, canvas.blocks]]));
      if (canvas) {
        const selection = editor.selectedBlockId;
        editor.setPageBlocks(canvas.blocks, change);
        if (selection && editor.getBlockById(selection)) editor.selectBlock(selection);
      } else if (change) editor.recordHistoryChange(change);
    },
  };
}
