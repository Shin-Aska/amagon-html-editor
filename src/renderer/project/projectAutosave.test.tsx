import { describe, expect, it, vi } from "vitest";
import {
  parseProjectSessionId,
  parseRendererGeneration,
  parseWorkspaceGeneration,
  type ProjectSession,
  type MutationResult,
  type AssetInfo,
  type ProjectBridge,
} from "../../shared/projects/projectIpcContract";
import { ProjectDocumentV1Schema } from "../../shared/projects/projectDocumentSchema";
import { createDefaultTheme, type ProjectData } from "../store/types";
import { createProjectCommands, type ProjectCommandDependencies } from "./projectCommands";

const SESSION = parseProjectSessionId("AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA");
const data: ProjectData = {
  customCss: "",
  projectSettings: { name: "Autosave", framework: "vanilla", theme: createDefaultTheme(), globalStyles: {} },
  pages: [{ id: "home", title: "Home", slug: "index", blocks: [], meta: {} }],
  userBlocks: [],
};
const session = (renderer = 0, workspace = 0): ProjectSession => ({
  sessionId: SESSION,
  kind: "amg",
  displayPath: "autosave.amg",
  data: ProjectDocumentV1Schema.parse({ ...data, projectSchemaVersion: 1 }),
  committedRendererGeneration: parseRendererGeneration(renderer),
  committedWorkspaceGeneration: parseWorkspaceGeneration(workspace),
  dirty: false,
});

const setup = (choice: "save" | "discard" | "cancel" = "cancel") => {
  let edit: () => void = () => undefined;
  let snapshotError: Error | null = null;
  const save = vi.fn<ProjectBridge["save"]>(async (request) => ({ success: true, session: session(request.rendererGeneration, 1) }));
  const transition = async (request: Parameters<ProjectBridge["load"]>[0]) => {
    if (request.dirtyChoice === "cancel") return { success: false as const, canceled: true as const };
    if (request.dirtyChoice === "save") {
      const saved = await save(request);
      if (!saved.success) return saved;
    }
    return { success: true as const, session: session() };
  };
  const load = vi.fn<ProjectBridge["load"]>(transition);
  const newProject = vi.fn<ProjectBridge["new"]>(transition);
  const close = vi.fn<ProjectBridge["close"]>(async (request) => {
    if (request.dirtyChoice === "cancel") return { success: false, canceled: true };
    if (request.dirtyChoice === "save") {
      const saved = await save(request);
      if (!saved.success) return saved;
    }
    return { success: true, ...session() };
  });
  const selectImage = vi.fn<() => Promise<MutationResult<readonly AssetInfo[]>>>(async () => ({
    success: true,
    sessionId: SESSION,
    workspaceGeneration: parseWorkspaceGeneration(1),
    changed: true,
    value: [{ name: "asset.png", path: "runtime", relativePath: "assets/asset.png", type: "image" }],
  }));
  const choose = vi.fn<NonNullable<ProjectCommandDependencies["chooseDirtyTransition"]>>(() => choice);
  const flush = vi.fn<NonNullable<ProjectCommandDependencies["flushAndFindInvalidDraft"]>>(() => undefined);
  const dependencies: ProjectCommandDependencies = {
    project: {
      save,
      saveAs: save,
      load,
      openRecent: vi.fn(async () => ({ success: true as const, session: session() })),
      removeRecent: vi.fn(async (recentId) => ({ success: true as const, removedId: recentId })),
      new: newProject,
      close,
      getRecent: vi.fn(async () => ({ success: true as const, projects: [] })),
      getDir: vi.fn(async () => ({ success: true as const, directory: "workspace" })),
      onProgress: () => () => undefined,
    },
    assets: {
      repairMissing: vi.fn(),
      listPaths: vi.fn(async () => []), selectImage, selectSingleImage: vi.fn(),
      selectVideo: vi.fn(), delete: vi.fn(),
    },
    fonts: { importFile: vi.fn(), downloadGoogleFont: vi.fn(), copySystemFont: vi.fn(), deleteFont: vi.fn() },
    mediaSearch: { downloadAndImport: vi.fn() },
    clearDeletedMedia: vi.fn(),
    readProject: () => {
      if (snapshotError !== null) throw snapshotError;
      return { project: data, currentPageId: "home", blocks: [], customCss: "" };
    },
    installProject: vi.fn(), closeProject: vi.fn(), markSaved: vi.fn(), markDirty: vi.fn(), notify: vi.fn(),
    subscribeRendererEdits: (listener) => { edit = listener; return () => undefined; },
    chooseDirtyTransition: choose,
    flushAndFindInvalidDraft: flush,
  };
  return {
    commands: createProjectCommands(dependencies),
    choose,
    flush,
    save,
    load,
    newProject,
    close,
    selectImage,
    edit: () => edit(),
    setSnapshotError: (error: Error | null) => { snapshotError = error; },
  };
};

