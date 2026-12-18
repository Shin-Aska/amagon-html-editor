# Amagon 2.0.0

## Try 2.0 on a sample site

Choose **What’s new in 2.0** on the welcome dialog or in **Global Settings → General**. Practice testing a mobile FAQ, reviewing an edit on another page and detaching a shared footer without connecting a client. The [illustrated tutorial](../../tutorial.md) also covers the updated editor tour, saving and export. You can finish the media and publishing lessons without importing files or deploying a site.

## Connect your own assistant

Amagon now shares an open desktop project with a local MCP client such as Codex. The client handles chat, model selection and provider credentials. Amagon handles the document, canvas, change review and undo history.

To try it, open a project and go to **Global Settings → MCP Server → Start sharing**. Copy the configuration into your client, reconnect and ask it to check the page for missing image descriptions or show you the mobile layout.

**Read only** gives the client 14 tools for inspecting the live project, including unsaved edits. **Review edits** offers 30 tools in total. A client can highlight a widget and propose changes to pages, widgets, themes and CSS. Read the diff in Amagon and choose whether to apply it. You can undo a batch of widget edits in one step.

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
