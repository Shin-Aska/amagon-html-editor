# Amagon 2.1.0

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="editor-prism.png">
  <img src="editor-overprint.png" alt="Tide Atlas in Amagon with the Between tides heading selected beside a lighthouse illustration">
</picture>

**One page, two themes, six views to check.** Amagon 2.1 gives smaller AI assistants a compact set of tools to build a page from editable sections and check it at phone, tablet and desktop widths. You can review each change in the editor.

[Download Tide Atlas](Tide-Atlas.amg) and open it in Amagon. Use the sun and moon in the bottom bar to see the lighthouse turn on. The illustration and its alternative text change together. Try the phone view to see the columns stack. You can explore the whole project offline with sharing turned off.

[See the phone layout in Prism](mobile-prism.png) · [See it in Overprint](mobile-overprint.png)

## Connect with a smaller tool list

Open **Settings → MCP Server** in a desktop project. Start with **Read only** to inspect a page, or choose **Review edits** as shown below. Start sharing and check **Copy compact configuration**. Copy the JSON or Codex configuration into your trusted client and reconnect.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="compact-prism.png">
  <img src="compact-overprint.png" alt="MCP Server settings with Review edits active and Copy compact configuration selected">
</picture>

Once connected, try this prompt in Tide Atlas.

> Check the homepage at all three screen sizes in light and dark. Which image and description appear in each theme? Report any overflow or hard-to-read text. Leave the project unchanged.

The compact endpoint lists **six tools** in read-only mode and **eight** in editing modes. In the [catalog comparison](../../mcp-compact-plan.md#implementation-and-evaluation), the editing tool list shrank from 49,304 to 7,420 bytes. The assistant fetches detailed instructions when it needs them. Existing clients can keep using `/mcp`.

## Make a change you can check

If you started in read-only mode, restart sharing with **Review edits** and reconnect using the new configuration. Ask for a shorter browser title or a different crew layout. Inspect the proposal in Amagon before you apply or reject it.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="review-prism.png">
  <img src="review-overprint.png" alt="A proposed browser title, description and tags shown as a diff with Reject and Apply changes controls">
</picture>

- Choose from **160 recipes**, including ten ways to build and edit team sections. Headings, portraits, cards and links stay editable on the canvas.
- Apply one of **24 website themes** with paired light and dark palettes. Change just the colors to keep your typography and spacing.
- New Tailwind galleries and team sections keep space between cards, even when names or captions are short. The split hero in vanilla HTML keeps its heading, description and actions in reading order.
- Run offline checks for overflow, contrast, missing images and broken page anchors. Inspect a specific section when a check flags a problem.
- Make a checkpoint before a redesign, compare the changes and restore the website in one undoable step. Checkpoints last for the sharing session. Save an `.amg` file to keep your work.

Sharing starts off. Both endpoints use the same permissions and session token. A client may send project content to its model provider. See the [compact guide](../../mcp-compact.md) and [access modes](../../mcp.md) before sharing sensitive work.

## Project files and exports

- An editing client can [import media, update page properties, save the open project and export HTML or a ZIP](../../mcp.md#build-and-export-without-file-dialogs). **Review edits** asks for approval. **YOLO mode** can write files immediately, including exports to Downloads.
- Deleting media from an `.amg` project no longer prevents the next save. Asset pickers, web results and Google Fonts adjust the number of cards per page when you resize the window.
- Single-file exports embed project fonts and bundled icon fonts. Tabs keep one widget ID and leave the editor’s default-tab setting out of the HTML. Tablet previews keep their requested width on Windows.

## Upgrading from 2.0

Open your existing `.amg` project from the recent projects list. It needs no conversion. Amagon keeps your editor appearance and tour progress. To replay the sample, choose **Global Settings → General → Explore MCP**.

The standard endpoint still accepts all 2.0 tools. Compact mode is optional. Each new sharing session gets a fresh token, so copy the new configuration before reconnecting.

## Downloads

Choose the Windows x64 installer, Linux x64 AppImage or Debian package under **Assets**. The Windows installer is unsigned. Verify your download against `SHA256SUMS.txt`. [See the validation report](validation.md).
