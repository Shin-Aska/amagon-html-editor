import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { parseProjectSessionId } from "../../shared/projects/projectIpcContract";
import { preparePageChange } from "../editor/pageTransaction";
import { useEditorStore } from "../store/editorStore";
import { useProjectStore } from "../store/projectStore";
import { createDefaultTheme, type Block, type Page } from "../store/types";
import { registerCodeFlush } from "../utils/codeEditingSession";
import { clearDeletedMedia } from "./clearDeletedMedia";
import { projectDataForExport } from "./projectDataForExport";
import { buildProjectSnapshot } from "./projectSnapshot";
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

  it("clears deleted AMG media from live edits, other pages, saved blocks, CSS and undo without losing unrelated edits", () => {
    const sessionId = parseProjectSessionId("AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA");
    const url = `app-media://project-asset/${sessionId}/assets/cover%2520photo.png`;
    const keep = `app-media://project-asset/${sessionId}/assets/cover%20photo.png`;
    const image = { ...heading("hero"), type: "image", props: { src: url, alt: "Hero" } };
    const other = {
      ...heading("video"), type: "video", props: { poster: url, src: "https://example.com/video.mp4" },
      styles: { backgroundImage: `url("${url}"), url(${keep})` },
      content: `<img src=${url} srcset="${url} 1x, ${keep} 2x"><source srcset=${keep},${url}><a href='${url}'>Link</a>`,
    };
    const css = `.hero { background: url('${url}'); color: red; }`;
    const preset = { ...createDefaultTheme(), customCssFiles: [{ id: "css", name: "style", css, enabled: true }] };
    useProjectStore.setState({
      pages: [page("home"), { ...page("about"), blocks: [other] }],
      userBlocks: [{ id: "saved", label: "Saved", content: image }],
      customPresets: [preset],
      settings: { ...project().settings, globalStyles: { body: css }, theme: preset },
    });
    editor().setPageBlocks([image]);
    editor().setClipboard(image);
    editor().updateBlock("hero", { props: { alt: "Edited", slides: [{ image: url }, { image: keep }] } });
    editor().selectBlock("hero");
    const unregister = registerCodeFlush(() => editor().setCustomCss(css));
    try {
      clearDeletedMedia(sessionId, "assets/cover%20photo.png");
    } finally {
      unregister();
    }
    expect(editor().selectedBlockId).toBe("hero");
    expect(editor().blocks[0].props).toEqual({ src: "", alt: "Edited", slides: [{ image: "" }, { image: keep }] });
    expect(editor().clipboard?.props.src).toBe("");
    expect(image.props.src).toBe(url);
    expect(editor().customCss).toBe(".hero { background: none; color: red; }");
    const snapshot = buildProjectSnapshot({
      project: project().getProjectData(), currentPageId: "home", flushedBlocks: editor().getFullBlocks(),
      customCss: editor().customCss, sessionId, sessionKind: "amg", operation: "save-as",
      availableAssetPaths: ["assets/cover photo.png"],
    });
    if (!snapshot.ok) throw new Error(JSON.stringify(snapshot.offenders));
    expect(snapshot.referencedAssetPaths).toEqual(["assets/cover photo.png"]);
    expect(snapshot.project.userBlocks[0].content.props.src).toBe("");
    expect(snapshot.project.customPresets?.[0].customCssFiles?.[0].css).toBe(editor().customCss);
    expect(snapshot.project.pages[1].blocks[0]).toMatchObject({
      props: { poster: "", src: "https://example.com/video.mp4" },
      styles: { backgroundImage: "none, url(assets/cover%20photo.png)" },
      content: `<img src="" srcset="assets/cover%20photo.png 2x"><source srcset=assets/cover%20photo.png><a href=''>Link</a>`,
    });
    editor().undo();
    expect(editor().blocks[0].props).toEqual({ src: "", alt: "Hero" });
    editor().redo();
    expect(editor().blocks[0].props).toMatchObject({ src: "", alt: "Edited" });
    project().setCurrentPage("about");
    expect(editor().blocks[0].props.poster).toBe("");
  });

  it("does not change unrelated URLs or create a renderer edit for unused AMG media", () => {
    const sessionId = parseProjectSessionId("AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA");
    const src = `app-media://project-asset/${sessionId}/assets/clip.mp4`;
    editor().setPageBlocks([{
      ...heading("video"), type: "video", props: {
        src: src + ".webm", poster: src.replace(sessionId, "BBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBB"),
        text: "clip.mp4", href: "https://example.com/assets/clip.mp4",
      },
    }]);
    const before = editor();
    edited.mockClear();
    clearDeletedMedia(sessionId, "assets/clip.mp4");
    expect(editor()).toBe(before);
    expect(edited).not.toHaveBeenCalled();
  });

  it("removes a deleted video from both the active tab and its surrounding page", () => {
    const sessionId = parseProjectSessionId("AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA");
    const src = `app-media://project-asset/${sessionId}/assets/clip.mp4`;
    const video = { ...heading("video"), type: "video", props: { src } };
    editor().setPageBlocks([
      { ...heading("tabs"), type: "tabs", props: { tabs: [{ blocks: [video] }] } },
      { ...heading("outside"), props: { backgroundVideo: src } },
    ]);
    editor().enterTabEditMode("tabs", 0);
    clearDeletedMedia(sessionId, "assets/clip.mp4");
    expect(editor().activeTabEditBlockId).toBe("tabs");
    expect(editor().blocks[0].props.src).toBe("");
    editor().exitTabEditMode();
    expect(editor().blocks[1].props.backgroundVideo).toBe("");
    expect(editor().blocks[0].props.tabs).toMatchObject([{ blocks: [{ props: { src: "" } }] }]);
  });

  it("keeps an undo on another page from bringing back a deleted image", () => {
    const sessionId = parseProjectSessionId("AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA");
    const src = `app-media://project-asset/${sessionId}/assets/cover.png`;
    const image = { ...heading("photo"), type: "image", props: { src, alt: "Before" } };
    project().updatePage("about", { blocks: [image] });
    preparePageChange("Replace image", [{
      page: project().pages[1], blocks: [{ ...image, props: { src: "", alt: "After" } }],
    }]).apply();
    clearDeletedMedia(sessionId, "assets/cover.png");
    editor().undo();
    expect(project().pages[1].blocks[0].props).toEqual({ src: "", alt: "Before" });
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
