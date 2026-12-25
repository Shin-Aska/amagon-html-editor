import { useState } from "react";
import { Compass, Copy, LockKeyhole, Play, Square, Zap } from "lucide-react";
import { accessLabels, accessModes } from "../../../shared/editor/access";
import type { AccessMode, CopyKind } from "../../../shared/editor/tools";
import { useProjectCommandState } from "../../project/projectCommands";
import { useProjectStore } from "../../store/projectStore";
import { useSharing } from "./McpConnection";

const descriptions: Record<AccessMode, string> = {
  read: "Inspect pages, capture previews and test controls offline.",
  review: "You approve or reject each change before it takes effect.",
  yolo: "Clients can edit or delete content, import assets, save the open .amg, export to Downloads and save app-wide UI themes without asking. Use only with a client you trust.",
};

export default function McpSettings({ onStartTour }: { onStartTour: () => void }) {
  const { session } = useProjectCommandState();
  const name = useProjectStore(s => s.settings.name);
  const status = useSharing(s => s.status);
  const [mode, setMode] = useState<AccessMode>("read");
  const [port, setPort] = useState("38241");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [compact, setCompact] = useState(false);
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
        Trusted clients can read unsaved pages, code, widgets, website and app color themes, asset names and previews. A client may send this content to its model provider.
        Publishing and saved credentials stay private.
      </p>
      {status.running ? (
        <>
          <div className="settings-row">
            <div>
              <h3>{accessLabels[status.mode]}</h3>
              <code>{status.url}{compact ? "/compact" : ""}</code>
              {status.mode === "yolo" && <small className="mcp-warning">Changes apply immediately without review.</small>}
            </div>
            <button type="button" className="settings-btn-danger" disabled={busy} onClick={() => run(() => api.stop())}>
              <Square size={13} aria-hidden />Stop sharing
            </button>
          </div>
          <div>
            <h3>Connect a client</h3>
            <p className="settings-subcopy">Use Streamable HTTP with a bearer token. Each start creates a new token. Both configurations include it.</p>
            <label className="mcp-compact">
              <input type="checkbox" checked={compact} onChange={event => setCompact(event.target.checked)} />
              <span>Copy compact configuration
                <small>For smaller models. Discover tools and recipes as needed. Both endpoints share the same access and project.</small>
              </span>
            </label>
          </div>
          <div className="mcp-actions">
            {copy(compact ? "compact-codex" : "codex", "Copy Codex config")}
            {copy(compact ? "compact-json" : "json", "Copy JSON config")}
            {copy("token", "Copy token")}
          </div>
        </>
      ) : (
        <form onSubmit={event => {
          event.preventDefault();
          void run(async () => {
            await api.start({ sessionId: session.sessionId, port: Number(port), mode });
            if (mode === "yolo") setMode("read");
          });
        }}>
          <fieldset disabled={busy}>
            <legend>Client access</legend>
            {accessModes.map(value => (
              <label key={value}>
                <input type="radio" name="access" value={value} checked={mode === value} onChange={() => setMode(value)} />
                <span>{accessLabels[value]}{value === "yolo" && <Zap size={14} className="mcp-warning" aria-hidden />}
                  <small>{descriptions[value]}</small>
                </span>
              </label>
            ))}
          </fieldset>
          <div className="mcp-actions">
            <label className="mcp-port">Local port
              <input type="number" required className="settings-input" value={port} min={1024} max={65535}
                onChange={e => setPort(e.target.value)} disabled={busy} />
            </label>
            <button className="settings-btn-primary" disabled={busy} type="submit">
              <Play size={14} aria-hidden />{mode === "yolo" ? "Start sharing in YOLO mode" : "Start sharing"}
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
