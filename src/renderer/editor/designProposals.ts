import { componentKeys, type CompactInput } from "../../shared/editor/compact";
import { pairedPalettes } from "../../shared/editor/palettes";
import { designThemes } from "../../shared/editor/designThemes";
import type { EditorRequest } from "../../shared/editor/tools";
import type { ProjectSessionId } from "../../shared/projects/projectIpcContract";
import { checkCss, checkKey, checkText } from "../../shared/editor/validation";
import { componentRegistry } from "../registry/ComponentRegistry";
import { sectionClass } from "../utils/sectionPresentation";
import { createBuiltInSectionTemplateBlocks } from "../templates/sectionTemplates";
import { cloneBlockTree } from "../templates/templateFactories";
import { useProjectStore } from "../store/projectStore";
import { cloneTheme, createDefaultThemeVariants, type Block, type ComponentTokens, type ProjectTheme } from "../store/types";
import { blockProposal, reviewedPages } from "./blockProposals";
import { acceptsChildren, canEditType, proposeBlocks } from "./blockChanges";
import { insertBlockInTree } from "./blockTree";
import { livePages } from "./compactSession";
import { assertWritablePage, editablePath, planLinkedEdits, validateTree } from "./sharedComponents";
import { pageStarter } from "./pageStarter";
import { publicData } from "./readProject";
import type { Proposal } from "./proposals";
import { website, websiteProposal } from "./websiteChange";
import { appearanceProposal } from "./appearanceProposal";

type Section = CompactInput<"create_section">;
function flatten(blocks: Block[]): Block[] {
  return blocks.flatMap(b => [b, ...flatten(b.children)]);
}

function sectionSlots(template: Section["template"], people?: number) {
  const roots = createBuiltInSectionTemplateBlocks(template);
  if (template === "team-3-col" && people !== undefined) {
    if (!people) throw new Error("Supply at least one team member or omit items to preview sample profiles.");
    const row = flatten(roots).find(b => b.type === "row")!;
    const source = row.children[0];
    row.children = Array.from({ length: people }, (_, i) => {
      const column = row.children[i] ?? cloneBlockTree(source);
      const width = people === 1 ? "col-12" : people === 2 ? "col-md-6" : "col-md-4";
      column.classes = column.classes.map(name => name === "col-md-4" ? width : name);
      return column;
    });
  }
  const all = flatten(roots);
  const headings = all.filter(b => b.type === "heading");
  const paragraphs = all.filter(b => b.type === "paragraph");
  const actions = all.filter(b => (b.type === "button" || b.type === "link") && !b.classes.includes("navbar-brand"));
  const images = all.filter(b => b.type === "image");
  const carousel = all.find(b => b.type === "carousel");
  const title = template === "navbar-branded" ? all.find(b => b.classes.includes("navbar-brand"))
    : template === "logo-cloud" ? undefined : headings[0];
  const description = paragraphs[0];
  const pairs: { card: Block; heading: Block; text?: Block; detail?: Block; points?: Block }[] = [];
  if (["features-3-col", "timeline-vertical", "process-3-steps", "stats-4-up", "team-3-col",
    "pricing-3-tier", "comparison-2-col", "logo-cloud", "footer-4-col"].includes(template)) {
    const row = all.find(b => b.type === "row" || b.type === "pricing-table");
    const cards = template === "timeline-vertical" ? row?.children[0]?.children
      : template === "footer-4-col" ? row?.children.slice(1) : row?.children;
    for (const card of cards ?? []) {
      const nodes = flatten([card]);
      const names = nodes.filter(b => b.type === "heading");
      const bodies = nodes.filter(b => b.type === "paragraph");
      const heading = template === "process-3-steps" ? names.at(-1) : names[0];
      const detail = template === "pricing-3-tier" ? names[1] : template === "team-3-col" ? bodies[0] : undefined;
      if (heading) pairs.push({ card, heading, text: bodies.at(-1), detail, points: nodes.find(b => b.type === "list") });
    }
  }
  return { roots, title: pairs.some(p => p.heading === title) ? undefined : title,
    description: pairs.some(p => p.text === description) ? undefined : description, actions, images, carousel, pairs };
}

