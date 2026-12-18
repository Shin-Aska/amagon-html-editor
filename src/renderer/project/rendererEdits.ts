import { useEditorStore } from "../store/editorStore";
import { useProjectStore } from "../store/projectStore";
import { codeSessionGeneration } from "../utils/codeEditingSession";

/**
 * The command runtime loads the first page when it installs a session.
 * Switching pages only synchronizes the two stores. Every actual edit to
 * the departing page has already been recorded by the editor subscription.
 */
export function subscribeRendererEdits(recordEdit: () => void) {
  let generation = codeSessionGeneration();
  let switchingPage = false;
  const unsubscribeEditor = useEditorStore.subscribe((next, previous) => {
    if (!switchingPage && (next.blocks !== previous.blocks || next.customCss !== previous.customCss)) recordEdit();
  });
  const unsubscribeProject = useProjectStore.subscribe((next, previous) => {
    if (switchingPage) return;
    const sameProject = generation === codeSessionGeneration();
    generation = codeSessionGeneration();
    if (sameProject && previous.isProjectLoaded && next.isProjectLoaded && previous.currentPageId !== next.currentPageId) {
      const page = next.getCurrentPage();
      if (page) {
        switchingPage = true;
        try {
          const editor = useEditorStore.getState();
          const outgoing = next.pages.find(item => item.id === previous.currentPageId);
          if (outgoing && outgoing.blocks !== editor.blocks) {
            next.updatePage(outgoing.id, { blocks: editor.getFullBlocks() });
          }
          editor.loadPageBlocks(page.blocks);
        } finally {
          switchingPage = false;
        }
      }
    }
    // Adding or removing a page also changes the page list, unlike navigation.
    if (next.settings !== previous.settings || next.pages !== previous.pages || next.folders !== previous.folders ||
        next.userBlocks !== previous.userBlocks || next.customPresets !== previous.customPresets ||
        next.fonts !== previous.fonts || next.themePacks !== previous.themePacks ||
        next.sectionTemplates !== previous.sectionTemplates || next.pageTemplates !== previous.pageTemplates ||
        next.appliedThemePackId !== previous.appliedThemePackId || next.boundPublisherId !== previous.boundPublisherId ||
        next.lastPublishedUrl !== previous.lastPublishedUrl || next.lastPublishedAt !== previous.lastPublishedAt) recordEdit();
  });
  return () => { unsubscribeEditor(); unsubscribeProject(); };
}
