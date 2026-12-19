import { lazy, Suspense, useEffect, useState } from "react";
import { Cable, Zap } from "lucide-react";
import { accessLabels } from "../../../shared/editor/access";
import { create } from "zustand";
import type { McpStatus } from "../../../shared/editor/tools";
import { createEditorSession, type Review } from "../../editor/session";
import { projectCommands } from "../../project/projectCommands";
import { useToastStore } from "../../store/toastStore";
import { openGlobalSettings } from "../../utils/settingsNavigation";
import "./Mcp.css";

const ChangeReview = lazy(() => import("./ChangeReview"));
export const useSharing = create<{ status: McpStatus }>(() => ({ status: { running: false } }));

export function McpConnection({ openExport }: { openExport: () => void }) {
  const [review, showReview] = useState<Review | null>(null);
  const [opened, setOpened] = useState(false);
  useEffect(() => {
    const bridge = window.api?.mcp;
    if (!bridge) return;
    let connection: ReturnType<typeof createEditorSession> | undefined;
    let sessionId: string | undefined;
    let mounted = true;
    function reset() {
      connection?.dispose();
      connection = undefined;
      sessionId = undefined;
      setOpened(false);
      useSharing.setState({ status: { running: false } });
    }
    function sync(status: McpStatus) {
      if (!mounted) return;
      reset();
      const session = projectCommands.state.session;
      if (!status.running || !session) return;
      sessionId = session.sessionId;
      connection = createEditorSession({
        sessionId: session.sessionId, mode: status.mode, openExport, showReview,
        report: message => useToastStore.getState().showToast(message, "error"),
      });
      useSharing.setState({ status });
    }
    const removeStatus = bridge.onStatus(sync);
    const removeRequest = bridge.onRequest(async call => {
      const editor = connection;
      if (!editor || call.sessionId !== sessionId) {
        bridge.reply(call.id, { error: "No project is shared." });
        return;
      }
      const reply = await editor.run(call.request);
      if (editor === connection) bridge.reply(call.id, reply);
    });
    const unsubscribe = projectCommands.subscribe(() => {
      if (sessionId && sessionId !== projectCommands.state.session?.sessionId) {
        reset();
        void bridge.stop();
      }
    });
    void bridge.status().then(sync);
    return () => {
      mounted = false;
      removeStatus();
      removeRequest();
      unsubscribe();
      reset();
    };
  }, [openExport]);
  if (!review) return null;
  function decide(accept: boolean) {
    setOpened(false);
    void review?.decide(accept);
  }
  return opened ? (
    <Suspense fallback={<div className="mcp-prompt" role="status">Loading change review…</div>}>
      <ChangeReview review={review} decide={decide} />
    </Suspense>
  ) : (
    <div className="mcp-prompt" role="status">
      <Cable size={18} aria-hidden />
      <div><strong>MCP request</strong><div className="mcp-caption">{review.label}</div></div>
      <button className="settings-btn-secondary" onClick={() => decide(false)}>Reject</button>
      <button className="settings-btn-primary" onClick={() => setOpened(true)}>Review changes</button>
    </div>
  );
}

export function McpIndicator() {
  const status = useSharing(s => s.status);
  if (!status.running) return null;
  const automatic = status.mode === "yolo";
  const Icon = automatic ? Zap : Cable;
  return (
    <button className={automatic ? "mcp-indicator mcp-warning" : "mcp-indicator"} type="button" onClick={() => openGlobalSettings({ tab: "mcp" })}
      title={automatic ? "Edits apply without review. Open MCP settings to stop sharing." : "Manage local project sharing"}>
      <Icon size={13} aria-hidden /> MCP · {accessLabels[status.mode]}
    </button>
  );
}
