import type { EditorRequest } from "../../shared/editor/tools";
import type { ExportReceipt } from "../../shared/editor/files";
import type { ProjectSessionId } from "../../shared/projects/projectIpcContract";
import { exportProposal, saveProposal } from "./fileProposals";
import { projectCommands } from "../project/projectCommands";
import { historyTarget, useEditorStore } from "../store/editorStore";
import { useProjectStore } from "../store/projectStore";
import { getThemeVariant, type ProjectTheme, type HistoryChange, type Page } from "../store/types";
import { assertWritablePage } from "./sharedComponents";
import { blockProposal } from "./blockProposals";
import { checkCss, checkKey, checkText } from "../../shared/editor/validation";
import { portableText } from "./readProject";
import { isUiThemeEdit, uiThemeProposal } from "./uiThemes";
import { widgetProposal } from "./widgetProposals";
import type { AppColorTheme } from "../../shared/uiTheme";
import type { WidgetType } from "../../shared/editor/widgetTypes";

export interface FileResult {
  saved?: boolean;
  dirty?: boolean;
  asset?: string;
  export?: ExportReceipt;
}

export interface Proposal {
  checkpointId?: string;
  sectionId?: string;
  label: string;
  summary?: string[];
  confirmLabel?: string;
  language: "json" | "css";
  before: string;
  after: string;
  apply(checkCurrent: () => void): void | Promise<void | FileResult>;
  added?: string[];
  componentId?: string;
  themeId?: string;
  widgetType?: string;
  widgetPreview?: WidgetType;
  uiTheme?: AppColorTheme;
  pageIds?: string[];
}

const format = (value: unknown) => JSON.stringify(value, (_, v) => typeof v === "string" ? portableText(v) : v, 2);

function historyProposal(change: HistoryChange): Proposal {
  return { ...change, apply: () => {
    if (change.current() !== change.before) throw new Error("The project has changed.");
    change.apply("redo");
    useEditorStore.getState().recordHistoryChange(change);
  } };
}

function themeProposal(args: Extract<EditorRequest, { name: "update_theme" }>["args"]) {
  const mode = args.mode ?? "light";
  const current = () => {
    const { settings } = useProjectStore.getState();
    return getThemeVariant(settings.theme, settings.themes, mode);
  };
  const before = current();
  const next: ProjectTheme = { ...before };
  for (const group of ["colors", "typography", "borders"] as const) {
    const patch = args[group];
    if (!patch) continue;
    for (const [key, value] of Object.entries(patch)) {
      checkKey(key);
      if (!Object.prototype.hasOwnProperty.call(before[group], key)) throw new Error("Unknown theme token.");
      checkCss(value);
      if (/[;{}]/.test(value)) throw new Error("Invalid theme value.");
    }
    Object.assign(next, { [group]: { ...before[group], ...patch } });
  }
  const tokens = ({ colors, typography, borders }: ProjectTheme) => ({ colors, typography, borders });
  return historyProposal({
    label: `Update the ${mode} theme`, language: "json", before: format(tokens(before)), after: format(tokens(next)),
    current: () => format(tokens(current())),
    apply(direction) {
      useProjectStore.getState().updateProjectTheme(tokens(direction === "undo" ? before : next), mode);
    },
  });
}

function cssProposal({ css: after, fileId }: Extract<EditorRequest, { name: "update_css" }>["args"]): Proposal {
  const file = () => useProjectStore.getState().settings.theme.customCssFiles?.find(f => f.id === fileId);
  const current = () => fileId ? file()?.css : useEditorStore.getState().customCss;
  const before = current();
  if (before === undefined) throw new Error("Unknown stylesheet. Use get_theme.");
  checkCss(after);
  return historyProposal({
    label: "Update " + (file()?.name ?? "styles.css"), language: "css", before, after, current,
    apply(direction) {
      const css = direction === "undo" ? this.before : this.after;
      if (fileId) useProjectStore.getState().updateCssFile(fileId, { css });
      else useEditorStore.getState().setCustomCss(css);
    },
  });
}

