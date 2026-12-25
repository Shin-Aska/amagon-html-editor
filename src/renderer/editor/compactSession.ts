import type { EditorRequest, EditorReply } from "../../shared/editor/tools";
import type { Recovery } from "../../shared/editor/compact";
import { portableText } from "../../shared/editor/portableText";
import { useEditorStore } from "../store/editorStore";
import { useProjectStore } from "../store/projectStore";
import type { Block } from "../store/types";
import { componentList } from "./sharedComponents";
import { findBlockById, findBlockPath } from "./blockTree";
import { publicData } from "./readProject";
import { hasInvalidHtmlDraft } from "../utils/codeEditingSession";
import { encodeDurableAssetReference } from "../../shared/projects/assetReference";
import { componentRegistry } from "../registry/ComponentRegistry";
import { themeArtwork } from "../utils/themeArtwork";

export function livePages() {
  const { pages, currentPageId } = useProjectStore.getState();
  return pages.map(page => page.id === currentPageId ? { ...page, blocks: useEditorStore.getState().getFullBlocks() } : page);
}

type Address = { pageId: string; id?: string };
const shorten = (s: string, max = 78) => s.length <= max ? s : s.slice(0, max - 1) + "…";
function label(b: Block) {
  const text = [b.sharedComponent?.name, b.props.text, b.props.title, b.props.alt, b.props.label, b.props.brandText]
    .find(v => typeof v === "string" && v.trim());
  if (typeof text === "string") return shorten(portableText(text).replace(/\s+/g, " ").trim());
  const child = b.children.find(c => c.type === "heading");
  if (typeof child?.props.text === "string") return shorten(portableText(child.props.text));
  return b.classes.find(c => /hero|footer|contact|header|feature|intro|section|nav|faq/i.test(c));
}

function problem(message: string): Recovery {
  if (/either grid columns/i.test(message)) return { code: "invalid_layout", next: "For a stack set columns to 1 and omit direction. For a flex layout omit columns." };
  if (/anchor already/i.test(message)) return { code: "duplicate_anchor", next: "Inspect the existing heading. Reuse its link or choose a unique anchor and update the action href." };
  if (/welcome sections|starter|blank page/i.test(message)) return { code: "existing_content", next: "Inspect this page. Keep edited content and use create_section or edit_blocks for targeted changes." };
  if (/template slot/i.test(message)) return { code: "template_slot", next: "Use discover with template to check titles, action count, items and image slots." };
  if (/locked/i.test(message)) return { code: "locked", next: "Inspect the block and its parent. Choose an unlocked target." };
  if (/draft/i.test(message)) return { code: "invalid_draft", next: "Resolve the affected HTML draft in Amagon before editing." };
  if (/already.*progress|another edit/i.test(message)) return { code: "pending", next: "Poll get_change_status with your previous proposalId. Do not resubmit." };
  if (/busy/i.test(message)) return { code: "busy", next: "Wait for active editing to finish, then read get_project." };
  if (/asset|image field/i.test(message)) return { code: "asset", next: "Use inspect with view assets, then use the exact project reference." };
  if (/no change/i.test(message)) return { code: "unchanged", next: "Inspect the current value before making another change." };
  if (/unknown.*(page|block|ref)|short ref|ambiguous/i.test(message)) return { code: "unknown_target", next: "Inspect the intended page again. Copy the @ ref exactly as id, without a blk_ prefix, or use the full native ID." };
  if (/checkpoint/i.test(message)) return { code: "checkpoint", next: "Read list_checkpoints and compare_checkpoint before restoring." };
  if (/property|widget type|token/i.test(message)) return { code: "invalid_field", next: "Read get_block_schema for widget fields or inspect with view theme for tokens." };
  if (/shared|linked/i.test(message)) return { code: "linked", next: "Inspect components. Compare linked instances before editing one." };
  if (/too large/i.test(message)) return { code: "limit", next: "Choose a smaller subtree, range or batch." };
  return { code: "request_failed", next: "Inspect the target and use discover for the operation schema." };
}

/** Belongs to one sharing session, never to the short-lived HTTP server or project file. */
export class CompactSession {
  private readonly ids = new Map<string, string>();
  private readonly refs = new Map<string, Address>();
  private readonly tag = crypto.randomUUID().slice(0, 6);
  private readonly history: { from: string; reason: string }[] = [];

