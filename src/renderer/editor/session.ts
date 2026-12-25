import { editorTools, type AccessMode, type EditorRequest, type EditorReply } from "../../shared/editor/tools";
import type { ProjectSessionId } from "../../shared/projects/projectIpcContract";
import { projectCommands } from "../project/projectCommands";
import { hasInvalidHtmlDraft } from "../utils/codeEditingSession";
import { useEditorStore } from "../store/editorStore";
import { useAppSettingsStore } from "../store/appSettingsStore";
import { useProjectStore } from "../store/projectStore";
import { assertWritablePage } from "./sharedComponents";
import { buildProposal, type FileResult, type Proposal } from "./proposals";
import { AssetUpload } from "./assetUpload";
import { FileOperationError, uploadProposal } from "./fileProposals";
import { portableText, readProject } from "./readProject";
import { isUiThemeEdit } from "./uiThemes";

export interface Review extends Pick<Proposal, "label" | "summary" | "confirmLabel" | "language" | "before" | "after" | "uiTheme" | "widgetPreview"> {
  id: string;
  decide(accept: boolean): Promise<void>;
}

interface Context {
  sessionId: ProjectSessionId;
  mode: AccessMode;
  openExport(): void;
  showReview(review: Review | null): void;
  report(message: string): void;
}

type Outcome = Pick<Proposal, "componentId" | "pageIds" | "added" | "themeId" | "widgetType"> & FileResult &
  { status: "pending" | "applying" | "applied" | "rejected" | "stale" | "failed"; message?: string };