function pageProposal(args: Extract<EditorRequest, { name: "update_page" }>["args"]): Proposal {
  const { pages, currentPageId } = useProjectStore.getState();
  const page = pages.find(p => p.id === (args.pageId ?? currentPageId));
  if (!page) throw new Error("Unknown page. Use list_pages.");
  assertWritablePage(page);
  const properties = ({ title, pageTitle, slug, meta, tags, fullWidthFormControls }: Page) =>
    ({ title, pageTitle, slug, meta, tags, fullWidthFormControls });
  const before = properties(page);
  const after = { ...before, meta: { ...before.meta } };
  if (args.title !== undefined) { checkText(args.title); after.title = args.title; }
  if (args.pageTitle !== undefined) { checkText(args.pageTitle); after.pageTitle = args.pageTitle || undefined; }
  if (args.tags !== undefined) { args.tags.forEach(checkText); after.tags = args.tags; }
  if (args.fullWidthFormControls !== undefined) after.fullWidthFormControls = args.fullWidthFormControls;
  if (args.slug !== undefined) {
    if (pages.some(p => p.id !== page.id && p.slug.toLowerCase() === args.slug)) throw new Error("Page slug already in use.");
    after.slug = args.slug;
  }
  for (const [key, value] of Object.entries(args.meta ?? {})) {
    checkKey(key);
    if (value === null) delete after.meta[key];
    else { checkText(value); after.meta[key] = value; }
  }
  return historyProposal({
    label: "Update page properties · " + portableText(page.title), pageIds: [page.id], preserveCanvas: true,
    language: "json", before: format(before), after: format(after),
    current() {
      const active = useProjectStore.getState().pages.find(p => p.id === page.id);
      return active && format(properties(active));
    },
    apply(direction) { useProjectStore.getState().updatePage(page.id, direction === "undo" ? before : after); },
  });
}

export function buildProposal(
  request: EditorRequest, sessionId: ProjectSessionId, assets: ReadonlySet<string>, openExport: () => void,
): Proposal {
  if (isUiThemeEdit(request)) return uiThemeProposal(request);
  const editor = useEditorStore.getState();
  const project = useProjectStore.getState();
  const page = project.getCurrentPage();
  if (!page) throw new Error("No page is open.");
  switch (request.name) {
    case "add_block": case "move_block": case "remove_block": case "update_block": case "edit_blocks":
    case "create_component": case "insert_component": case "detach_component":
      return blockProposal(request, sessionId, assets);
    case "create_page": {
      const { title, slug } = request.args;
      checkText(title);
      return {
        label: "Create and open a new page", confirmLabel: "Create page", language: "json", before: "", after: format({ title, slug }),
        apply() { project.addPage(title, slug); editor.markDirty(); },
      };
    }
    case "update_page": return pageProposal(request.args);
    case "update_theme": return themeProposal(request.args);
    case "create_widget_type": case "update_widget_type": case "delete_widget_type":
      return widgetProposal(request);
    case "update_css": return cssProposal(request.args);
    case "undo": case "redo": {
      const undo = request.name === "undo";
      const target = historyTarget(editor, request.name);
      if (!target) throw new Error("Nothing to " + request.name + ".");
      const { index: destination, change, blocks } = target;
      return {
        label: (undo ? "Undo" : "Redo") + (change ? " · " + change.label : " page edit"),
        language: change?.language ?? "json",
        pageIds: change?.pageIds,
        before: change ? (undo ? change.after : change.before) : format(editor.blocks),
        after: change ? (undo ? change.before : change.after) : format(blocks),
        apply() {
          editor[request.name]();
          if (useEditorStore.getState().historyIndex !== destination) throw new Error("History changed.");
        },
      };
    }
    case "import_asset": {
      const { kind } = request.args;
      return {
        label: `Choose ${kind} to import`, confirmLabel: "Choose files", language: "json", before: "",
        after: format({ action: "Open the file picker", kind, project: project.settings.name }),
        async apply() {
          if (kind === "fonts") {
            const fonts = await projectCommands.importFonts();
            if (!fonts.ok) throw new Error("Font import did not complete.");
            if (fonts.value.length) useProjectStore.getState().addFonts([...fonts.value]);
            return;
          }
          const result = await (kind === "images" ? projectCommands.selectImages() : projectCommands.selectVideos());
          if (!result.ok) throw new Error(result.canceled ? "Import canceled." : "Import failed.");
        },
      };
    }
    case "save_project": return saveProposal();
    case "export_project":
      if (request.args.mode) return exportProposal(request.args, sessionId);
      if (request.args.pageId || request.args.includeJs !== undefined || request.args.minify !== undefined) {
        throw new Error("Specify export mode single or multi with export options.");
      }
      return {
        label: "Open the export dialog", confirmLabel: "Open export", language: "json", before: "",
        after: format({ project: project.settings.name, action: "You choose the export options and destination." }),
        apply: openExport,
      };
    default: throw new Error("Unsupported edit.");
  }
}
