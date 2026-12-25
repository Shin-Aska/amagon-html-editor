import { AssetReferenceError, buildRuntimeAssetUrl, decodeDurableAssetReference, encodeDurableAssetReference, isRelativePathTraversalReference, parseRuntimeAssetUrl } from "./assetReference";
import { scanForbiddenPersistence } from "./projectPortabilityPersistence";
import type { PortabilityBlock, PortabilityProject, PortabilityTheme, ProjectPortabilityOffenderCode, ProjectPortabilityOptions, ProjectPortabilityResult, ProjectPortabilityScan, ScanState } from "./projectPortabilityTypes";

export type { PortabilityProject, ProjectPortabilityMode, ProjectPortabilityOffender, ProjectPortabilityOffenderCode, ProjectPortabilityOptions, ProjectPortabilityResult, ProjectPortabilityScan } from "./projectPortabilityTypes";

const CSS_URL = /(url\(\s*)(["']?)([^"')]*?)(\2\s*\))/giu;
const HTML_ATTRIBUTE = /(\b(?:src|href|poster)\s*=\s*)(["'])(.*?)\2/giu;
const HTML_SRCSET = /(\bsrcset\s*=\s*)(["'])(.*?)\2/giu;
const HTML_UNQUOTED = /(\b(src|href|poster|srcset)\s*=\s*)([^\s"'=<>`]+)/giu;
const BILLING_PERIOD_LABEL = /^\/(?:day|week|month|year|mo|yr)$/iu;
const DRIVE_PATH = /^[A-Za-z]:[\\/]/u,
  RUNTIME_PREFIX = "app-media://project-asset/";

/** Clear one materialized URL in the same CSS and HTML forms that Save checks. */
function clearMediaReference(value: string, url: string): string {
  if (value === url) return "";
  if (!value.includes(url)) return value;
  const clearSrcset = (srcset: string): string => {
    const candidates = srcset.split(",");
    const kept = candidates.filter(candidate => candidate.trim().split(/\s+/u, 1)[0] !== url);
    return kept.length === candidates.length ? srcset : kept.join(",").trim();
  };
  return value
    .replace(CSS_URL, (whole, _prefix, _quote, reference: string) => reference.trim() === url ? "none" : whole)
    .replace(HTML_SRCSET, (_whole, prefix: string, quote: string, srcset: string) =>
      prefix + quote + clearSrcset(srcset) + quote)
    .replace(HTML_ATTRIBUTE, (whole, prefix: string, quote: string, reference: string) =>
      reference === url ? prefix + quote + quote : whole)
    .replace(HTML_UNQUOTED, (whole, prefix: string, name: string, reference: string) => {
      if (name.toLowerCase() === "srcset") return prefix + (clearSrcset(reference) || '""');
      return reference === url ? prefix + '""' : whole;
    });
}

// Media can occur in nested properties, tab documents, saved blocks and theme CSS.
// Copy only changed branches so an unused file doesn't create a document edit.
export function clearMediaReferences<T>(value: T, url: string): T {
  if (typeof value === "string") return clearMediaReference(value, url) as T;
  if (value === null || typeof value !== "object") return value;
  let result = value;
  for (const key of Object.keys(value) as (keyof T)[]) {
    const next = clearMediaReferences(value[key], url);
    if (next === value[key]) continue;
    if (result === value) result = Array.isArray(value) ? value.slice() as typeof value : { ...value };
    result[key] = next;
  }
  return result;
}

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);

const propertyLocation = (base: string, key: string): string => (/^[A-Za-z_$][\w$]*$/u.test(key) ? `${base}.${key}` : `${base}[${JSON.stringify(key)}]`);

const addOffender = (state: ScanState, code: ProjectPortabilityOffenderCode, location: string, reference?: string): void => {
  state.offenders.push(reference === undefined ? { code, location } : { code, location, reference });
};

const isExternalLocalReference = (value: string): boolean => value.toLowerCase().startsWith("file:") || value.toLowerCase().startsWith("app-media://absolute") || value.startsWith("\\\\") || value.startsWith("/") || DRIVE_PATH.test(value);

const recordAsset = (assetPath: string, location: string, state: ScanState): void => {
  state.referencedAssets.add(assetPath);
  if (!state.available.has(assetPath)) {
    if (state.options.allowMissingLegacyAssets && state.options.mode.startsWith("legacy-")) {
      state.warnings.push({ code: "missing-asset", location, reference: assetPath });
    } else {
      addOffender(state, "missing-asset", location, assetPath);
    }
  }
};

const transformReference = (value: string, location: string, state: ScanState): string => {
  if (isRelativePathTraversalReference(value)) { addOffender(state, "invalid-reference", location, value); return value; }
  if (/^https?:\/\//iu.test(value)) {
    if (/^https?:\/\/[^/@\s]+@/iu.test(value)) addOffender(state, "credential", location);
    return value;
  }
  if (value.toLowerCase().startsWith("data:")) return value;
  if (value.toLowerCase().startsWith("blob:")) {
    addOffender(state, "blob", location, value);
    return value;
  }
  if (isExternalLocalReference(value)) {
    const legacyMode = state.options.mode === "legacy-durable"
      || state.options.mode === "legacy-runtime"
      || state.options.mode === "legacy-stored";
    if (!legacyMode || !state.approvedExternal.has(value)) addOffender(state, "external-local", location, value);
    return value;
  }

  if (value.toLowerCase().startsWith(RUNTIME_PREFIX)) {
    if (!value.startsWith(RUNTIME_PREFIX)) {
      addOffender(state, "invalid-reference", location, value);
      return value;
    }
    const legacyReference = value.slice(RUNTIME_PREFIX.length);
    if (legacyReference.startsWith("assets/")) {
      if (state.options.mode === "bundle-durable" || state.options.mode === "bundle-stored") {
        addOffender(state, "unexpected-reference-form", location, value);
        return value;
      }
      const acceptsUnescapedLegacyPath = state.options.mode.startsWith("legacy-")
        || state.options.mode === "conversion-durable";
      if (acceptsUnescapedLegacyPath
        && !legacyReference.includes("%")
        && !legacyReference.includes("?")
        && !legacyReference.includes("#")) {
        try {
          return transformDurableReference(encodeDurableAssetReference(legacyReference), location, state);
        } catch (error) {
          if (error instanceof AssetReferenceError) {
            addOffender(state, "invalid-reference", location, value);
            return value;
          }
          throw error;
        }
      }
      return transformDurableReference(legacyReference, location, state);
    }
    if (state.options.mode.endsWith("-stored")) {
      addOffender(state, "unexpected-reference-form", location, value);
      return value;
    }
    try {
      const parsed = parseRuntimeAssetUrl(value);
      if (state.options.mode === "bundle-runtime" || state.options.mode === "legacy-runtime") {
        addOffender(state, "unexpected-reference-form", location, value);
        return value;
      }
      if (parsed.sessionId !== state.options.sessionId) {
        addOffender(state, "stale-session", location, value);
        return value;
      }
      recordAsset(parsed.assetPath, location, state);
      return parsed.durableReference;
    } catch (error) {
      if (error instanceof AssetReferenceError) {
        addOffender(state, "invalid-reference", location, value);
        return value;
      }
      throw error;
    }
  }

  if (value.toLowerCase().startsWith("app-media:")) {
    addOffender(state, "invalid-reference", location, value);
    return value;
  }

  if (value.startsWith("assets/")) {
    if (state.options.mode === "bundle-durable") {
      addOffender(state, "unexpected-reference-form", location, value);
      return value;
    }
    return transformDurableReference(value, location, state);
  }
  return value;
};

const transformDurableReference = (value: string, location: string, state: ScanState): string => {
  try {
    const assetPath = decodeDurableAssetReference(value);
    const canonical = encodeDurableAssetReference(assetPath);
    if (state.options.mode.endsWith("-stored") && canonical !== value) {
      addOffender(state, "invalid-reference", location, value);
    }
    recordAsset(assetPath, location, state);
    if (state.options.mode === "bundle-runtime" || state.options.mode === "legacy-runtime") {
      return buildRuntimeAssetUrl(state.options.sessionId, canonical);
    }
    return canonical;
  } catch (error) {
    if (error instanceof AssetReferenceError) {
      addOffender(state, "invalid-reference", location, value);
      return value;
    }
    throw error;
  }
};

const transformCss = (css: string, location: string, state: ScanState): string => css.replace(CSS_URL, (whole, prefix: string, quote: string, reference: string, suffix: string) => `${prefix}${quote}${transformReference(reference.trim(), location, state)}${suffix}`);

const transformSrcset = (value: string, location: string, state: ScanState): string =>
  value
    .split(",")
    .map((candidate) => {
      const match = /^(\s*)(\S+)(.*)$/u.exec(candidate);
      return match ? `${match[1]}${transformReference(match[2] ?? "", location, state)}${match[3]}` : candidate;
    })
    .join(",");

const transformHtml = (html: string, location: string, state: ScanState): string =>
  html
    .replace(HTML_SRCSET, (whole, prefix: string, quote: string, value: string) => `${prefix}${quote}${transformSrcset(value, location, state)}${quote}`)
    .replace(HTML_ATTRIBUTE, (whole, prefix: string, quote: string, value: string) => `${prefix}${quote}${transformReference(value, location, state)}${quote}`)
    .replace(HTML_UNQUOTED, (whole, prefix: string, name: string, value: string) => `${prefix}${name.toLowerCase() === "srcset" ? transformSrcset(value, location, state) : transformReference(value, location, state)}`);

const transformPropValue = (value: unknown, location: string, state: ScanState): unknown => {
  if (typeof value === "string") return transformHtml(transformCss(transformReference(value, location, state), location, state), location, state);
  if (Array.isArray(value)) return value.map((item, index) => transformPropValue(item, `${location}[${index}]`, state));
  if (!isRecord(value)) return value;
  for (const key of Object.keys(value).sort()) {
    if (key === "period" && typeof value[key] === "string" && BILLING_PERIOD_LABEL.test(value[key])) continue;
    value[key] = transformPropValue(value[key], propertyLocation(location, key), state);
  }
  return value;
};

const transformBlock = (block: PortabilityBlock, location: string, state: ScanState): void => {
  transformPropValue(block.props, `${location}.props`, state);
  for (const key of Object.keys(block.styles).sort()) {
    Reflect.set(block.styles, key, transformCss(block.styles[key] ?? "", propertyLocation(`${location}.styles`, key), state));
  }
  if (typeof block.content === "string") Reflect.set(block, "content", transformHtml(transformCss(block.content, `${location}.content`, state), `${location}.content`, state));
  block.children.forEach((child, index) => transformBlock(child, `${location}.children[${index}]`, state));
};

const transformTheme = (theme: PortabilityTheme, location: string, state: ScanState): void => {
  Reflect.set(theme, "customCss", transformCss(theme.customCss, `${location}.customCss`, state));
  theme.customCssFiles?.forEach((file, index) => {
    Reflect.set(file, "css", transformCss(file.css, `${location}.customCssFiles[${index}].css`, state));
  });
};

const scanClone = (clone: PortabilityProject, options: ProjectPortabilityOptions): ProjectPortabilityScan => {
  const state: ScanState = {
    options,
    available: new Set(options.availableAssetPaths),
    approvedExternal: new Set(options.approvedExternalReferences ?? []),
    offenders: [],
    warnings: [],
    referencedAssets: new Set(),
  };
  Reflect.set(clone, "customCss", transformCss(clone.customCss, "$.customCss", state));
  transformTheme(clone.projectSettings.theme, "$.projectSettings.theme", state);
  if (clone.projectSettings.themes) {
    transformTheme(clone.projectSettings.themes.light, "$.projectSettings.themes.light", state);
    transformTheme(clone.projectSettings.themes.dark, "$.projectSettings.themes.dark", state);
  }
  clone.customPresets?.forEach((theme, index) => transformTheme(theme, `$.customPresets[${index}]`, state));
  for (const key of Object.keys(clone.projectSettings.globalStyles).sort()) {
    Reflect.set(clone.projectSettings.globalStyles, key, transformCss(clone.projectSettings.globalStyles[key] ?? "", propertyLocation("$.projectSettings.globalStyles", key), state));
  }
    clone.projectSettings.fonts?.forEach((font, index) => {
      const location = `$.projectSettings.fonts[${index}].relativePath`;
      if (font.source === "system" && font.relativePath && !options.mode.startsWith("legacy-")) {
        addOffender(state, "system-font", location);
      }
      if (font.relativePath) {
        Reflect.set(font, "relativePath", options.mode === "bundle-durable" && font.relativePath.startsWith("assets/") ? transformDurableReference(font.relativePath, location, state) : transformReference(font.relativePath, location, state));
      }
    });
  clone.pages.forEach((page, pageIndex) => page.blocks.forEach((block, blockIndex) => transformBlock(block, `$.pages[${pageIndex}].blocks[${blockIndex}]`, state)));
  clone.userBlocks.forEach((userBlock, index) => transformBlock(userBlock.content, `$.userBlocks[${index}].content`, state));
  scanForbiddenPersistence(clone, "$", {
    persistenceMode: state.options.mode.endsWith("-durable") || state.options.mode.endsWith("-stored"),
    sessionId: state.options.sessionId,
    addOffender: (code, location) => addOffender(state, code, location),
  });

  const offenders = state.offenders.sort((left, right) => (left.location === right.location ? (left.code < right.code ? -1 : left.code > right.code ? 1 : 0) : left.location < right.location ? -1 : 1));
  const referencedAssetPaths = [...state.referencedAssets].sort();
  return { offenders, referencedAssetPaths, ...(state.warnings.length > 0 ? { warnings: state.warnings } : {}) };
};

const runPortability = <Project extends PortabilityProject>(
  project: Project,
  options: ProjectPortabilityOptions,
): ProjectPortabilityResult<Project> => {
  const clone = structuredClone(project);
  const scan = scanClone(clone, options);
  return scan.offenders.length === 0 ? { ok: true, project: clone, ...scan } : { ok: false, ...scan };
};

export const transformProjectPortability = runPortability;

export const scanProjectPortability = (project: PortabilityProject, options: ProjectPortabilityOptions): ProjectPortabilityScan => scanClone(structuredClone(project), options);
