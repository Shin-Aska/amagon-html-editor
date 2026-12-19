import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getTutorialSteps, tutorialSteps } from "../../components/Tutorial/tutorialSteps";
import { mcpSteps } from "../../components/Tutorial/branches/mcpTutorial";
import { useEditorStore } from "../editorStore";
import { useAppSettingsStore } from "../appSettingsStore";
import { useTutorialStore, type TutorialStep } from "../tutorialStore";
import { createBlock } from "../types";

const tour = useTutorialStore.getState;
const settings = useAppSettingsStore.getState;
const editor = useEditorStore.getState;
const current = () => tour().steps[tour().currentStepIndex];
const topic = tutorialSteps.find(s => s.id === "branch-choice")!;
const simple: TutorialStep = { ...mcpSteps[0], id: "plain", example: undefined };

beforeEach(() => {
  useEditorStore.setState(useEditorStore.getInitialState());
  useTutorialStore.setState(useTutorialStore.getInitialState());
  useAppSettingsStore.setState(useAppSettingsStore.getInitialState());
  vi.stubGlobal("api", { app: { saveSettings: vi.fn(async () => ({ success: true })) } });
  vi.spyOn(useAppSettingsStore.getState(), "setTutorialCompleted").mockImplementation(() => undefined);
});

afterEach(() => {
  tour().skipTutorial();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("Amagon 2.0 tours", () => {
  it("uses desktop topics only when a desktop bridge is available", () => {
    expect(getTutorialSteps(true).at(-1)?.choices?.find(c => c.id === "mcp-server")?.steps).toBe(mcpSteps);
    expect(getTutorialSteps(false).at(-1)?.id).toBe("completion");
    expect(getTutorialSteps(false).some(step => step.choices)).toBe(false);
    for (const steps of [getTutorialSteps(true), getTutorialSteps(false), mcpSteps]) {
      expect(new Set(steps.map(s => s.id)).size).toBe(steps.length);
    }
    expect(mcpSteps.map(s => s.id)).toEqual([
      "mcp-intro", "mcp-access", "mcp-browser", "mcp-review", "mcp-components", "mcp-stop",
    ]);
    for (const step of mcpSteps) {
      expect(step).toMatchObject({ target: null, action: { type: "none" }, autoAdvance: false });
      expect(step.example).toBeDefined();
      expect(step.onEnter).toBeUndefined();
    }
  });

  it("drops an abandoned branch and preserves the rest of the tour", () => {
    tour().startTutorial([topic, simple]);
    tour().loadBranchSteps(topic.choices![0]);
    expect(current().id).toBe("mcp-intro");
    tour().prevStep();
    expect(current()).toBe(topic);
    expect(tour().branch).toBeNull();
    expect(settings().completedTopicIds).toEqual([]);
    tour().loadBranchSteps({ id: "alt", label: "Alternative", description: "", steps: [{ ...simple, id: "alternative" }] });
    expect(tour().steps.map(step => step.id)).toEqual(["branch-choice", "alternative", "plain"]);
    tour().nextStep();
    expect(current()).toBe(simple);
  });

  it("returns to the picker, tracking completed topics once without ending the editor tour", () => {
    vi.stubGlobal("matchMedia", () => ({ matches: false }));
    const [mcp, media, publish] = topic.choices!;
    tour().startTutorial([simple, topic]);
    tour().nextStep();
    for (const choice of [mcp, mcp, publish, media]) {
      tour().loadBranchSteps(choice);
      expect(tour().steps).toHaveLength(2 + choice.steps.length);
      // The close-asset-manager step advances itself if the modal is already closed.
      for (let i = 0; i < choice.steps.length && tour().branch; i++) tour().nextStep();
      expect(current()).toBe(topic);
      expect(tour().steps).toEqual([simple, topic]);
      expect(tour().branch).toBeNull();
      expect(settings().completedTopicIds).toContain(choice.id);
      expect(tour().isActive).toBe(true);
      expect(useAppSettingsStore.getState().setTutorialCompleted).not.toHaveBeenCalled();
    }
    expect(settings().completedTopicIds).toEqual([mcp.id, publish.id, media.id]);
    expect(window.api.app.saveSettings).toHaveBeenCalledTimes(3);
    tour().completeTutorial();
    expect(useAppSettingsStore.getState().setTutorialCompleted).toHaveBeenCalledExactlyOnceWith(true);
    tour().startTutorial([topic], { rememberCompletion: false });
    expect(settings().completedTopicIds).toHaveLength(3);
  });

  it("keeps finished topics available from a shortcut and leaves the startup setting alone", () => {
    const mcp = topic.choices![0];
    tour().startTutorial([topic], { rememberCompletion: false });
    tour().loadBranchSteps(mcp);
    for (const _ of mcp.steps.slice(1)) tour().nextStep();
    tour().completeTutorial();
    expect(tour()).toMatchObject({ isActive: false, branch: null });
    expect(settings()).toMatchObject({ completedTopicIds: [mcp.id], tutorialCompleted: false });
    expect(useAppSettingsStore.getState().setTutorialCompleted).not.toHaveBeenCalled();
  });

  it("saves a first-run topic with its startup preference in one write", () => {
    const mcp = topic.choices![0];
    tour().startTutorial([topic]);
    tour().loadBranchSteps(mcp);
    for (const _ of mcp.steps.slice(1)) tour().nextStep();
    tour().completeTutorial();
    expect(window.api.app.saveSettings).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ completedTopicIds: [mcp.id], tutorialCompleted: true }));
  });

  it("records a standalone topic without offering a picker or changing the startup preference", () => {
    const mcp = topic.choices![0];
    tour().startTutorial(mcp, { rememberCompletion: false });
    for (const _ of mcp.steps) tour().nextStep();
    expect(tour().isActive).toBe(false);
    expect(settings()).toMatchObject({ completedTopicIds: [mcp.id], tutorialCompleted: false });
  });

  it("leaves startup preferences alone on replay and runs each exit once", () => {
    const onExit = vi.fn();
    tour().startTutorial([{ ...simple, onExit }], { rememberCompletion: false });
    tour().nextStep();
    expect(onExit).toHaveBeenCalledTimes(1);
    expect(tour().isActive).toBe(false);
    expect(useAppSettingsStore.getState().setTutorialCompleted).not.toHaveBeenCalled();
    tour().startTutorial([{ ...simple, onExit }]);
    tour().startTutorial(mcpSteps);
    expect(onExit).toHaveBeenCalledTimes(2);
    for (const _ of mcpSteps) tour().nextStep();
    expect(useAppSettingsStore.getState().setTutorialCompleted).toHaveBeenCalledExactlyOnceWith(true);
  });

  it("restores the layout after the basics and never forces a layout for the sample", () => {
    useEditorStore.setState({ editorLayout: "canvas-only" });
    tour().startTutorial(tutorialSteps);
    expect(editor().editorLayout).toBe("standard");
    tour().skipTutorial();
    expect(editor().editorLayout).toBe("canvas-only");
    tour().startTutorial(mcpSteps);
    expect(editor().editorLayout).toBe("canvas-only");
  });

  it("allows Back past a step whose target dialog is already open", () => {
    const open: TutorialStep = {
      ...simple, id: "open", action: { type: "open-publish-modal" }, autoAdvance: true,
    };
    const modal = document.createElement("div");
    modal.dataset.tutorial = "publish-modal";
    document.body.appendChild(modal);
    try {
      tour().startTutorial([simple, open, mcpSteps[0]]);
      tour().nextStep();
      expect(current()).toBe(mcpSteps[0]);
      tour().prevStep();
      expect(current()).toBe(open);
      expect(tour().isActionCompleted).toBe(true);
      tour().prevStep();
      expect(current()).toBe(simple);
    } finally {
      modal.remove();
    }
  });

  it("still responds to a new selection after navigating back", () => {
    const heading = createBlock("heading");
    editor().loadPageBlocks([heading]);
    const select = tutorialSteps.find(s => s.id === "canvas-select")!;
    tour().startTutorial([select, simple]);
    tour().nextStep();
    tour().prevStep();
    editor().selectBlock(heading.id);
    expect(current()).toBe(simple);
  });

  it("recognizes a nested drag and unsubscribes when the step is skipped", () => {
    const row = createBlock("container");
    editor().loadPageBlocks([row]);
    const drag = { ...simple, action: { type: "drag-to-canvas" as const }, autoAdvance: true };
    tour().startTutorial([drag, mcpSteps[0]]);
    editor().addBlock(createBlock("heading"), row.id);
    expect(current()).toBe(mcpSteps[0]);
    tour().startTutorial([drag, mcpSteps[0]]);
    tour().skipTutorial();
    editor().addBlock(createBlock("heading"));
    expect(tour()).toMatchObject({ isActive: false, currentStepIndex: 0 });
  });
});
