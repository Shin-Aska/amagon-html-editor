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

export async function walkEditorTour(page: Page, {tryCodeView = false} = {}) {
  await page.getByRole("button", { name: "Explore the editor" }).click();
  const ids = [
    "welcome", "canvas-intro", "sidebar-pages", "page-context-menu", "sidebar-widgets",
    "drag-widget", "canvas-select", "inspector", "sidebar-layers", "toolbar-code", "project-actions",
    "toolbar-save", "toolbar-export", "toolbar-viewport", "toolbar-zoom", "page-preview", "app-mode",
    "page-color-scheme", "toolbar-motion-preview", "toolbar-undo-redo", "toolbar-layout", "keyboard-shortcuts",
  ];
  for (const id of ids) {
    const step = lesson(page, id);
    await expect(step).toBeVisible();
    if (id !== "welcome") await expect(page.locator(".tutorial-outline").first()).toBeInViewport();
    if (tryCodeView && id === "toolbar-code") {
      await page.getByRole("button", { name: "Code", exact: true }).click();
      await expect(page.locator("#panel-code")).toBeVisible();
      await expect(page.locator(".canvas-iframe")).toHaveCount(0);
    }
    if (tryCodeView && id === "toolbar-viewport") {
      await expect(page.locator('[data-tutorial="toolbar-viewport"]')).toBeVisible();
      await expect(page.locator(".canvas-iframe")).toBeVisible();
    }
    if (id === "page-preview") {
      await page.keyboard.press("Tab");
      await expect(page.getByRole("button", { name: "Preview", exact: true })).toBeFocused();
      await page.keyboard.press("Enter");
      const preview = page.getByRole("dialog", { name: "Page preview" });
      await expect(preview).toBeVisible();
      await preview.getByTitle("Preview mobile width").click();
      await page.keyboard.press("Escape");
      await expect(preview).toHaveCount(0);
      await expect(step).toBeVisible();
    }
    if (id === "app-mode") {
      const body = page.locator("body");
      const wasDark = await body.evaluate(el => el.classList.contains("dark"));
      const toggle = page.locator('[data-tutorial="app-mode"]:visible');
      await expect(step).toContainText("Prism");
      await expect(step).toContainText("Overprint");
      await toggle.click();
      await expect.poll(() => body.evaluate(el => el.classList.contains("dark"))).toBe(!wasDark);
      await toggle.click();
      await expect.poll(() => body.evaluate(el => el.classList.contains("dark"))).toBe(wasDark);
    }
    if (id === "keyboard-shortcuts") {
      await page.getByRole("button", { name: "Open keyboard shortcuts help" }).click();
      await expect(page.locator(".shortcuts-dialog")).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(page.locator(".shortcuts-dialog")).toHaveCount(0);
      await expect(step).toBeVisible();
    }
    const skip = id === "drag-widget" || id === "canvas-select";
    await step.getByRole("button", { name: skip ? "Skip step" : "Next", exact: true }).click();
  }
}
