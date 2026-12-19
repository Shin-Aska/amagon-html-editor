# Learn Amagon 2.0

On desktop, **What’s new in 2.0** opens the first time you create or open a project in 2.0, even if you finished the previous editor tour. It respects a previous **Don’t show again** choice. Select **Next** to practice MCP on a sample site, or **Explore the editor** to learn on your open page. Both tours work offline.

![The first MCP lesson with shortcuts to the editor tour and the option to skip](images/tutorial-2.0.png)

## Start with your own page

1. Create or open a project. Choose **Explore the editor** on the welcome dialog. If you have already dismissed it, use **Global Settings → General → Restart Tutorial** or the **?** in the status bar.
2. Open **Pages** to find the page you want. Right-click a page to edit its title and URL slug. Then open **Widgets** and drag a widget onto the canvas. This changes your project. Choose **Skip step** to keep the page as it was.
3. Amagon selects the new widget for you. Select any block to change its text and styling in the inspector. The **Layers** panel helps you find a block inside another block.
4. Try the tablet and mobile previews. Check where long headings wrap and whether the navigation still fits.
5. Use **Ctrl+S** to save the editable project. **Export** generates the site files for a browser. If you close a project with unsaved changes, choose **Save**, **Discard** or **Cancel** in the same prompt.

## Continue with another topic

The desktop editor tour ends with three topics. You can jump directly to this list from **Global Settings → General → Tutorial topics** with a project open. The web editor finishes after the core lessons.

- **What’s new in 2.0** lets you practice MCP on a sample site.
- **Web Media Search** lets you skip external searches and imports.
- **Publish Your Site** explains the provider and destination fields. Leave credentials blank and follow **Next** to finish without deploying.

On the final screen of a topic, choose **More topics** or press the right arrow to return to the list. Amagon marks the topic **Completed**, closes any practice dialog and focuses the next unfinished topic. After all three, **Finish tutorial** gets focus. You can replay any topic.

To leave directly from a topic’s last screen, choose **Finish**. Either way, your checkmarks stay in your app settings when you close Amagon.

![The topic picker showing two completed topics and the next unfinished tour](images/tutorial-topics.png)

## Try the new tools on Loopform

On desktop, choose **What’s new in 2.0** from the welcome dialog or **Global Settings → General**. You can do this before opening a project. The **MCP Server** tab also has a **Take the MCP tour** button.

The six lessons use a small simulation of Loopform, a festival website. The sample needs no client, provider key or project file. You can try every control without starting a server, copying a token or changing an existing connection.

1. **Meet your client.** Chat and model settings now live in an external client such as Codex. The Model Context Protocol (MCP) lets that client work with an open desktop project. Amagon also works on its own.
2. **Choose access.** Try the three options in the sample. In a real session, **Read only** allows inspection and testing. **Review edits** lets you approve or reject changes. [YOLO mode](mcp.md#edit-without-review-in-yolo-mode) applies changes and deletions without review, including changes to Amagon’s app-wide UI themes.
3. **Test a mobile interaction.** Open *Can I leave and come back?* and check that the wristband answer appears. On a real site, ask your client to test the menu or FAQ at mobile width. The offline test supports bundled controls. Check your own scripts and network services in the exported site.
4. **Edit Program while Home stays open.** Reject the heading change, choose **Try again**, then **Apply changes**. Undo the change. A client can target another page with its page ID while you keep the current page on the canvas.
5. **Share a footer.** Choose **Change footer** and watch all three pages update. Choose **Detach Visit**, then change the footer again. Home and Program update together. Visit keeps its own copy.
6. **End a session.** In a real session, use the **MCP** indicator in the status bar and choose **Stop sharing**. Starting another session creates a new token. Choose **Finish** to leave the sample or **More topics** to keep learning with an open project.

![After detaching Visit, a footer change applies to Home and Program together](images/tutorial-footer.png)

The example shows two linked pages after detaching Visit. In the background, the real inspector still shows all three pages linked.

## Continue on a real site

With a desktop project open, choose **Open MCP settings** from the last lesson or go to **Global Settings → MCP Server**. Opening that screen leaves sharing as it was. Start with **Read only** and use a client you trust. A client may send project content to its model provider.

Follow the [connection guide](mcp.md#start-with-read-only-access) to start a session. To practice, ask your client to “Check the navigation at 390 pixels wide and show me a screenshot.” For changes, stop sharing and start a new **Review edits** session. Check the list of affected pages before applying a proposal, then save your project.

## Leave or replay a tour

- Use **Back** and **Next** or the left and right arrows. Use the arrow keys inside the access selector to change its value. Press **Enter** to activate a highlighted button. Press **Esc** to leave.
- **Skip for now** dismisses the introduction. The MCP tour opens automatically only once. If you haven’t completed the editor’s welcome flow, the next project still offers the usual tour choices.
- Finishing a first-run tour or choosing **Don’t show again** hides future welcomes. To bring the choice back, turn on **Show Tutorial on Startup** under **Global Settings → General** and reopen a project.
- Replaying from Settings or the status bar preserves your startup choice. **Show Restart Tutorial Button** only controls the status bar shortcut.