const slotHints: Partial<Record<Section["template"], string>> = {
  "navbar-branded": "Omit actions for navigation based on project pages. Supply explicit actions for custom links.",
  "team-3-col": "Supply 1 to 12 profiles in items. Use title for name, detail for role and text for bio. Omit images for a text-only team. Portraits match items in order.",
  "gallery-grid": "Each image accepts src, alt and caption. Caption defaults to the new alt. Use an empty caption for no visible label.",
  "testimonial-slider": "Supply images with src, alt and optional caption to replace all example slides. Only use verified quotes.",
  "footer-4-col": "Supply title and description for the first column and up to three items with title and points for text lists.",
  "footer-simple": "Use description for attribution and actions for up to three links.",
  "contact-split": "Use title, description and anchor. Check the fields and connect the form separately. Custom copy removes sample promises.",
  "newsletter-inline": "Use title and description. Inspect the form and connect a delivery service separately.",
};

export function inspectTemplate(template: Section["template"], revision: string) {
  const { title, description, actions, images, carousel, pairs } = sectionSlots(template);
  const slides = carousel?.props.slides as { alt: string }[] | undefined;
  return publicData({ revision, template, title: title?.props.text, description: description?.props.text,
    anchor: title?.type === "heading", actions: actions.map(b => b.props.text),
    images: slides?.map(s => s.alt) ?? images.map(b => b.props.alt),
    items: pairs.map(p => p.heading.props.text),
    ...(pairs.length && { itemFields: ["title", ...(pairs[0].text ? ["text"] : []), ...(pairs[0].detail ? ["detail"] : []),
      ...(pairs[0].points ? ["points"] : [])] }),
    hint: slotHints[template] ?? "Omit slots to keep template content. Supply actions to replace the action list. detail holds a role or price. points is an array of list items." });
}

function makeSection(args: Section, existing: Block[], sessionId: string, assets: ReadonlySet<string>) {
  const { roots, title, description, actions, images, carousel, pairs } = sectionSlots(args.template, args.items?.length);
  const changes: Extract<EditorRequest, { name: "edit_blocks" }>["args"]["changes"] = [];
  const patch = (b: Block | undefined, props: Record<string, unknown>) => {
    if (!b) throw new Error("Missing template slot. Call discover with the template name.");
    changes.push({ op: "update", id: b.id, props });
  };
  if (args.title !== undefined) patch(title, { text: args.title });
  if (args.template === "navbar-branded") {
    patch(roots[0], { usePages: !args.actions, ...(args.title !== undefined && { brandText: args.title }) });
  }
  if (args.description !== undefined) patch(description, { text: args.description });
  if (args.anchor) {
    if (title?.type !== "heading") throw new Error("This section has no heading for the anchor.");
    if (flatten(existing).some(b => [b.id, b.props.id, b.props.anchorId].includes(args.anchor))) throw new Error("Anchor already in use.");
    patch(title, { anchorId: args.anchor });
  }
  if (args.actions) {
    args.actions.forEach(({ label, href }, index) => patch(actions[index], { text: label, href }));
    for (const extra of actions.slice(args.actions.length)) changes.push({ op: "remove", id: extra.id });
  }
  args.items?.forEach(({ title, text, detail, points }, i) => {
    patch(pairs[i]?.heading, { text: title });
    if (text !== undefined) patch(pairs[i]?.text, { text });
    if (detail !== undefined) patch(pairs[i]?.detail, { text: detail });
    if (points !== undefined) patch(pairs[i]?.points, { items: points });
  });
  const customized = [args.title, args.description, args.actions, args.items, args.images].some(value => value !== undefined);
  const remove = (b?: Block) => { if (b) changes.push({ op: "remove", id: b.id }); };
  // Several samples have extra copy outside their main title and description slots.
  // Only change fresh instances. The same templates remain available in the library.
  if (customized && (args.template === "footer-simple" || args.template === "footer-4-col")) {
    patch(roots[0], { copyrightText: "" });
    if (args.description === undefined) remove(description);
    if (args.template === "footer-simple" && !args.actions) actions.forEach(remove);
    if (args.template === "footer-4-col") {
      if (args.title === undefined && !args.anchor) remove(title);
      pairs.forEach((pair, i) => {
        if (!args.items?.[i]) remove(pair.card);
        else if (!args.items[i].points) remove(pair.points);
      });
    }
  }
  if (customized && args.template === "contact-split") {
    for (const node of flatten(roots)) {
      if (node.type === "list") remove(node);
      if (node.type === "input") patch(node, { placeholder: "" });
      if (node.type === "textarea") patch(node, { placeholder: "Your message" });
    }
    if (!args.actions) patch(actions[0], { text: "Send message" });
  }
  if (customized && args.template === "cta-banner" && !args.images?.length) images.forEach(remove);
  if (args.template === "team-3-col" && (args.items || args.images)) {
    // A directory with real names must never inherit someone else's title,
    // biography, imagery or template introduction.
    if (args.items) {
      if (!args.title) patch(title, { text: "Our team" });
      if (!args.description && description) changes.push({ op: "remove", id: description.id });
      args.items.forEach(({ detail, text }, i) => {
        const pair = pairs[i];
        if (!detail && pair.detail) changes.push({ op: "remove", id: pair.detail.id });
        if (!text && pair.text) changes.push({ op: "remove", id: pair.text.id });
      });
    }
    for (const extra of images.slice(args.images?.length ?? 0)) changes.push({ op: "remove", id: extra.id });
  }
  if (args.images?.some(image => !image.src.startsWith("assets/"))) throw new Error("Choose a project image asset.");
  if (carousel && args.images) {
    if (!args.images.length) throw new Error("Supply at least one project image for the carousel.");
    patch(carousel, { slides: args.images.map(({ src, alt, caption = "" }) => ({ src, alt, caption })) });
  } else args.images?.forEach(({ src, alt, caption = args.template === "gallery-grid" ? alt : undefined }, i) => {
    patch(images[i], { src, alt, ...(caption !== undefined && { caption }) });
  });
  // Factories are local trusted code. Every user-provided value still uses native prop validation.
  const blocks = proposeBlocks(roots, changes, sessionId, assets).blocks;
  if (args.template === "navbar-branded" && !args.actions) {
    // Page-driven navigation should not leave inactive sample links in the editable tree.
    blocks[0].children = [];
    if (useProjectStore.getState().settings.framework === "vanilla") blocks[0].props.hamburgerMenu = false;
  }
  const nodes = flatten(blocks);
  if (nodes.some(b => !canEditType(b.type) || b.content || Object.keys(b.events ?? {}).length)) throw new Error("Unsupported template.");
  for (const root of blocks) root.classes.push(sectionClass);
  styleSection(nodes, args.template);
  return blocks;
}

