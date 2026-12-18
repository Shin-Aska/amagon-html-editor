import { lazy, Suspense } from "react";
import type { EditorProps } from "@monaco-editor/react";

// Manual CSS and event editors may open before the main code panel.
const Editor = lazy(async () => {
  const { applyMonacoTheme } = await import("./localMonaco");
  const { default: MonacoEditor } = await import("@monaco-editor/react");
  return {
    default: (props: EditorProps) => (
      <MonacoEditor {...props} theme="amagon-app" beforeMount={applyMonacoTheme} />
    ),
  };
});

export default function LocalEditor(props: EditorProps) {
  return (
    <Suspense fallback={<div role="status">Loading editor…</div>}>
      <Editor {...props} />
    </Suspense>
  );
}
