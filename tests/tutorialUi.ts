import { expect, type Page } from "@playwright/test";

export function lesson(page: Page, id: string) {
  return page.locator(`.tutorial-info-box[aria-labelledby="tutorial-step-title-${id}"]`);
}

export async function checkViewShortcuts(page: Page) {
  const views = page.getByRole("group", { name: "Editor view" });
  const split = views.getByRole("button", { name: "Toggle code editor panel" });
  await page.keyboard.press("Control+e");
  await expect(split).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator(".export-footer")).toHaveCount(0);
  await page.keyboard.press("Control+e");
  await expect(split).toHaveAttribute("aria-pressed", "false");
  await page.keyboard.press("Control+Shift+e");
  await page.locator(".export-footer").getByRole("button", { name: "Close", exact: true }).click();
  await expect(split).toHaveAttribute("aria-pressed", "false");
}

export async function walkEditorTour(page: Page, alreadyStarted = false) {
  if (!alreadyStarted) await page.getByRole("button", { name: "Explore the editor" }).click();
  const ids = [
    "welcome", "canvas-intro", "sidebar-pages", "page-context-menu", "sidebar-widgets",
    "drag-widget", "canvas-select", "inspector", "sidebar-layers", "toolbar-code", "toolbar-save",
    "toolbar-export", "toolbar-viewport", "toolbar-motion-preview", "toolbar-undo-redo",
    "toolbar-layout", "toolbar-zoom", "keyboard-shortcuts",
  ];
  for (const id of ids) {
    const step = lesson(page, id);
    await expect(step).toBeVisible();
    if (id === "keyboard-shortcuts") {
      await step.getByRole("link", { name: "Open Keyboard Shortcuts" }).click();
      await expect(page.locator(".shortcuts-dialog")).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(page.locator(".shortcuts-dialog")).toHaveCount(0);
      await expect(step).toBeVisible();
    }
    const skip = id === "drag-widget" || id === "canvas-select";
    await step.getByRole("button", { name: skip ? "Skip step" : "Next", exact: true }).click();
  }
}