  changed(from: string, reason: string) {
    if (this.history.length >= 64) this.history.shift();
    this.history.push({ from, reason });
  }

  recovery(message: string, current: string, expected?: string): Recovery {
    if (/stale revision|project or appearance changed/i.test(message)) {
      const start = this.history.findIndex(item => item.from === expected);
      return { code: "stale_revision", revision: current,
        changes: start < 0 ? ["unknown"] : [...new Set(this.history.slice(start).map(item => item.reason))],
        next: "Read get_project and inspect affected targets. Rebuild the edit against the fresh revision." };
    }
    return { ...problem(message), revision: current };
  }

  ref(pageId: string, id?: string) {
    const key = JSON.stringify([pageId, id]);
    const existing = this.ids.get(key);
    if (existing) return existing;
    if (this.ids.size >= 12000) return id ?? pageId;
    const value = "@" + (id ? "b" : "p") + (this.ids.size + 1).toString(36) + "-" + this.tag;
    this.ids.set(key, value);
    this.refs.set(value, { pageId, id });
    return value;
  }

  /** Resolve only structural fields. Never reinterpret user text, widget props, $batch refs or asset names. */
  resolve(request: EditorRequest): EditorRequest {
    if (!request.compact) return request;
    const args = { ...request.args } as Record<string, unknown>;
    const address = (raw: unknown, page: boolean) => {
      if (typeof raw !== "string" || !raw.startsWith("@")) return;
      const found = this.refs.get(raw);
      if (!found || page !== (found.id === undefined)) throw new Error("Unknown short ref. Inspect again.");
      return found;
    };
    let pageId = address(args.pageId, true)?.pageId ?? args.pageId;
    // A page ref in inspect.id is unambiguous and read-only. Writes and all
    // other operations must keep the page and block address spaces separate.
    if (request.name === "inspect" && typeof args.id === "string") {
      const page = this.refs.get(args.id);
      if (page && !page.id) {
        if (pageId && pageId !== page.pageId) throw new Error("Short refs belong to a different page.");
        pageId = page.pageId;
        delete args.id;
      }
    }
    function applyRefs(target: Record<string, unknown>, requested: unknown) {
      let owner = requested;
      for (const key of ["id", "parentId", "replaceId"]) {
        const ref = address(target[key], false);
        if (!ref) continue;
        if (owner && owner !== ref.pageId) throw new Error("Short refs belong to a different page.");
        owner = ref.pageId;
        target[key] = ref.id;
      }
      return owner;
    }
    pageId = applyRefs(args, pageId);
    if (request.name === "edit_blocks") {
      const changes = request.args.changes.map(c => ({ ...c }));
      for (const change of changes) pageId = applyRefs(change, pageId);
      args.changes = changes;
    }
    if (request.name === "create_component" && request.args.targets) {
      args.targets = request.args.targets.map(t => {
        const target = { ...t, pageId: address(t.pageId, true)?.pageId ?? t.pageId };
        applyRefs(target, target.pageId);
        return target;
      });
    }
    if (request.name === "test_page") {
      args.steps = request.args.steps.map(step => step.action === "assert_page"
        ? { ...step, pageId: address(step.pageId, true)?.pageId ?? step.pageId } : step);
    }
    if (request.name === "select_block") {
      if (pageId && pageId !== useProjectStore.getState().currentPageId) throw new Error("Short ref is off the active page.");
    } else if (pageId) args.pageId = pageId;
    return { ...request, args } as EditorRequest;
  }