/** Only adjust newly instantiated blocks. Keep framework gallery content and existing sites untouched. */
function styleSection(nodes: Block[], template: Section["template"]) {
  const framework = useProjectStore.getState().settings.framework;
  for (const node of nodes) {
    if (node.classes.includes("text-muted") || node.classes.includes("text-primary") || node.type === "link") {
      node.classes = node.classes.filter(c => c !== "text-muted" && c !== "text-primary");
      node.styles.color = node.type === "icon" ? "var(--theme-primary)" : "var(--theme-text)";
    }
    if (node.type === "button" || node.classes.includes("bg-primary")) {
      const solid = node.classes.includes("btn-primary") || node.classes.includes("bg-primary");
      node.classes = node.classes.filter(c => c !== "text-white" && c !== "bg-primary");
      node.styles.color = solid ? "var(--theme-bg)" : "var(--theme-text)";
      node.styles.backgroundColor = solid ? "var(--theme-primary)" : "var(--theme-surface)";
    }
    if (node.type === "image") {
      node.styles.maxWidth = "100%";
      if (template === "cta-banner") node.styles.width = "6rem";
    }
    if (node.type === "heading") {
      if (template === "pricing-3-tier" && node.props.level === 1) node.props.level = 3;
      if (template === "cta-banner" && node.props.level === 1) node.props.level = 2;
      if (node.props.level === 4) node.props.level = 3;
    }
    if (template === "navbar-branded" && node.type === "container") node.styles.flexWrap = "wrap";
    if (node.type === "row") {
      node.classes = node.classes.map(c => c === "g-5" ? "g-4" : c);
      // A Tailwind flex row sizes short cards by their content and drops the gap.
      // Let the row own the tracks so the original gutters survive at every width.
      if (framework === "tailwind" && ["team-3-col", "gallery-grid", "features-3-col", "process-3-steps"].includes(template)) {
        node.classes.push("row-cols-1");
        if (node.children.length >= 2) node.classes.push("row-cols-md-2");
        if (node.children.length >= 3) node.classes.push("row-cols-lg-3");
        for (const column of node.children) column.classes = column.classes.filter(c => !c.startsWith("col-"));
      }
    }
    if (framework === "vanilla" && node.type === "column" && node.classes.includes("flex-column")) {
      Object.assign(node.styles, { flexDirection: "column", flexWrap: "nowrap", alignItems: "stretch" });
    }
    if (framework === "vanilla" && (node.type === "row" || node.type === "pricing-table")) {
      const min = template === "logo-cloud" ? 9 : template === "stats-4-up" ? 14 : node.children.length === 2 ? 24 : 17;
      Object.assign(node.styles, { display: "grid", gap: "1.25rem",
        gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, " + min + "rem), 1fr))" });
    }
  }
}

