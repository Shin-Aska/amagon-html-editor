import { expect, test, type Page } from "@playwright/test";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { createServer } from "node:net";
import { once } from "node:events";
import os from "node:os";
import path from "node:path";
import { launchPortableEditor, stopPortableEditor } from "./portableEditorHarness";
import { queueNativeDialogs } from "./electronHarness";
import { answerUnsavedChanges, requestProjectClose } from "./projectUi";
import { checkViewShortcuts, lesson, walkEditorTour } from "../tutorialUi";

// The active-sharing case checks only the status and never copies credentials.
test.use({ trace: "off" });

async function welcome(root: string) {
  const harness = await launchPortableEditor(root);
  const { page, app } = harness;
  const file = path.join(root, "guide.amg");
  try {
    await queueNativeDialogs(app, { saves: [file] });
    await page.getByRole("button", { name: /New Project/ }).click();
    await page.getByLabel("Project Name").fill("Field notes");
    await page.getByRole("button", { name: "Create Project", exact: true }).click();
    const dialog = lesson(page, "mcp-intro");
    await expect(dialog).toBeVisible();
    return { harness, page, app, file, dialog };
  } catch (error) {
    await stopPortableEditor(harness);
    throw error;
  }
}

async function next(page: Page, id: string) {
  await lesson(page, id).getByRole("button", { name: "Next", exact: true }).click();
}

async function expectFits(page: Page) {
  const dialog = page.locator(".tutorial-info-box");
  await expect(dialog).toBeVisible();
  await expect.poll(() => dialog.evaluate(element => {
    const rect = element.getBoundingClientRect();
    return rect.left >= 0 && rect.right <= innerWidth && rect.top >= 0 && rect.bottom <= innerHeight &&
      element.scrollWidth <= element.clientWidth + 1;
  })).toBe(true);
}

async function expectDialogClear(page: Page, selector: string) {
  await expectFits(page);
  await expect.poll(() => page.locator(selector).evaluate(element => {
    const modal = element.getBoundingClientRect();
    const card = document.querySelector(".tutorial-info-box")!.getBoundingClientRect();
    const clear = card.right <= modal.left || card.left >= modal.right ||
      card.bottom <= modal.top || card.top >= modal.bottom;
    return clear && modal.left >= 0 && modal.right <= innerWidth &&
      element.scrollWidth <= element.clientWidth + 1;
  })).toBe(true);
}

test("show the 2.0 sample once after an upgrade, even after completing the previous tutorial", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "amagon-upgrade-tour-"));
  await mkdir(path.join(root, "profile"));
  await writeFile(path.join(root, "profile", "app-settings.json"), JSON.stringify({
    tutorialCompleted: true, tutorialEnabled: true, theme: "light", showRestartTutorialButton: false,
  }));
  const { harness, page, app, file, dialog } = await welcome(root);
  try {
    await expect(dialog).toContainText("What’s new in 2.0");
    await dialog.getByRole("button", { name: "Skip for now" }).click();
    const settings = () => page.evaluate(async () => (await window.api.app.getSettings()).settings);
    await expect.poll(settings).toMatchObject({
      tutorialCompleted: true, tutorialEnabled: true, theme: "light", showRestartTutorialButton: false, lastWhatsNewVersion: "2.0",
    });
    await requestProjectClose(harness);
    await expect(page.locator(".welcome-screen")).toBeVisible();
    await page.reload();
    await queueNativeDialogs(app, { opens: [[file]] });
    await page.getByRole("button", { name: /Open Project/ }).click();
    await expect(page.getByRole("button", { name: "Save project", exact: true })).toBeEnabled();
    await page.getByTitle("Global Settings", { exact: true }).click();
    await expect(page.locator(".welcome-tour-dialog, .tutorial-info-box")).toHaveCount(0);
    await expect(page.getByLabel("Show Tutorial on Startup")).not.toBeChecked();
    await page.getByRole("button", { name: "Tutorial topics" }).click();
    await startTopic(page, "What’s new in 2.0");
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole("button", { name: "Skip for now" })).toHaveCount(0);
    await finishSample(page);
    await expect.poll(settings).toMatchObject({ completedTopicIds: ["mcp-server"], tutorialCompleted: true });
    await requestProjectClose(harness);
    await expect(page.locator(".welcome-screen")).toBeVisible();
    await page.reload();
    await queueNativeDialogs(app, { opens: [[file]] });
    await page.getByRole("button", { name: /Open Project/ }).click();
    await expect(page.getByRole("button", { name: "Save project", exact: true })).toBeEnabled();
    await page.getByTitle("Global Settings", { exact: true }).click();
    await page.getByRole("button", { name: "Tutorial topics" }).click();
    const topics = lesson(page, "branch-choice");
    await expect(topics.getByRole("button", { name: "What’s new in 2.0" })).toContainText("Completed");
    await expect(topics.getByRole("button", { name: "Web Media Search" })).toBeFocused();
    await page.keyboard.press("Escape");
    expect(await page.evaluate(() => window.api.mcp.status())).toEqual({ running: false });
    expect(harness.pageErrors).toEqual([]);
  } finally {
    await stopPortableEditor(harness);
    await rm(root, { recursive: true, force: true });
  }
});

