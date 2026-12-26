import type { BrowserWindow } from "electron";
import type { AuditInput } from "../../shared/editor/compact";
import type { BrowserDocument } from "../../shared/editor/tools";
import { portableText } from "../../shared/editor/portableText";
import type { ProjectSessionRegistry } from "../projects/projectSession";
import { loadPreview, withPreviewWindow } from "./preview";

type Theme = "light" | "dark" | "device";
type Viewport = "mobile" | "tablet" | "desktop";
type Finding = { code: string; severity: "error" | "warning"; message: string; marker?: string };
type Measure = { target?: string; theme: Theme; limit: number; capture?: boolean };
type Layout = { marker: string; items: number; columns: number };
type VisibleImage = { marker?: string; source: string; alt: string };

/** Self-contained. Only this bundled function and primitive options enter Chromium's isolated world. */
export async function measurePage({ target, theme, limit, capture }: Measure) {
  document.documentElement.dataset.pageTheme = theme;
  const frame = () => new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
  const documentRoot = document.documentElement;
  await frame();
  const images = Array.from(document.images);
  const fonts = document.fonts.ready;
  const loads = images.slice(0, 250).map(img => {
    img.loading = "eager";
    return img.decode().catch(() => undefined);
  });
  const settled = await Promise.race([
    Promise.all([fonts, ...loads]).then(() => true),
    new Promise<boolean>(resolve => setTimeout(() => resolve(false), 1500)),
  ]);
  await frame();
  const visible = (el: Element) => el.getClientRects().length > 0 &&
    el.checkVisibility({ opacityProperty: true, visibilityProperty: true });
  const root = target ? Array.from(document.querySelectorAll("[data-amagon-audit]"))
    .find(el => el.getAttribute("data-amagon-audit") === target && visible(el)) : documentRoot;
  const viewport = { width: innerWidth, height: innerHeight };
  const findings: Finding[] = [];
  const layouts: Layout[] = [];
  const artwork: VisibleImage[] = [];
  const anchors: string[] = [];
  let errors = 0, warnings = 0, measured = 0, uncertain = 0;
  const seen = new Set<string>();
  function report(el: Element | undefined, code: string, message: string, severity: Finding["severity"] = "warning") {
    const marker = el?.closest("[data-amagon-audit]")?.getAttribute("data-amagon-audit") ?? target;
    const key = [marker, code, message].join("|");
    if (seen.has(key)) return;
    seen.add(key);
    if (severity === "error") errors++; else warnings++;
    if (findings.length < limit) findings.push({ code, severity, message, marker });
    else if (severity === "error") {
      const index = findings.findIndex(v => v.severity === "warning");
      if (index !== -1) findings[index] = { code, severity, message, marker };
    }
  }
  if (!root) {
    report(undefined, "hidden", "The selected block is not visible in this mode.");
    return { viewport, visible: false, errors, warnings, findings, layouts, artwork, anchors, measured, uncertain, checked: 0, clip: undefined };
  }
  if (!settled) report(root, "loading", "Fonts or images are still loading. Repeat this measurement.");
  if (target) {
    root.scrollIntoView({ block: "center", inline: "nearest", behavior: "instant" });
    await frame();
  }
  if (capture) {
    // Animation frame callbacks precede paint. Allow a complete paint cycle after
    // a scroll or theme change before capturePage reads the compositor surface.
    await frame();
    await frame();
  }
  const area = root.getBoundingClientRect();
  const x = Math.max(0, Math.floor(area.left)), y = Math.max(0, Math.floor(area.top));
  const clip = target ? { x, y, width: Math.min(innerWidth, Math.ceil(area.right)) - x,
    height: Math.min(innerHeight, Math.ceil(area.bottom)) - y } : undefined;
  const exceeds = root.scrollWidth - root.clientWidth;
  if (exceeds > 1 && root.clientWidth > 0) report(root, "overflow", "Horizontal overflow by " + exceeds + "px.", target ? "warning" : "error");
  const headings = Array.from(root.querySelectorAll("h1")).filter(visible);
  if (root.matches("h1")) headings.push(root);
  if (!target) {
    if (headings.length !== 1) report(headings[1], "headings", "Expected one visible H1, found " + headings.length + ".", "error");
  }
  const light = (s: string) => {
    const rgb = /^rgb\((\d+),\s*(\d+),\s*(\d+)\)$/.exec(s);
    if (!rgb) return undefined;
    const values = rgb.slice(1).map(c => Number(c) / 255).map(c => c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4);
    return .2126 * values[0] + .7152 * values[1] + .0722 * values[2];
  };
  function background(el: Element) {
    let result: { luminance: number; color: string } | undefined;
    for (let node: Element | null = el; node; node = node.parentElement) {
      const css = getComputedStyle(node);
      if (css.opacity !== "1" || css.filter !== "none" || css.mixBlendMode !== "normal") return;
      if (result !== undefined) continue;
      if (css.backgroundImage !== "none") return;
      if (css.backgroundColor !== "rgba(0, 0, 0, 0)") {
        const luminance = light(css.backgroundColor);
        if (luminance === undefined) return;
        result = { luminance, color: css.backgroundColor };
      }
    }
    return result;
  }

  const all = root.querySelectorAll("*");
  const max = Math.min(all.length, 4000);
  if (all.length > max) report(root, "partial", "Only the first 4000 descendants were measured. Inspect individual sections.");
  let checked = 0;
  for (let i = -1; i < max; i++) {
    const el: Element = i === -1 ? root : all[i];
    if (!(el instanceof HTMLElement) || !visible(el)) continue;
    const rect = el.getBoundingClientRect();
    if (!rect.width || !rect.height) continue;
    checked++;
    const style = getComputedStyle(el);
    // Screen-reader-only labels inside controls intentionally occupy a clipped pixel.
    if (rect.width <= 1 && rect.height <= 1 && style.overflow === "hidden" &&
      (style.clip !== "auto" || style.clipPath !== "none")) continue;
    const marker = el.getAttribute("data-amagon-audit");
    if (marker && layouts.length < 8 && el.childElementCount >= 2 && el.childElementCount <= 100 &&
      (style.display === "grid" || style.display === "flex" && (style.flexWrap === "wrap" || el.classList.contains("row")))) {
      const children = Array.from(el.children).filter(visible).map(c => c.getBoundingClientRect()).filter(r => r.width && r.height);
      if (children.length >= 2) {
        // Centered or bottom-aligned siblings can start at different heights.
        // Count the items sharing the first vertical band, excluding the next row.
        const firstBottom = Math.min(...children.map(r => r.bottom));
        const columns = children.filter(r => r.top < firstBottom).length;
        layouts.push({ marker, items: children.length, columns });
      }
    }
    if (el !== root && exceeds > 1 && rect.right > area.left + root.clientWidth + 1 && rect.width > 2)
      report(el, "outside", "Extends beyond the right edge. Check widths, gaps and long words.");
    if (el instanceof HTMLImageElement) {
      if (artwork.length < 6) {
        const src = el.currentSrc || el.src;
        const relative = /^app-media:\/\/project-asset\/(?:[A-Za-z0-9_-]+\/)?(assets\/[^?#]+)$/.exec(src)?.[1];
        artwork.push({ marker: el.closest("[data-amagon-audit]")?.getAttribute("data-amagon-audit") ?? undefined,
          source: relative ? relative.slice(0, 256) : src.startsWith("data:") ? "[embedded]" : "[other]", alt: el.alt.slice(0, 100) });
      }
      if (el.complete && !el.naturalWidth) report(el, "image", "Image unavailable in the offline preview. Check the project asset.");
      if (!el.hasAttribute("alt") && el.getAttribute("role") !== "presentation") report(el, "alt", "Image has no alt attribute.", "error");
    }
    if (el instanceof HTMLAnchorElement) {
      const href = el.getAttribute("href");
      if (href?.startsWith("#") && href.length > 1 && !href.startsWith("#:~:text=")) {
        let anchor = href.slice(1);
        try { anchor = decodeURIComponent(anchor); } catch { /* Check the literal fragment. */ }
        if (anchor !== "top" && !document.getElementById(anchor) && !Array.from(document.getElementsByName(anchor)).some(e => e.localName === "a"))
          report(el, "anchor", "This same-page link has no matching target. Use a heading anchorId and link to it with #.", "error");
        else if (anchors.length < 8 && !anchors.includes(href)) anchors.push(href.slice(0, 100));
      }
    }
    const labeled = el instanceof HTMLInputElement && Array.from(el.labels ?? []).some(label => {
      const hit = label.getBoundingClientRect();
      return visible(label) && hit.height >= 24 && hit.width >= 24;
    });
    if (el.matches("button, a[href], input:not([type=hidden]), select, textarea, summary, [role=button]") &&
      (rect.height < 24 || rect.width < 24) && style.display !== "inline" && !labeled)
      report(el, "small_control", "Review the " + Math.round(rect.width) + " × " + Math.round(rect.height) + "px activation area.");
    if (!Array.from(el.childNodes).some(n => n.nodeType === 3 && !!n.textContent?.trim())) continue;
    if (el.clientWidth > 0 && el.scrollWidth > el.clientWidth + 1 && /hidden|clip/.test(style.overflowX))
      report(el, "clipped_text", "Text may be clipped horizontally.");
    if (el.matches("h1,h2,h3")) {
      const line = parseFloat(style.lineHeight);
      const count = Math.round((rect.height - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom)) / line);
      if (Number.isFinite(count) && count > 3) report(el, "long_heading", "Heading occupies about " + count + " lines.");
    }
    const fg = light(style.color);
    const bg = background(el);
    if (fg === undefined || bg === undefined || style.textShadow !== "none") { uncertain++; continue; }
    const ratio = (Math.max(fg, bg.luminance) + .05) / (Math.min(fg, bg.luminance) + .05);
    const size = parseFloat(style.fontSize);
    const min = size >= 24 || (size >= 18.667 && Number(style.fontWeight) >= 700) ? 3 : 4.5;
    measured++;
    if (ratio < min) report(el, "contrast", "Estimated " + ratio.toFixed(2) + ":1. Target " + min + ":1. " +
      style.color + " on " + bg.color + ".", "error");
  }
  const canvas = getComputedStyle(target ? root : document.body);
  // Only a focused audit needs this detail. Computed values can differ from
  // saved tokens because of project CSS, the active theme or a framework utility.
  const computed = target ? {
    width: Math.round(area.width), height: Math.round(area.height), display: canvas.display,
    padding: canvas.padding, gap: canvas.gap, borderRadius: canvas.borderRadius,
    fontFamily: canvas.fontFamily.slice(0, 160), fontSize: canvas.fontSize, fontWeight: canvas.fontWeight,
    lineHeight: canvas.lineHeight, letterSpacing: canvas.letterSpacing,
  } : undefined;
  return { viewport, visible: true, errors, warnings, findings, layouts, artwork, anchors, measured, uncertain, checked, clip,
    computed, h1: headings.length, overflowPx: Math.max(0, exceeds), background: canvas.backgroundColor, color: canvas.color };
}

function evaluate(win: BrowserWindow, args: Measure): ReturnType<typeof measurePage> {
  return win.webContents.executeJavaScriptInIsolatedWorld(1001, [
    { code: "(" + measurePage.toString() + ")(" + JSON.stringify(args) + ")" },
  ]);
}

export async function visualAudit(input: AuditInput, doc: BrowserDocument, sessions: ProjectSessionRegistry,
  moduleDirectory: string, signal: AbortSignal) {
  const modes: Theme[] = input.theme && input.theme !== "both" ? [input.theme] : ["light", "dark"];
  const widths: Viewport[] = input.viewport === "all" ? ["mobile", "tablet", "desktop"] : [input.viewport ?? "mobile"];
  const markers = doc.auditRefs ?? {};
  const target = doc.auditTarget ? Object.keys(markers).find(key => markers[key] === doc.auditTarget) : undefined;
  if (doc.auditTarget && !target) throw new Error("Cannot locate this block in the rendered page.");
  const reports = [];
  const matchedAnchors = new Set<string>();
  let image: string | undefined;
  let imageFor: { viewport: Viewport; theme: Theme } | undefined;
  let errors = 0, warnings = 0;
  for (const viewport of widths) {
    const group = await withPreviewWindow(sessions, moduleDirectory, viewport, true, signal, async win => {
      await loadPreview(win, doc.html, doc.framework === "tailwind", doc.framework === "bootstrap-5");
      // Measure settled colors even for pages with authored theme transitions.
      await win.webContents.insertCSS("*, *::before, *::after { transition: none !important; animation: none !important; }",
        { cssOrigin: "user" });
      const output = [];
      for (const theme of modes) {
        const { clip, findings, layouts, artwork, anchors, ...measured } = await evaluate(win, {
          target, theme, limit: input.limit ?? 12, capture: input.screenshot && !image,
        });
        if (measured.computed) measured.computed.fontFamily = portableText(measured.computed.fontFamily);
        for (const href of anchors) if (matchedAnchors.size < 8) matchedAnchors.add(portableText(href));
        const items = findings.map(({ marker, ...item }) => ({
          ...item, ...(marker && Object.prototype.hasOwnProperty.call(markers, marker) && { id: portableText(markers[marker]) }),
        }));
        if (input.screenshot && !image && measured.visible && (!clip || (clip.width > 0 && clip.height > 0))) {
          const shot = await win.webContents.capturePage(clip);
          if (!shot.isEmpty()) {
            image = shot.toPNG().toString("base64");
            imageFor = { viewport, theme };
          }
        }
        errors += measured.errors;
        warnings += measured.warnings;
        const rows = layouts.filter(row => Object.prototype.hasOwnProperty.call(markers, row.marker))
          .map(({ marker, ...row }) => ({ id: portableText(markers[marker]), ...row }));
        const images = artwork.map(({ marker, alt, source }) => ({
          ...(marker && Object.prototype.hasOwnProperty.call(markers, marker) && { id: portableText(markers[marker]) }),
          source: portableText(source), alt: portableText(alt),
        }));
        output.push({ viewportName: viewport, theme, ...measured, findings: items, ...(rows.length && { layouts: rows }),
          ...(images.length && { images }),
          omitted: measured.errors + measured.warnings - items.length });
      }
      return output;
    });
    reports.push(...group);
  }
  const visible = reports.filter(r => r.visible);
  const summary = { visible: visible.length, total: reports.length,
    ...(visible.length && { maxOverflowPx: Math.max(...visible.map(r => r.overflowPx ?? 0)),
      ...(!target && { oneH1: visible.every(r => r.h1 === 1) }) }),
    ...(matchedAnchors.size && { matchedAnchors: [...matchedAnchors] }),
  };
  const data = { revision: doc.revision, pageId: portableText(doc.pageId), passed: !errors && !!visible.length,
    errors, warnings, summary, reports, ...(imageFor && { imageFor }),
    ...(reports.some(r => r.findings.some(f => f.code === "contrast")) && {
      hint: "Check both themes. Use set_theme_palette for shared colors or set_block_variants on the failing block. A fixed color can break the other theme.",
    }),
    note: "Offline estimates. layouts counts first-row columns. measured counts simple text contrasts. Review uncertain text and hidden targets separately." };
  return { data, image };
}