function createSection(args: Section, sessionId: string, assets: ReadonlySet<string>): Proposal {
  const pages = livePages();
  const page = pages.find(p => p.id === (args.pageId ?? useProjectStore.getState().currentPageId));
  if (!page) throw new Error("Unknown page. Inspect pages.");
  const blocks = makeSection(args, page.blocks, sessionId, assets);
  const path = args.parentId ? editablePath(page.blocks, args.parentId) : [];
  const parent = path[path.length - 1];
  if (parent && (!acceptsChildren(parent.type) || (parent.type === "navbar" && parent.props.usePages)))
    throw new Error("Choose an editable container.");
  const siblings = parent?.children ?? page.blocks;
  const count = siblings.length;
  const beforeFooter = !parent && siblings.at(-1)?.type === "footer" && !args.template.startsWith("footer-");
  const index = args.index ?? (!parent && args.template === "navbar-branded" ? 0 : beforeFooter ? count - 1 : count);
  if (index > count) throw new Error("Destination index is out of range.");
  let tree = page.blocks;
  blocks.forEach((block, i) => { tree = insertBlockInTree(tree, block, args.parentId ?? null, index + i); });
  const label = "Insert section · " + args.template;
  const proposal = reviewedPages(label, planLinkedEdits(pages, page, tree),
    [flatten(blocks).length + " editable blocks", ...(args.anchor ? ["Heading link · #" + args.anchor] : [])], blocks.map(b => b.id));
  return { ...proposal, sectionId: blocks[0].id };
}

function cleanStyle(value: string) {
  checkCss(value);
  if (/[;{}<>]|\/\*|\*\/|!important/i.test(value)) throw new Error("Use a single CSS value without markup.");
  return value;
}
function validated(patch: Record<string, string | undefined>, keys: readonly string[]) {
  const values: Record<string, string> = {};
  for (const [name, value] of Object.entries(patch)) {
    checkKey(name);
    if (!keys.includes(name)) throw new Error("Unknown website token. Choose " + keys.join(", ") + ".");
    if (value !== undefined) values[name] = cleanStyle(value);
  }
  return values;
}

function tokenSettings(before: ReturnType<typeof website>, args: CompactInput<"apply_design_tokens">) {
  const preset = designThemes.find(p => p.id === args.preset);
  if (args.preset && !preset) throw new Error("Choose an existing website theme.");
  const themes = { ...(before.settings.themes ?? createDefaultThemeVariants(before.settings.theme)) };
  for (const mode of ["light", "dark"] as const) {
    const patch = args[mode];
    if (!patch && !preset) continue;
    const theme: ProjectTheme = cloneTheme(themes[mode]);
    for (const group of ["colors", "typography", "borders"] as const) {
      const values = { ...preset?.[mode][group], ...patch?.[group] };
      Object.assign(theme[group], validated(values, Object.keys(theme[group])));
    }
    theme.spacing = { ...theme.spacing, ...preset?.[mode].spacing, ...patch?.spacing };
    themes[mode] = theme;
  }
  const settings = { ...before.settings, theme: themes.light, themes };
  if (args.components || preset) {
    const components = { ...settings.componentTokens ?? settings.theme.componentTokens };
    const defaults: CompactInput<"apply_design_tokens">["components"] = preset?.components;
    for (const type of Object.keys(componentKeys) as (keyof ComponentTokens)[]) {
      if (!defaults?.[type] && !args.components?.[type]) continue;
      const fields = { ...defaults?.[type], ...args.components?.[type] };
      components[type] = { ...components[type], ...validated(fields, componentKeys[type]) };
    }
    settings.componentTokens = components;
  }
  return settings;
}

