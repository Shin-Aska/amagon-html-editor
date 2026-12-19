# Amagon 2.0.0

## Find your way around Amagon 2

Choose **Tutorials → Getting started** on the welcome screen to explore framework choices or find recent projects. In the [editor walkthrough](../../tutorial.md#start-with-your-own-page), try Canvas, Split and Code, preview a page at different widths, and switch between **Prism** and **Overprint** without changing the site’s colors.

**Ctrl+E** toggles Split view. **Ctrl+Shift+E** opens Export.

## Try 2.0 on a sample site

**What’s new in 2.0** opens on your first desktop project in 2.0 unless you disabled startup tutorials. Practice testing a mobile FAQ, reviewing an edit on another page and detaching a shared footer without connecting a client. Choose **Explore the editor** to learn the canvas, saving and export.

Choose **More topics** at the end of a lesson to try another of the [three desktop topics](../../tutorial.md#continue-with-another-topic). Amagon remembers which ones you’ve finished. Reopen the list from **Global Settings → General → Tutorial topics** with a project open. You can finish the media and publishing lessons without importing files or deploying a site.

## Connect your own assistant

Amagon now shares an open desktop project with a local MCP client such as Codex. The client handles chat, model selection and provider credentials. Amagon handles the document, canvas, change review and undo history.

To try it, open a project and go to **Global Settings → MCP Server → Start sharing**. Copy the configuration into your client, reconnect and ask it to check the page for missing image descriptions or show you the mobile layout.

**Read only** is the default and gives the client 16 tools for inspecting the live project, including unsaved edits. Both editing modes offer 40 tools in total. A client can highlight a widget, define a custom widget type and change pages, themes and CSS. You can undo a batch of widget edits in one step.

- **Review edits** lets you inspect each proposed change in Amagon and decide whether to apply it.
- **[YOLO mode](../../mcp.md#edit-without-review-in-yolo-mode)** lets a trusted client apply edits and deletions immediately for one session. Changes to app-wide UI themes save outside project undo. You still choose files and confirm exports.

Edit a page by ID while keeping another page open. Link headers, footers or other sections across pages and review the affected pages together. Detach one copy in the inspector to customize it. Clients can also test links, form controls, responsive layouts and Bootstrap interactions in an offline browser, with a screenshot of the final step.

![Reviewing a proposed pricing section](../../images/mcp-review.png)

Sharing starts off. Each session has a new token and ends when you stop sharing, close or switch projects, reload the editor or quit. Only connect trusted clients. They can send project content to their model providers. Preview images are static and skip scripts and remote resources.

[Set up a client and explore the tools](../../mcp.md) · [Read the validation report](validation.md)

## Closing a project

Unsaved edits now bring up one dialog with **Save**, **Discard** and **Cancel**. Escape keeps the project open. If a save fails, your edits stay available. When an HTML draft has errors, cancel to fix it or discard your edits. Save is disabled until the draft is valid.

Simply reopening a saved project, switching pages or opening Export leaves the saved status intact.

![A single prompt with Discard, Cancel and Save for the Field Notes project](../../images/unsaved-changes.png)

## Upgrading from 1.x

The built-in chat, provider settings and AI generation shortcuts have been removed. Amagon no longer reads previous AI settings. Existing provider keys stay in the old local configuration file and are never copied to a client.

You can continue to design, edit HTML, CSS and JavaScript, save projects, export and publish without connecting a client. Your existing project files need no migration for MCP. The desktop app hosts the server. The browser editor remains available for manual editing.
