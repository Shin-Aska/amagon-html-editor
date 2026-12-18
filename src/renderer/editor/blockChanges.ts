import type { BlockChange } from "../../shared/editor/tools";
import { isSensitiveProjectKey } from "../../shared/projects/projectSensitiveKey";
import { buildRuntimeAssetUrl, decodeDurableAssetReference, isRelativePathTraversalReference } from "../../shared/projects/assetReference";
import { componentRegistry, type PropSchema } from "../registry/ComponentRegistry";
import type { Block } from "../store/types";
import { blockToHtml } from "../utils/blockToHtml";
import {
  findBlockById, findBlockPath, insertBlockInTree, removeBlockFromTree, updateBlockInTree,
} from "./blockTree";
import { validateTree, containsLocked } from "./sharedComponents";
import { createRegisteredBlock } from "./registeredBlock";

const containers = new Set(["container", "section", "row", "column", "form", "card", "modal", "offcanvas"]);
const restricted = new Set(["raw-html", "iframe", "map-embed"]);
export const canEditType = (type: string) => !restricted.has(type);
export const acceptsChildren = (type: string) =>
  containers.has(type) || !!componentRegistry.get(type)?.defaultChildren?.length;

export function checkText(value: string) {
  if (/[<>\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(value) ||
      /\b(?:javascript|vbscript|file|data|app-media|app-framework|blob):/i.test(value.replace(/[\t\r\n]/g, "")) ||
      /(?:^|\s)(?:[a-z]:[\\/]|\\\\|\.\.[\\/])|https?:\/\/[^/@\s]+@/i.test(value)) {
    throw new Error("Use plain text and project asset references. Markup, executable URLs and local paths are not supported.");
  }
}

export function checkCss(css: string) {
  const clean = css.replace(/\/\*[\s\S]*?\*\//g, "");
  checkText(clean.replace(/>/g, ""));
  if (css.includes("<") || /@import|(?:url|image-set|expression)\s*\(|\\|\/\*/i.test(clean))
    throw new Error("Use self-contained CSS without imports, URLs or escapes.");
}

function validProp(type: string, key: string, field: PropSchema, value: unknown) {
  const strings = (items: unknown) => Array.isArray(items) && items.every(item => typeof item === "string");
  const object = (item: unknown) => !!item && typeof item === "object" && !Array.isArray(item);
  switch (field.type) {
    case "select": return field.options?.some(o => o.value === value);
    case "number": return typeof value === "number" && Number.isFinite(value)
      && (field.min === undefined || value >= field.min) && (field.max === undefined || value <= field.max);
    case "boolean": return typeof value === "boolean";
    case "multi-combobox": case "sortable-list": return strings(value);
    case "array": case "carousel":
      if (type === "list" || key === "headers" || key === "options") return strings(value);
      if (type === "table" && key === "rows") return Array.isArray(value) && value.every(strings);
      return Array.isArray(value) && value.every(object);
    case "object": return object(value);
    default: return typeof value === "string";
  }
}

export function checkKey(key: string) {
  if (["__proto__", "prototype", "constructor", "events", "blocks", "children"].includes(key) ||
      isSensitiveProjectKey(key) || /^on[a-z]+$/i.test(key)) throw new Error("Unsupported property name.");
}

function propValue(value: unknown, sessionId: string, assets: ReadonlySet<string>, key: string, depth = 0): unknown {
  if (depth > 6) throw new Error("Property nesting is too deep.");
  if (typeof value === "string") {
    checkText(value);
    if (/["']\s*[\w:-]+\s*=|(?:^|\s)on\w+\s*=|&#(?:x[\da-f]+|\d+)|&(?:colon|tab|newline);/i.test(value))
      throw new Error("Use plain text without HTML attributes or character references.");
    if (/(?:src|href|url|image|poster|action|video)$/i.test(key) && (
      /^(?:[\\/]|(?!https?:|mailto:|tel:)[a-z][\w+.-]*:)/i.test(value.trim()) ||
      /[\\\r\n\t"'()]/.test(value) || isRelativePathTraversalReference(value)
    )) throw new Error("Use a project reference, relative link or web URL without credentials.");
    if (value.startsWith("assets/")) {
      const path = decodeDurableAssetReference(value);
      if (!assets.has(path)) throw new Error("Asset not found. Use list_assets for valid references.");
      return buildRuntimeAssetUrl(sessionId, value);
    }
    return value;
  }
  if (Array.isArray(value)) {
    if (value.length > 200) throw new Error("Too many items in a property.");
    return value.map(item => propValue(item, sessionId, assets, key, depth + 1));
  }
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).map(([key, child]) => {
      checkKey(key);
      return [key, propValue(child, sessionId, assets, key, depth + 1)];
    }));
  }
  if (typeof value !== "boolean" && typeof value !== "number") throw new Error("Invalid property value.");
  return value;
}

function patchFor(block: Block, change: Extract<BlockChange, { op: "add" | "update" }>, sessionId: string, assets: ReadonlySet<string>) {
  const def = componentRegistry.get(block.type);
  if (!def || !canEditType(block.type)) throw new Error("This widget is not editable through MCP.");
  const props: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(change.props ?? {})) {
    checkKey(key);
    const field = def.propsSchema[key];
    if (!Object.prototype.hasOwnProperty.call(def.propsSchema, key) || !validProp(block.type, key, field, value))
      throw new Error(`Invalid ${block.type} property "${key}". Check get_block_schema.`);
    props[key] = propValue(value, sessionId, assets, key);
  }
  for (const [key, value] of Object.entries(change.styles ?? {})) {
    checkKey(key);
    checkCss(value);
    if (/["';{}]/.test(value)) throw new Error("Invalid inline style value.");
  }
  for (const name of change.classes ?? []) checkCss(name);
  return { props, ...(change.styles && { styles: change.styles }), ...(change.classes && { classes: change.classes }) };
}

/** Build the candidate tree without changing the live document or its history. */
export function proposeBlocks(current: Block[], changes: BlockChange[], sessionId: string, assets: ReadonlySet<string>) {
  let blocks = current;
  const refs = new Map<string, string>();
  const added: string[] = [];
  const summary: string[] = [];
  function describe(block: Block) {
    const name = componentRegistry.get(block.type)?.label ?? block.type;
    const value = block.props.text ?? block.props.title ?? block.props.alt;
    const text = typeof value === "string" ? value.replace(/\s+/g, " ").trim() : "";
    if (!text) return name;
    return name + " “" + (text.length > 70 ? text.slice(0, 69) + "…" : text) + "”";
  }
  function target(value: string, wholeSubtree = false) {
    const id = value.startsWith("$") ? refs.get(value.slice(1)) : value;
    const path = id && findBlockPath(blocks, id);
    if (!id || !path) throw new Error("Unknown block ID or batch reference.");
    if (path.some(key => findBlockById(blocks, key)?.locked)) throw new Error("This block is locked.");
    const block = findBlockById(blocks, id)!;
    if (wholeSubtree && containsLocked(block)) throw new Error("This block contains a locked widget.");
    return block;
  }
  for (const change of changes) {
    if (change.op === "update") {
      const block = target(change.id);
      blocks = updateBlockInTree(blocks, block.id, patchFor(block, change, sessionId, assets));
      const fields = [...Object.keys(change.props ?? {}), ...Object.keys(change.styles ?? {}), ...(change.classes ? ["classes"] : [])];
      summary.push("Update " + describe(block) + (fields.length ? " · " + fields.join(", ") : ""));
    } else if (change.op === "remove") {
      const block = target(change.id, true);
      summary.push("Remove " + describe(block) + (block.children.length ? " and its contents" : ""));
      blocks = removeBlockFromTree(blocks, block.id).tree;
    } else {
      let block: Block;
      if (change.op === "move") {
        block = target(change.id, true);
        blocks = removeBlockFromTree(blocks, block.id).tree;
      } else {
        const created = createRegisteredBlock(change.type);
        if (!created) throw new Error("Unknown widget type. Use list_block_types.");
        block = updateBlockInTree([created], created.id, patchFor(created, change, sessionId, assets))[0];
        added.push(block.id);
        if (change.ref) {
          if (refs.has(change.ref)) throw new Error("Duplicate batch reference.");
          refs.set(change.ref, block.id);
        }
      }
      const parent = change.parentId ? target(change.parentId) : null;
      if (parent && !acceptsChildren(parent.type)) throw new Error("Choose a container as the parent.");
      summary.push((change.op === "add" ? "Add " : "Move ") + describe(block) + (parent ? " inside " + describe(parent) : ""));
      if (parent?.type === "navbar" && parent.props.usePages) throw new Error("This navigation bar generates links from pages.");
      const count = (parent?.children ?? blocks).length;
      if (change.index !== undefined && change.index > count) throw new Error("Destination index is out of range.");
      blocks = insertBlockInTree(blocks, block, parent?.id ?? null, change.index ?? count);
    }
    validateTree(blocks);
  }
  try {
    blockToHtml(blocks);
  } catch {
    throw new Error("These widget properties cannot be rendered. Check get_block_schema.");
  }
  return { blocks, added, summary };
}
