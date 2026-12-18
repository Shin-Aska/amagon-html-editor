import { useLayoutEffect, useRef } from "react";
import { FilePenLine } from "lucide-react";
import { useUnsavedChangesPrompt } from "../../project/unsavedChangesPrompt";
import "./UnsavedChangesDialog.css";

export default function UnsavedChangesDialog() {
  const prompt = useUnsavedChangesPrompt(state => state.prompt);
  const ref = useRef<HTMLDialogElement>(null);
  const initialFocus = useRef<HTMLButtonElement>(null);

  useLayoutEffect(() => {
    const dialog = ref.current;
    if (!dialog || !prompt) return;
    dialog.showModal();
    initialFocus.current?.focus();
    return () => dialog.close();
  }, [prompt]);

  if (!prompt) return null;
  const { projectName, invalidPage, answer } = prompt;
  const canSave = invalidPage === undefined;

  return (
    <dialog ref={ref} className="unsaved-changes" aria-labelledby="unsaved-title" aria-describedby="unsaved-description"
      onKeyDown={event => event.stopPropagation()}
      onCancel={event => { event.preventDefault(); answer("cancel"); }}>
      <header>
        <FilePenLine size={22} aria-hidden="true" />
        <h2 id="unsaved-title">Save changes before closing?</h2>
      </header>
      <p id="unsaved-description">
        {canSave
          ? <>Discarding changes to <strong>{projectName || "Untitled project"}</strong> can’t be undone.</>
          : <>Fix the HTML errors on <strong>{invalidPage || "the untitled page"}</strong> before saving, or discard your edits.</>}
      </p>
      <footer>
        <button className="unsaved-discard" onClick={() => answer("discard")}>Discard</button>
        <button ref={canSave ? undefined : initialFocus} onClick={() => answer("cancel")}>Cancel</button>
        <button ref={canSave ? initialFocus : undefined} className="unsaved-save" disabled={!canSave}
          onClick={() => answer("save")}>Save</button>
      </footer>
    </dialog>
  );
}
