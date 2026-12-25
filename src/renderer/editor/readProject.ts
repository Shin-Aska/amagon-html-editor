import { portableText } from "../../shared/editor/portableText";
export { portableText } from "../../shared/editor/portableText";
import type { AccessMode, EditorRequest, EditorReply } from "../../shared/editor/tools";
import { encodeDurableAssetReference } from "../../shared/projects/assetReference";
import { LegacyProjectDocumentSchema } from "../../shared/projects/projectDocumentSchema";
import { isSensitiveProjectKey } from "../../shared/projects/projectSensitiveKey";
import { componentRegistry, buildDefaultBlockProps } from "../registry/ComponentRegistry";
import { historyTarget, useEditorStore } from "../store/editorStore";
import { pageStarter } from "./pageStarter";
import { useProjectStore } from "../store/projectStore";
import { type Block, type Page, themeToCSS } from "../store/types";
import { buildProjectSnapshot } from "../project/projectSnapshot";
import { projectCommands } from "../project/projectCommands";
import { hasInvalidHtmlDraft } from "../utils/codeEditingSession";
import { projectFontUrl } from "../utils/projectFontUrl";
import { pageToHtml } from "../utils/blockToHtml";
import { visibleWidgetParts } from "../utils/projectWidget";
import { acceptsChildren, canEditType } from "./blockChanges";
import { readUiTheme } from "./uiThemes";
import { componentList, sameComponentContents } from "./sharedComponents";
import { findBlockById, isFormBlock } from "./blockTree";

export function publicData(data: Record<string, unknown>): EditorReply {
  const encoded = JSON.stringify(data, (key, value) => {
    if (isSensitiveProjectKey(key)) return undefined;
    return typeof value === "string" ? portableText(value) : value;
  });
  if (encoded.length > 950000) throw new Error("Result too large. Use outline, a smaller range or a block ID.");
  return { data: JSON.parse(encoded) };
}

function outline(block: Block): unknown {
  return { id: block.id, type: block.type, locked: block.locked, sharedComponent: block.sharedComponent, children: block.children.map(outline) };
}

function validate(pages: Page[], customCss: string, paths: readonly string[]) {
  const { settings, userBlocks, fonts, folders, customPresets } = useProjectStore.getState();
  const findings: { page?: string; block?: string; message: string }[] = [];
  const project = { pages, customCss, projectSettings: { ...settings, fonts }, userBlocks, folders, customPresets };
  const parsed = LegacyProjectDocumentSchema.safeParse(project);
  const session = projectCommands.state.session;
  if (session && parsed.success) {
    const snapshot = buildProjectSnapshot({
      project, currentPageId: null, flushedBlocks: [], customCss, operation: "save",
      sessionId: session.sessionId, sessionKind: session.kind, availableAssetPaths: paths,
    });
    const issues = snapshot.ok ? snapshot.warnings ?? [] : snapshot.offenders;
    for (const issue of issues) findings.push({ message: issue.code + " at " + issue.location });
  }
  if (!parsed.success) for (const issue of parsed.error.issues) {
    findings.push({ message: "Invalid field at " + issue.path.join(".") });
  }
  const slugs = new Set<string>();
  const components = new Map<string, Block>();
  for (const page of pages) {
    if (hasInvalidHtmlDraft(page.id)) findings.push({ page: page.id, message: "Unresolved HTML draft errors" });
    const ids = new Set<string>();
    if (slugs.has(page.slug)) findings.push({ page: page.id, message: "Duplicate page slug" });
    slugs.add(page.slug);
    let headings = 0;
    const visit = (blocks: Block[], inForm = false, inComponent = false) => {
      for (const b of blocks) {
        const report = (message: string) => findings.push({ page: page.id, block: b.id, message });
        if (ids.has(b.id)) report("Duplicate block ID");
        ids.add(b.id);
        if (inForm && isFormBlock(b)) report("Nested form");
        if (b.sharedComponent) {
          if (inComponent) report("Nested shared component");
          const first = components.get(b.sharedComponent.id);
          if (!first) components.set(b.sharedComponent.id, b);
          else if (!sameComponentContents(first, b)) report("Shared copies differ. Compare the instances and detach the independent copy.");
        }
        if (b.type === "heading" && Number(b.props.level) === 1) headings++;
        if (b.type === "image" && !b.props.decorative && !String(b.props.alt ?? "").trim()) report("Image needs alternative text");
        const widget = componentRegistry.get(b.type)?.widget;
        if (widget) for (const { part, alt } of visibleWidgetParts(widget, b.props)) {
          if (part.tag === "h1") headings++;
          if (part.altProp && !alt.trim()) report("Image needs alternative text in " + part.altProp);
        }
        if (b.type === "button" && !String(b.props.text ?? "").trim()) report("Button needs a visible label");
        visit(b.children, inForm || isFormBlock(b), inComponent || !!b.sharedComponent);
      }
    };
    visit(page.blocks);
    if (headings !== 1) findings.push({ page: page.id, message: `Found ${headings} level-one headings. Check the page hierarchy.` });
  }
  return { valid: parsed.success && !findings.length, total: findings.length, findings: findings.slice(0, 100) };
}

