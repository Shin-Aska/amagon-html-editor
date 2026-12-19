import { expect, type Page } from "@playwright/test";
import type {
  DurableProjectData,
  ProjectCloseRequest,
  ProjectCloseResult,
  ProjectOpenRecentRequest,
  ProjectSession,
  ProjectSessionResult,
  RecentProjectId,
} from "../../src/shared/projects/projectIpcContract";
import type { AmagonHarness } from "./electronHarness";
import { MENU_ACTION_CHANNEL } from "../../src/shared/menuContract";
import { queueNativeDialogs } from "./electronHarness";
import { discardProjectTransition, initialProjectTransition, openRecentRequest, saveRequest } from "./projectTransitionRequests";

const projectUiStepTimeoutMs = 15_000;

type ProjectUiRequest = {
  readonly harness: AmagonHarness;
  readonly filePath: string;
};

type NewProjectUiRequest = ProjectUiRequest & {
  readonly name: string;
};

type MediaUiRequest = {
  readonly harness: AmagonHarness;
  readonly filePaths: readonly string[];
  readonly kind: "image" | "video";
};

type SaveBridgeRequest = {
  readonly session: ProjectSession;
  readonly rendererGeneration: number;
  readonly snapshot: DurableProjectData;
};

export const unsavedChangesDialog = (page: Page) =>
  page.getByRole("dialog", { name: "Save changes before closing?", exact: true });

export async function answerUnsavedChanges(page: Page, choice: "Save" | "Discard" | "Cancel") {
  const dialog = unsavedChangesDialog(page);
  await expect(dialog).toHaveCount(1);
  await expect(dialog.getByRole("button")).toHaveText(["Discard", "Cancel", "Save"]);
  await dialog.getByRole("button", { name: choice, exact: true }).click();
}

export const settleEditor = async (harness: AmagonHarness): Promise<void> => {
  await expect(harness.page.locator("#html-editor-layout")).toBeVisible();
  const onboarding = harness.page.getByRole("button", { name: "Skip for now" });
  if (await onboarding.isVisible()) await onboarding.click();
  await expect(harness.page.getByText("Loading...", { exact: true })).toHaveCount(0);
};

export const createProjectThroughUi = async (request: NewProjectUiRequest): Promise<void> => {
  await queueNativeDialogs(request.harness.app, { saves: [request.filePath] });
  const newProject = request.harness.page.getByRole("button", { name: /New Project/u });
  await expect(newProject).toBeVisible({ timeout: projectUiStepTimeoutMs });
  await newProject.click({ timeout: projectUiStepTimeoutMs });
  await request.harness.page.getByLabel("Project Name").fill(request.name);
  await request.harness.page.getByRole("button", { name: "Create Project" }).click();
  await settleEditor(request.harness);
};

export const setLibraryPreviewModeThroughUi = async (page: Page, mode: "live" | "classic"): Promise<void> => {
  await page.getByTitle("Global Settings", { exact: true }).click();
  const settings = page.locator(".settings-dialog");
  await settings.getByLabel("Preview mode", { exact: true }).selectOption(mode);
  await expect(settings.getByLabel("Preview mode", { exact: true })).toHaveValue(mode);
  await settings.getByRole("button", { name: "Done", exact: true }).click();
};

export const openProjectThroughUi = async (request: ProjectUiRequest): Promise<void> => {
  await queueNativeDialogs(request.harness.app, { opens: [[request.filePath]] });
  // firstWindow() and reload() can resolve before React mounts the welcome screen.
  await expect(request.harness.page.locator('#html-editor-layout').or(
    request.harness.page.getByRole('button', { name: /Open Project/u }),
  )).toBeVisible();
  const welcomeOpen = request.harness.page.getByRole("button", { name: /Open Project/u });
  if (await welcomeOpen.isVisible()) await welcomeOpen.click();
  else await request.harness.page.keyboard.press("Control+O");
  await settleEditor(request.harness);
};

export async function requestProjectClose(harness: AmagonHarness): Promise<void> {
  await harness.app.evaluate(({ BrowserWindow }, request) => {
    const window = BrowserWindow.getAllWindows().find(
      candidate => candidate.webContents.getURL() === request.pageUrl,
    );
    if (!window) throw new TypeError(`no Electron window found for ${request.pageUrl}`);
    window.webContents.send(request.channel, "close-project");
  }, { pageUrl: harness.page.url(), channel: MENU_ACTION_CHANNEL });
}

