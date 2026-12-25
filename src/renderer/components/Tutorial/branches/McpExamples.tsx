import { useState } from "react";
import { ArrowLeftRight, Check, ChevronDown, FileText, Link2, MessagesSquare,
  Settings, Smartphone, Unlink2 } from "lucide-react";
import { useProjectStore } from "../../../store/projectStore";
import { accessLabels, accessModes, type AccessMode } from "../../../../shared/editor/access";
import { useTutorialStore } from "../../../store/tutorialStore";
import { openGlobalSettings } from "../../../utils/settingsNavigation";
import { Brand } from "../../../brand/Brand";
import "./McpExamples.css";

// These practice controls own only local React state. They never call a bridge,
// request a session token, or read or write the user's project content.
export function ConnectionExample() {
  return (
    <div className="tour-example">
      <div className="tour-connection">
        <div><Brand symbol/><strong>Amagon 2</strong><span>Your open project</span></div>
        <div><ArrowLeftRight aria-hidden="true" /><strong>MCP</strong></div>
        <div><MessagesSquare aria-hidden="true" /><strong>Your client</strong><span>Chat and models</span></div>
      </div>
      <p className="tour-note">Choose <strong>Next</strong> to practice on <strong>Loopform</strong>, a sample site. Your project, clipboard and sharing settings stay untouched.</p>
    </div>
  );
}

const accessFeedback: Record<AccessMode, string> = {
  read: "Start here. The client can inspect unsaved pages and code, capture previews and test controls offline.",
  review: "The client can also propose edits. You review the changes in Amagon and decide whether to apply them.",
  yolo: "The client can change or delete content, upload assets, save the project and export to Downloads without review. App-wide UI theme changes save immediately. Only use this mode with a trusted client.",
};

export function AccessExample() {
  const [mode, setMode] = useState<AccessMode>("read");
  return (
    <div className="tour-example">
      <fieldset className="tour-access">
        <legend>Try an access mode</legend>
        {accessModes.map(value => (
          <label key={value}>
            <input type="radio" name="tutorial-access" checked={mode === value}
              onChange={() => setMode(value)} />
            {accessLabels[value]}
          </label>
        ))}
      </fieldset>
      <p className="tour-feedback" role="status">{accessFeedback[mode]}</p>
      <p className="tour-note">When you’re ready, choose <strong>Start sharing</strong> and copy the Codex or JSON configuration into your client. Reconnect it. Keep the included token private.</p>
    </div>
  );
}

export function BrowserExample() {
  const [open, setOpen] = useState(false);
  return (
    <div className="tour-example">
      <div className="tour-sample">
        <div className="tour-sample-bar">
          <span><Smartphone aria-hidden="true" />Loopform · Mobile</span>
          <span>390 px</span>
        </div>
        <button type="button" className="tour-question" aria-expanded={open} aria-controls="tour-answer"
          onClick={() => setOpen(!open)}>
          Can I leave and come back?
          <ChevronDown size={16} aria-hidden="true" />
        </button>
        <p id="tour-answer" hidden={!open}>Your wristband lets you return on the same day.</p>
      </div>
      <p className="tour-feedback" role="status">
        {open ? <><Check aria-hidden="true" />Answer visible. The example check passed.</> : "Try it here. Open the question to reveal the answer."}
      </p>
      <p className="tour-note"><code>test_page</code> runs offline with bundled controls. Test custom scripts and live services in the exported site.</p>
    </div>
  );
}

export function PageEditExample() {
  const [decision, decide] = useState<"pending" | "applied" | "rejected">("pending");
  return (
    <div className="tour-example">
      <div className="tour-sample">
        <div className="tour-sample-bar">
          <span><FileText aria-hidden="true" />Canvas · Home</span>
          <span>Editing · Program</span>
        </div>
        <div className="tour-diff" role="group" aria-label="Example heading change">
          {decision === "pending" ? <><del>− Weekend shows</del><ins>+ Sunday shows</ins></>
            : <strong>{decision === "applied" ? "Sunday shows" : "Weekend shows"}</strong>}
        </div>
        <div className="tour-example-actions">
          {decision === "pending" ? <>
            <button type="button" onClick={() => decide("rejected")}>Reject</button>
            <button type="button" onClick={() => decide("applied")}>Apply changes</button>
          </> : <button type="button" onClick={() => decide("pending")}>{decision === "applied" ? "Undo" : "Try again"}</button>}
        </div>
      </div>
      <p className="tour-feedback" role="status">{decision === "pending"
        ? "Try accepting or rejecting this sample change."
        : decision === "applied" ? "Program changed. Home stayed open." : "You kept the original heading. Home stayed open."}</p>
      <p className="tour-note">The client looks up Program with <code>list_pages</code> and passes its <code>pageId</code> to the edit. Check the target page in <strong>Review changes</strong>.</p>
    </div>
  );
}

export function SharedFooterExample() {
  const [updated, setUpdated] = useState(false);
  const [detachedText, setDetachedText] = useState<string | null>(null);
  const text = updated ? "Plan your visit" : "Visitor guide";
  return (
    <div className="tour-example">
      <div className="tour-sample">
        <div className="tour-sample-bar" aria-live="polite">
          <span><Link2 aria-hidden="true" />Festival footer</span>
          <span>Edits update {detachedText === null ? 3 : 2} pages</span>
        </div>
        <ul className="tour-instances">
          {["Home", "Program", "Visit"].map(name => {
            const independent = name === "Visit" && detachedText !== null;
            return <li key={name}>
              {independent ? <Unlink2 aria-label="Independent" /> : <Link2 aria-label="Linked" />}
              <span>{name}</span><strong>{independent ? detachedText : text}</strong>
            </li>;
          })}
        </ul>
        <div className="tour-example-actions">
          <button type="button" onClick={() => setDetachedText(detachedText === null ? text : null)}>
            {detachedText === null ? "Detach Visit" : "Reset links"}
          </button>
          <button type="button" onClick={() => setUpdated(!updated)}>Change footer</button>
        </div>
      </div>
      <p className="tour-feedback" role="status">{detachedText === null
        ? "Change the footer, then detach Visit and change it again."
        : "Visit keeps its own text. Change the footer to update Home and Program together."}</p>
      <p className="tour-note">In the inspector, <strong>Detach</strong> keeps the blocks on the page and makes that copy independent. One undo reverses a shared edit across all linked pages.</p>
    </div>
  );
}

export function StopSharingExample() {
  const loaded = useProjectStore(s => s.isProjectLoaded);
  const complete = useTutorialStore(s => s.completeTutorial);
  return (
    <div className="tour-example">
      <div className="tour-sample">
        <div className="tour-sample-bar"><span>Example client request</span></div>
        <blockquote>“Check the mobile navigation on each page and show me a screenshot of any problem.”</blockquote>
      </div>
      <p className="tour-note">Closing or switching projects ends sharing. Every new session needs a fresh configuration. Save accepted edits as usual.</p>
      {loaded ? <button type="button" className="tour-open-settings" onClick={() => {
        complete();
        openGlobalSettings({ tab: "mcp" });
      }}><Settings size={15} aria-hidden="true" />Open MCP settings</button>
        : <p className="tour-note">Open a desktop project to try sharing from Global Settings.</p>}
    </div>
  );
}
