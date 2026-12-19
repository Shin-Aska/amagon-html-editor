import { z } from "zod";
import { isRelativePathTraversalReference } from "../projects/assetReference";
import { checkCss, checkKey, checkText } from "./validation";

// Widget definitions cross both the MCP and project-file boundaries. They describe
// elements and typed bindings only. Never interpret markup, expressions or code.
export const MAX_WIDGET_TYPES = 100;
export const widgetTypeId = z.string().max(64).regex(/^custom-[a-z][a-z0-9-]*$/)
  .describe("Unique project type such as custom-price-tag.");
const checked = (validate: (s: string) => void) => (value: string) => {
  try { validate(value); return true; } catch { return false; }
};
const name = z.string().trim().min(1).max(80).refine(checked(checkText), "Use a plain text label.");
const propName = z.string().regex(/^[a-zA-Z][a-zA-Z0-9_]{0,47}$/)
  .refine(key => key !== "id" && !(key in Object.prototype) && checked(checkKey)(key), "Reserved property name.");
const text = z.string().max(4000).refine(checked(checkText), "Use plain text.");
const classes = z.array(z.string().regex(/^[\w:[\]#%./!-]{1,100}$/)).max(40).optional();
const styles = z.record(z.string().regex(/^(--)?[a-zA-Z][\w-]{0,63}$/).refine(checked(checkKey)),
  z.string().max(512).refine(value => !/["';{}&]/.test(value) && checked(checkCss)(value), "Use a self-contained CSS value."))
  .refine(map => Object.keys(map).length <= 40).optional();

export function validWidgetUrl(value: string, image = false): boolean {
  const url = value.trim();
  if (/^[\\/]|[\\\u0000-\u001f"'<>]/.test(url) || isRelativePathTraversalReference(url.replace(/^\.\//, ""))) return false;
  if (!/^[a-z][a-z\d+.-]*:/i.test(url)) return true;
  if (!image && /^(mailto|tel):/i.test(url)) return true;
  if (!/^https?:\/\//i.test(url)) return false;
  try {
    const parsed = new URL(url);
    return !parsed.username && !parsed.password;
  } catch { return false; }
}

const field = { label: name, tab: z.enum(["content", "design", "advanced"]).optional() };
const prop = z.discriminatedUnion("type", [
  z.strictObject({ ...field, type: z.enum(["text", "textarea"]), default: text }),
  z.strictObject({ ...field, type: z.literal("boolean"), default: z.boolean() }),
  z.strictObject({ ...field, type: z.literal("color"), default: z.string().regex(/^#[0-9a-f]{6}$/i) }),
  z.strictObject({ ...field, type: z.literal("url"), default: text.refine(value => validWidgetUrl(value) && !value.startsWith("assets/")) }),
  z.strictObject({ ...field, type: z.literal("image"), default: z.literal("").describe("Set the asset on each instance.") }),
  z.strictObject({ ...field, type: z.literal("number"), default: z.number(), min: z.number().optional(), max: z.number().optional() }),
  z.strictObject({ ...field, type: z.literal("select"), default: name,
    options: z.array(z.strictObject({ label: name, value: name })).min(1).max(40) }),
]);
const part = z.strictObject({
  tag: z.enum(["div", "section", "article", "aside", "header", "footer", "h1", "h2", "h3", "h4", "h5", "h6",
    "p", "span", "strong", "em", "small", "code", "blockquote", "a", "img", "details", "summary"]),
  parent: z.int().min(0).optional().describe("Index of an earlier container part, starting at zero. Omit for the widget root."),
  classes, styles,
  text: text.optional(), textProp: propName.optional(),
  hrefProp: propName.optional(), srcProp: propName.optional(), altProp: propName.optional(),
  colorProp: propName.optional(), backgroundProp: propName.optional(),
  visibleWhen: z.strictObject({ prop: propName, equals: z.union([text, z.boolean(), z.number()]) }).optional(),
});

export const widgetTypeSchema = z.strictObject({
  type: widgetTypeId, label: name,
  props: z.record(propName, prop).refine(values => Object.keys(values).length <= 40, "Use up to 40 properties."),
  classes, styles,
  parts: z.array(part).min(1).max(64).describe("Ordered elements inside the widget. Bind textProp, hrefProp, srcProp, altProp and color properties by name."),
}).superRefine((widget, ctx) => {
  const issue = (message: string) => ctx.addIssue({ code: "custom", message });
  if (JSON.stringify(widget).length > 64000) issue("Widget definition is too large.");
  for (const [key, field] of Object.entries(widget.props)) {
    if (field.type === "number" && (field.default < (field.min ?? -Infinity) || field.default > (field.max ?? Infinity)))
      issue("Default outside number range for " + key);
    if (field.type === "select") {
      const values = new Set(field.options.map(option => option.value));
      if (!values.has(field.default)) issue("Missing default option for " + key);
      if (values.size !== field.options.length) issue("Duplicate option for " + key);
    }
  }
  for (const [i, node] of widget.parts.entries()) {
    const requireProp = (key: string | undefined, ...types: string[]) => {
      if (key !== undefined && (!Object.prototype.hasOwnProperty.call(widget.props, key) || (types.length && !types.includes(widget.props[key].type))))
        issue("Invalid property binding on part " + i + " for " + key);
    };
    if (node.parent !== undefined) {
      const parent = widget.parts[node.parent];
      if (node.parent >= i || !parent || !["div", "section", "article", "aside", "header", "footer", "blockquote", "details"].includes(parent.tag)
        || parent.text !== undefined || parent.textProp !== undefined)
        issue("Part " + i + " needs an earlier container without text.");
    }
    if (node.text !== undefined && node.textProp !== undefined) issue("Choose text or textProp.");
    if ((node.tag === "a") !== (node.hrefProp !== undefined)) issue("Only links require hrefProp.");
    if ((node.tag === "img") !== (node.srcProp !== undefined) || (node.tag !== "img" && node.altProp !== undefined)
      || (node.tag === "img" && (node.text !== undefined || node.textProp !== undefined))) issue("Images require srcProp and may have altProp instead of text.");
    requireProp(node.textProp, "text", "textarea", "number", "select");
    requireProp(node.hrefProp, "url");
    requireProp(node.srcProp, "image");
    requireProp(node.altProp, "text");
    requireProp(node.colorProp, "color");
    requireProp(node.backgroundProp, "color");
    requireProp(node.visibleWhen?.prop);
    if (node.visibleWhen) {
      const { prop, equals } = node.visibleWhen;
      const condition = widget.props[prop];
      if (condition && (typeof condition.default !== typeof equals ||
        (condition.type === "select" && !condition.options.some(option => option.value === equals))))
        issue("Invalid visibility condition on part " + i);
    }
  }
});

export const projectWidgetTypes = z.array(widgetTypeSchema).max(MAX_WIDGET_TYPES)
  .refine(types => new Set(types.map(t => t.type)).size === types.length, "Duplicate widget type.");
export type WidgetType = z.infer<typeof widgetTypeSchema>;
