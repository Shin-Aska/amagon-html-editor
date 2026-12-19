import { useLayoutEffect, useRef, type Ref } from "react";
import { ArrowRight, Cable, Compass, X } from "lucide-react";
import { Brand } from "../../brand/Brand";
import "./WelcomeTourDialog.css";

interface WelcomeTourDialogProps {
  open: boolean;
  onStartTour: () => void;
  onStartMcpTour?: () => void;
  onSkipForNow: () => void;
  onDontShowAgain: () => void;
}

export function EditorTourOption({ onStart, ref }: { onStart: () => void, ref?: Ref<HTMLButtonElement> }) {
  return (
    <button type="button" ref={ref} onClick={onStart} className="editor-tour-option" aria-label="Explore the editor">
      <Compass aria-hidden="true" />
      <span><strong>Explore the editor</strong>Try Canvas, Split and Code. Preview your page at different widths.</span>
      <ArrowRight aria-hidden="true" />
    </button>
  )
}

export default function WelcomeTourDialog({
  open, onStartTour, onStartMcpTour, onSkipForNow, onDontShowAgain,
}: WelcomeTourDialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const firstChoice = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => {
    const dialog = ref.current;
    if (!open || !dialog) return;
    dialog.showModal();
    firstChoice.current?.focus();
    return () => dialog.close();
  }, [open]);

  if (!open) return null;
  return (
    <dialog ref={ref} className="welcome-tour-dialog" aria-labelledby="welcome-tour-title"
      onKeyDown={event => event.stopPropagation()}
      onCancel={event => { event.preventDefault(); onSkipForNow(); }}
      onClick={event => {
        if (event.target !== event.currentTarget) return;
        const { left, top, right, bottom } = event.currentTarget.getBoundingClientRect();
        if (event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom) onSkipForNow();
      }}>
      <button type="button" className="welcome-tour-close" aria-label="Close welcome" onClick={onSkipForNow}>
        <X size={17} aria-hidden="true" />
      </button>
      <Brand symbol/>
      <h2 id="welcome-tour-title">Welcome to Amagon 2.0</h2>
      <p>{onStartMcpTour ? "Choose a tour or jump straight into your project." : "Take a quick tour or jump straight into your project."}</p>
      <div className="welcome-tour-options">
        <EditorTourOption ref={firstChoice} onStart={onStartTour} />
        {onStartMcpTour && (
          <button type="button" onClick={onStartMcpTour} aria-label="What’s new in 2.0">
            <Cable aria-hidden="true" />
            <span><strong>What’s new in 2.0</strong>Try MCP browser tests, page editing and shared components on a sample site.</span>
            <ArrowRight aria-hidden="true" />
          </button>
        )}
      </div>
      <div className="welcome-tour-actions">
        <button type="button" onClick={onDontShowAgain}>Don’t show again</button>
        <button type="button" onClick={onSkipForNow}>Skip for now</button>
      </div>
    </dialog>
  );
}
