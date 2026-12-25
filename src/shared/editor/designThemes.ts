import { pairedPalettes, type PaletteId } from "./palettes";

// System fonts keep the website, the offline audit and standalone exports consistent.
// Each preset has a color-only counterpart with the same id. All values are normal
// project tokens, with no dependency on the catalog once a design has been applied.
const sans = "system-ui, sans-serif";
const humanist = "Trebuchet MS, system-ui, sans-serif";
const narrow = "Arial Narrow, Arial, sans-serif";
const grotesk = "Helvetica Neue, Arial, sans-serif";
const serif = "Georgia, Cambria, serif";
const book = "Palatino Linotype, Book Antiqua, Georgia, serif";
const mono = "ui-monospace, Consolas, monospace";
const rounded = "ui-rounded, Arial Rounded MT Bold, system-ui, sans-serif";

type Composition = [use: string, body: string, heading: string, weight: number, tracking: number,
  leading: number, radius: number, buttonRadius: number, unit: number, depth: "flat" | "soft" | "lifted" | "solid"];

const compositions: Record<PaletteId, Composition> = {
  print: ["Correspondence", sans, book, 700, -0.025, 1.65, 10, 6, 8, "soft"],
  forest: ["Field guide", humanist, serif, 700, -0.02, 1.7, 16, 30, 9, "soft"],
  cobalt: ["Product launch", sans, sans, 750, -0.035, 1.55, 14, 9, 8, "lifted"],
  editorial: ["Long-form journal", serif, serif, 700, -0.015, 1.75, 0, 0, 10, "flat"],
  plum: ["Creative studio", sans, rounded, 750, -0.03, 1.6, 22, 30, 9, "lifted"],
  coast: ["Travel guide", sans, humanist, 700, -0.02, 1.65, 20, 22, 10, "soft"],
  clay: ["Ceramics shop", sans, serif, 500, -0.015, 1.7, 6, 5, 10, "flat"],
  orchard: ["Farm stand", humanist, book, 700, -0.01, 1.65, 12, 24, 8, "solid"],
  mono: ["Photo portfolio", grotesk, grotesk, 500, -0.04, 1.55, 0, 0, 12, "flat"],
  rose: ["Invitation", book, serif, 500, -0.025, 1.7, 18, 30, 10, "soft"],
  amber: ["Independent bookshop", serif, book, 700, -0.01, 1.7, 4, 4, 9, "soft"],
  ocean: ["Research institute", sans, serif, 700, -0.025, 1.65, 8, 4, 8, "flat"],
  studio: ["Exhibition", grotesk, narrow, 800, -0.035, 1.5, 2, 2, 12, "solid"],
  copper: ["Architecture practice", grotesk, book, 500, -0.02, 1.65, 0, 2, 12, "flat"],
  citrus: ["Festival", sans, grotesk, 900, -0.04, 1.55, 18, 32, 9, "solid"],
  berry: ["Community group", humanist, rounded, 750, -0.02, 1.65, 15, 32, 9, "soft"],
  sienna: ["Museum", serif, narrow, 700, 0.005, 1.7, 2, 2, 11, "flat"],
  mint: ["Learning center", sans, rounded, 700, -0.015, 1.7, 20, 14, 10, "lifted"],
  lavender: ["Wellness practice", humanist, book, 500, -0.02, 1.75, 24, 32, 10, "soft"],
  signal: ["Developer tools", sans, mono, 700, -0.035, 1.6, 5, 4, 8, "solid"],
  teal: ["Public service", sans, humanist, 700, -0.01, 1.7, 8, 6, 9, "flat"],
  platinum: ["Reports and data", sans, grotesk, 650, -0.025, 1.55, 6, 4, 7, "soft"],
  cocoa: ["Café menu", humanist, serif, 700, -0.02, 1.65, 14, 18, 9, "soft"],
  contrast: ["Large type", sans, sans, 800, 0, 1.7, 0, 0, 10, "flat"],
};

export const designThemes = pairedPalettes.map(({ id, title, light, dark }) => {
  const [use, fontFamily, headingFontFamily, weight, tracking, leading, radius, buttonRadius, unit, depth] = compositions[id];
  const shadow = { flat: "none", soft: "0 4px 16px rgb(0 0 0 / 8%)", lifted: "0 12px 36px rgb(0 0 0 / 13%)",
    solid: "3px 3px 0 var(--theme-border)" }[depth];
  const spacious = id === "contrast";
  const variant = (colors: typeof light) => ({
    colors,
    typography: { fontFamily, headingFontFamily, lineHeight: String(leading), headingLineHeight: leading > 1.65 ? "1.22" : "1.15",
      baseFontSize: spacious ? "1.125rem" : "1rem" },
    borders: { width: spacious ? "2px" : "1px", radius: radius + "px", color: colors.border },
    spacing: { baseUnit: unit + "px" },
  });
  const components = {
    button: { borderRadius: buttonRadius + "px", padding: spacious ? "1rem 1.5rem" : ".8rem 1.4rem", fontWeight: "600" },
    card: { borderRadius: radius + "px", shadow, borderWidth: spacious ? "2px" : "1px" },
    headings: { fontWeight: String(weight), letterSpacing: tracking + "em" },
    form: { inputBorderRadius: Math.min(radius, 10) + "px", inputPadding: ".75rem 1rem", focusRingWidth: "3px",
      focusRingColor: "var(--theme-primary)" },
  };
  return { id, title: use + " · " + title, light: variant(light), dark: variant(dark), components };
});
