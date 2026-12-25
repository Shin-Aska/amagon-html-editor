import type { EditorRequest } from "../../shared/editor/tools";
import { MAX_WIDGET_TYPES, widgetTypeSchema, type WidgetType } from "../../shared/editor/widgetTypes";
import { componentRegistry } from "../registry/ComponentRegistry";
import { useEditorStore } from "../store/editorStore";
import { useProjectStore } from "../store/projectStore";
import type { HistoryChange } from "../store/types";
import { hasInvalidHtmlDraft } from "../utils/codeEditingSession";
import type { Proposal } from "./proposals";

type WidgetEdit = Extract<EditorRequest, { name: "create_widget_type" | "update_widget_type" | "delete_widget_type" }>;
const definitions = () => useProjectStore.getState().settings.widgetTypes ?? [];
const describe = (widget?: WidgetType) => widget ? JSON.stringify(widget, null, 2) : "";

// Also visit tab documents, saved blocks and template previews. A definition
// must outlive every place from which one of its instances can be restored.
export function widgetUsage(type: string) {
  const project = useProjectStore.getState();
  const editor = useEditorStore.getState();
  let locked = false;
  function contains(value: unknown, parentLocked = false): boolean {
    if (!value || typeof value !== "object") return false;
    const obj = value as Record<string, unknown>;
    const isLocked = parentLocked || !!obj.locked;
    let found = obj.type === type && Array.isArray(obj.children);
    if (found && isLocked) locked = true;
    for (const child of Object.values(obj)) if (contains(child, isLocked)) found = true;
    return found;
  }
  const pages = project.pages.filter(page => contains(page.id === project.currentPageId ? editor.getFullBlocks() : page.blocks));
  const saved = contains([project.userBlocks, project.pageTemplates, project.sectionTemplates, project.themePacks]);
  const copied = contains(editor.clipboard);
  return { pages, locked, saved, copied, used: !!pages.length || saved || copied };
}

function checkCompatible(previous: WidgetType, next: WidgetType) {
  for (const [key, field] of Object.entries(previous.props)) {
    const replacement = next.props[key];
    if (!replacement || field.type !== replacement.type ||
      (field.type === "select" && replacement.type === "select" &&
        field.options.some(option => !replacement.options.some(item => item.value === option.value))) ||
      (field.type === "number" && replacement.type === "number" &&
        ((replacement.min ?? -Infinity) > (field.min ?? -Infinity) || (replacement.max ?? Infinity) < (field.max ?? Infinity)))) {
      throw new Error("Keep the existing property and accepted values for " + key + " or create a separate widget type.");
    }
  }
}

export function widgetProposal(request: WidgetEdit): Proposal {
  const type = "widget" in request.args ? request.args.widget.type : request.args.type;
  const current = () => definitions().find(item => item.type === type);
  const before = current();
  const position = before ? definitions().indexOf(before) : definitions().length;
  const after = "widget" in request.args ? widgetTypeSchema.parse(request.args.widget) : undefined;
  const create = request.name === "create_widget_type";
  if (create && componentRegistry.get(type)) throw new Error("Widget type already exists. Use update_widget_type or choose another type.");
  if (create && definitions().length >= MAX_WIDGET_TYPES) throw new Error("The project widget library is full.");
  if (!create && !before) throw new Error("Unknown project widget type. Use list_block_types.");
  if (before && after) checkCompatible(before, after);

  const refs = widgetUsage(type);
  if (!after && refs.used) throw new Error("This widget is in use. Remove its instances, saved copies and clipboard references first.");
  if (refs.locked) throw new Error("A widget instance is locked.");
  if (refs.pages.some(page => hasInvalidHtmlDraft(page.id))) throw new Error("Fix the HTML draft on each page using this type first.");
  const action = create ? "Create" : after ? "Update" : "Delete";
  const pageIds = refs.pages.map(page => page.id);
  const change: HistoryChange = {
    label: action + " widget type “" + (after ?? before)!.label + "”", language: "json",
    before: describe(before), after: describe(after), pageIds, preserveCanvas: true,
    current() {
      const value = describe(current());
      const target = value === this.before ? after : before;
      const uses = widgetUsage(type);
      if ((!target && uses.used) || uses.locked || uses.pages.some(page => hasInvalidHtmlDraft(page.id))) return undefined;
      return value;
    },
    apply(direction) {
      const widget = direction === "redo" ? after : before;
      const widgetTypes = definitions().filter(item => item.type !== type);
      if (widget) widgetTypes.splice(position, 0, widget);
      useProjectStore.getState().updateSettings({ widgetTypes });
    },
  };
  return {
    ...change, widgetType: type, widgetPreview: after,
    summary: [
      "Project widgets · " + type,
      ...(after ? [Object.keys(after.props).length + " inspector fields · " + after.parts.length + " layout elements"] : []),
      ...refs.pages.map(page => "Updates instances on “" + page.title + "”"),
      ...(refs.saved ? ["Also affects saved copies."] : []),
    ],
    apply() {
      if (change.current() !== change.before) throw new Error("Widget usage changed.");
      change.apply("redo");
      useEditorStore.getState().recordHistoryChange(change);
    },
  };
}