function tokens(args: CompactInput<"apply_design_tokens">): Proposal {
  const before = website();
  return websiteProposal("Update website design tokens", before, { ...before, settings: tokenSettings(before, args) },
    ["Website only", ...(args.preset ? ["Full theme · " + args.preset] : []),
      ...Object.keys(args).filter(k => k !== "revision" && k !== "preset" && !!args[k as keyof typeof args])]);
}

function palettePatch({ revision, preset, light, dark }: CompactInput<"set_theme_palette">) {
  const pair = preset && pairedPalettes.find(p => p.id === preset);
  if (preset && !pair) throw new Error("Choose a palette from discover.");
  return { revision, ...(light || pair ? { light: { colors: { ...pair?.light, ...light } } } : {}),
    ...(dark || pair ? { dark: { colors: { ...pair?.dark, ...dark } } } : {}) };
}

function landingPage(args: CompactInput<"create_landing_page">, sessionId: string, assets: ReadonlySet<string>): Proposal {
  const before = website();
  const project = useProjectStore.getState();
  const page = before.pages.find(p => p.id === (args.pageId ?? project.currentPageId));
  if (!page) throw new Error("Unknown page. Inspect pages.");
  assertWritablePage(page);
  const starter = pageStarter(page.blocks, project.settings.name, page.title);
  if (starter === "custom") throw new Error("Use a blank page or untouched starter page. Existing content was kept.");
  if (starter !== "empty" && !args.replaceStarter) throw new Error("Inspect the starter content and pass replaceStarter to replace it.");
  const keep = page.blocks.slice(2);
  if (flatten(keep).some(b => b.type === "heading" && Number(b.props.level) === 1))
    throw new Error("The footer has a level-one heading. Use a blank page.");
  const { revision, anchor = "features", preset } = args;
  const [hero] = makeSection({
    revision, template: args.image ? "hero-split" : "hero-centered", title: args.title, description: args.description,
    actions: [{ label: args.action, href: "#" + anchor }], ...(args.image && { images: [args.image] }),
  }, keep, sessionId, assets);
  const [features] = makeSection({
    revision, template: "features-3-col", title: args.featuresTitle ?? "Features", items: args.items,
    description: args.featuresDescription, anchor,
  }, [hero, ...keep], sessionId, assets);
  arrangeLandingPage(hero, features, !!args.featuresDescription, !!preset);
  const blocks = [hero, features, ...keep];
  validateTree(blocks);
  const pages = before.pages.map(p => p === page ? { ...p, blocks } : p);
  const settings = preset ? tokenSettings(before, palettePatch({ revision, preset })) : before.settings;
  const proposal = websiteProposal("Build landing page", before, { ...before, pages, settings }, [
    "Page · " + page.title, ...(starter === "welcome" ? ["Replace welcome and tips only"] : []),
    ...(starter === "header" ? ["Replace the initial page heading"] : []),
    "Link hero action to #" + anchor, ...(preset ? ["Website colors · " + preset] : []),
  ]);
  return { ...proposal, added: [hero.id, features.id], sectionId: hero.id };
}