export function createEditorSession({ sessionId, mode, openExport, showReview, report }: Context) {
  const outcomes = new Map<string, Outcome>();
  const upload = new AssetUpload();
  let editing = false;
  let disposed = false;
  let revision = crypto.randomUUID();
  let workspace = projectCommands.workspaceGeneration;
  const invalidate = () => { upload.clear(); revision = crypto.randomUUID(); };
  function syncWorkspace() {
    if (workspace !== projectCommands.workspaceGeneration) {
      workspace = projectCommands.workspaceGeneration;
      invalidate();
    }
  }
  const unsubEditor = useEditorStore.subscribe((s, prev) => {
    if (s.blocks !== prev.blocks || s.customCss !== prev.customCss || s.historyIndex !== prev.historyIndex) invalidate();
  });
  const unsubProject = useProjectStore.subscribe((s, prev) => {
    if (s.pages !== prev.pages || s.currentPageId !== prev.currentPageId || s.settings !== prev.settings ||
      s.fonts !== prev.fonts || s.folders !== prev.folders || s.userBlocks !== prev.userBlocks ||
      s.sectionTemplates !== prev.sectionTemplates || s.pageTemplates !== prev.pageTemplates || s.themePacks !== prev.themePacks) invalidate();
  });
  const unsubAppearance = useAppSettingsStore.subscribe((s, prev) => {
    if (s.theme !== prev.theme || s.appColorTheme !== prev.appColorTheme ||
      (s.customAppThemes !== prev.customAppThemes && JSON.stringify(s.customAppThemes) !== JSON.stringify(prev.customAppThemes))) invalidate();
  });

  function guard(expected?: string, statusOnly = false, pageIds?: string[]) {
    if (disposed || sessionId !== projectCommands.state.session?.sessionId || !useProjectStore.getState().isProjectLoaded) {
      throw new Error("The project is no longer shared.");
    }
    syncWorkspace();
    if (statusOnly) return;
    const editor = useEditorStore.getState();
    if (projectCommands.state.busy || editor.isDragging || editor.isTypingCode || editor.activeTabEditBlockId) {
      throw new Error("The editor is busy. Finish the current edit or tab editing session first.");
    }
    const current = useProjectStore.getState().currentPageId;
    if (expected && current && (!pageIds || pageIds.includes(current)) && hasInvalidHtmlDraft(current)) {
      throw new Error("Resolve the current page’s HTML draft errors before applying edits.");
    }
    if (expected !== undefined && revision !== expected) throw new Error("Stale revision. Read the project again.");
  }

  async function submit(proposal: Proposal, base: string, operation?: "picker" | "file"): Promise<EditorReply> {
    if (proposal.before === proposal.after) throw new Error("No change to apply.");
    if (proposal.before.length + proposal.after.length > 2_000_000) throw new Error("Change too large. Split it into smaller edits.");
    const id = crypto.randomUUID();
    editing = true;
    if (outcomes.size >= 50) outcomes.delete(outcomes.keys().next().value!);

    async function apply(): Promise<EditorReply> {
      outcomes.set(id, { status: "applying" });
      let checking = false;
      function checkCurrent() {
        checking = true;
        guard(base, false, proposal.pageIds);
        for (const pageId of proposal.pageIds ?? []) {
          const page = useProjectStore.getState().pages.find(p => p.id === pageId);
          if (!page) throw new Error("Page removed.");
          assertWritablePage(page);
        }
        checking = false;
      }
      try {
        checkCurrent();
        const fileResult = await proposal.apply(checkCurrent);
        if (disposed) return { error: "The project is no longer shared." };
        syncWorkspace();
        const result: Outcome = { status: "applied", ...fileResult, added: proposal.added, componentId: proposal.componentId,
          pageIds: proposal.pageIds, themeId: proposal.themeId, widgetType: proposal.widgetType };
        outcomes.set(id, result);
        return { data: { proposalId: id, revision, ...result } };
      } catch (error) {
        const stale = checking && revision !== base;
        const message = stale ? "The project or appearance changed. Read the project again." :
          error instanceof FileOperationError ? error.message : "The requested operation did not complete.";
        if (!disposed) {
          outcomes.set(id, { status: stale ? "stale" : "failed", message });
          report(message);
        }
        return { error: message };
      } finally {
        editing = false;
      }
    }

    if (mode === "yolo") {
      const result = apply();
      // A picker or large save/export can outlive the 10 second renderer request.
      if (operation === "picker") return { data: { proposalId: id, revision, status: "applying",
        message: "Waiting for file selection in Amagon. Check get_change_status." } };
      if (operation === "file") {
        let timer: ReturnType<typeof setTimeout> | undefined;
        const pending = new Promise<EditorReply>(resolve => {
          timer = setTimeout(() => resolve({ data: { proposalId: id, revision, status: "applying",
            message: "File operation in progress. Check get_change_status." } }), 2000);
        });
        try { return await Promise.race([result, pending]); } finally { clearTimeout(timer); }
      }
      return result;
    }

    outcomes.set(id, { status: "pending" });
    showReview({
      id, label: proposal.label, summary: proposal.summary, confirmLabel: proposal.confirmLabel,
      language: proposal.language, before: proposal.before, after: proposal.after,
      uiTheme: proposal.uiTheme, widgetPreview: proposal.widgetPreview,
      async decide(accept) {
        if (disposed || outcomes.get(id)?.status !== "pending") return;
        showReview(null);
        if (!accept) {
          outcomes.set(id, { status: "rejected" });
          editing = false;
          return;
        }
        await apply();
      },
    });
    return { data: { proposalId: id, status: "pending", revision, pageIds: proposal.pageIds, message: "Awaiting user review in Amagon. Check get_change_status." } };
  }

  async function run(request: EditorRequest): Promise<EditorReply> {
    try {
      const write = editorTools[request.name].write;
      if (write && mode !== "review" && mode !== "yolo") throw new Error("This project is read-only.");
      const expected = "revision" in request.args ? request.args.revision : undefined;
      // Appearance changes have no target pages, even when the active page has a draft.
      const pageIds = isUiThemeEdit(request) ? [] :
        "pageId" in request.args && request.args.pageId ? [request.args.pageId] : undefined;
      guard(expected, request.name === "get_change_status", pageIds);
      if (request.name === "get_change_status") {
        const outcome = outcomes.get(request.args.proposalId);
        if (!outcome) throw new Error("Unknown proposal.");
        return { data: { revision, ...outcome } };
      }
      let paths: readonly string[] = [];
      if (["list_assets", "validate_project", "add_block", "update_block", "edit_blocks"].includes(request.name)) {
        const inventory = await window.api.assets.listPaths({ expectedSessionId: sessionId }).catch(() => null);
        if (!inventory?.success || inventory.sessionId !== sessionId) throw new Error("Asset list unavailable.");
        paths = inventory.paths;
        guard(expected, false, pageIds);
      }
      if (!write) return readProject(request, revision, paths, mode);
      if (editing) throw new Error("Another edit is in progress. Check get_change_status.");
      if (request.name === "select_block") {
        const { id } = request.args;
        const editor = useEditorStore.getState();
        if (id && !editor.getBlockById(id)) throw new Error("Unknown block ID.");
        editor.selectBlock(id);
        return { data: { revision, selectedBlockId: id } };
      }
      if (request.name === "import_asset" && request.args.file) {
        const file = upload.append(request.args.kind, request.args.file);
        if ("status" in file) return { data: { revision, ...file } };
        return await submit(uploadProposal(file), revision, "file");
      }
      const proposal = buildProposal(request, sessionId, new Set(paths), openExport);
      const operation = request.name === "import_asset" ? "picker" :
        request.name === "save_project" || (request.name === "export_project" && request.args.mode) ? "file" : undefined;
      return await submit(proposal, revision, operation);
    } catch (error) {
      return { error: error instanceof Error ? portableText(error.message).slice(0, 240) : "Editor request failed." };
    }
  }

  return {
    run,
    dispose() {
      disposed = true;
      unsubEditor();
      unsubProject();
      unsubAppearance();
      outcomes.clear();
      upload.clear();
      showReview(null);
    },
  };
}
