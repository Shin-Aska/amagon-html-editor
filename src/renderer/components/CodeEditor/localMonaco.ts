import { APP_CSS_TOKENS, type AppPalette } from "../../themes/appThemes";
import { monacoAppTheme } from "./editorSupport";
import { loader } from "@monaco-editor/react";
import * as localMonaco from "monaco-editor/esm/vs/editor/editor.api";
import "monaco-editor/esm/vs/editor/editor.all";
import "monaco-editor/esm/vs/basic-languages/html/html.contribution";
import "monaco-editor/esm/vs/basic-languages/css/css.contribution";
import "monaco-editor/esm/vs/basic-languages/javascript/javascript.contribution";
import "monaco-editor/esm/vs/language/json/monaco.contribution";
import "monaco-editor/esm/vs/language/html/monaco.contribution";
import "monaco-editor/esm/vs/language/css/monaco.contribution";
import editorWorker from "monaco-editor/esm/vs/editor/editor.worker?worker";
import htmlWorker from "monaco-editor/esm/vs/language/html/html.worker?worker";
import cssWorker from "monaco-editor/esm/vs/language/css/css.worker?worker";
import jsonWorker from "monaco-editor/esm/vs/language/json/json.worker?worker";
import tsWorker from "monaco-editor/esm/vs/language/typescript/ts.worker?worker";

(globalThis as unknown as { MonacoEnvironment?: unknown }).MonacoEnvironment = {
  getWorker(_moduleId: string, label: string) {
    if (["html", "handlebars", "razor"].includes(label))
      return new htmlWorker();
    if (["css", "scss", "less"].includes(label)) return new cssWorker();
    if (label === "json") return new jsonWorker();
    if (["typescript", "javascript"].includes(label)) return new tsWorker();
    return new editorWorker();
  },
};
// Load installed Monaco locally, only when this lazy panel opens. No CDN fetch.
loader.config({ monaco: localMonaco });

export { localMonaco };
export function applyMonacoTheme(monaco: typeof localMonaco) {
  const style = getComputedStyle(document.body),
    p = {} as AppPalette;
  for (const key of Object.keys(APP_CSS_TOKENS) as (keyof AppPalette)[])
    p[key] =
      style.getPropertyValue(`--color-${APP_CSS_TOKENS[key]}`).trim() ||
      "#808080";
  monaco.editor.defineTheme(
    "amagon-app",
    monacoAppTheme(
      document.body.classList.contains("dark") ? "dark" : "light",
      p,
    ),
  );
  monaco.editor.setTheme("amagon-app");
}