// Keep every part editable and exportable, including without a CSS framework.
function arrangeLandingPage(hero: Block, features: Block, intro: boolean, preset: boolean) {
  const centered = hero.type === "hero";
  const heading = flatten([hero]).find(b => b.type === "heading")!;
  const body = flatten([hero]).find(b => b.type === "paragraph")!;
  const cta = flatten([hero]).find(b => b.type === "button")!;
  const wrapper = features.children[0];
  if (!intro) wrapper.children = wrapper.children.filter(b => b.type !== "paragraph");
  const row = wrapper.children.find(b => b.type === "row")!;
  for (const section of [hero, features]) {
    section.classes = section.classes.filter(c => c !== "py-5");
    Object.assign(section.styles, { padding: "clamp(3rem, 7vw, 6rem) 1.25rem", overflowWrap: "anywhere", color: "var(--theme-text)" });
    const inner = section.children[0];
    inner.classes = inner.classes.filter(c => c !== "py-5");
    Object.assign(inner.styles, { maxWidth: "70rem", marginInline: "auto", padding: "0" });
  }
  hero.styles.backgroundColor = "var(--theme-surface)";
  if (centered) hero.styles.textAlign = "center";
  heading.classes = heading.classes.filter(c => c !== "fw-bold");
  Object.assign(heading.styles, { fontSize: "var(--theme-heading-h1-size, clamp(2.5rem, 6vw, 5rem))",
    fontWeight: "var(--theme-heading-font-weight, 700)", letterSpacing: "var(--theme-heading-letter-spacing, -0.045em)", lineHeight: "1.06",
    maxWidth: "18ch", margin: centered ? "0 auto 1.25rem" : "0 0 1.25rem", textWrap: "balance" });
  Object.assign(body.styles, { fontSize: "clamp(1.05rem, 2vw, 1.25rem)", fontWeight: "400", maxWidth: "56ch",
    margin: centered ? "0 auto 2rem" : "0 0 2rem", color: preset ? "var(--theme-text-muted)" : "var(--theme-text)" });
  cta.classes = cta.classes.filter(c => !c.startsWith("me-"));
  Object.assign(cta.styles, { display: "inline-block", padding: "var(--theme-button-padding, 0.8rem 1.5rem)",
    fontWeight: "var(--theme-button-font-weight, 600)", borderRadius: "var(--theme-button-border-radius, var(--theme-border-radius))",
    boxShadow: "var(--theme-button-shadow, none)", textDecoration: "none" });
  Object.assign(wrapper.children[0].styles, { textAlign: "center", fontSize: "var(--theme-heading-h2-size, clamp(1.75rem, 3vw, 2.5rem))",
    letterSpacing: "var(--theme-heading-letter-spacing, -0.025em)" });
  if (intro) wrapper.children[1].styles.textAlign = "center";
  row.classes = row.classes.filter(c => c !== "g-4");
  Object.assign(row.styles, { margin: "2rem 0 0", display: "grid", gap: "1.25rem",
    gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 17rem), 1fr))" });
  for (const column of row.children) {
    Object.assign(column.styles, { minWidth: "0", width: "100%", margin: "0", padding: "0" });
    const card = column.children[0];
    card.classes = card.classes.filter(c => c !== "border-0" && c !== "shadow-sm");
    Object.assign(card.styles, { height: "100%", boxSizing: "border-box", padding: "var(--theme-card-padding, 1.5rem)",
      border: "var(--theme-card-border-width, 0px) solid var(--theme-border)",
      boxShadow: "var(--theme-card-shadow, 0 0.125rem 0.25rem rgb(0 0 0 / 7.5%))",
      backgroundColor: "var(--theme-surface)", borderRadius: "var(--theme-card-border-radius, var(--theme-border-radius))" });
    const icon = card.children[0];
    icon.classes = icon.classes.filter(c => c !== "text-primary");
    Object.assign(icon.styles, { color: "var(--theme-primary)", alignSelf: "flex-start", fontSize: "1.5rem", marginBottom: "1rem" });
    if (preset) card.children[2].styles.color = "var(--theme-text-muted)";
  }
}

export function designProposal(request: EditorRequest, sessionId: ProjectSessionId, assets: ReadonlySet<string>): Proposal | undefined {
  switch (request.name) {
    case "create_section": return createSection(request.args, sessionId, assets);
    case "create_landing_page": return landingPage(request.args, sessionId, assets);
    case "set_theme_palette": return tokens(palettePatch(request.args));
    case "apply_design_tokens": return tokens(request.args);
    case "set_block_variants": case "set_responsive_layout": return appearanceProposal(request, sessionId, assets);
    case "replace_asset": {
      const { pageId, id, revision, asset, field = "src", alt } = request.args;
      const page = livePages().find(p => p.id === (pageId ?? useProjectStore.getState().currentPageId));
      if (!page) throw new Error("Unknown page.");
      const path = editablePath(page.blocks, id);
      const target = path[path.length - 1];
      if (!asset.startsWith("assets/") || componentRegistry.get(target.type)?.propsSchema[field]?.type !== "image")
        throw new Error("Choose a declared image field and a project asset.");
      return blockProposal({ name: "update_block", args: { pageId, revision, id, props: {
        [field]: asset, ...(alt !== undefined && { alt }),
      } } }, sessionId, assets);
    }
  }
}
