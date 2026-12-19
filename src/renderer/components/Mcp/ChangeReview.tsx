import { frameworkAssets } from "../../../shared/frameworkAssets";
import { useLayoutEffect, useRef } from "react";
import type { Review } from "../../editor/session";
import { localMonaco, applyMonacoTheme } from "../CodeEditor/localMonaco";
import { contrastRatio } from "../../themes/appThemes";
import { useProjectStore } from "../../store/projectStore";
import { useEditorStore } from "../../store/editorStore";
import { createBlock, themeToCSS } from "../../store/types";
import { blockToHtml } from "../../utils/blockToHtml";
import type { WidgetType } from "../../../shared/editor/widgetTypes";

// Render defaults without registering the proposal or enabling scripts, links
// or external resources. The frame keeps widget styles out of the review UI.
function WidgetPreview({ widget }: { widget: WidgetType }) {
  const { theme, themes, framework, componentTokens } = useProjectStore.getState().settings;
  const css = themeToCSS(theme, themes, [], { componentTokens, motionPreviewMode: "reduced" })
    + "\n" + useEditorStore.getState().customCss;
  const bootstrap = framework === "bootstrap-5"
    ? `<link rel="stylesheet" href="app-framework://asset/${frameworkAssets.bootstrapCss}">` : "";
  const block = createBlock(widget.type, { classes: widget.classes ?? [], styles: widget.styles ?? {} });
  const content = blockToHtml([block], { framework, widgetTypes: new Map([[widget.type, widget]]) });
  const html = `<!doctype html><html data-page-theme="${themes?.previewMode ?? "device"}"><head>
    <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline' app-framework:; base-uri 'none'; form-action 'none'">
    ${bootstrap}<style>${css.replace(/</g, "\\3c ")}
    body { margin: 0; padding: 16px; background: var(--theme-bg); color: var(--theme-text); overflow-wrap: anywhere; }
    *, *::before, *::after { box-sizing: border-box; animation: none !important; transition: none !important; }
    </style></head><body inert>
    ${content}</body></html>`;
  return <figure className="mcp-widget-preview">
    <figcaption>Widget defaults</figcaption>
    <iframe title="Proposed widget preview" sandbox="" tabIndex={-1} srcDoc={html} />
  </figure>;
}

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
        {review.uiTheme && <div className="mcp-theme-previews" aria-label="Proposed UI palettes">
          {(["light", "dark"] as const).map(mode => {
            const colors = review.uiTheme![mode];
            const contrast = contrastRatio(colors.textPrimary, colors.bgPrimary);
            return <div key={mode} className="mcp-theme-preview" style={{
              backgroundColor: colors.bgPrimary, color: colors.textPrimary, borderColor: colors.border,
            }}>
              <span style={{ backgroundColor: colors.accent }} />
              <strong>{mode === "light" ? "Light" : "Dark"}</strong>
              <code style={{ color: colors.syntaxTag }}>&lt;section&gt;</code>
              <small>Text contrast {contrast.toFixed(1)}∶1</small>
            </div>;
          })}
        </div>}
        {review.summary && <ul className="mcp-summary">
          {review.summary.map((line, index) => <li key={index}>{line}</li>)}
        </ul>}
      </header>
      <div className="mcp-review-content">
        <div className="mcp-diff" ref={surface} />
        {review.widgetPreview && <WidgetPreview widget={review.widgetPreview} />}
      </div>
      <footer>
        <button className="settings-btn-secondary" onClick={() => decide(false)}>Reject</button>
        <button className="settings-btn-primary" onClick={() => decide(true)}>{review.confirmLabel ?? "Apply changes"}</button>
      </footer>
    </dialog>
  );
}
