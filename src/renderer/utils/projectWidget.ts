import { validWidgetUrl, type WidgetType } from "../../shared/editor/widgetTypes";
import { parseRuntimeAssetUrl } from "../../shared/projects/assetReference";
import { escapeAttrValue, stylesToString } from "./htmlValues";

type Props = Record<string, unknown>;
type Field = WidgetType["props"][string];

function mediaUrl(value: string, image: boolean) {
  if (value.startsWith("app-media:")) {
    try { parseRuntimeAssetUrl(value); return value; } catch { return ""; }
  }
  return validWidgetUrl(value, image) ? value : "";
}

function valueFor(field: Field, value: unknown) {
  if (field.type === "select") return field.options.some(o => o.value === value) ? value : field.default;
  if (field.type === "color" && (typeof value !== "string" || !/^#[0-9a-f]{6}$/i.test(value))) return field.default;
  if (field.type === "number" && typeof value === "number" && !Number.isFinite(value)) return field.default;
  return typeof value === typeof field.default ? value : field.default;
}

type VisiblePart = { index: number; part: WidgetType["parts"][number]; src: string; alt: string };

/** Resolve visibility once for both HTML and project validation. Parents precede their children. */
export function visibleWidgetParts(widget: WidgetType, props: Props): VisiblePart[] {
  const value = (key: string) => valueFor(widget.props[key], props[key]);
  const visible = new Set<number>();
  const result: VisiblePart[] = [];
  widget.parts.forEach((part, index) => {
    const { parent, visibleWhen, srcProp, altProp } = part;
    if (parent !== undefined && !visible.has(parent)) return;
    if (visibleWhen && value(visibleWhen.prop) !== visibleWhen.equals) return;
    const src = srcProp ? mediaUrl(String(value(srcProp)), true) : "";
    if (srcProp && !src) return;
    visible.add(index);
    result.push({ index, part, src, alt: altProp ? String(value(altProp)) : "" });
  });
  return result;
}

/** Parts belong to one inspector-editable block. Native children follow them at the root. */
export function renderWidgetParts(widget: WidgetType, props: Props, metadata: boolean): string {
  const value = (key: string) => valueFor(widget.props[key], props[key]);
  const children = new Map<number, VisiblePart[]>();
  for (const item of visibleWidgetParts(widget, props)) {
    const parent = item.part.parent ?? -1;
    if (!children.has(parent)) children.set(parent, []);
    children.get(parent)!.push(item);
  }
  function render({ index, part, src, alt }: VisiblePart): string {
    const { tag, textProp, hrefProp, colorProp, backgroundProp } = part;
    const styles = { ...part.styles };
    if (colorProp) styles.color = String(value(colorProp));
    if (backgroundProp) styles.backgroundColor = String(value(backgroundProp));
    const attr = (name: string, raw: string) => ' ' + name + '="' + escapeAttrValue(raw) + '"';
    let attrs = metadata ? attr("data-widget-part", String(index)) : "";
    if (part.classes?.length) attrs += attr("class", part.classes.join(" "));
    if (Object.keys(styles).length) attrs += attr("style", stylesToString(styles));
    if (hrefProp) {
      const href = mediaUrl(String(value(hrefProp)), false);
      if (href) attrs += attr("href", href);
    }
    if (src) return "<img" + attrs + attr("src", src) + attr("alt", alt) + ">";
    const text = textProp ? String(value(textProp)) : part.text ?? "";
    const contents = escapeAttrValue(text) + (children.get(index) ?? []).map(render).join("");
    return "<" + tag + attrs + ">" + contents + "</" + tag + ">";
  }
  return (children.get(-1) ?? []).map(render).join("");
}

/** Preserve hidden fields and typed values when the code editor reparses a page.
 * Visible bound text and link edits in that document take precedence. */
export function readWidgetProps(widget: WidgetType, root: Element): Props {
  const saved: unknown = JSON.parse(root.getAttribute("data-widget-props") || "{}");
  if (!saved || typeof saved !== "object" || Array.isArray(saved)) throw new Error("Invalid widget properties.");
  const props: Props = {};
  for (const [key, field] of Object.entries(widget.props)) props[key] = valueFor(field, Reflect.get(saved, key));
  const assign = (key: string | undefined, value: string | null) => {
    if (!key || value === null) return;
    const field = widget.props[key];
    const next = valueFor(field, field.type === "number" ? Number(value) : value);
    if (next !== Reflect.get(saved, key)) props[key] = next;
  };
  for (const el of Array.from(root.querySelectorAll("[data-widget-part]"))) {
    if (el.closest("[data-block-type]") !== root) continue;
    const part = widget.parts[Number(el.getAttribute("data-widget-part"))];
    if (!part || part.tag !== el.localName) continue;
    assign(part.textProp, el.textContent);
    assign(part.hrefProp, el.getAttribute("href"));
    assign(part.srcProp, el.getAttribute("src"));
    assign(part.altProp, el.getAttribute("alt"));
  }
  if (root.id && root.id !== root.getAttribute("data-block-id")) props.id = root.id;
  return props;
}
