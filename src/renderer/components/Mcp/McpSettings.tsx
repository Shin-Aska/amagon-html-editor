import { useState } from "react";
import { Compass, Copy, LockKeyhole, Play, Square } from "lucide-react";
import type { AccessMode, CopyKind } from "../../../shared/editor/tools";
import { useProjectCommandState } from "../../project/projectCommands";
import { useProjectStore } from "../../store/projectStore";
import { useSharing } from "./McpConnection";

export default function McpSettings({ onStartTour }: { onStartTour: () => void }) {
  const { session } = useProjectCommandState();
  const name = useProjectStore(s => s.settings.name);
  const status = useSharing(s => s.status);
  const [mode, setMode] = useState<AccessMode>("read");
  const [port, setPort] = useState("38241");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const api = window.api?.mcp;

  async function run(action: () => Promise<unknown>, success = "") {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await action();
      setMessage(success);
    } catch (e) {
      setError(e instanceof Error ? e.message.replace(/^Error invoking remote method .*?Error: /, "") : "Unable to change sharing.");
    } finally {
      setBusy(false);
    }
  }

  const tour = api && (
    <button className="settings-btn-secondary" type="button" disabled={busy} onClick={onStartTour}>
      <Compass size={15} aria-hidden />Take the MCP tour
    </button>
  );
  if (!api || !session) return (
    <div className="settings-section">
      <p className="settings-subcopy">Open a project in the desktop app to enable local MCP access.</p>
      {tour && <div className="mcp-actions">{tour}</div>}
    </div>
  );

  const copy = (kind: CopyKind, label: string) => (
    <button type="button" className="settings-btn-secondary" disabled={busy}
      onClick={() => run(() => api.copy(kind), "Copied. Keep this session token private.")}>
      <Copy size={14} aria-hidden />{label}
    </button>
  );
  return (
    <div className="settings-section mcp-settings">
      <div className="mcp-project">
        <LockKeyhole size={18} aria-hidden />
        <div><h3>{name}</h3><div className="settings-subcopy">Sharing stops when you close or switch projects.</div></div>
        <span className={status.running ? "mcp-live" : ""}>{status.running ? "Sharing" : "Off"}</span>
      </div>
      <p className="settings-subcopy">
        Trusted clients can read unsaved pages, code, theme, asset names and previews. A client may send this content to its model provider.
        Publishing and saved credentials stay private.
      </p>
      {status.running ? (
        <>
          <div className="settings-row">
            <div>
              <h3>{status.mode === "read" ? "Read only" : "Review edits"}</h3>
              <code>{status.url}</code>
            </div>
            <button type="button" className="settings-btn-danger" disabled={busy} onClick={() => run(() => api.stop())}>
              <Square size={13} aria-hidden />Stop sharing
            </button>
          </div>
          <div>
            <h3>Connect a client</h3>
            <p className="settings-subcopy">Use Streamable HTTP with a bearer token. Each start creates a new token. Both configurations include it.</p>
          </div>
          <div className="mcp-actions">
            {copy("codex", "Copy Codex config")}
            {copy("json", "Copy JSON config")}
            {copy("token", "Copy token")}
          </div>
        </>
      ) : (
        <form onSubmit={event => {
          event.preventDefault();
          void run(() => api.start({ sessionId: session.sessionId, port: Number(port), mode }));
        }}>
          <fieldset disabled={busy}>
            <legend>Client access</legend>
            <label>
              <input type="radio" name="access" checked={mode === "read"} onChange={() => setMode("read")} />
              <span>Read only<small>Inspect pages, capture previews and test controls offline.</small></span>
            </label>
            <label>
              <input type="radio" name="access" checked={mode === "review"} onChange={() => setMode("review")} />
              <span>Review edits<small>Clients can also propose edits across pages and link shared components. You review each change.</small></span>
            </label>
          </fieldset>
          <div className="mcp-actions">
            <label className="mcp-port">Local port
              <input type="number" required className="settings-input" value={port} min={1024} max={65535}
                onChange={e => setPort(e.target.value)} disabled={busy} />
            </label>
            <button className="settings-btn-primary" disabled={busy} type="submit">
              <Play size={14} aria-hidden />Start sharing
            </button>
          </div>
        </form>
      )}
      <div className="mcp-actions">{tour}</div>
      {error && <div role="alert">{error}</div>}
      {message && status.running && <div role="status">{message}</div>}
    </div>
  );
}
