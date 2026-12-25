import { encodeDurableAssetReference } from "../../shared/projects/assetReference";
import type { ProjectSessionId } from "../../shared/projects/projectIpcContract";
import type { UploadedAsset } from "../../shared/editor/files";
import type { EditorRequest } from "../../shared/editor/tools";
import { projectCommands } from "../project/projectCommands";
import { projectDataForExport } from "../project/projectDataForExport";
import { useProjectStore } from "../store/projectStore";
import { exportProject } from "../utils/exportEngine";
import type { Proposal } from "./proposals";
import { assertWritablePage } from "./sharedComponents";
import { portableText } from "./readProject";

// Only these fixed messages may cross the MCP boundary. Underlying file and
// archive errors can contain private local paths and stay in the editor.
export class FileOperationError extends Error {}

function action(label: string, details: object) {
  const project = portableText(useProjectStore.getState().settings.name);
  return { label, language: "json" as const, before: "", after: JSON.stringify({ project, ...details }, null, 2) };
}

export function uploadProposal(file: UploadedAsset): Proposal {
  return {
    ...action("Import an uploaded asset", { kind: file.kind, name: file.name, bytes: file.bytes.byteLength }),
    confirmLabel: "Import file",
    async apply() {
      const result = await projectCommands.importAsset(file);
      if (!result.ok) throw new FileOperationError("Asset import failed. Check list_assets for a name conflict.");
      if (result.value.font) useProjectStore.getState().addFonts([result.value.font]);
      return { asset: encodeDurableAssetReference(result.value.relativePath) };
    },
  };
}

export function saveProposal(): Proposal {
  if (projectCommands.state.session?.kind !== "amg") {
    throw new Error("Saving through MCP requires an open .amg project. Convert legacy JSON in Amagon first.");
  }
  const { pages } = useProjectStore.getState();
  pages.forEach(assertWritablePage);
  return {
    ...action("Save the open project", { action: "Write all current edits to the open .amg file.", pages: pages.length }),
    confirmLabel: "Save project",
    async apply() {
      useProjectStore.getState().pages.forEach(assertWritablePage);
      const result = await projectCommands.save();
      if (!result.ok) throw new FileOperationError("Save failed. Check validate_project and the editor's save status.");
      return { saved: true, dirty: projectCommands.state.dirty };
    },
  };
}

export function exportProposal(
  args: Extract<EditorRequest, { name: "export_project" }>["args"], sessionId: ProjectSessionId,
): Proposal {
  const { pages, currentPageId } = useProjectStore.getState();
  const { mode, pageId, includeJs = true, minify = false } = args;
  if (!mode || (mode === "multi" && pageId)) throw new Error("Use pageId only with single-page export.");
  const single = mode === "single";
  const target = single ? pages.filter(p => p.id === (pageId ?? currentPageId)) : pages;
  if (!target.length) throw new Error("Unknown page. Use list_pages.");
  target.forEach(assertWritablePage);
  return {
    ...action("Export to Downloads", {
      format: single ? "Single HTML file" : "Website ZIP", pages: single ? portableText(target[0].title) : pages.length,
      includeJs, minify, destination: "A new file in Downloads",
    }),
    confirmLabel: "Export file",
    pageIds: target.map(p => p.id),
    async apply(checkCurrent) {
      const project = projectDataForExport();
      const files = await exportProject(project, {
        projectSessionId: sessionId, customCss: project.customCss, includeJs, minify,
        onlyPageId: single ? target[0].id : undefined, inlineCss: single, inlineAssets: single,
        inlineFrameworkAssets: single,
        requireLocalAssets: true,
      }).catch(() => { throw new FileOperationError("Could not render the website. Check page content and local assets."); });
      checkCurrent();
      const receipt = await window.api.mcp.writeExport({
        expectedSessionId: sessionId, projectName: project.projectSettings.name, files, mode,
      }).catch(() => { throw new FileOperationError("Export failed. Check the Downloads folder and duplicate output names."); });
      return { export: receipt };
    },
  };
}
