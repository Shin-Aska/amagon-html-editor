import type { Block, PageThemeMode } from "../store/types";
import { escapeAttrValue } from "./htmlValues";

export type Artwork = Partial<Record<PageThemeMode, { src: string; alt?: string }>>;

// Generate these rules with the output so replacing a project's styles.css cannot
// reveal two copies of an illustration or a second link to a hidden lightbox.
export const artVisibility = "[data-amagon-art] { --amagon-active-display: initial; }\n" + (["light", "dark"] as const).map(mode => {
  const hidden = mode === "light" ? "dark" : "light";
  const rule = 'body [data-amagon-art="' + hidden + '"] { display: none !important; --amagon-active-display: none !important; }';
  return 'html[data-page-theme="' + mode + '"] ' + rule + '\n@media (prefers-color-scheme: ' + mode +
    ') {\n  html:is(:not([data-page-theme]), [data-page-theme="device"]) ' + rule + "\n}";
}).join("\n");

// Bootstrap can promote a manual display setting to inline !important. Let the
// hidden artwork rule override that value without changing the editable source.
export function artworkStyles(styles: Block["styles"]) {
  const display = styles.display;
  if (!display) return styles;
  const priority = /\s*!important\s*$/i;
  const base = display.replace(priority, "");
  return { ...styles, display: "var(--amagon-active-display, " + base + ")" + (priority.test(display) ? " !important" : "") };
}

/** Project files are untrusted. Treat unknown and removed sources as an ordinary base image. */
export function themeArtwork(block: Block): Artwork {
  const sources = block.props.themeImages;
  const found: Artwork = {};
  if (!sources || typeof sources !== "object" || (block.type !== "image" && block.type !== "navbar")) return found;
  for (const mode of ["light", "dark"] as const) {
    const value = (sources as Record<string, unknown>)[mode];
    if (!value || typeof value !== "object" || !("src" in value) || typeof value.src !== "string" || !value.src) continue;
    // Export rewrites project assets to internal tokens before rendering the HTML.
    if (!/^(?:app-media:\/\/project-asset\/|assets\/|__HTML_EDITOR_ASSET_\d+__$)/.test(value.src)) continue;
    found[mode] = { src: value.src, alt: "alt" in value && typeof value.alt === "string" ? value.alt : undefined };
  }
  return found;
}

export function themedBrand(block: Block, image: string, brandText: string, tailwind: boolean, editor: boolean, only?: PageThemeMode) {
  const art = editor ? {} : themeArtwork(block);
  const attrs = tailwind ? 'class="h-8 w-auto"' : 'height="30" class="d-inline-block align-text-top me-2"';
  function logo(src: string, alt: string, mode?: PageThemeMode) {
    if (!src) return "";
    const marker = mode ? ' data-amagon-art="' + mode + '"' : "";
    return '<img src="' + escapeAttrValue(src) + '" alt="' + alt + '" ' + attrs + marker + '>';
  }
  if (!art.light && !art.dark) return logo(image, brandText) + brandText;
  return (only ? [only] : ["light", "dark"] as const).map(mode => {
    const variant = art[mode];
    return logo(variant?.src ?? image, variant?.alt === undefined ? brandText : escapeAttrValue(variant.alt), only ? undefined : mode);
  }).join("") + brandText;
}