test("a previous startup opt-out suppresses the 2.0 sample and still allows manual replay", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "amagon-optout-tour-"));
  await mkdir(path.join(root, "profile"));
  await writeFile(path.join(root, "profile", "app-settings.json"), JSON.stringify({ tutorialEnabled: false, tutorialCompleted: true }));
  const harness = await launchPortableEditor(root);
  const { app, page } = harness;
  try {
    await queueNativeDialogs(app, { saves: [path.join(root, "optout.amg")] });
    await page.getByRole("button", { name: /New Project/ }).click();
    await page.getByLabel("Project Name").fill("Offline");
    await page.getByRole("button", { name: "Create Project", exact: true }).click();
    await page.getByTitle("Global Settings", { exact: true }).click();
    await expect(page.locator(".welcome-tour-dialog, .tutorial-info-box")).toHaveCount(0);
    await page.getByRole("button", { name: "What’s new in 2.0" }).click();
    await expect(lesson(page, "mcp-intro")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect.poll(async () => (await page.evaluate(() => window.api.app.getSettings())).settings)
      .toMatchObject({ tutorialEnabled: false, tutorialCompleted: true, lastWhatsNewVersion: "2.0" });
    expect(harness.pageErrors).toEqual([]);
  } finally {
    await stopPortableEditor(harness);
    await rm(root, { recursive: true, force: true });
  }
});