function range<T>(array: readonly T[], { offset = 0, limit = 100 }: { offset?: number; limit?: number }) {
  return { total: array.length, offset, items: array.slice(offset, offset + limit) };
}

export function readProject(request: EditorRequest, revision: string, paths: readonly string[], mode: AccessMode): EditorReply {
  const project = useProjectStore.getState();
  const { settings, currentPageId, folders, fonts } = project;
  const editor = useEditorStore.getState();
  const blocks = editor.getFullBlocks();
  const pages = project.pages.map(page => page.id === currentPageId ? { ...page, blocks } : page);
  const pageId = "pageId" in request.args && request.args.pageId || currentPageId;
  const page = pages.find(p => p.id === pageId);
  if (!page) throw new Error("Unknown page. Use list_pages.");
  const result = (data: Record<string, unknown>) => publicData({ revision, ...data });
  switch (request.name) {
    case "get_project": {
      const starter = request.compact ? pageStarter(page.blocks, settings.name, page.title) : undefined;
      return result({
        name: settings.name, framework: settings.framework, mode, projectKind: projectCommands.state.session?.kind,
        dirty: projectCommands.state.dirty, pageCount: pages.length, currentPageId,
        hasInvalidDraft: hasInvalidHtmlDraft(currentPageId), selectedBlockId: editor.selectedBlockId, canUndo: !!historyTarget(editor, 'undo'),
        canRedo: !!historyTarget(editor, 'redo'),
        ...(starter && { starter, currentPage: { title: page.title, slug: page.slug } }),
        ...(starter === "custom" && { hint: "Use inspect with view pages, media for images in use, or assets for available files." +
          (mode !== "read" ? " Discover recipe artwork for per-theme images, palette list for colors or theme list for complete designs." : "") }),
        ...(starter && starter !== "custom" && mode !== "read" && {
          hint: "For a product homepage use discover with recipe landing. create_landing_page builds a responsive hero, action and features in one edit.",
        }),
      });
    }
    case "list_pages":
      return result(range(pages.map(({ id, title, pageTitle, slug, meta, tags, fullWidthFormControls }) => ({
        id, title, pageTitle, slug, meta, tags, fullWidthFormControls, hasInvalidDraft: hasInvalidHtmlDraft(id),
      })), request.args));
    case "list_components": {
      const { componentId } = request.args;
      return result(range(componentList(pages).filter(c => !componentId || c.id === componentId), request.args));
    }
    case "get_blocks": {
      const { id, outline: simple } = request.args;
      const root = id && findBlockById(page.blocks, id);
      if (id && !root) throw new Error("Unknown block ID.");
      const { items, ...info } = range(root ? [root] : page.blocks, request.args);
      return result({ pageId, ...info, blocks: simple ? items.map(outline) : items });
    }
    case "get_selection": {
      const id = editor.selectedBlockId;
      return result({ pageId, block: id ? editor.getBlockById(id) : null, path: id ? editor.getBlockPath(id) : [] });
    }
    case "list_block_types":
      return result({ types: componentRegistry.getAll().map(({ type, category, label, widget }) => ({
        type, category, label, custom: !!widget, editable: canEditType(type), acceptsChildren: acceptsChildren(type),
      })) });
    case "get_block_schema": {
      const def = componentRegistry.get(request.args.type);
      if (!def) throw new Error("Unknown widget. Use list_block_types.");
      return result({ type: def.type, editable: canEditType(def.type), acceptsChildren: acceptsChildren(def.type),
        props: def.propsSchema, defaultProps: buildDefaultBlockProps(def), classes: def.defaultClasses, styles: def.defaultStyles,
        widget: def.widget });
    }
    case "list_ui_themes": case "get_ui_theme":
      return result(readUiTheme(request));
    case "get_theme":
      return result({
        theme: settings.theme, variants: settings.themes, customCss: editor.customCss,
        fonts: fonts.map(({ name, weight, style, source }) => ({ name, weight, style, source })),
      });
    case "list_assets":
      return result(range(paths.map(encodeDurableAssetReference), request.args));
    case "get_page_html":
    case "visual_audit":
    case "test_page":
    case "capture_preview": {
      const sessionId = projectCommands.state.session?.sessionId;
      const runtimeFonts = fonts.map(font => ({ ...font, relativePath: projectFontUrl(font.relativePath, sessionId) }));
      const css = themeToCSS(settings.theme, settings.themes, runtimeFonts, {
        componentTokens: settings.componentTokens,
        ...(request.name !== "get_page_html" && { motionPreviewMode: "reduced" }),
      });
      const id = request.name === "capture_preview" && request.args.id;
      const subtree = id && findBlockById(page.blocks, id);
      if (id && !subtree) throw new Error("Unknown block ID.");
      const audit = request.name === "visual_audit" ? request.args : undefined;
      if (audit?.id && !findBlockById(page.blocks, audit.id)) throw new Error("Unknown block ID.");
      const auditRefs: Record<string, string> = {};
      let next = 0;
      const prefix = audit ? crypto.randomUUID().slice(0, 8) : "";
      const html = pageToHtml(subtree ? [subtree] : page.blocks, {
        ...(audit && { decorateBlock(markup: string, block: Block) {
          const token = prefix + "-" + next++;
          auditRefs[token] = block.id;
          // Attach markers only to rendered roots in this private copy, including alternate images.
          const attr = ' data-amagon-audit="' + token + '"';
          return markup.replace(/^(\s*<[\w-]+)/, "$1" + attr)
            .replace(/(\n\s*<[\w-]+)(?= data-amagon-art="dark")/, "$1" + attr);
        } }),
        title: page.title, pageTitle: page.pageTitle, meta: page.meta, framework: settings.framework,
        ...(request.name === "capture_preview" && {
          includeAnimation: false, includeHoverEffects: false,
          includeAnimationCss: false, includeHoverEffectCss: false, includeActionEffectCss: false,
        }),
        fullWidthFormControls: page.fullWidthFormControls, pages, folders, customCss: css + "\n" + editor.customCss,
      });
      if (request.name === "test_page" || request.name === "visual_audit") {
        if (hasInvalidHtmlDraft(page.id)) throw new Error("Fix the HTML draft before testing this page.");
        return { browser: {
          html, framework: settings.framework, revision, pageId: page.id,
          ...(audit && { auditRefs, auditTarget: audit.id }),
          ...(request.compact && request.name === "test_page" && {
            resolvedPageIds: request.args.steps.map(step => step.action === "assert_page" ? step.pageId : null),
          }),
          pages: pages.map(({ id, slug }) => ({ id, slug })),
        } };
      }
      if (request.name === "capture_preview") {
        return { preview: { html, tailwind: settings.framework === "tailwind", viewport: request.args.viewport ?? "desktop" } };
      }
      const text = portableText(html);
      const { offset = 0, length = 100000 } = request.args;
      return result({ pageId, total: text.length, offset, html: text.slice(offset, offset + length) });
    }
    case "validate_project":
      return result(validate(pages, editor.customCss, paths));
    default: throw new Error("Unknown read operation.");
  }
}
