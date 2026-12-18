import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useEditorStore } from "../store/editorStore";
import { useProjectStore } from "../store/projectStore";
import { type Block, type Page } from "../store/types";
import { projectDataForExport } from "./projectDataForExport";
import { subscribeRendererEdits } from "./rendererEdits";

const heading = (id: string): Block => ({ id, type: "heading", props: { text: id }, styles: {}, classes: [], children: [] });
const page = (id: string): Page => ({ id, title: id, slug: id, blocks: [heading(id)], meta: {} });
const editor = useEditorStore.getState;
const project = useProjectStore.getState;

describe("page navigation and unsaved changes", () => {
  let unsubscribe: () => void;
  const edited = vi.fn();

  beforeEach(() => {
    useEditorStore.setState(useEditorStore.getInitialState());
    useProjectStore.setState({
      ...useProjectStore.getInitialState(), isProjectLoaded: true,
      currentPageId: "home", pages: [page("home"), page("about")],
    });
    editor().loadPageBlocks(project().pages[0].blocks);
    edited.mockClear();
    unsubscribe = subscribeRendererEdits(edited);
  });

  afterEach(() => {
    unsubscribe();
    useEditorStore.setState(useEditorStore.getInitialState());
    useProjectStore.setState(useProjectStore.getInitialState());
  });

  it("does not count viewing another page and coming back as edits", () => {
    project().setCurrentPage("about");
    expect(editor().blocks[0].id).toBe("about");
    project().setCurrentPage("home");
    expect(editor().blocks[0].id).toBe("home");
    expect(edited).not.toHaveBeenCalled();
  });

  it("keeps saved block edits when leaving the page without making the project dirty again", () => {
    editor().setPageBlocks([heading("edited")]);
    expect(edited).toHaveBeenCalledOnce();
    editor().markSaved();
    project().setCurrentPage("about");
    expect(project().pages[0].blocks[0].id).toBe("edited");
    project().setCurrentPage("home");
    expect(editor().blocks[0].id).toBe("edited");
    expect(editor().isDirty).toBe(false);
    expect(edited).toHaveBeenCalledOnce();
  });

  it("can export current edits without generating another edit notification", () => {
    editor().setPageBlocks([heading("for-export")]);
    editor().setCustomCss(".poster { color: navy }");
    editor().markSaved();
    edited.mockClear();
    const live = projectDataForExport();
    expect(live.pages[0].blocks[0].id).toBe("for-export");
    expect(live.pages[1].blocks[0].id).toBe("about");
    expect(live.customCss).toBe(".poster { color: navy }");
    expect(edited).not.toHaveBeenCalled();
    expect(editor().isDirty).toBe(false);
  });

  it("records page creation and removal as document edits", () => {
    const created = project().addPage("Program");
    expect(project().currentPageId).toBe(created.id);
    expect(editor().blocks).toEqual(created.blocks);
    expect(edited).toHaveBeenCalledOnce();
    project().removePage(created.id);
    expect(editor().blocks[0].id).toBe("home");
    expect(edited).toHaveBeenCalledTimes(2);
  });

  it("never writes outgoing blocks over an identically named page in a replacement project", () => {
    editor().setPageBlocks([heading("from-old-project")]);
    project().setProject({ ...project().getProjectData(), pages: [page("first"), page("home")] }, "other.amg");
    expect(project().pages[1].blocks[0].id).toBe("home");
  });
});