  inspect(request: Extract<EditorRequest, { name: "inspect" | "inspect_section" | "read_css" }>,
    revision: string, assets: readonly string[]): EditorReply {
    const result = (data: Record<string, unknown>) => publicData({ revision, ...data });
    const { settings, currentPageId } = useProjectStore.getState();
    if (request.name === "read_css") {
      const { fileId, offset = 0, length = 3000 } = request.args;
      const css = fileId ? settings.theme.customCssFiles?.find(f => f.id === fileId)?.css : useEditorStore.getState().customCss;
      if (css === undefined) throw new Error("Unknown stylesheet. Inspect theme.");
      const safe = portableText(css);
      return result({ offset, total: safe.length, css: safe.slice(offset, offset + length) });
    }
    const pages = livePages();
    const { pageId = currentPageId, offset = 0, limit = 24, id, query, view = "outline", depth = 5 } =
      request.args as Extract<EditorRequest, { name: "inspect" }>["args"];
    const search = query?.toLowerCase();
    const matches = (v: string) => !search || v.toLowerCase().includes(search);
    const list = (items: unknown[]) => ({
      total: items.length, items: items.slice(offset, offset + limit),
      ...(offset + limit < items.length && { nextOffset: offset + limit }),
    });
    if (view === "pages") return result(list(pages.filter(p => matches(p.title + " " + p.slug)).map(p => ({
      ref: this.ref(p.id), id: p.id, title: shorten(p.title), slug: p.slug, roots: p.blocks.length,
      ...(p.id === currentPageId && { active: true }), ...(hasInvalidHtmlDraft(p.id) && { draft: true }),
    }))));
    if (view === "components") return result(list(componentList(pages).filter(c => matches(c.name)).flatMap(c =>
      c.instances.map(i => ({ name: c.name, componentId: c.id, ref: this.ref(i.pageId, i.blockId), page: this.ref(i.pageId) })))));
    if (view === "assets") return result(list(assets.map(encodeDurableAssetReference).filter(matches)));
    if (view === "media") {
      const rows: unknown[] = [];
      let total = 0;
      const source = (v: unknown) => typeof v !== "string" || !v.trim() ? undefined
        : v.startsWith("data:") ? "[embedded]" : shorten(portableText(v), 256);
      for (const page of pages) {
        if (request.args.pageId && page.id !== pageId) continue;
        const visit = (b: Block, locked = false, shared?: string) => {
          const readonly = locked || !!b.locked;
          const component = b.sharedComponent?.name ?? shared;
          const fields = componentRegistry.get(b.type)?.propsSchema ?? {};
          const art = themeArtwork(b);
          const add = (field: string, base?: string, light?: string, dark?: string, index?: number) => {
            if (!base && !light && !dark) return;
            if (!matches([page.title, b.type, label(b), field, base, light, dark].join(" "))) return;
            if (total++ < offset || rows.length >= limit) return;
            rows.push({ page: this.ref(page.id), title: shorten(page.title), ref: this.ref(page.id, b.id),
              type: b.type, field, base, light, dark, index, ...(component && { shared: component }), ...(readonly && { locked: true }) });
          };
          for (const [key, spec] of Object.entries(fields)) {
            const slides = b.props[key];
            if (spec.type === "carousel" && Array.isArray(slides)) {
              slides.forEach((slide, index) => add(key, source(slide?.src), undefined, undefined, index));
            }
            if (spec.type !== "image") continue;
            const paired = b.type === "image" && key === "src" || b.type === "navbar" && key === "brandImage";
            add(key, source(b.props[key]), paired ? source(art.light?.src) : undefined, paired ? source(art.dark?.src) : undefined);
          }
          const background = (v?: string) => source(v?.match(/url\(\s*['"]?([^)'"]+)['"]?\s*\)/i)?.[1]?.trim());
          add("backgroundImage", background(b.styles.backgroundImage ?? b.styles.background),
            background(b.styles["--amagon-light-background"]), background(b.styles["--amagon-dark-background"]));
          b.children.forEach(child => visit(child, readonly, component));
        };
        page.blocks.forEach(b => visit(b));
      }
      if (request.args.pageId && !pages.some(p => p.id === pageId)) throw new Error("Unknown page.");
      return result({ total, items: rows, ...(offset + rows.length < total && { nextOffset: offset + rows.length }),
        note: "Native images, zero-based carousel slides and inline backgrounds. Missing modes use the base. Stylesheets and raw HTML may contain other images." });
    }
    if (view === "theme") {
      const tokens = ({ colors, typography, borders, spacing }: typeof settings.theme) => ({ colors, typography, borders, spacing });
      return result({ light: tokens(settings.theme), dark: settings.themes && tokens(settings.themes.dark),
        preview: settings.themes?.previewMode ?? "device", components: settings.componentTokens ?? settings.theme.componentTokens,
        stylesheets: [{ name: "styles.css", length: useEditorStore.getState().customCss.length },
          ...settings.theme.customCssFiles?.map(({ id, name, css, enabled }) => ({ id, name, length: css.length, enabled })) ?? []] });
    }
    if (view === "block" && !id) {
      // Resolve a unique read-only search. Multiple hits are returned for disambiguation,
      // without ever selecting a block or using a fuzzy match as the target of a write.
      const found = this.inspect({ name: "inspect", args: { pageId: pageId ?? undefined, query, offset, limit, depth } }, revision, assets);
      if (!("data" in found)) return found;
      const candidates = found.data.items as { ref: string }[];
      if (!query || found.data.total !== 1 || !candidates.length) return { data: { ...found.data, view: "outline",
        hint: candidates.length ? "Use one returned block ref as id with view block, or refine your query."
          : "No matching block. Inspect the page outline or try another query." } };
      const ref = candidates[0].ref;
      return this.inspect({ name: "inspect", args: { pageId: pageId ?? undefined, view, id: this.refs.get(ref)?.id ?? ref } }, revision, assets);
    }
    const page = pages.find(p => p.id === (view === "selection" ? currentPageId : pageId));
    if (!page) throw new Error("Unknown page. Inspect pages.");
    const target = view === "selection" ? useEditorStore.getState().selectedBlockId : id;
    const meta = { page: this.ref(page.id), pageId: page.id, title: shorten(page.title) };
    if (view === "selection" && !target) return result({ ...meta, selection: null });
    const root = target && findBlockById(page.blocks, target);
    if (target && !root) throw new Error("Unknown block ID. Inspect the page again.");
    const ancestors = root ? findBlockPath(page.blocks, root.id)!.slice(0, -1).map(key => findBlockById(page.blocks, key)!) : [];
    const linked = ancestors.find(b => b.sharedComponent)?.sharedComponent;
    const locked = ancestors.some(b => b.locked);
    const info = (b: Block) => ({ ref: this.ref(page.id, b.id), type: b.type, label: label(b),
      ...(b.children.length && { children: b.children.length }),
      ...(b.type === "heading" && { heading: b.props.level ?? 2 }),
      ...(typeof b.props.href === "string" && b.props.href && { href: shorten(portableText(b.props.href)) }),
      ...(typeof b.props.anchorId === "string" && b.props.anchorId && { anchor: shorten(b.props.anchorId) }) });
    if (view === "block" || view === "selection") {
      if (!root) throw new Error("Give an id, short ref or query for view block.");
      const props = Object.entries(root.props).map(([key, v]) => {
        const s = typeof v === "string" ? portableText(v) : JSON.stringify(v);
        return [key, s?.length > 300 ? typeof v === "string" ? shorten(s, 300) : "[large value, read get_blocks]" : v];
      });
      return result({ ...meta, ...info(root), id: root.id, path: ancestors.map(info), locked: locked || !!root.locked,
        shared: linked ?? root.sharedComponent, props: Object.fromEntries(props.slice(0, 40)), classes: root.classes.slice(0, 80),
        styles: Object.fromEntries(Object.entries(root.styles).slice(0, 40).map(([k,v]) => [k, shorten(portableText(v), 300)])),
        editableFields: Object.keys(componentRegistry.get(root.type)?.propsSchema ?? {}).slice(0, 50) });
    }
    const rows: unknown[] = [];
    let total = 0;
    const visit = (node: Block, level: number, disabled: boolean, shared?: string) => {
      const next = node.sharedComponent?.name ?? shared;
      const readonly = disabled || !!node.locked;
      const name = label(node);
      if (!search || matches([node.type, name, node.props.anchorId, ...node.classes, node.props.href,
        node.props.src, node.props.brandImage].map(value => typeof value === "string" && !value.startsWith("data:") ? portableText(value) : "").join(" "))) {
        if (total >= offset && rows.length < limit) rows.push({ ...info(node), level, ...(readonly && { locked: true }),
          ...(next && { shared: next }), ...(level === depth && node.children.length > 0 && { collapsed: true }) });
        total++;
      }
      if (search || level < depth) node.children.forEach(child => visit(child, level + 1, readonly, next));
    };
    for (const node of root ? [root] : page.blocks) visit(node, 0, locked, linked?.name);
    return result({ ...meta, total, items: rows, ...(offset + rows.length < total && { nextOffset: offset + rows.length }) });
  }
}
