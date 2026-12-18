import { create } from "zustand";
import type { DirtyTransitionChoice } from "../../shared/projects/projectIpcContract";

interface Prompt {
  projectName: string;
  invalidPage?: string;
  answer(choice: DirtyTransitionChoice): void;
}

export const useUnsavedChangesPrompt = create<{ prompt: Prompt | null }>(() => ({ prompt: null }));

export function requestUnsavedChanges(projectName: string, invalidPage?: string): Promise<DirtyTransitionChoice> {
  if (useUnsavedChangesPrompt.getState().prompt) return Promise.resolve("cancel");
  return new Promise(resolve => {
    const answer = (choice: DirtyTransitionChoice) => {
      if (useUnsavedChangesPrompt.getState().prompt?.answer !== answer) return;
      useUnsavedChangesPrompt.setState({ prompt: null });
      resolve(choice);
    };
    useUnsavedChangesPrompt.setState({ prompt: { projectName, invalidPage, answer } });
  });
}
