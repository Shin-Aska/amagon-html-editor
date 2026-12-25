import type { FrameworkChoice } from "../store/types";
import { artVisibility } from "./themeArtwork";

// Only inserted responsive sections opt in. Existing templates and manually built
// pages keep their original output. All selectors stay local to the section.
export const sectionClass = "amagon-responsive";
const sectionMarkup = new RegExp('\\sclass="(?:[^"]*\\s)?' + sectionClass + '(?:\\s|")');

// Inspector styles that override a Bootstrap utility are promoted to inline !important.
// Route those through the active variant when present. The fallback is the original
// inspector value, including on screens and themes with no matching override.
const priorityFields: Record<string, string> = {
  background: "surface", backgroundColor: "surface", backgroundImage: "background",
  color: "color", boxShadow: "shadow", padding: "padding", display: "display",
  gap: "gap", alignItems: "align", flexDirection: "direction",
};
export function utilityOverride(key: string, value: string, styles: Record<string, string>) {
  const field = priorityFields[key];
  if (field && value.startsWith("var(--amagon-active-" + field + ",")) return value;
  return field && ["light", "dark", "mobile", "tablet", "desktop"].some(mode =>
    styles["--amagon-" + mode + "-" + field] !== undefined)
    ? "var(--amagon-active-" + field + ", " + value + ")" : value;
}

export function presentationStyleTag(html: string, framework: FrameworkChoice) {
  const css = [html.includes(' data-amagon-art="') && artVisibility,
    html.includes(sectionClass) && sectionMarkup.test(html) && sectionCss(framework)].filter(Boolean).join("\n");
  return css ? "    <style>\n" + css + "\n    </style>\n" : "";
}

export function sectionCss(framework: FrameworkChoice) {
  const scope = "." + sectionClass;
  const common = `
${scope} { overflow-wrap: anywhere; }
${scope} img { max-width: 100%; }
${scope} .figure-caption { color: var(--theme-text); margin-top: .5rem; }
${scope} .btn { white-space: normal; }
${scope} .btn:focus-visible { outline: 3px solid var(--theme-text); outline-offset: 3px; }
${scope} .carousel-caption {
  background: var(--theme-surface); color: var(--theme-text);
  padding: .75rem 1rem; border-radius: var(--theme-border-radius);
}
${scope} .carousel-caption h5 { margin: 0; font-size: 1rem; }
${scope} .carousel-indicators [data-bs-target] { height: 4px; }
${scope} .form-check-label { min-height: 24px; }
`;
  if (framework !== "vanilla") return common;
  // Standalone pages do not load Bootstrap's grid, controls, or carousel runtime.
  return common + `
${scope}, ${scope} * { box-sizing: border-box; min-width: 0; }
${scope} { padding: clamp(1.5rem, 5vw, 4rem) 1rem; }
${scope} .container { width: 100%; max-width: 70rem; margin-inline: auto; }
${scope} .card { padding: 1.5rem; height: 100%; border: 1px solid var(--theme-border); border-radius: var(--theme-border-radius); }
${scope} .text-center, ${scope}.text-center { text-align: center; }
${scope} .d-flex, ${scope} .d-grid { display: flex; flex-wrap: wrap; align-items: center; gap: 1rem; }
${scope} .justify-content-sm-center { justify-content: center; }
${scope} input:not([type=checkbox]), ${scope} textarea {
  display: block; width: 100%; min-height: 44px; padding: .5rem .75rem; margin-block: .5rem;
  border: 1px solid var(--theme-border); border-radius: var(--theme-border-radius); font: inherit;
}
${scope} input[type=checkbox] { width: 24px; height: 24px; vertical-align: middle; }
${scope} .btn { display: inline-block; min-height: 44px; padding: .65rem 1.2rem; font: inherit; cursor: pointer;
  border: 1px solid var(--theme-border); border-radius: var(--theme-border-radius); text-decoration: none; }
${scope} .carousel-indicators, ${scope} .carousel-control-prev, ${scope} .carousel-control-next,
${scope} .carousel-inner ~ .d-flex { display: none; }
${scope} .carousel-inner { display: flex; overflow-x: auto; scroll-snap-type: x mandatory; }
${scope} .carousel-item { flex: 0 0 100%; scroll-snap-align: start; }
${scope} .carousel-item img { width: 100%; }
`;
}
