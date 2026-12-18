import { Link2 } from "lucide-react";
import { useEditorStore } from "../../store/editorStore";
import { useProjectStore } from "../../store/projectStore";
import { findBlockById, findBlockPath } from "../../editor/blockTree";
import { linkedRoots, detachRoot, replaceBlock } from "../../editor/sharedComponents";

export function SharedComponentNotice({ selectedId }: { selectedId: string }) {
  const blocks = useEditorStore(s => s.blocks);
  const pages = useProjectStore(s => s.pages);
  const active = useProjectStore(s => s.currentPageId);
  const root = linkedRoots(blocks).find(block => findBlockById([block], selectedId));
  if (!root) return null;
  const { name, id } = root.sharedComponent;
  const locked = findBlockPath(blocks, root.id)?.some(key => findBlockById(blocks, key)?.locked);
  const counts = pages.map(page => linkedRoots(page.id === active ? blocks : page.blocks)
    .filter(b => b.sharedComponent.id === id).length);
  const pageCount = counts.filter(Boolean).length;
  const copies = counts.reduce((sum, n) => sum + n, 0);
  const detach = () => {
    const editor = useEditorStore.getState();
    editor.setPageBlocks(replaceBlock(blocks, root.id, detachRoot(root)));
    editor.selectBlock(selectedId);
  };
  return (
    <div className="inspector-shared">
      <Link2 size={15} aria-hidden="true" />
      <div>
        <strong>{name}</strong>
        <small>{pageCount > 1 ? `Edits update ${pageCount} pages` : copies > 1 ? `Edits update ${copies} copies` : "Shared component"}</small>
      </div>
      <button type="button" onClick={detach} disabled={locked}
        title="Keep this copy and edit it independently">Detach</button>
    </div>
  );
}
