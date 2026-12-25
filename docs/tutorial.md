# Learn Amagon 2

On the welcome screen, select **Tutorials**. On desktop, choose **Getting started**. In the browser, the walkthrough opens directly.

- With no recent projects, choose a framework to open **New Project** with that framework selected. You can still change your choice.
- With recent projects, search by name, folder or framework. Switch between the grid and list, or open a project’s **…** menu to pin it.
- Try the mode switch. The Amagon 2 theme pairs **Prism** with dark mode and **Overprint** with light mode. Your website keeps its own colors.

![Getting started highlights the Bootstrap, Tailwind and Vanilla framework choices on a fresh welcome screen](images/tutorial-frameworks.png)

## Start with your own page

To follow the screenshots, download [Tide Atlas](releases/2.1.0/Tide-Atlas.amg) and open it in Amagon 2.1 or later. You can also use your own project.

Choose **Explore the editor** to work on the open page. The first time you open a desktop project, Amagon also offers an offline MCP sample. Choose **Next** to practice on that sample. If startup tutorials are off, use the **?** in the editor’s status bar or **Settings → General → Restart Tutorial**.

![Explore the editor and the offline Explore MCP lesson with Tide Atlas open](images/tutorial-mcp.png)

1. In **Pages**, open the **…** menu or right-click a page to find **Page Properties**. The title and URL slug live here.
2. In **Widgets**, search for a button. Drag it onto the canvas to add it to your project. Choose **Skip step** to continue without changing the page. In a narrow window, the drawer moves out of the way as you drag.
3. Select a block on the canvas or in **Layers**. In the inspector, **Content** changes its text, **Design** adjusts its appearance, and **Advanced** includes classes and event actions. Search looks across all three tabs.
4. Choose **Split** to see the HTML for the selected block. **Code** fills the workspace with the source. **Canvas** brings back the visual editor.
5. Use **Ctrl+S** to save the editable project. **Export** (**Ctrl+Shift+E**) generates website files for a browser. Use the arrow beside the project name to find **Save as…** and **Close project**.

![Prism highlights the Canvas, Split and Code switcher with the selected heading’s HTML visible](images/tutorial-views.png)

## Preview your work

Try the **Desktop**, **Tablet** and **Mobile** controls above the canvas. Click the zoom percentage for an exact scale or use the frame icon to see layout outlines. **Preview** lets you switch pages and widths without editing. Custom scripts and live navigation are disabled in this preview. Press **Esc** to return to the same lesson.

The sun or moon beside **Settings** switches Amagon’s appearance. The device, sun and moon in the **status bar** preview the website’s color scheme. That choice is saved in the project. The motion controls beside it affect the editor preview.

![Overprint highlights the workspace mode switch beside Settings](images/tutorial-appearance.png)

## Continue with another topic

The desktop editor tour ends with three topics. You can jump directly to this list from **Global Settings → General → Tutorial topics** with a project open. The web editor finishes after the core lessons.

- **Explore MCP** lets you practice MCP on a sample site.
- **Web Media Search** lets you skip external searches and imports.
- **Publish Your Site** explains the provider and destination fields. Leave credentials blank and follow **Next** to finish without deploying.

On the final screen of a topic, choose **More topics** or press the right arrow to return to the list. Amagon marks the topic **Completed**, closes any practice dialog and focuses the next unfinished topic. After all three, **Finish tutorial** gets focus. You can replay any topic.

To leave directly from a topic’s last screen, choose **Finish**. Either way, your checkmarks stay in your app settings when you close Amagon.

![The topic picker showing two completed topics and the next unfinished tour](images/tutorial-topics.png)

## Try the new tools on Loopform

On desktop, choose **Explore MCP** from the welcome dialog or **Global Settings → General**. You can do this before opening a project. The **MCP Server** tab also has a **Take the MCP tour** button.

The six lessons use a small simulation of Loopform, a festival website. The sample needs no client, provider key or project file. You can try every control without starting a server, copying a token or changing an existing connection.

1. **Meet your client.** Chat and model settings now live in an external client such as Codex. The Model Context Protocol (MCP) lets that client work with an open desktop project. Amagon also works on its own.
2. **Choose access.** Try the three options in the sample. In a real session, **Read only** allows inspection and testing. **Review edits** lets you approve or reject changes. [YOLO mode](mcp.md#edit-without-review-in-yolo-mode) applies changes and deletions without review, including changes to Amagon’s app-wide UI themes.
3. **Test a mobile interaction.** Open *Can I leave and come back?* and check that the wristband answer appears. On a real site, ask your client to test the menu or FAQ at mobile width. The offline test supports bundled controls. Check your own scripts and network services in the exported site.
4. **Edit Program while Home stays open.** Reject the heading change, choose **Try again**, then **Apply changes**. Undo the change. A client can target another page with its page ID while you keep the current page on the canvas.
5. **Share a footer.** Choose **Change footer** and watch all three pages update. Choose **Detach Visit**, then change the footer again. Home and Program update together. Visit keeps its own copy.
6. **End a session.** In a real session, use the **MCP** indicator in the status bar and choose **Stop sharing**. Starting another session creates a new token. Choose **Finish** to leave the sample or **More topics** to keep learning with an open project.

![After detaching Visit, a footer change applies to Home and Program together](images/tutorial-footer.png)

In the screenshot, Home and Program say *Visitor guide* while Visit still says *Plan your visit*. The exercise runs inside the tutorial. Tide Atlas stays unchanged on the canvas.

## Continue on a real site

With a desktop project open, choose **Open MCP settings** from the last lesson or go to **Global Settings → MCP Server**. Opening that screen leaves sharing as it was. Start with **Read only** and use a client you trust. A client may send project content to its model provider.

Follow the [connection guide](mcp.md#start-with-read-only-access) to start a session. To practice, ask your client to “Check the navigation at 390 pixels wide and show me a screenshot.” For changes, stop sharing and start a new **Review edits** session. Check the list of affected pages before applying a proposal, then save your project.

## Leave or replay a tour

- Use **Back** and **Next** or the left and right arrows. Use the arrow keys inside the access selector to change its value. Use **Tab** to reach interactive highlights and **Enter** to activate them. Press **Esc** to close help or Preview, or to leave the tour.
- **Skip for now** dismisses the introduction. The MCP tour opens automatically only once. If you haven’t completed the editor’s welcome flow, the next project still offers the usual tour choices.
- Finishing a first-run tour or choosing **Don’t show again** hides future welcomes. To bring the choice back, turn on **Show Tutorial on Startup** under **Global Settings → General** and reopen a project.
- Replaying from Settings or the status bar preserves your startup choice. **Show Restart Tutorial Button** only controls the status bar shortcut.