describe("project autosave and dirty transitions", () => {
  it('saves edits from a tick received while the previous save is awaiting acknowledgement', async () => {
    const test = setup();
    let finish: (result: Awaited<ReturnType<ProjectBridge['save']>>) => void = () => undefined;
    test.save.mockImplementationOnce(() => new Promise(resolve => {finish = resolve;}));
    test.save.mockImplementation(async request => ({success: true, session: session(request.rendererGeneration, request.workspaceGeneration)}));
    await test.commands.openProject();
    test.edit();
    const first = test.commands.autosave();
    test.edit();
    const queued = test.commands.autosave();
    const coalesced = test.commands.autosave();
    finish({success: true, session: session(1, 0)});
    expect((await first).ok).toBe(true);
    expect((await queued).ok).toBe(true);
    expect((await coalesced).ok).toBe(true);
    expect(test.save).toHaveBeenCalledTimes(2);
    expect(test.save.mock.calls[1]?.[0].rendererGeneration).toBe(2);
    expect(test.commands.state.dirty).toBe(false);
  });

  it('defers a tick during an import until its workspace mutation is recorded', async () => {
    const test = setup();
    let finish: (result: MutationResult<readonly AssetInfo[]>) => void = () => undefined;
    test.selectImage.mockImplementationOnce(() => new Promise(resolve => {finish = resolve;}));
    await test.commands.openProject();
    const importing = test.commands.selectImages().then(result => {test.edit(); return result;});
    const queued = test.commands.autosave();
    expect(test.save).not.toHaveBeenCalled();
    finish({success: true, sessionId: SESSION, changed: true, workspaceGeneration: parseWorkspaceGeneration(1), value: []});
    expect((await importing).ok).toBe(true);
    expect((await queued).ok).toBe(true);
    expect(test.save).toHaveBeenCalledOnce();
    expect(test.save.mock.calls[0]?.[0].workspaceGeneration).toBe(1);
    expect(test.save.mock.calls[0]?.[0].rendererGeneration).toBe(1);
    expect(test.commands.state.dirty).toBe(false);
  });

  it("reserves one decision during overlapping close, switch, and autosave requests", async () => {
    const test = setup();
    await test.commands.openProject();
    test.edit();
    let answer: (choice: "discard") => void = () => undefined;
    test.choose.mockImplementationOnce(() => new Promise<"discard">(resolve => { answer = resolve; }));
    const closing = test.commands.close();
    expect(test.commands.state.busy).toBe("close");
    expect(await test.commands.close()).toMatchObject({ ok: false, canceled: true });
    expect(await test.commands.openProject()).toMatchObject({ ok: false, canceled: true });
    expect((await test.commands.autosave()).ok).toBe(true);
    expect(test.choose).toHaveBeenCalledOnce();
    expect(test.close).not.toHaveBeenCalled();
    expect(test.save).not.toHaveBeenCalled();
    answer("discard");
    expect((await closing).ok).toBe(true);
    expect(test.close).toHaveBeenCalledOnce();
    expect(test.commands.state.session).toBeNull();
    expect(test.commands.state.busy).toBeNull();
  });

  it("does not ask to save a clean project", async () => {
    const test = setup();
    await test.commands.openProject();
    expect((await test.commands.close()).ok).toBe(true);
    expect(test.choose).not.toHaveBeenCalled();
    expect(test.save).not.toHaveBeenCalled();
    expect(test.close).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ dirtyChoice: "discard" }));
  });

  it("flushes an edit still waiting for its code editor timer before checking for changes", async () => {
    const test = setup("save");
    await test.commands.openProject();
    test.flush.mockImplementationOnce(() => { test.edit(); return undefined; });
    expect((await test.commands.close()).ok).toBe(true);
    expect(test.choose).toHaveBeenCalledOnce();
    expect(test.close).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ rendererGeneration: 1, dirtyChoice: "save" }));
  });

  it("protects an invalid HTML draft even if the valid project has already been saved", async () => {
    const test = setup("save");
    await test.commands.openProject();
    test.flush.mockReturnValue("Contact");
    expect((await test.commands.close()).ok).toBe(false);
    expect(test.choose).toHaveBeenCalledWith("Contact");
    expect(test.close).not.toHaveBeenCalled();
    expect(test.save).not.toHaveBeenCalled();
    expect(test.commands.state.session?.sessionId).toBe(SESSION);
    test.choose.mockResolvedValueOnce("discard");
    expect((await test.commands.close()).ok).toBe(true);
    expect(test.close).toHaveBeenCalledOnce();
  });

  it("continues normal editing after a dismissed decision", async () => {
    const test = setup("cancel");
    await test.commands.openProject();
    test.edit();
    expect(await test.commands.close()).toMatchObject({ ok: false, canceled: true });
    expect(test.commands.state).toMatchObject({ busy: null, dirty: true, message: null });
    expect((await test.commands.save()).ok).toBe(true);
    expect(test.save).toHaveBeenCalledOnce();
    expect(test.commands.state.dirty).toBe(false);
  });

  it("lets a user retry after a broken decision dialog", async () => {
    const test = setup("discard");
    await test.commands.openProject();
    test.edit();
    test.choose.mockRejectedValueOnce(new Error("Dialog could not open"));
    expect((await test.commands.close()).ok).toBe(false);
    expect(test.commands.state).toMatchObject({ busy: null, dirty: true });
    expect(test.close).not.toHaveBeenCalled();
    expect((await test.commands.close()).ok).toBe(true);
    expect(test.close).toHaveBeenCalledOnce();
  });

  it("does not write a clean project on an autosave tick", async () => {
    const test = setup();
    await test.commands.openProject();
    await test.commands.autosave();
    expect(test.save).not.toHaveBeenCalled();
  });

  it("keeps the current dirty session when opening is canceled", async () => {
    const test = setup("cancel");
    await test.commands.openProject();
    test.edit();
    const result = await test.commands.openProject();
    expect(result).toMatchObject({ ok: false, canceled: true });
    expect(test.load).toHaveBeenCalledOnce();
    expect(test.commands.state.session?.sessionId).toBe(SESSION);
    expect(test.commands.state.dirty).toBe(true);
  });

  it("saves the exact dirty generation before replacing the session", async () => {
    const test = setup("save");
    await test.commands.openProject();
    test.edit();
    const result = await test.commands.openProject();
    expect(result.ok).toBe(true);
    expect(test.save).toHaveBeenCalledWith(expect.objectContaining({ rendererGeneration: 1, expectedSessionId: SESSION }));
    expect(test.load).toHaveBeenCalledTimes(2);
  });

  it("discards explicitly before New and aborts replacement when Save fails", async () => {
    const discarded = setup("discard");
    await discarded.commands.openProject();
    discarded.edit();
    expect((await discarded.commands.newProject({ name: "Next", framework: "vanilla" })).ok).toBe(true);
    expect(discarded.save).not.toHaveBeenCalled();
    expect(discarded.newProject).toHaveBeenCalledTimes(1);

    const failed = setup("save");
    await failed.commands.openProject();
    failed.edit();
    failed.save.mockResolvedValueOnce({ success: false, error: { code: "INTERNAL", message: "disk full" } });
    expect((await failed.commands.openProject()).ok).toBe(false);
    expect(failed.load).toHaveBeenCalledTimes(2);
    expect(failed.commands.state.dirty).toBe(true);
  });

  it("propagates close choices and autosaves a workspace-only mutation", async () => {
    const canceled = setup("cancel");
    await canceled.commands.openProject();
    canceled.edit();
    expect(await canceled.commands.close()).toMatchObject({ ok: false, canceled: true });
    expect(canceled.close).not.toHaveBeenCalled();
    expect(canceled.choose).toHaveBeenCalledOnce();

    const saved = setup("save");
    await saved.commands.openProject();
    expect((await saved.commands.selectImages()).ok).toBe(true);
    expect(saved.commands.state.dirty).toBe(true);
    expect((await saved.commands.autosave()).ok).toBe(true);
    expect(saved.save).toHaveBeenCalledWith(expect.objectContaining({ expectedSessionId: SESSION }));
    expect(saved.commands.state.dirty).toBe(false);
  });

  it("recovers after a snapshot failure and ignores autosave after close", async () => {
    const test = setup("discard");
    await test.commands.openProject();
    test.edit();
    test.setSnapshotError(new Error("snapshot unavailable"));
    expect((await test.commands.autosave()).ok).toBe(false);
    expect(test.commands.state.dirty).toBe(true);
    expect(test.save).not.toHaveBeenCalled();

    test.setSnapshotError(null);
    expect((await test.commands.autosave()).ok).toBe(true);
    expect(test.save).toHaveBeenCalledTimes(1);
    test.edit();
    expect((await test.commands.close()).ok).toBe(true);
    expect(test.close).toHaveBeenCalledWith(expect.objectContaining({ dirtyChoice: "discard" }));
    expect((await test.commands.autosave()).ok).toBe(false);
    expect(test.save).toHaveBeenCalledTimes(1);
  });

  it("passes Save and Discard choices through close and keeps failed Save sessions active", async () => {
    const saved = setup("save");
    await saved.commands.openProject();
    saved.edit();
    expect((await saved.commands.close()).ok).toBe(true);
    expect(saved.close).toHaveBeenCalledWith(expect.objectContaining({
      dirtyChoice: "save",
      rendererGeneration: 1,
      expectedSessionId: SESSION,
    }));

    const discarded = setup("discard");
    await discarded.commands.openProject();
    discarded.edit();
    expect((await discarded.commands.close()).ok).toBe(true);
    expect(discarded.close).toHaveBeenCalledWith(expect.objectContaining({ dirtyChoice: "discard" }));

    const failed = setup("save");
    await failed.commands.openProject();
    failed.edit();
    failed.close.mockResolvedValueOnce({ success: false, error: { code: "INTERNAL", message: "disk full" } });
    expect((await failed.commands.close()).ok).toBe(false);
    expect(failed.commands.state.session?.sessionId).toBe(SESSION);
    expect(failed.commands.state.dirty).toBe(true);
  });
});