test("learn Amagon 2.0 on a sample without editing the site or changing a live MCP session", async ({}, info) => {
  test.setTimeout(150000);
  const root = await mkdtemp(path.join(os.tmpdir(), "amagon-tour-"));
  const { harness, app, page, file, dialog } = await welcome(root);
  try {
    const before = await readFile(file);
    await app.evaluate(({ clipboard }) => {
      Reflect.set(globalThis, "tourClipboardWrites", 0);
      clipboard.writeText = () => {
        Reflect.set(globalThis, "tourClipboardWrites", Number(Reflect.get(globalThis, "tourClipboardWrites")) + 1);
      };
    });
    const screenshot = (name: string) => page.screenshot({ path: info.outputPath(name + ".png"), scale: "css", animations: "disabled" });
    await expect(dialog).toContainText("What’s new in 2.0");
    await expect(dialog.getByRole("button", { name: "Next" })).toBeFocused();
    await expect(dialog.getByRole("button", { name: "Explore the editor" })).toBeVisible();
    await expect(page.locator(".welcome-tour-dialog")).toHaveCount(0);
    await expect.poll(async () => (await page.evaluate(() => window.api.app.getSettings())).settings?.lastWhatsNewVersion).toBe("2.0");
    await screenshot("welcome-tour");
    await page.setViewportSize({ width: 375, height: 520 });
    await expectFits(page);
    await screenshot("welcome-narrow");
    await page.setViewportSize({ width: 1280, height: 850 });
    await expect(lesson(page, "mcp-intro")).toContainText("1 of 6");
    await expectFits(page);
    await screenshot("mcp-tour");
    await next(page, "mcp-intro");
    const access = lesson(page, "mcp-access");
    const read = access.getByRole("radio", { name: "Read only" });
    await expect(read).toBeChecked();
    await read.focus();
    await page.keyboard.press("ArrowRight");
    await expect(access.getByRole("radio", { name: "Review edits" })).toBeChecked();
    await expect(access.getByRole("status")).toContainText("propose edits");
    await page.keyboard.press("ArrowRight");
    await expect(access.getByRole("radio", { name: "YOLO mode" })).toBeChecked();
    await expect(access.getByRole("status")).toContainText("without review");
    expect(await page.evaluate(() => window.api.mcp.status())).toEqual({ running: false });
    await screenshot("access-yolo");
    await next(page, "mcp-access");
    const question = lesson(page, "mcp-browser").getByRole("button", { name: /Can I leave/ });
    await expect(question).toHaveAttribute("aria-expanded", "false");
    await question.click();
    await expect(question).toHaveAttribute("aria-expanded", "true");
    await expect(page.locator("#tour-answer")).toBeVisible();
    await expect(lesson(page, "mcp-browser").getByRole("status")).toContainText("passed");
    await screenshot("mobile-test");
    await next(page, "mcp-browser");
    const edit = lesson(page, "mcp-review");
    await edit.getByRole("button", { name: "Reject" }).click();
    await expect(edit.locator(".tour-diff")).toHaveText("Weekend shows");
    await edit.getByRole("button", { name: "Try again" }).click();
    await screenshot("page-edit");
    await edit.getByRole("button", { name: "Apply changes" }).click();
    await expect(edit.locator(".tour-diff")).toHaveText("Sunday shows");
    await edit.getByRole("button", { name: "Undo" }).click();
    await expect(edit.getByRole("button", { name: "Reject" })).toBeVisible();
    await next(page, "mcp-review");
    const footer = lesson(page, "mcp-components");
    const copies = footer.locator("li strong");
    await footer.getByRole("button", { name: "Change footer" }).click();
    await expect(copies).toHaveText(["Plan your visit", "Plan your visit", "Plan your visit"]);
    await footer.getByRole("button", { name: "Detach Visit" }).click();
    await footer.getByRole("button", { name: "Change footer" }).click();
    await expect(copies).toHaveText(["Visitor guide", "Visitor guide", "Plan your visit"]);
    await expect(footer).toContainText("Edits update 2 pages");
    await screenshot("linked-footer");
    await page.setViewportSize({ width: 375, height: 520 });
    await expectFits(page);
    await screenshot("small-tour");
    await next(page, "mcp-components");
    await expect(lesson(page, "mcp-stop")).toContainText("6 of 6");
    await expectFits(page);
    await page.setViewportSize({ width: 1280, height: 850 });
    await expect(page.locator(".settings-dialog")).toHaveCount(0);
    expect(await page.evaluate(() => window.api.mcp.status())).toEqual({ running: false });
    await lesson(page, "mcp-stop").getByRole("button", { name: "Open MCP settings" }).click();
    const settings = page.locator(".settings-dialog");
    await expect(settings.getByRole("radio", { name: /Read only/ })).toBeChecked();
    await expect(page.locator(".tutorial-info-box")).toHaveCount(0);

    const server = createServer();
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    const address = server.address();
    server.close();
    await once(server, "close");
    if (!address || typeof address === "string") throw new Error("Expected an IPv4 port");
    await settings.getByLabel("Local port").fill(String(address.port));
    await settings.getByRole("button", { name: "Start sharing" }).click();
    await expect(settings.getByRole("button", { name: "Stop sharing" })).toBeVisible();
    const live = await page.evaluate(() => window.api.mcp.status());
    expect(live).toMatchObject({ running: true, mode: "read" });
    await settings.getByRole("button", { name: "Take the MCP tour" }).click();
    await next(page, "mcp-intro");
    await lesson(page, "mcp-access").getByRole("radio", { name: "YOLO mode" }).check();
    await page.keyboard.press("Escape");
    await expect(page.locator(".tutorial-info-box")).toHaveCount(0);
    expect(await page.evaluate(() => window.api.mcp.status())).toEqual(live);
    await page.locator(".mcp-indicator").click();
    await settings.getByRole("button", { name: "Stop sharing" }).click();
    await expect(settings.getByRole("button", { name: "Start sharing" })).toBeVisible();
    await settings.getByRole("button", { name: "Done", exact: true }).click();
    expect(await app.evaluate(() => Reflect.get(globalThis, "tourClipboardWrites"))).toBe(0);
    await requestProjectClose(harness);
    await expect(page.locator(".welcome-screen")).toBeVisible();
    expect((await readFile(file)).equals(before)).toBe(true);
    expect(harness.pageErrors).toEqual([]);
  } finally {
    await stopPortableEditor(harness);
    await rm(root, { recursive: true, force: true });
  }
});

