import { expect, test } from "@playwright/test";
import { lesson, walkEditorTour } from "../tutorialUi";

test("web editing needs no model setup and cannot share a project through MCP", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.goto("/");
  const create = page.getByRole("button", { name: /New Project/ });
  await expect(create).toBeEnabled();
  await create.click();
  await page.getByLabel("Project Name").fill("Offline Site");
  await page.getByRole("button", { name: "Create Project", exact: true }).click();
  await expect(page.locator("#html-editor-layout")).toBeVisible();
  const skip = page.getByRole("button", { name: "Skip for now" });
  if (await skip.isVisible()) await skip.click();
  await expect(page.getByPlaceholder("Search widgets...")).toBeVisible();
  await page.getByTitle("Global Settings", { exact: true }).click();
  const settings = page.locator(".settings-dialog");
  await expect(settings.getByRole("button", { name: "AI Assistant" })).toHaveCount(0);
  await expect(settings.getByRole("button", { name: "What’s new in 2.0" })).toHaveCount(0);
  await settings.getByRole("button", { name: "MCP Server" }).click();
  await expect(settings.getByRole("button", { name: "Take the MCP tour" })).toHaveCount(0);
  await expect(settings.getByText(/Open a project in the desktop app/)).toBeVisible();
  await expect(settings.getByRole("button", { name: "Start sharing" })).toHaveCount(0);
  expect(await page.evaluate(() => Boolean(window.api?.mcp))).toBe(false);
  await settings.getByRole("button", { name: "Done" }).click();
  await expect(page.locator(".mcp-indicator")).toHaveCount(0);
  // Canceling a project switch leaves the browser draft on the canvas.
  await page.getByPlaceholder("Search widgets...").fill("Button");
  await page.locator('.widget-item[aria-label="Button"]').dragTo(page.locator(".canvas-iframe"), { targetPosition: { x: 80, y: 200 } });
  const canvas = page.locator(".canvas-iframe").contentFrame();
  const button = canvas.getByRole("button", { name: "Button", exact: true });
  await expect(button).toBeVisible();
  await page.getByTitle("Open Project (Ctrl+O)").click();
  const prompt = page.getByRole("dialog", { name: "Save changes before closing?" });
  await prompt.getByRole("button", { name: "Cancel" }).click();
  await expect(prompt).toHaveCount(0);
  await expect(button).toBeVisible();
  expect(errors).toEqual([]);
});

test("browser onboarding ends after the editor lessons without offering desktop tools", async ({ page }) => {
  test.setTimeout(180000);
  await page.goto("/");
  await page.getByRole("button", { name: /New Project/ }).click();
  await page.getByLabel("Project Name").fill("Try the editor");
  await page.getByRole("button", { name: "Create Project", exact: true }).click();
  const welcome = page.getByRole("dialog", { name: "Welcome to Amagon 2.0" });
  await expect(welcome).toBeVisible();
  await expect(welcome.getByRole("button", { name: "What’s new in 2.0" })).toHaveCount(0);
  await walkEditorTour(page);
  await expect(lesson(page, "completion")).toContainText("desktop app");
  await lesson(page, "completion").getByRole("button", { name: "Finish" }).click();
  await expect(page.locator(".tutorial-info-box")).toHaveCount(0);
  await page.getByTitle("Global Settings", { exact: true }).click();
  await expect(page.getByLabel("Show Tutorial on Startup")).not.toBeChecked();
  await expect(page.getByRole("button", { name: "Restart Tutorial", exact: true })).toBeEnabled();
});
