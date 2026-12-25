import { portableText } from "../../shared/editor/portableText";
import { clearMediaReferences } from "../../shared/projects/projectPortability";
import { useEditorStore } from "../store/editorStore";
import { pageAccess, useProjectStore } from "../store/projectStore";
import type { HistoryChange, Page, ProjectSettings } from "../store/types";
import { hasInvalidHtmlDraft } from "../utils/codeEditingSession";
import { livePages } from "./compactSession";
import { pageDiff } from "./pageHistory";
import type { Proposal } from "./proposals";
import { widgetUsage } from "./widgetProposals";

export type WebsiteSettings = Pick<ProjectSettings, "theme" | "themes" | "componentTokens" | "widgetTypes">;
export interface Website { pages: Page[]; css: string; settings: WebsiteSettings }

export function website(): Website {
  const { theme, themes, componentTokens, widgetTypes } = useProjectStore.getState().settings;
  return { pages: livePages(), css: useEditorStore.getState().customCss, settings: { theme, themes, componentTokens, widgetTypes } };
}
export const same = (a: unknown, b: unknown) => a === b || JSON.stringify(a) === JSON.stringify(b);
function index(pages: Page[]) { return new Map(pages.map(page => [page.id, page])); }

export function differences(before: Website, after: Website) {
  const old = index(before.pages);
  const next = index(after.pages);
  const ids = [...new Set([...old.keys(), ...next.keys()])];
  const order = !same([...old.keys()], [...next.keys()]);
  const affected = ids.filter(id => !same(old.get(id), next.get(id)));
  const keys = (Object.keys(before.settings) as (keyof WebsiteSettings)[]).filter(k => !same(before.settings[k], after.settings[k]));
  return { old, next, affected, order, keys, css: before.css !== after.css };
}

/** Changes spanning page trees and the site stylesheet must undo together. Keep independent edits intact. */
export function websiteProposal(label: string, before: Website, after: Website, summary: string[] = []): Proposal {
  const { old, next, affected, order, keys, css } = differences(before, after);
  const common = before.pages.find(p => next.has(p.id));
  if (!common) throw new Error("Checkpoint needs at least one original page.");
  const changes = affected.map(id => ({
    page: old.get(id) ?? { ...next.get(id)!, blocks: [] }, blocks: next.get(id)?.blocks ?? [],
  }));
  const diff = pageDiff(changes);
  function side(site: Website, rows: Map<string, Page>, blocks: string) {
    const props = affected.map(id => {
      const page = rows.get(id);
      if (!page) return null;
      const { blocks: _, ...fields } = page;
      return fields;
    });
    return JSON.stringify({
      ...(order && { order: site.pages.map(p => p.id) }),
      ...(affected.length && { pages: props, changes: JSON.parse(blocks) }),
      ...(css && { css: site.css }), ...Object.fromEntries(keys.map(key => [key, site.settings[key]])),
    }, (_, v) => typeof v === "string" ? portableText(v) : v, 2);
  }
  const left = side(before, old, diff.before);
  const right = side(after, next, diff.after);
  const section = new Set(affected);
  function matches(candidate: Website) {
    const now = website();
    if (css && now.css !== candidate.css) return false;
    if (keys.some(key => !same(now.settings[key], candidate.settings[key]))) return false;
    if (order && !same(now.pages.map(p => p.id), candidate.pages.map(p => p.id))) return false;
    const pages = index(now.pages);
    const saved = index(candidate.pages);
    return affected.every(id => !hasInvalidHtmlDraft(id) && same(pages.get(id), saved.get(id)));
  }
  function checkTypes(site: Website) {
    if (!keys.includes("widgetTypes")) return true;
    const live = index(livePages());
    const destination = index(site.pages);
    for (const widget of useProjectStore.getState().settings.widgetTypes ?? []) {
      const other = site.settings.widgetTypes?.find(t => t.type === widget.type);
      if (!same(other, widget)) {
        const usage = widgetUsage(widget.type);
        if (usage.saved || usage.locked || usage.copied) return false;
        // Undo cannot remove or reconfigure a type used by a new instance on
        // an unrelated page. Those pages survive this history operation.
        if (usage.pages.some(p => !section.has(p.id) && (!other || !same(live.get(p.id), destination.get(p.id))))) return false;
      }
    }
    return true;
  }
  function install(site: Website) {
    if (affected.length || order) {
      const live = livePages();
      const original = index(live);
      const destination = index(site.pages);
      // An unrelated page can be added, renamed or moved after a style change.
      // Only a restore that actually changes page order owns that order.
      pageAccess.replacePages((order ? site.pages : live).map(p =>
        section.has(p.id) ? destination.get(p.id)! : original.get(p.id)!));
    }
    if (keys.length) useProjectStore.getState().updateSettings(Object.fromEntries(keys.map(k => [k, site.settings[k]])));
    if (css) useEditorStore.getState().setCustomCss(site.css);
  }
  function change(canvas: string): HistoryChange {
    return {
      label, before: left, after: right, language: "json",
      // The side being restored may contain a page which does not currently exist.
      // matches() checks the exact page order and both additions and removals.
      get pageIds() { return section.size || order ? useProjectStore.getState().pages.filter(p => section.has(p.id)).map(p => p.id) : undefined; },
      preserveCanvas: !section.has(canvas),
      current() {
        if (matches(after) && checkTypes(before)) return right;
        if (matches(before) && checkTypes(after)) return left;
        return undefined;
      },
      withoutMedia(url) {
        // A removed asset must never reappear via a captured closure.
        if (clearMediaReferences([before, after], url).some((site, i) => site !== [before, after][i])) {
          return { ...this, current: () => undefined, apply() { throw new Error("A referenced asset was removed."); } };
        }
        return this;
      },
      apply(direction) {
        const undo = direction === "undo";
        if (this.current() !== (undo ? right : left)) throw new Error("Website changed.");
        install(undo ? before : after);
      },
    };
  }
  if (!checkTypes(after)) throw new Error("A changed widget is locked, saved in the library or on the clipboard.");
  return {
    label, summary, language: "json", before: left, after: right, pageIds: affected.filter(id => old.has(id)),
    apply() {
      if (!matches(before) || !checkTypes(after)) throw new Error("Website changed.");
      const project = useProjectStore.getState();
      const active = project.currentPageId;
      const canvas = active && next.has(active) ? active : common!.id;
      // If the current page will disappear, move to a retained page BEFORE creating the undo entry.
      if (canvas !== active) project.setCurrentPage(canvas);
      const entry = change(canvas);
      const editor = useEditorStore.getState();
      const selected = editor.selectedBlockId;
      entry.apply("redo");
      if (section.has(canvas)) {
        editor.setPageBlocks(next.get(canvas)!.blocks, entry);
        if (selected && editor.getBlockById(selected)) editor.selectBlock(selected);
      } else editor.recordHistoryChange(entry);
    },
  };
}