async function startTopic(page: Page, name: string) {
  const picker = lesson(page, "branch-choice");
  await picker.getByRole("button", { name, exact: true }).click();
}

async function finishSample(page: Page) {
  const ids = ["mcp-intro", "mcp-access", "mcp-browser", "mcp-review", "mcp-components"];
  for (const id of ids) {
    await expect(lesson(page, id)).toBeVisible();
    await page.keyboard.press("ArrowRight");
  }
  await lesson(page, "mcp-stop").getByRole("button", { name: "Finish" }).click();
  await expect(page.locator(".tutorial-info-box")).toHaveCount(0);
}

test("explore all editor lessons, change topic and replay without resetting startup preferences", async ({}, info) => {
  test.setTimeout(180000);
  const root = await mkdtemp(path.join(os.tmpdir(), "amagon-basics-"));
  const { harness, page, file } = await welcome(root);
  try {
    const before = await readFile(file);
    await walkEditorTour(page);
    const picker = lesson(page, "branch-choice");
    await expect(picker).toBeVisible();
    await page.keyboard.press("ArrowRight");
    await expect(picker).toBeVisible();
    await page.screenshot({ path: info.outputPath("editor-topics.png"), scale: "css", animations: "disabled" });
    await startTopic(page, "Web Media Search");
    await lesson(page, "web-media-intro").getByRole("button", { name: "Back" }).click();
    await startTopic(page, "Publish Your Site");
    await lesson(page, "publish-intro").getByRole("button", { name: "Back" }).click();
    await startTopic(page, "What’s new in 2.0");
    await expect(lesson(page, "mcp-intro")).toContainText("1 of 6");
    await finishSample(page);
    await checkViewShortcuts(page);

    const settings = page.locator(".settings-dialog");
    const general = page.getByTitle("Global Settings", { exact: true });
    await page.getByTitle("Toggle Theme", { exact: true }).click();
    await general.click();
    const startup = settings.getByLabel("Show Tutorial on Startup");
    await expect(startup).not.toBeChecked();
    await settings.getByRole("button", { name: "Tutorial topics" }).scrollIntoViewIfNeeded();
    await page.screenshot({ path: info.outputPath("tutorial-shortcuts.png"), scale: "css", animations: "disabled" });
    await settings.getByRole("button", { name: "Tutorial topics" }).click();
    await expect(picker.getByRole("button", { name: "What’s new in 2.0" })).toContainText("Completed");
    await expect(picker.getByRole("button", { name: "Web Media Search" })).toBeFocused();
    await picker.getByRole("button", { name: "Finish tutorial" }).click();
    await general.click();
    await startup.check();
    await settings.getByLabel("Show Restart Tutorial Button").uncheck();
    await expect(page.getByRole("button", { name: "Restart tutorial", exact: true })).toHaveCount(0);
    await settings.getByRole("button", { name: "What’s new in 2.0" }).click();
    await expect(lesson(page, "mcp-intro")).toBeVisible();
    await page.screenshot({ path: info.outputPath("alternate-theme.png"), scale: "css", animations: "disabled" });
    await page.keyboard.press("Control+z");
    await finishSample(page);
    await general.click();
    await expect(startup).toBeChecked();
    await expect(settings.getByLabel("Show Restart Tutorial Button")).not.toBeChecked();
    await settings.getByRole("button", { name: "Restart Tutorial", exact: true }).click();
    await expect(lesson(page, "welcome")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.locator(".tutorial-info-box")).toHaveCount(0);
    await requestProjectClose(harness);
    await page.getByRole("button", { name: "Tutorials", exact: true }).click();
    await startTopic(page, "Getting started");
    await next(page, "start-project");
    const recent = lesson(page, "welcome-recents");
    await expect(recent).toBeVisible();
    await page.getByTitle("List view").click();
    await expect(page.getByTitle("List view")).toHaveAttribute("aria-pressed", "true");
    await next(page, "welcome-recents");
    await next(page, "welcome-mode");
    await lesson(page, "welcome-settings").getByRole("button", { name: "Finish", exact: true }).click();
    await expect(page.locator(".tutorial-info-box")).toHaveCount(0);
    await page.getByRole("button", { name: /Settings.*Global preferences/ }).click();
    await expect(settings.getByRole("button", { name: "Restart Tutorial", exact: true })).toBeDisabled();
    await expect(settings.getByRole("button", { name: "Tutorial topics" })).toHaveCount(0);
    await settings.getByRole("button", { name: "What’s new in 2.0" }).click();
    await expect(lesson(page, "mcp-intro").getByRole("button", { name: "Back" })).toBeDisabled();
    await finishSample(page);
    await expect(page.locator(".welcome-screen")).toBeVisible();
    expect((await readFile(file)).equals(before)).toBe(true);
    expect(harness.pageErrors).toEqual([]);
  } finally {
    await stopPortableEditor(harness);
    await rm(root, { recursive: true, force: true });
  }
});

