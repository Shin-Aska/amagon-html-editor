import { LegacyProjectDocumentSchema, ProjectDocumentV1Schema } from "../../shared/projects/projectDocumentSchema";
import {
  parseRendererGeneration,
  parseWorkspaceGeneration,
  type DirtyTransitionChoice,
  type MutationResult,
  type ProjectOperation,
  type ProjectOperationError,
  type ProjectSession,
  type ProjectTransitionRequest,
} from "../../shared/projects/projectIpcContract";
import { buildProjectSnapshot } from "./projectSnapshot";
import {createAssetMaintenanceCommands} from './projectAssetMaintenance';
import {DeferredProjectAutosave} from './deferredProjectAutosave';
import {
  type CoordinatorSaveKind,
} from "./projectSaveCoordinator";
import { canceledMessage, operationErrorMessage } from "./projectCommandMessages";
import { ProjectCommandSessionInstaller, type ProjectCommandSessionRuntime } from "./projectCommandSession";
import type {
  MutationPerformer,
  ProjectCommandDependencies,
  ProjectCommandMessage,
  ProjectCommandResult,
  ProjectCommands,
  ProjectCommandState,
} from "./projectCommandTypes";

export const createProjectCommands = (dependencies: ProjectCommandDependencies): ProjectCommands => {
  const listeners = new Set<() => void>();
  let state: ProjectCommandState = { session: null, busy: null, progress: null, dirty: false, message: null };
  const sessionRuntime: ProjectCommandSessionRuntime = { coordinator: null, installing: false, latestSaveSession: null, availableAssetPaths: [] };
  let mutating = false;
  let choosing = false;
  let preparingConversion = false;
  let ownedOperation: ProjectOperation | null = null;
  let runSave: (kind: CoordinatorSaveKind) => Promise<ProjectCommandResult>;
  const deferredAutosave = new DeferredProjectAutosave({
    getSessionId: () => state.session?.sessionId ?? null,
    blocked: () => mutating || preparingConversion || state.busy !== null || ownedOperation !== null,
    save: () => runSave('autosave'),
  });
  const getLatestSaveSession = (): ProjectSession | null => sessionRuntime.latestSaveSession;

  const publish = (patch: Partial<ProjectCommandState>): void => {
    state = { ...state, ...patch };
    listeners.forEach((listener) => listener());
  };
  const fail = (message: ProjectCommandMessage, canceled = false): ProjectCommandResult<never> => {
    publish({ message });
    dependencies.notify(message);
    return { ok: false, canceled, message };
  };
  const cancel = (): ProjectCommandResult<never> => fail(canceledMessage(), true);
  const fromError = (error: ProjectOperationError): ProjectCommandResult<never> => fail(operationErrorMessage(error));
  const unexpected = (error: unknown): ProjectCommandResult<never> => fail({
    tone: "error",
    title: "Project operation failed",
    detail: error instanceof Error ? error.message : "An unexpected project error occurred.",
    locations: [],
  });

  const createSnapshot = (kind: CoordinatorSaveKind) => {
    const source = dependencies.readProject();
    if (state.session === null) {
      return { ok: false as const, offenders: [{ code: "stale-session" as const, location: "$" }], referencedAssetPaths: [] };
    }
    return buildProjectSnapshot({
      ...source,
      flushedBlocks: source.blocks,
      operation: kind === "save-as" ? "save-as" : "save",
      sessionId: state.session.sessionId,
      sessionKind: state.session.kind,
      availableAssetPaths: sessionRuntime.availableAssetPaths,
    });
  };

  const sessionInstaller = new ProjectCommandSessionInstaller(
    sessionRuntime,
    dependencies,
    { createSnapshot, fail, unexpected, publish },
  );
  const installSession = (session: ProjectSession): Promise<ProjectCommandResult> => sessionInstaller.install(session);

  type Destination =
    | { operation: "close"; choice?: DirtyTransitionChoice }
    | {
        operation: "new" | "open" | "open-recent";
        request: (transition: ProjectTransitionRequest) => ReturnType<ProjectCommandDependencies["project"]["load"]>;
      };

  // A close, quit, or project switch owns the transition until the user
  // decides and the operation finishes. No second prompt or autosave can race it.
  const transition = async (destination: Destination): Promise<ProjectCommandResult> => {
    const { operation } = destination;
    const dismissed = { ok: false, canceled: true, message: canceledMessage() } as const;
    if (choosing) return dismissed;
    if (preparingConversion) return fail({tone: "info", title: "Finish saving this project first", detail: "Complete or cancel the conversion dialog.", locations: []});
    if (state.busy !== null || mutating) return fromError({ code: "BUSY", operation: state.busy ?? operation });
    if (operation === "close" && !state.session) return { ok: true, value: undefined };

    ownedOperation = operation;
    publish({ busy: operation, message: null });
    try {
      const invalidPage = state.session ? dependencies.flushAndFindInvalidDraft?.() : undefined;
      let choice = destination.operation === "close" ? destination.choice : undefined;
      if (choice === undefined && (state.dirty || invalidPage !== undefined)) {
        choosing = true;
        choice = await (dependencies.chooseDirtyTransition?.(invalidPage) ?? "cancel");
        choosing = false;
      }
      if (choice === "cancel") return dismissed;
      if (choice === "save" && invalidPage !== undefined) {
        return fail({ tone: "error", title: "HTML draft has errors", detail: `Fix the HTML on “${invalidPage}” before saving.`, locations: [] });
      }
      if (choice === "save" && state.session?.kind === "legacy-json" && dependencies.prepareLegacyConversion) {
        // Conversion takes over the operation and can install a new, clean session.
        ownedOperation = null;
        publish({ busy: null });
        const saved = await runSave("save");
        if (!saved.ok) return saved;
        ownedOperation = operation;
        publish({ busy: operation, message: null });
        choice = "discard";
      }

      let request: ProjectTransitionRequest;
      if (state.session && sessionRuntime.coordinator) {
        const current = {
          expectedSessionId: state.session.sessionId,
          rendererGeneration: sessionRuntime.coordinator.state.rendererGeneration,
          workspaceGeneration: sessionRuntime.coordinator.state.workspaceGeneration,
        };
        if (choice === "save") {
          const built = createSnapshot("save");
          if (!built.ok) return fail({
            tone: "error",
            title: "Project contains non-portable references",
            detail: "Fix the listed locations before continuing.",
            locations: built.offenders.map((item) => item.location),
          });
          const snapshot = state.session.kind === "legacy-json"
            ? LegacyProjectDocumentSchema.parse(built.project)
            : ProjectDocumentV1Schema.parse(built.project);
          request = { ...current, snapshot, dirtyChoice: "save" };
        } else {
          request = { ...current, snapshot: null, dirtyChoice: "discard" };
        }
      } else {
        request = {
          expectedSessionId: null,
          rendererGeneration: parseRendererGeneration(0),
          workspaceGeneration: parseWorkspaceGeneration(0),
          snapshot: null,
          dirtyChoice: "discard",
        };
      }
      if (destination.operation !== "close") {
        const result = await destination.request(request);
        if (!result.success) return result.canceled ? cancel() : fromError(result.error);
        return await installSession(result.session);
      }
      if (request.expectedSessionId === null) return { ok: true, value: undefined };
      const result = await dependencies.project.close(request);
      if (!result.success) return result.canceled ? cancel() : fromError(result.error);
      sessionRuntime.installing = true;
      dependencies.closeProject();
      dependencies.markSaved();
      sessionRuntime.coordinator = null;
      publish({ session: null, dirty: false, message: null });
      return { ok: true, value: undefined };
    } catch (error) {
      return unexpected(error);
    } finally {
      choosing = false;
      sessionRuntime.installing = false;
      ownedOperation = null;
      publish({ busy: null });
      deferredAutosave.flush();
    }
  };

  runSave = async (kind: CoordinatorSaveKind): Promise<ProjectCommandResult> => {
    if (sessionRuntime.coordinator === null || state.session === null) return fail({ tone: "error", title: "No project is open", detail: "Open or create a project first.", locations: [] });
    if (choosing && kind === 'autosave') return { ok: true, value: undefined };
    if (kind === 'autosave' && !preparingConversion && (mutating || state.busy === 'save')) return deferredAutosave.defer(state.session.sessionId);
    if (state.busy !== null) return fromError({ code: "BUSY", operation: state.busy });
    if (preparingConversion) {
      if (kind === "autosave") return {ok: true, value: undefined};
      return fail({tone: "info", title: "Finish saving this project first", detail: "Complete or cancel the conversion dialog.", locations: []});
    }
    if (kind !== "autosave" && state.session.kind === "legacy-json" && dependencies.prepareLegacyConversion) {
      preparingConversion = true;
      let proceed: boolean;
      try { proceed = await dependencies.prepareLegacyConversion(state.session); }
      catch (error) { return unexpected(error); }
      finally { preparingConversion = false; deferredAutosave.flush(); }
      if (!proceed) return fail({tone: "info", title: "Conversion canceled", detail: "Your edits and repaired assets remain available. The legacy JSON was not replaced.", locations: []}, true);
      kind = "save-as";
    }
    if (kind === "autosave" && !sessionRuntime.coordinator.state.dirty) return { ok: true, value: undefined };
    const operation = kind === "save-as" ? "save-as" : "save";
    sessionRuntime.latestSaveSession = null;
    ownedOperation = operation;
    publish({ busy: operation, message: null });
    try {
      const result = kind === "autosave" ? await sessionRuntime.coordinator.requestAutosave() : kind === "save-as" ? await sessionRuntime.coordinator.requestSaveAs() : await sessionRuntime.coordinator.requestSave();
      if (!result.success) {
        if ("error" in result) {
          if (result.error.code === "CANCELED") return fail({tone: "info", title: "Save canceled", detail: "No file was saved. Your edits and repaired assets remain available.", locations: []}, true);
          return fail({ tone: "error", title: "Save did not complete", detail: result.error.message ?? result.error.code, locations: [] });
        }
        if (result.code === "portability") return fail({ tone: "error", title: "Project contains non-portable references", detail: "Fix the listed locations before saving.", locations: result.offenders.map((item) => item.location) });
        return fail({ tone: "error", title: "Save did not complete", detail: result.message ?? result.code, locations: [] });
      }
      const savedSession = getLatestSaveSession();
      if (savedSession !== null && kind === "save-as") {
        const installed = await installSession(savedSession);
        if (installed.ok) dependencies.notify({tone: "success", title: "Project saved as .amg", detail: savedSession.displayPath, locations: []});
        return installed;
      }
      if (savedSession !== null) publish({ session: savedSession });
      const dirty = sessionRuntime.coordinator.state.dirty;
      if (!dirty) dependencies.markSaved();
      publish({ dirty, message: kind === "autosave" ? null : { tone: "success", title: "Project saved", detail: savedSession?.displayPath ?? state.session.displayPath, locations: [] } });
      return { ok: true, value: undefined };
    } catch (error) {
      return unexpected(error);
    } finally {
      ownedOperation = null;
      publish({ busy: null });
      deferredAutosave.flush();
    }
  };

  const runMutation = async <T>(
    perform: MutationPerformer<T>,
    onChanged?: (session: ProjectSession) => void,
  ): Promise<ProjectCommandResult<T>> => {
    if (sessionRuntime.coordinator === null || state.session === null) return fail({ tone: "error", title: "No project is open", detail: "Open or create a project first.", locations: [] });
    if (mutating || state.busy !== null) return fail({ tone: "info", title: "Project operation in progress", detail: "Wait for the current file operation to finish.", locations: [] });
    mutating = true;
    try {
      const result: MutationResult<T> = await perform(state.session.sessionId);
      const acceptance = sessionRuntime.coordinator.recordMutation(result);
      if (!acceptance.accepted) return fail({ tone: "error", title: "Stale project mutation ignored", detail: "Retry in the currently open project.", locations: [] });
      if (result.changed) {
        dependencies.markDirty();
        publish({ dirty: sessionRuntime.coordinator.state.dirty });
        // Apply the matching document edit before refreshing the inventory or releasing autosave.
        if (result.success) onChanged?.(state.session);
        try {
          sessionRuntime.availableAssetPaths = await dependencies.assets.listPaths(state.session?.sessionId);
        } catch {
          return fail({ tone: "error", title: "Project files changed but the file index did not refresh", detail: "Retry Save after reopening the asset or font manager.", locations: [] });
        }
      }
      if (result.success) return { ok: true, value: result.value };
      if ("canceled" in result && result.canceled) return cancel();
      if (result.error?.code === "PARTIAL_MUTATION") return fail({ tone: "error", title: "Some project files changed", detail: result.error.message, locations: result.error.failedItems });
      return result.error === undefined ? fail({ tone: "error", title: "Mutation failed", detail: "No project files were changed.", locations: [] }) : fromError(result.error);
    } catch (error) {
      return unexpected(error);
    } finally {
      mutating = false;
      deferredAutosave.flush();
    }
  };

  const unsubscribeEdits = dependencies.subscribeRendererEdits(() => {
    if (sessionRuntime.installing || sessionRuntime.coordinator === null) return;
    sessionRuntime.coordinator.recordRendererEdit(parseRendererGeneration(sessionRuntime.coordinator.state.rendererGeneration + 1));
    dependencies.markDirty();
    publish({ dirty: true });
  });
  const unsubscribeProgress = dependencies.project.onProgress((progress) => {
    publish({progress, busy: ownedOperation ?? (progress.busy ? progress.operation : null)});
    deferredAutosave.flush();
  });

  return {
    ...createAssetMaintenanceCommands({dependencies, getSession: () => state.session, getGenerations: () => sessionRuntime.coordinator?.state, runMutation}),
    get state() { return state; },
    get workspaceGeneration() { return sessionRuntime.coordinator?.state.workspaceGeneration ?? null; },
    subscribe: (listener) => { listeners.add(listener); return () => listeners.delete(listener); },
    openProject: () => transition({ operation: "open", request: dependencies.project.load }),
    openRecent: (recentId) => transition({ operation: "open-recent", request: (input) => dependencies.project.openRecent({ ...input, recentId }) }),
    newProject: (request) => transition({ operation: "new", request: (input) => dependencies.project.new({ ...input, ...request }) }),
    save: () => runSave("save"), saveAs: () => runSave("save-as"), autosave: () => runSave("autosave"),
    close: (choice) => transition({ operation: "close", choice }),
    getRecent: dependencies.project.getRecent, removeRecent: dependencies.project.removeRecent,
    inspectConversion: async () => {
      sessionRuntime.availableAssetPaths = await dependencies.assets.listPaths(state.session?.sessionId);
      return createSnapshot("save-as");
    },
    reviewUnusedAssets: async () => {
      if (!state.session || !dependencies.prepareAssetCleanup) return fail({tone: 'info', title: 'Open a desktop project', detail: 'Asset cleanup is available for desktop projects.', locations: []});
      if (state.busy !== null || mutating || preparingConversion) return fail({tone: 'info', title: 'Project operation in progress', detail: 'Finish the current operation first.', locations: []});
      preparingConversion = true;
      try { await dependencies.prepareAssetCleanup(state.session); return {ok: true, value: undefined}; }
      catch (error) { return unexpected(error); }
      finally { preparingConversion = false; deferredAutosave.flush(); }
    },
    repairAsset: (relativePath) => runMutation(expectedSessionId => dependencies.assets.repairMissing({expectedSessionId, relativePath})),
    selectImages: () => runMutation((expectedSessionId) => dependencies.assets.selectImage({ expectedSessionId })),
    selectSingleImage: () => runMutation((expectedSessionId) => dependencies.assets.selectSingleImage({ expectedSessionId })),
    selectVideos: () => runMutation((expectedSessionId) => dependencies.assets.selectVideo({ expectedSessionId })),
    deleteAsset: (relativePath) => runMutation(
      (expectedSessionId) => dependencies.assets.delete({ expectedSessionId, relativePath }),
      (session) => {
        if (session.kind === "amg") dependencies.clearDeletedMedia(session.sessionId, relativePath);
      },
    ),
    importFonts: () => runMutation((expectedSessionId) => dependencies.fonts.importFile({ expectedSessionId })),
    importAsset: file => runMutation(expectedSessionId => {
      if (!dependencies.importAsset) throw new Error("Asset upload is unavailable.");
      return dependencies.importAsset({ expectedSessionId, ...file });
    }),
    copySystemFont: (familyName) => runMutation((expectedSessionId) => dependencies.fonts.copySystemFont({ expectedSessionId, familyName })),
    downloadGoogleFont: (family, variants) => runMutation((expectedSessionId) => dependencies.fonts.downloadGoogleFont({ expectedSessionId, family, variants })),
    deleteFont: (relativePath) => runMutation((expectedSessionId) => dependencies.fonts.deleteFont({ expectedSessionId, relativePath })),
    downloadMedia: (downloadId) => runMutation((expectedSessionId) => dependencies.mediaSearch.downloadAndImport({ expectedSessionId, downloadId })),
    dispose: () => { deferredAutosave.dispose(); unsubscribeEdits(); unsubscribeProgress(); listeners.clear(); },
  };
};
