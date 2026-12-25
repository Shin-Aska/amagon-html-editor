import { buildRuntimeAssetUrl, encodeDurableAssetReference } from "../../shared/projects/assetReference";
import type { ProjectSessionId } from "../../shared/projects/projectIpcContract";
import { clearMediaReferences } from "../../shared/projects/projectPortability";
import { useEditorStore } from "../store/editorStore";
import { useProjectStore } from "../store/projectStore";
import { flushCodeEdits } from "../utils/codeEditingSession";

export function clearDeletedMedia(sessionId: ProjectSessionId, relativePath: string): void {
  const url = buildRuntimeAssetUrl(sessionId, encodeDurableAssetReference(relativePath));
  flushCodeEdits();
  const { pages, settings, customCss, userBlocks, customPresets, themePacks, sectionTemplates, pageTemplates } = useProjectStore.getState();
  const project = { pages, settings, customCss, userBlocks, customPresets, themePacks, sectionTemplates, pageTemplates };
  const updatedProject = clearMediaReferences(project, url);
  if (updatedProject !== project) useProjectStore.setState(updatedProject);

  // The canvas owns the latest edits. Undo, tab exit and paste must not restore a deleted file.
  const editor = useEditorStore.getState();
  const live = {
    blocks: editor.blocks,
    customCss: editor.customCss,
    pageBlocksBackup: editor.pageBlocksBackup,
    clipboard: editor.clipboard,
  };
  const updated = clearMediaReferences(live, url);
  const history = editor.history.map(entry => {
    const blocks = clearMediaReferences(entry.blocks, url);
    const change = entry.change?.withoutMedia?.(url) ?? clearMediaReferences(entry.change, url);
    return blocks === entry.blocks && change === entry.change ? entry : { ...entry, blocks, change };
  });
  if (updated !== live || history.some((entry, index) => entry !== editor.history[index])) {
    useEditorStore.setState({ ...updated, history });
  }
}
