import { parse, type DefaultTreeAdapterTypes } from "parse5";
import postcss from "postcss";
import tailwind from "tailwindcss";

// Compile only class tokens. Neither project styles nor scripts are compiler inputs.
export async function tailwindPreviewStyles(html: string) {
  const tokens = new Set<string>();
  const pending: DefaultTreeAdapterTypes.Node[] = [parse(html)];
  while (pending.length) {
    const node = pending.pop()!;
    if ("childNodes" in node) for (const child of node.childNodes) pending.push(child);
    if (!("attrs" in node)) continue;
    const list = node.attrs.find(attr => attr.name === "class")?.value ?? "";
    for (const token of list.split(/\s+/)) {
      if (token && token.length <= 256 && !/[<>"'\\]/.test(token)) tokens.add(token);
      if (tokens.size > 4096) throw new Error("Too many utility classes to preview.");
    }
  }
  const raw = [...tokens].join(" ");
  const result = await postcss([
    tailwind({ content: [{ raw, extension: "html" }] }),
  ]).process("@tailwind base; @tailwind components; @tailwind utilities;", { from: undefined });
  return result.css.replace(/</g, "\\3c ");
}
