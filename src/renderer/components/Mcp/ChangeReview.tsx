import { useLayoutEffect, useRef } from "react";
import type { Review } from "../../editor/session";
import { localMonaco, applyMonacoTheme } from "../CodeEditor/localMonaco";

export default function ChangeReview({ review, decide }: { review: Review; decide(accept: boolean): void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const surface = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    applyMonacoTheme(localMonaco);
    const original = localMonaco.editor.createModel(review.before, review.language);
    const modified = localMonaco.editor.createModel(review.after, review.language);
    const diff = localMonaco.editor.createDiffEditor(surface.current!, {
      readOnly: true, originalEditable: false, renderSideBySide: false, theme: "amagon-app",
      minimap: { enabled: false }, wordWrap: "on", automaticLayout: true, scrollBeyondLastLine: false,
      hideUnchangedRegions: { enabled: true, contextLineCount: 3 },
    });
    diff.setModel({ original, modified });
    return () => {
      diff.setModel(null);
      diff.dispose();
      original.dispose();
      modified.dispose();
      dialog.close();
    };
  }, [review]);
  return (
    <dialog ref={ref} className="mcp-review" aria-labelledby="mcp-change-title"
      onCancel={event => { event.preventDefault(); decide(false); }}
      onKeyDown={event => event.stopPropagation()}>
      <header>
        <div className="mcp-caption">MCP request</div>
        <h2 id="mcp-change-title">{review.label}</h2>
        {review.summary && <ul className="mcp-summary">
          {review.summary.map((line, index) => <li key={index}>{line}</li>)}
        </ul>}
      </header>
      <div className="mcp-diff" ref={surface} />
      <footer>
        <button className="settings-btn-secondary" onClick={() => decide(false)}>Reject</button>
        <button className="settings-btn-primary" onClick={() => decide(true)}>{review.confirmLabel ?? "Apply changes"}</button>
      </footer>
    </dialog>
  );
}