test("visit all three topics in one tour without credentials, importing or deploying", async ({}, info) => {
  test.setTimeout(180000);
  const root = await mkdtemp(path.join(os.tmpdir(), "amagon-topics-"));
  const { harness, page, file } = await welcome(root);
  try {
    const before = await readFile(file);
    await walkEditorTour(page);
    await startTopic(page, "Publish Your Site");
    await next(page, "publish-intro");
    await expect(lesson(page, "publish-open")).toBeVisible();
    await expect(page.locator('[data-tutorial="publish-btn"]')).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(lesson(page, "publish-provider")).toBeVisible();
    await expectDialogClear(page, ".publish-modal");
    await page.setViewportSize({ width: 375, height: 520 });
    await expectDialogClear(page, ".publish-modal");
    await page.locator(".publish-provider-card").first().click();
    await page.setViewportSize({ width: 1280, height: 850 });
    await lesson(page, "publish-credentials").getByRole("button", { name: "Back" }).click();
    await expect(lesson(page, "publish-provider")).toBeVisible();
    await page.keyboard.press("ArrowRight");
    await next(page, "publish-credentials");
    await next(page, "publish-validate");
    await expect(lesson(page, "completion")).toBeVisible();
    await page.screenshot({ path: info.outputPath("publish-finished.png"), scale: "css", animations: "disabled" });
    await lesson(page, "completion").getByRole("button", { name: "More topics" }).click();
    const picker = lesson(page, "branch-choice");
    await expect(picker.getByRole("button", { name: "Publish Your Site" })).toContainText("Completed");
    await expect(page.locator(".publish-modal")).toHaveCount(0);
    await startTopic(page, "Web Media Search");
    await next(page, "web-media-intro");
    await expect(lesson(page, "open-asset-manager")).toBeVisible();
    await page.locator('[data-tutorial="asset-manager-btn"]').click();
    const assetManager = page.locator(".asset-manager-modal");
    const webSearchStep = lesson(page, "asset-manager-web-search");
    await expect(webSearchStep).toBeVisible();
    await expectDialogClear(page, ".asset-manager-modal");
    // Leaving before finishing should dismiss Asset Manager without checking off the topic.
    await webSearchStep.getByRole("button", { name: "Back" }).click();
    await lesson(page, "open-asset-manager").getByRole("button", { name: "Back" }).click();
    await lesson(page, "web-media-intro").getByRole("button", { name: "Back" }).click();
    await expect(assetManager).toHaveCount(0);
    await expect(picker.getByRole("button", { name: "Web Media Search" })).not.toContainText("Completed");
    await startTopic(page, "Web Media Search");
    await next(page, "web-media-intro");
    await page.locator('[data-tutorial="asset-manager-btn"]').click();
    await expect(webSearchStep).toBeVisible();
    // Only the highlighted Web Search tab should advance this lesson.
    await assetManager.getByText("No assets in this project yet.", { exact: true }).click();
    await expect(webSearchStep).toBeVisible();
    await page.setViewportSize({ width: 375, height: 520 });
    await expectDialogClear(page, ".asset-manager-modal");
    await assetManager.getByRole("button", { name: "Web Search", exact: true }).click();
    await next(page, "media-search-key-check");
    for (const id of ["media-search-dog", "media-search-select"]) {
      await lesson(page, id).getByRole("button", { name: "Skip step" }).click();
    }
    await expect(lesson(page, "close-asset-manager")).toBeVisible();
    await expect(page.locator(".am-close-btn")).toBeFocused();
    await page.keyboard.press("Enter");
    await page.setViewportSize({ width: 1280, height: 850 });
    await lesson(page, "drag-carousel-widget").getByRole("button", { name: "Skip step" }).click();
    await lesson(page, "completion").getByRole("button", { name: "More topics" }).click();
    await expect(picker.getByRole("button", { name: "Web Media Search" })).toContainText("Completed");
    await expect(picker.getByRole("button", { name: "What’s new in 2.0" })).toBeFocused();
    await page.screenshot({ path: info.outputPath("continue-topics.png"), scale: "css", animations: "disabled" });
    await startTopic(page, "What’s new in 2.0");
    for (const id of ["mcp-intro", "mcp-access", "mcp-browser", "mcp-review", "mcp-components"]) await next(page, id);
    await expect(lesson(page, "mcp-stop").getByRole("button", { name: "More topics" })).toBeFocused();
    await page.keyboard.press("ArrowRight");
    await expect(picker.getByText("Completed")).toHaveCount(3);
    await expect(picker.getByRole("heading", { name: "All topics complete" })).toBeVisible();
    await expect(picker.getByRole("button", { name: "Finish tutorial" })).toBeFocused();
    await page.setViewportSize({ width: 375, height: 520 });
    await expectFits(page);
    await expect(picker.getByRole("button", { name: "Finish tutorial" })).toBeInViewport({ ratio: 1 });
    await page.screenshot({ path: info.outputPath("topics-narrow.png"), scale: "css", animations: "disabled" });
    await page.keyboard.press("Enter");
    await expect(page.locator(".tutorial-info-box")).toHaveCount(0);
    await requestProjectClose(harness);
    await expect(page.locator(".welcome-screen")).toBeVisible();
    expect((await readFile(file)).equals(before)).toBe(true);
    expect(harness.pageErrors).toEqual([]);
  } finally {
    await stopPortableEditor(harness);
    await rm(root, { recursive: true, force: true });
  }
});

