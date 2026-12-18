import { expect, type Page } from "@playwright/test";

export function lesson(page: Page, id: string) {
  return page.locator(`.tutorial-info-box[aria-labelledby="tutorial-step-title-${id}"]`);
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