export const closeProjectThroughUi = async (harness: AmagonHarness): Promise<void> => {
  // The archive can be committed before its renderer acknowledgement finishes.
  await expect(harness.page.getByRole("button", { name: "Save project", exact: true })).toBeEnabled();
  await requestProjectClose(harness);
  const welcome = harness.page.locator(".welcome-screen");
  const prompt = unsavedChangesDialog(harness.page);
  await expect(welcome.or(prompt)).toBeVisible({ timeout: projectUiStepTimeoutMs });
  if (await prompt.isVisible()) await answerUnsavedChanges(harness.page, "Discard");
  await expect(welcome).toBeVisible({ timeout: projectUiStepTimeoutMs });
};

export const openRecentThroughBridge = async (
  page: Page,
  recentId: RecentProjectId,
  session: ProjectSession | null,
): Promise<ProjectSessionResult> => {
  const request: ProjectOpenRecentRequest = openRecentRequest(recentId, session);
  return page.evaluate((input) => window.api.project.openRecent(input), request);
};

export const loadProjectThroughBridge = async (
  page: Page,
  session: ProjectSession | null,
): Promise<ProjectSessionResult> => page.evaluate(
  (input) => window.api.project.load(input),
  session === null ? initialProjectTransition() : discardProjectTransition(session),
);

export const saveProjectThroughBridge = async (
  page: Page,
  request: SaveBridgeRequest,
): Promise<ProjectSessionResult> => page.evaluate(
  (input) => window.api.project.save(input),
  saveRequest(request.session, request.rendererGeneration, request.snapshot),
);

export const saveProjectAsThroughBridge = async (
  page: Page,
  request: SaveBridgeRequest,
): Promise<ProjectSessionResult> => page.evaluate(
  (input) => window.api.project.saveAs(input),
  saveRequest(request.session, request.rendererGeneration, request.snapshot),
);

export const closeProjectThroughBridge = async (
  page: Page,
  session: ProjectSession,
  dirtyChoice: "cancel" | "discard",
): Promise<ProjectCloseResult> => {
  const request: ProjectCloseRequest = {
    expectedSessionId: session.sessionId,
    rendererGeneration: session.committedRendererGeneration,
    workspaceGeneration: session.committedWorkspaceGeneration,
    snapshot: null,
    dirtyChoice,
  };
  return page.evaluate((input) => window.api.project.close(input), request);
};

export const materializeCurrentSession = async (harness: AmagonHarness): Promise<ProjectSession> => {
  const recents = await harness.page.evaluate(() => window.api.project.getRecent());
  if (!recents.success || recents.projects[0] === undefined) throw new TypeError("active recent missing");
  await closeProjectThroughUi(harness);
  const opened = await openRecentThroughBridge(harness.page, recents.projects[0].id, null);
  if (!opened.success) throw new TypeError("active session could not be materialized");
  return opened.session;
};

export const importMediaThroughUi = async (request: MediaUiRequest): Promise<void> => {
  await queueNativeDialogs(request.harness.app, { opens: [request.filePaths] });
  await request.harness.page.getByTitle("Asset Manager").click();
  await expect(request.harness.page.getByRole("heading", { name: "Asset Manager" })).toBeVisible();
  const addMedia = request.harness.page.getByRole("button", { name: "+ Add Media" });
  await expect(addMedia).toBeEnabled();
  await addMedia.click();
  const mediaKind = request.harness.page.getByRole("button", {
    name: request.kind === "image" ? "Add Images" : "Add Video",
  });
  await expect(mediaKind).toBeVisible();
  await mediaKind.click();
  for (const filePath of request.filePaths) {
    await expect(request.harness.page.getByTitle(filePath.split(/[\\/]/u).at(-1) ?? filePath)).toBeVisible();
  }
  await request.harness.page.locator(".am-close-btn").click();
  await expect(request.harness.page.getByRole("heading", { name: "Asset Manager" })).toHaveCount(0);
};

export const importFontThroughUi = async (request: ProjectUiRequest): Promise<void> => {
  await queueNativeDialogs(request.harness.app, { opens: [[request.filePath]] });
  await request.harness.page.getByTitle("Theme Editor").click();
  await request.harness.page.getByRole("button", { name: "Typography", exact: true }).click();
  await request.harness.page.getByRole("button", { name: /Import Font File/u }).click();
  await expect(request.harness.page.getByText(/Imported 1 font file/u)).toBeVisible();
  await request.harness.page.locator(".theme-editor-dialog").getByRole("button", { name: "Close", exact: true }).click();
};
