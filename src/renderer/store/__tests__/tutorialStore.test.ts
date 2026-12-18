import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getTutorialSteps, tutorialSteps } from "../../components/Tutorial/tutorialSteps";
import { mcpSteps } from "../../components/Tutorial/branches/mcpTutorial";
import { useEditorStore } from "../editorStore";
import { useAppSettingsStore } from "../appSettingsStore";
import { useTutorialStore, type TutorialStep } from "../tutorialStore";
import { createBlock } from "../types";

const tour = useTutorialStore.getState;
const editor = useEditorStore.getState;
const current = () => tour().steps[tour().currentStepIndex];
const topic = tutorialSteps.find(s => s.id === "branch-choice")!;
const simple: TutorialStep = { ...mcpSteps[0], id: "plain", example: undefined };

beforeEach(() => {
  useEditorStore.setState(useEditorStore.getInitialState());
  useTutorialStore.setState(useTutorialStore.getInitialState());
  vi.spyOn(useAppSettingsStore.getState(), "setTutorialCompleted").mockImplementation(() => undefined);
});

afterEach(() => {
  tour().skipTutorial();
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
    tour().loadBranchSteps(mcpSteps, "MCP");
    expect(current().id).toBe("mcp-intro");
    tour().prevStep();
    expect(current()).toBe(topic);
    expect(tour()).toMatchObject({ branchLabel: "", branchStartIndex: null, branchStepCount: 0 });
    tour().loadBranchSteps([{ ...simple, id: "alternative" }], "Alternative");
    expect(tour().steps.map(step => step.id)).toEqual(["branch-choice", "alternative", "plain"]);
    tour().nextStep();
    expect(current()).toBe(simple);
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