test("hands-on editor steps detect real edits and the sample cannot undo an unsaved widget", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "amagon-practice-"));
  const { harness, page, file, dialog } = await welcome(root);
  try {
    const original = await readFile(file);
    await dialog.getByRole("button", { name: "Explore the editor" }).click();
    for (const id of ["welcome", "canvas-intro", "sidebar-pages", "page-context-menu", "sidebar-widgets"]) {
      await next(page, id);
    }
    await expect(lesson(page, "drag-widget")).toBeVisible();
    await page.getByPlaceholder("Search widgets...").fill("Button");
    const canvas = page.locator(".canvas-iframe");
    await page.locator('.widget-item[aria-label="Button"]').dragTo(canvas, { targetPosition: { x: 90, y: 182 } });
    const inserted = canvas.contentFrame().getByRole("button", { name: "Button", exact: true });
    await expect(inserted).toBeVisible();
    // A drop selects the widget automatically. Back lets us practice a manual selection.
    await lesson(page, "inspector").getByRole("button", { name: "Back" }).click();
    await expect(lesson(page, "canvas-select")).toBeVisible();
    await inserted.click();
    await expect(lesson(page, "inspector")).toBeVisible();
    await page.keyboard.press("Escape");
    await page.getByTitle("Global Settings", { exact: true }).click();
    await page.getByRole("button", { name: "What’s new in 2.0" }).click();
    await expect(lesson(page, "mcp-intro")).toBeVisible();
    await page.keyboard.press("Control+z");
    await page.keyboard.press("Control+k");
    await expect(page.locator(".command-palette-overlay")).toHaveCount(0);
    await expect(inserted).toBeVisible();
    await requestProjectClose(harness);
    await answerUnsavedChanges(page, "Cancel");
    await expect(lesson(page, "mcp-intro")).toBeVisible();
    await expect(inserted).toBeVisible();
    await requestProjectClose(harness);
    await answerUnsavedChanges(page, "Discard");
    await expect(page.locator(".welcome-screen")).toBeVisible();
    await expect(page.locator(".tutorial-info-box")).toHaveCount(0);
    expect((await readFile(file)).equals(original)).toBe(true);
    expect(harness.pageErrors).toEqual([]);
  } finally {
    await stopPortableEditor(harness);
    await rm(root, { recursive: true, force: true });
  }
});
