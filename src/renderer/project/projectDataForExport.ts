import { useEditorStore } from "../store/editorStore";
import { useProjectStore } from "../store/projectStore";
import type { ProjectData } from "../store/types";

/** Include live edits without writing an unchanged page back to the project store. */
export function projectDataForExport(): ProjectData {
  const { currentPageId, getProjectData } = useProjectStore.getState();
  const project = getProjectData();
  const editor = useEditorStore.getState();
  return {
    ...project,
    customCss: editor.customCss,
    pages: project.pages.map(page => page.id === currentPageId
      ? { ...page, blocks: editor.getFullBlocks() }
      : page),
  };
}
