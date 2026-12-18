import { setTimeout as delay } from "node:timers/promises";
import type { BrowserWindow } from "electron";
import type { BrowserDocument, BrowserStep, EditorRequest } from "../../shared/editor/tools";
import type { ProjectSessionRegistry } from "../projects/projectSession";
import { portableText } from "../../shared/editor/portableText";
import { actOnDocument, followFragment, type DomResult } from "./browserActions";
import { captureViewport, loadPreview, withPreviewWindow } from "./preview";

type TestInput = Extract<EditorRequest, { name: "test_page" }>["args"];
type StepReport = Pick<DomResult, "passed" | "message" | "count"> & {
  step: number; action: BrowserStep["action"]; pageId: string;
};

export function resolveProjectLink(doc: Pick<BrowserDocument, "pages" | "pageId">, raw: string) {
  const href = raw.trim();
  const hash = href.indexOf("#");
  const path = (hash < 0 ? href : href.slice(0, hash)).replace(/^\.\//, "");
  if (!href || href.length > 1024 || (path && !/^[\w-]+\.html$/i.test(path))) return null;
  const slug = path.replace(/\.html$/i, "");
  const matches = doc.pages.filter(p => path ? p.slug === slug : p.id === doc.pageId);
  if (matches.length !== 1) return null;
  try {
    const fragment = hash < 0 ? "" : decodeURIComponent(href.slice(hash + 1));
    if (fragment.length > 256 || portableText(fragment) !== fragment) return null;
    return { pageId: matches[0].id, fragment };
  } catch { return null; }
}

async function evaluate<T>(win: BrowserWindow, command: (arg: T) => DomResult, arg: T): Promise<DomResult> {
  // World 1001 shares the DOM but not the page's JavaScript globals. The
  // function is always shipped with the app. No client-supplied code runs.
  const code = `(${command.toString()})(${JSON.stringify(arg)})`;
  return win.webContents.executeJavaScriptInIsolatedWorld(1001, [{ code }]);
}

export async function testPage(
  input: TestInput, initial: BrowserDocument, sessions: ProjectSessionRegistry, moduleDirectory: string,
  signal: AbortSignal, readPage: (pageId: string) => Promise<BrowserDocument | undefined>,
) {
  const viewport = input.viewport ?? "desktop";
  return withPreviewWindow(sessions, moduleDirectory, viewport, true, signal, async win => {
    let doc = initial;
    let fragment = "";
    const steps: StepReport[] = [];
    const load = () => loadPreview(win, doc.html, doc.framework === "tailwind", doc.framework === "bootstrap-5");
    await load();

    async function execute(step: BrowserStep): Promise<DomResult> {
      if (step.action === "assert_page") {
        return doc.pageId === step.pageId && (step.fragment === undefined || step.fragment === fragment)
          ? { passed: true } : { passed: false, message: "Unexpected page or fragment." };
      }
      // Assertions may need to wait for a transition. Never repeat an action.
      const deadline = Date.now() + (step.action.startsWith("assert_") ? 1400 : 0);
      let result = await evaluate(win, actOnDocument, step);
      while (!result.passed && Date.now() < deadline && !signal.aborted) {
        await delay(70);
        result = await evaluate(win, actOnDocument, step);
      }
      if (result.href === undefined) return result;
      const target = resolveProjectLink(doc, result.href);
      if (!target) return { passed: false, message: "Only links to a page or fragment in this project can be followed." };
      if (target.pageId !== doc.pageId || !result.href.startsWith("#")) {
        const next = await readPage(target.pageId);
        if (!next || next.pageId !== target.pageId || next.revision !== initial.revision) {
          return { passed: false, message: "The destination changed or is unavailable. Read the project again." };
        }
        doc = next;
        await load();
      }
      fragment = target.fragment;
      return evaluate(win, followFragment, fragment);
    }

    for (const [index, step] of input.steps.entries()) {
      if (signal.aborted || win.isDestroyed()) throw new Error("Preview closed.");
      const { passed, message, count } = await execute(step);
      steps.push({ step: index + 1, action: step.action, pageId: portableText(doc.pageId), passed, message, count });
      if (!passed) break;
    }
    const failure = steps.find(step => !step.passed);
    const data = {
      revision: initial.revision, passed: !failure, failedStep: failure?.step,
      pageId: portableText(doc.pageId), fragment, viewport, steps,
    };
    if (!input.screenshot) return { data };
    await delay(380);
    return { data, image: await captureViewport(win) };
  });
}
