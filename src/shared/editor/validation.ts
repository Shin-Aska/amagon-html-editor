import { isSensitiveProjectKey } from "../projects/projectSensitiveKey";

export function checkText(value: string) {
  if (/[<>\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(value) ||
      /\b(?:javascript|vbscript|file|data|app-media|app-framework|blob):/i.test(value.replace(/[\t\r\n]/g, "")) ||
      /(?:^|\s)(?:[a-z]:[\\/]|\\\\|\.\.[\\/])|https?:\/\/[^/@\s]+@/i.test(value)) {
    throw new Error("Use plain text and project asset references. Markup, executable URLs and local paths are not supported.");
  }
}

export function checkCss(css: string) {
  const clean = css.replace(/\/\*[\s\S]*?\*\//g, "");
  checkText(clean.replace(/>/g, ""));
  if (css.includes("<") || /@import|(?:url|image-set|expression)\s*\(|\\|\/\*/i.test(clean))
    throw new Error("Use self-contained CSS without imports, URLs or escapes.");
}

export function checkKey(key: string) {
  if (["__proto__", "prototype", "constructor", "events", "blocks", "children"].includes(key) ||
      isSensitiveProjectKey(key) || /^on[a-z]+$/i.test(key)) throw new Error("Unsupported property name.");
}
