import { createElement, type ComponentType } from "react";
import type { TutorialStep } from "../../../store/tutorialStore";
import { AccessExample, BrowserExample, ConnectionExample, PageEditExample, SharedFooterExample, StopSharingExample } from "./McpExamples";

function lesson(id: string, title: string, body: string, example: ComponentType): TutorialStep {
  return {
    id, title, body, example: createElement(example),
    target: null, placement: "bottom", arrowDirection: "none",
    action: { type: "none" }, autoAdvance: false,
  };
}

export const mcpSteps: TutorialStep[] = [
  lesson("mcp-intro", "Bring your own assistant",
    "Amagon’s new Model Context Protocol (MCP) server connects your project to a client such as Codex. Your chat and model settings stay in that client. Sharing starts only when you turn it on.",
    ConnectionExample),
  lesson("mcp-access", "Choose what a client can do",
    "Open <strong>Global Settings → MCP Server</strong> in a desktop project. A connected client can read unsaved work and may send it to its model provider.",
    AccessExample),
  lesson("mcp-browser", "Test a mobile interaction",
    "With <strong>Read only</strong>, ask your client to open the second FAQ on the Visit page and check the answer. It can also follow links, fill fields and capture the final screen.",
    BrowserExample),
  lesson("mcp-review", "Edit a different page",
    "Choose <strong>Review edits</strong> before sharing. Ask your client to update the Program heading while you keep working on Home.",
    PageEditExample),
  lesson("mcp-components", "Link a footer across pages",
    "Ask your client to link matching footers as a shared component. Review every affected page together. Later, editing one linked copy updates the others.",
    SharedFooterExample),
  lesson("mcp-stop", "End sharing when you’re done",
    "Open the <strong>MCP</strong> indicator in the status bar and choose <strong>Stop sharing</strong> to revoke access. To change modes, stop first and start again.",
    StopSharingExample),
];
