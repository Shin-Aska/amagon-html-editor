import { z } from "zod";

import { sectionIds } from "./sectionIds";
import { paletteIds } from "./palettes";
export { sectionIds };

const id = z.string().min(1).max(256);
const page = { pageId: id.optional() };
const revision = id.describe("Latest returned revision.");
const target = { ...page, id };
const slice = { offset: z.int().min(0).optional(), limit: z.int().min(1).max(80).optional() };
const text = z.string().max(1600);
const short = z.string().max(256);
const color = z.string().regex(/^#[\da-f]{6}$/i);
const css = z.string().trim().min(1).max(256);
const palette = z.partialRecord(z.enum(["primary", "secondary", "accent", "background", "surface", "text",
  "textMuted", "border", "success", "warning", "danger"]), color);
export const componentKeys = {
  button: ["borderRadius", "padding", "fontWeight", "textTransform", "shadow"],
  card: ["borderRadius", "shadow", "borderWidth", "padding"],
  headings: ["h1Size", "h2Size", "h3Size", "h4Size", "h5Size", "h6Size", "fontWeight", "letterSpacing"],
  form: ["inputBorderRadius", "inputPadding", "focusRingColor", "focusRingWidth"],
  shadows: ["sm", "md", "lg", "xl"],
} as const;
const group = <T extends readonly string[]>(keys: T) => z.partialRecord(z.enum(keys), css).optional();
const preset = z.enum(paletteIds).describe("Optional website-wide light and dark palette. Omit to preserve current colors.");
const anchor = z.string().regex(/^[a-zA-Z][\w-]{0,79}$/);
const themeTokens = z.strictObject({
  colors: palette.optional(), typography: group(["fontFamily", "headingFontFamily", "baseFontSize", "lineHeight", "headingLineHeight"] as const),
  borders: group(["radius", "width", "color"] as const),
  spacing: z.strictObject({
    baseUnit: z.string().regex(/^(?:\d+(?:\.\d+)?|\.\d+)(?:px|em|rem)$/).optional(),
    scale: z.array(z.number().min(0).max(256)).min(1).max(32).optional(),
  }).optional(),
});
const variant = z.strictObject({
  image: id.optional(), alt: short.optional(), backgroundImage: id.optional(),
  background: css.optional(), color: css.optional(), borderColor: css.optional(),
  shadow: css.optional(), visible: z.boolean().optional(),
});
const layout = z.strictObject({
  columns: z.int().min(1).max(12).optional().describe("Grid. Omit direction, including for one column."),
  gap: z.int().min(0).max(200).optional(),
  padding: z.int().min(0).max(320).optional(),
  align: z.enum(["start", "center", "end", "stretch"]).optional(),
  direction: z.enum(["row", "column"]).optional().describe("Flex. Omit columns."),
  visible: z.boolean().optional(),
});
const operation = <S extends z.ZodObject>(description: string, inputSchema: S, write = false) =>
  ({ description, inputSchema, write });
export const compactOperations = {
  inspect: operation("Live outline with short refs. Use id or query. View pages, assets for files, media for image use across pages, theme for website tokens, or block for field details.", z.strictObject({
    ...page, id: id.optional(), ...slice, depth: z.int().min(0).max(12).optional(),
    view: z.enum(["outline", "pages", "block", "theme", "assets", "media", "components", "selection"]).optional(),
    query: z.string().trim().min(1).max(100).optional(),
  })),
  inspect_section: operation("Inspect a subtree by ID or short ref, including linked scope.", z.strictObject({ ...target, ...slice })),
  inspect_template: operation("List the editable slots in one built-in section.", z.strictObject({ template: z.enum(sectionIds) })),
  read_css: operation("Read a bounded range of styles.css or a named stylesheet.", z.strictObject({
    fileId: id.optional(), offset: z.int().min(0).optional(), length: z.int().min(1).max(12000).optional(),
  })),
  visual_audit: operation("Check offline layout, contrast and controls. Default mobile, both themes. Use id for computed styles. screenshot returns the first visible result, cropped to id if supplied.", z.strictObject({
    ...page, id: id.optional(), viewport: z.enum(["mobile", "tablet", "desktop", "all"]).optional(),
    theme: z.enum(["light", "dark", "both", "device"]).optional(), screenshot: z.boolean().optional(),
    limit: z.int().min(1).max(40).optional(),
  })),
  create_section: operation("Insert before footer, navbar first, or set index. Discover template slots. Team items stack on phones. Use title (name), detail (role), text (bio), optional images.", z.strictObject({
    revision, ...page, template: z.enum(sectionIds), parentId: id.nullable().optional(), index: z.int().min(0).optional(),
    title: short.optional(), description: text.optional(), anchor: anchor.optional(),
    actions: z.array(z.strictObject({ label: short, href: short })).max(12).optional(),
    items: z.array(z.strictObject({
      title: short, text: text.optional(), detail: short.optional(), points: z.array(short).max(20).optional(),
    })).max(12).optional(),
    images: z.array(z.strictObject({ src: id, alt: short, caption: short.optional() })).max(12).optional(),
  }), true),
  create_landing_page: operation("Create a linked hero and three responsive features on a blank or untouched starter page. One undo. See the landing recipe.", z.strictObject({
    revision, ...page, title: short.trim().min(1), description: text.trim().min(1),
    action: short.trim().min(1).describe("Hero button label. The link targets the feature heading automatically."),
    featuresTitle: short.trim().min(1).optional(), featuresDescription: text.trim().min(1).optional(),
    anchor: anchor.optional().describe("Feature heading ID, defaults to features."),
    items: z.array(z.strictObject({ title: short.trim().min(1), text: text.trim().min(1) })).length(3),
    image: z.strictObject({ src: id, alt: short }).optional().describe("Project asset for a split hero."),
    replaceStarter: z.boolean().optional().describe("True only to replace the initial welcome and tips or the default new-page heading. Other content is preserved."),
    preset: preset.optional(),
  }), true),
  set_responsive_layout: operation("Choose columns for a grid OR direction for flex, never both at the same breakpoint. Gap and padding use px. Pass null to reset a breakpoint.", z.strictObject({
    revision, ...target, mobile: layout.nullable().optional(), tablet: layout.nullable().optional(), desktop: layout.nullable().optional(),
  }), true),
  replace_asset: operation("Change one declared image field (default src) using a project asset, preserving its layout and other properties.", z.strictObject({
    revision, ...target, asset: id, field: id.optional(), alt: short.optional(),
  }), true),
  set_theme_palette: operation("Apply paired website colors by preset or patch named #rrggbb tokens. Explicit colors override the preset. See inspect with view theme.", z.strictObject({
    revision, preset: preset.optional(), light: palette.optional(), dark: palette.optional(),
  }), true),
  apply_design_tokens: operation("A preset alone sets both palettes, type, spacing and controls. For a custom heading font, set light.typography.headingFontFamily and dark.typography.headingFontFamily. Explicit values override the preset.", z.strictObject({
    revision, preset: z.enum(paletteIds).optional().describe("Complete theme, including both modes. For colors only use set_theme_palette."),
    light: themeTokens.optional(), dark: themeTokens.optional(),
    components: z.strictObject({
      button: group(componentKeys.button), card: group(componentKeys.card), headings: group(componentKeys.headings),
      form: group(componentKeys.form), shadows: group(componentKeys.shadows),
    }).optional(),
  }), true),
  set_block_variants: operation("Set artwork or styles by website theme. Use project assets. Omit a mode to keep it or null to reset it. baseFrom also replaces the fallback image for older clients.", z.strictObject({
    revision, ...target, light: variant.nullable().optional(), dark: variant.nullable().optional(),
    baseFrom: z.enum(["light", "dark"]).optional(),
  }), true),
  create_checkpoint: operation("Keep a named in-memory website checkpoint until sharing stops. Does not save files.", z.strictObject({
    revision, name: z.string().trim().min(1).max(80),
  }), true),
  list_checkpoints: operation("List checkpoints for this sharing session.", z.strictObject({})),
  compare_checkpoint: operation("Compare a checkpoint to the live website. Check affected pages before restoring.", z.strictObject({ checkpointId: id })),
  restore_checkpoint: operation("Undoably restore website content from this session. Replaces later document edits. No external files or app preferences.", z.strictObject({
    revision, checkpointId: id,
  }), true),
};

export type CompactOperation = keyof typeof compactOperations;
export type CompactInput<N extends CompactOperation> = z.infer<typeof compactOperations[N]["inputSchema"]>;
export type AuditInput = CompactInput<"visual_audit">;
export type Recovery = {
  code: string;
  next: string;
  revision?: string;
  changes?: string[];
  field?: string;
};
