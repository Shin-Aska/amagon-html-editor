# Amagon 2.0.0

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="amagon-2-prism.png">
  <img src="amagon-2-overprint.png" alt="Amagon 2 welcome screen with New Project, Open Project and four recent website previews">
</picture>

**Design visually. Own the HTML.** Amagon 2 brings the canvas, code and preview into one workspace. Build a site offline, save it as a portable `.amg` project and export ordinary website files. On desktop, you can also invite a local assistant to inspect the project or propose changes.

## A new home for your projects

Start with **Bootstrap 5**, **Tailwind CSS** or **vanilla HTML and CSS**. When you come back, find a project by its thumbnail, search by name, folder or framework, or pin a favorite.

**Prism** is the new dark theme and **Overprint** is its light counterpart. The welcome artwork and code editor follow your palette. Your site keeps its own colors. To try a violet palette, save the [Iris theme file](Iris.amagon-ui-theme.json), open **Settings → Appearance → Import JSON** and choose **Save theme**.

## From a heading to its HTML

Click a heading on the canvas and choose **Split** to highlight its HTML. Switch to **Code** for more room, then return to **Canvas** to check the result at desktop, tablet and phone widths. **Ctrl+E** toggles Split. **Ctrl+Shift+E** opens Export.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="../../images/editor-2.png">
  <img src="../../images/editor-2-light.png" alt="The Loopform heading selected on the canvas with its matching HTML highlighted in Split view">
</picture>

Choose **Tutorials** on the welcome screen for a [guided walkthrough](../../tutorial.md). On desktop, **Getting started** takes you through the editor. **What’s new in 2.0** lets you test a mobile FAQ, review a change on another page and detach a shared footer on a sample site. You can practice without connecting a client or changing your work.

## Connect your own assistant

Sharing starts **off**. Open a desktop project and choose **Settings → MCP Server** to connect a trusted client such as Codex.

- **Read only** gives the client 16 tools for inspecting the live project, including unsaved edits. Try asking it to check the mobile layout.
- **Review edits** adds 24 tools. Review a proposed change, apply or reject it, and undo a batch of widget edits in one step.
- **[YOLO mode](../../mcp.md#edit-without-review-in-yolo-mode)** lets a trusted client apply edits and deletions immediately for one session. You still choose files and confirm exports. App theme changes are outside project undo.

![Review the proposed Spotlight widget and its live Night market preview before applying it](../../images/mcp-widget-review.png)

You can [define a project widget](../../mcp.md#define-a-project-widget-type) with its own inspector fields, link a header across pages, or test links and forms in an offline browser. Sharing ends when you stop it, close or switch projects, reload the editor or quit. Your client may send content to its model provider. [Read the connection guide](../../mcp.md) before sharing sensitive work.

## Upgrading from 1.x

Your projects need no conversion for MCP. The built-in chat, provider settings and generation shortcuts have been removed. Your chosen client handles models and credentials. Amagon leaves your previous AI settings and provider keys in their original location and no longer reads them.

If you close a project with unsaved edits, one dialog offers **Save**, **Discard** and **Cancel**. A failed save keeps your edits open. If the HTML draft has errors, cancel to fix them before saving.

## Downloads

Choose the Windows x64 installer (`.exe`), Linux x64 AppImage or Debian package (`.deb`) under **Assets**. The Windows installer is unsigned. Check your download against `SHA256SUMS.txt`. [See the validation report](validation.md).
