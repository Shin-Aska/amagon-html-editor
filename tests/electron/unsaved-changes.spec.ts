import { expect, test } from "@playwright/test";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { readArchivePaths } from "./archiveAssertions";
import { launchPortableEditor, stopPortableEditor } from "./portableEditorHarness";
import {
  answerUnsavedChanges, createProjectThroughUi, importMediaThroughUi, openProjectThroughUi,
  requestProjectClose, unsavedChangesDialog,
} from "./projectUi";

test("Close Project asks once, preserves canceled edits, and respects Save and Discard", async ({}, info) => {
  const root = await mkdtemp(path.join(os.tmpdir(), "amagon-close-project-"));
  const filePath = path.join(root, "Field Notes.amg");
  const harness = await launchPortableEditor(root);
  const { page } = harness;
  const browserPrompts: string[] = [];
  page.on("dialog", async dialog => {
    browserPrompts.push(dialog.message());
    await dialog.dismiss();
  });
  const welcome = page.locator(".welcome-screen");
  const prompt = unsavedChangesDialog(page);
  const save = page.getByRole("button", { name: "Save project", exact: true });
  const addImage = async (name: string) => {
    const file = path.join(root, name);
    await writeFile(file, Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=", "base64"));
    await importMediaThroughUi({ harness, filePaths: [file], kind: "image" });
  };

  try {
    await createProjectThroughUi({ harness, filePath, name: "Field Notes" });
    await addImage("cover.png");
    await requestProjectClose(harness);
    await expect(prompt).toContainText("Field Notes");
    await expect(prompt.getByRole("button", { name: "Save" })).toBeFocused();
    await page.screenshot({ path: info.outputPath("unsaved-project.png"), scale: "css" });

    // A second menu command must not stack another prompt or act on the project.
    await requestProjectClose(harness);
    await answerUnsavedChanges(page, "Cancel");
    await expect(prompt).toHaveCount(0);
    await expect(save).toBeEnabled();
    expect(await readArchivePaths(filePath)).not.toContain("assets/cover.png");

    await requestProjectClose(harness);
    await expect(prompt).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(prompt).toHaveCount(0);
    await expect(save).toBeEnabled();

    await requestProjectClose(harness);
    await answerUnsavedChanges(page, "Save");
    await expect(welcome).toBeVisible();
    expect(await readArchivePaths(filePath)).toContain("assets/cover.png");

    await openProjectThroughUi({ harness, filePath });
    await addImage("draft.png");
    await requestProjectClose(harness);
    await answerUnsavedChanges(page, "Discard");
    await expect(welcome).toBeVisible();
    expect(await readArchivePaths(filePath)).not.toContain("assets/draft.png");

    await openProjectThroughUi({ harness, filePath });
    await expect(save).toBeEnabled();
    await page.getByRole("button", { name: "Export project", exact: true }).click();
    await page.locator(".export-overlay").getByRole("button", { name: "Close", exact: true }).click();
    await expect(page.getByText("Saved", { exact: true })).toBeVisible();
    await requestProjectClose(harness);
    await expect(welcome).toBeVisible();
    await expect(prompt).toHaveCount(0);
    expect(browserPrompts).toEqual([]);
    expect(harness.pageErrors).toEqual([]);
  } finally {
    await stopPortableEditor(harness);
    await rm(root, { recursive: true, force: true });
  }
});

test("Close Project protects invalid HTML and includes the last edit before the debounce ends", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "amagon-close-code-"));
  const filePath = path.join(root, "Live Code.amg");
  const harness = await launchPortableEditor(root);
  const { page } = harness;
  const prompt = unsavedChangesDialog(page);
  const code = page.locator(".code-editor .monaco-editor .view-lines");
  const editAndClose = async (html: string) => {
    await code.click({ position: { x: 12, y: 9 } });
    await page.keyboard.press("Control+A");
    await page.keyboard.insertText(html);
    await requestProjectClose(harness);
    await expect(prompt).toBeVisible();
  };

  try {
    await createProjectThroughUi({ harness, filePath, name: "Live Code" });
    await page.getByRole("button", { name: "Change editor layout", exact: true }).click();
    await page.getByRole("menuitem", { name: "Canvas + Code", exact: true }).click();
    await expect(code).toBeVisible({ timeout: 60000 });

    await editAndClose("<h1>Broken</h1 typo>");
    await expect(prompt).toContainText("Fix the HTML errors");
    await expect(prompt.getByRole("button", { name: "Save" })).toBeDisabled();
    await expect(prompt.getByRole("button", { name: "Cancel" })).toBeFocused();
    await answerUnsavedChanges(page, "Cancel");
    await expect(code).toContainText("typo");

    await editAndClose("<h1>Last keystrokes</h1>");
    await answerUnsavedChanges(page, "Save");
    await expect(page.locator(".welcome-screen")).toBeVisible();
    await openProjectThroughUi({ harness, filePath });
    await expect(page.frameLocator(".canvas-iframe").getByRole("heading", { name: "Last keystrokes" })).toBeVisible();
    await requestProjectClose(harness);
    await expect(page.locator(".welcome-screen")).toBeVisible();
    expect(harness.pageErrors).toEqual([]);
  } finally {
    await stopPortableEditor(harness);
    await rm(root, { recursive: true, force: true });
  }
});
