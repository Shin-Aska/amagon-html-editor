import type { EditorRequest } from "../../shared/editor/tools";
import { checkCss, checkText } from "../../shared/editor/validation";
import { buildRuntimeAssetUrl, decodeDurableAssetReference, parseRuntimeAssetUrl } from "../../shared/projects/assetReference";
import { useProjectStore } from "../store/projectStore";
import type { Block } from "../store/types";
import { blockToHtml } from "../utils/blockToHtml";
import { canEditType } from "./blockChanges";
import { editablePath, planLinkedEdits, replaceBlock } from "./sharedComponents";
import { website, websiteProposal } from "./websiteChange";
import { themeArtwork, type Artwork } from "../utils/themeArtwork";

type Breakpoint = "mobile" | "tablet" | "desktop";
type Variant = "light" | "dark";
type Mode = Breakpoint | Variant;

function property(name: string, value: string) {
  checkCss(value);
  if (/[;{}<>"']|\/\*|\*\/|!important/i.test(value) ||
      (typeof CSS !== "undefined" && CSS.supports && !CSS.supports(name, value))) throw new Error("Invalid CSS value for " + name + ".");
  return value;
}

const widths = { mobile: "(max-width: 767.98px)", tablet: "(min-width: 768px) and (max-width: 1023.98px)", desktop: "(min-width: 1024px)" };
const fields = {
  columns: "grid-template-columns", direction: "flex-direction", gap: "gap", padding: "padding", align: "align-items",
  display: "display", surface: "background", background: "background-image", color: "color", border: "border-color", shadow: "box-shadow",
};
type Field = keyof typeof fields;
const nameOf = (mode: Mode, field: Field) => "amagon-" + mode + "-" + field;

/** One reusable rule per field and mode. Only a block's CSS variables change between edits. */
function ruleFor(mode: Mode, field: Field) {
  const cls = "." + nameOf(mode, field);
  const variable = "var(--" + nameOf(mode, field) + ")";
  const selector = cls + cls;
  const active = "--amagon-active-" + field;
  // Prevent a child's inline utility fallback from picking up a parent override.
  const local = cls + " { " + active + ": initial; }\n";
  const declaration = active + ": " + variable + "; " + fields[field] + ": " +
    (field === "columns" ? "repeat(" + variable + ", minmax(0, 1fr))" : variable) + " !important";
  if (mode === "light" || mode === "dark") {
    const other = mode === "light" ? "dark" : "light";
    // The image layer must take precedence over the background shorthand regardless of edit order.
    const rule = selector + (field === "background" ? cls : "") + ':not([data-amagon-art="' + other + '"]) { ' + declaration + " }";
    return local + 'html[data-page-theme="' + mode + '"] ' + rule + '\n@media (prefers-color-scheme: ' + mode +
      ') {\n  html:is(:not([data-page-theme]), [data-page-theme="device"]) ' + rule + "\n}";
  }
  const children = field === "columns"
    ? "\n" + selector + " > * { min-width: 0; width: auto !important; max-width: 100% !important; }" : "";
  return local + "@media " + widths[mode] + " {\n" + selector + " { " + declaration + " }" + children + "\n}";
}

export function appearanceProposal(
  request: Extract<EditorRequest, { name: "set_responsive_layout" | "set_block_variants" }>,
  sessionId: string, assets: ReadonlySet<string>,
) {
  const before = website();
  const page = before.pages.find(p => p.id === (request.args.pageId ?? useProjectStore.getState().currentPageId));
  if (!page) throw new Error("Unknown page.");
  const path = editablePath(page.blocks, request.args.id);
  const source = path[path.length - 1];
  if (!canEditType(source.type)) throw new Error("Choose a native editable widget.");
  const block: Block = { ...source, classes: [...source.classes], props: { ...source.props }, styles: { ...source.styles } };
  let css = before.css;
  function asset(ref: string) {
    checkText(ref);
    if (!ref.startsWith("assets/") || /['"()\s\\]/.test(ref) || !assets.has(decodeDurableAssetReference(ref)))
      throw new Error("Choose an existing project image from list_assets.");
    return buildRuntimeAssetUrl(sessionId, ref);
  }

  function set(mode: Mode, field: Field, value?: string) {
    const name = nameOf(mode, field);
    if (value === undefined) {
      if (!Object.prototype.hasOwnProperty.call(block.styles, "--" + name)) return;
      delete block.styles["--" + name];
      block.classes = block.classes.filter(c => c !== name);
      return;
    }
    block.styles["--" + name] = value;
    if (!block.classes.includes(name)) block.classes.push(name);
    const rule = ruleFor(mode, field);
    if (!css.includes(rule)) css += (css.trim() ? "\n\n" : "") + rule;
  }
  function reset(mode: Mode) {
    for (const key of Object.keys(fields) as Field[]) set(mode, key);
  }
  if (request.name === "set_responsive_layout") {
    for (const mode of ["mobile", "tablet", "desktop"] as const) {
      const value = request.args[mode];
      if (value === undefined) continue;
      if (value === null) { reset(mode); continue; }
      if (value.columns && value.direction) throw new Error("Set either grid columns or flex direction per viewport.");
      if (value.columns || value.direction) {
        set(mode, "columns", value.columns?.toString());
        set(mode, "direction", value.direction);
      }
      if (value.gap !== undefined) set(mode, "gap", value.gap + "px");
      if (value.padding !== undefined) set(mode, "padding", value.padding + "px");
      if (value.align) set(mode, "align", value.align);
      if (value.visible !== undefined || value.columns || value.direction) {
        const hidden = value.visible === false || (value.visible === undefined && block.styles["--" + nameOf(mode, "display")] === "none");
        set(mode, "display", hidden ? "none" : block.styles["--" + nameOf(mode, "columns")] ? "grid"
          : block.styles["--" + nameOf(mode, "direction")] ? "flex" : "block");
      }
    }
  } else {
    const art: Artwork = { ...themeArtwork(block) };
    for (const mode of ["light", "dark"] as const) {
      const value = request.args[mode];
      if (value === undefined) continue;
      if (value === null) { reset(mode); delete art[mode]; continue; }
      if (value.background) set(mode, "surface", property("background", value.background));
      if (value.color) set(mode, "color", property("color", value.color));
      if (value.borderColor) set(mode, "border", property("border-color", value.borderColor));
      if (value.shadow) set(mode, "shadow", property("box-shadow", value.shadow));
      if (value.visible !== undefined) set(mode, "display", value.visible ? "block" : "none");
      if (value?.backgroundImage) {
        // The existing project and export walkers rewrite URLs in native block styles.
        set(mode, "background", "url('" + asset(value.backgroundImage) + "')");
      }
      if (value?.image || value?.alt !== undefined) {
        if (block.type !== "image" && block.type !== "navbar") throw new Error("Use image on an image or navbar. Other blocks accept backgroundImage.");
        if (value.alt !== undefined) checkText(value.alt);
        const src = value.image ? asset(value.image) : art[mode]?.src;
        if (!src) throw new Error("Choose an image before setting its variant description.");
        art[mode] = { src, alt: value.alt ?? art[mode]?.alt };
      }
    }
    if (request.args.baseFrom) {
      const base = art[request.args.baseFrom];
      if (!base) throw new Error("Choose an existing variant image for baseFrom.");
      // A previously saved variant can refer to a removed asset. Validate the
      // current inventory just as we do for a newly supplied source.
      const runtime = base.src.startsWith("app-media:") ? parseRuntimeAssetUrl(base.src) : undefined;
      if (runtime && runtime.sessionId !== sessionId) throw new Error("Choose an asset from the current project.");
      block.props[block.type === "navbar" ? "brandImage" : "src"] = asset(runtime?.durableReference ?? base.src);
      if (block.type === "image" && base.alt !== undefined) {
        checkText(base.alt);
        block.props.alt = base.alt;
      }
    }
    if (art.light || art.dark) {
      block.props.themeImages = art;
    } else delete block.props.themeImages;
  }
  if (css !== before.css && css.length > 100000) throw new Error("Stylesheet too large to extend. Split it into smaller stylesheets.");
  const edits = planLinkedEdits(before.pages, page, replaceBlock(page.blocks, block.id, block));
  for (const edit of edits) blockToHtml(edit.blocks);
  const trees = new Map(edits.map(e => [e.page.id, e.blocks]));
  const pages = before.pages.map(p => trees.has(p.id) ? { ...p, blocks: trees.get(p.id)! } : p);
  const label = request.name === "set_responsive_layout" ? "Update responsive layout" : "Update website theme variants";
  return websiteProposal(label, before, { ...before, pages, css }, edits.map(e => "Page · " + e.page.title));
}
