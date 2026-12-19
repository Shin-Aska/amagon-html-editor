import { APP_CSS_TOKENS, type AppPalette } from "../../themes/appThemes";
import { monacoAppTheme } from "./editorSupport";
import { loader } from "@monaco-editor/react";
import * as localMonaco from "monaco-editor/editor";
import "monaco-editor/features/register.all";
import "monaco-editor/languages/definitions/html/register";
import "monaco-editor/languages/definitions/css/register";
import "monaco-editor/languages/definitions/javascript/register";
import "monaco-editor/languages/features/json/register";
import "monaco-editor/languages/features/html/register";
import "monaco-editor/languages/features/css/register";
import editorWorker from "monaco-editor/editor/editor.worker?worker";
import htmlWorker from "monaco-editor/languages/features/html/html.worker?worker";
import cssWorker from "monaco-editor/languages/features/css/css.worker?worker";
import jsonWorker from "monaco-editor/languages/features/json/json.worker?worker";
import tsWorker from "monaco-editor/languages/features/typescript/ts.worker?worker";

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
