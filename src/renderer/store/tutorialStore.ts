import {create} from 'zustand'
import type {ReactNode} from 'react'
import {useAppSettingsStore} from './appSettingsStore'
import {useEditorStore} from './editorStore'
import {useProjectStore} from './projectStore'
import type {Block, EditorLayout} from './types'

export type TutorialPlacement = 'top' | 'bottom' | 'left' | 'right'
export type TutorialPanel = 'pages' | 'widgets' | 'layers' | 'inspector' | 'canvas'

export type TutorialActionType =
    | 'click'
    | 'drag-to-canvas'
    | 'select-block'
    | 'change-viewport'
    | 'edit-property'
    | 'add-class'
    | 'add-event'
    | 'open-theme-editor'
    | 'change-theme-color'
    | 'preset-created'
    | 'open-create-preset-modal'
    | 'open-asset-manager-modal'
    | 'asset-manager-assets-increased'
    | 'asset-manager-closed'
    | 'open-publish-modal'
    | 'publish-provider-selected'
    | 'media-search-results-loaded'
    | 'none'

export interface TutorialAction {
    type: TutorialActionType
    targetValue?: string
}

export interface TutorialStep {
    id: string
    target: string | null
    /** Used when the normal control is hidden by a responsive breakpoint. */
    fallbackTarget?: string
    /** Reveal this part of the editor for the duration of the lesson. */
    panel?: TutorialPanel
    /** Highlight a control without inviting a project change or opening another dialog. */
    highlightOnly?: boolean
    additionalTargets?: string[]
    dynamicTarget?: string
    title: string
    body: string
    example?: ReactNode
    welcomeActions?: boolean
    optionalAction?: boolean
    placement: TutorialPlacement
    spotlightPadding?: number
    arrowDirection: TutorialPlacement | 'none'
    action: TutorialAction
    autoAdvance: boolean
    onEnter?: () => void
    onExit?: () => void
    choices?: TutorialChoice[]
    hideSkip?: boolean
    hidePrimaryAction?: boolean
}

export interface TutorialChoice {
    id: string
    label: string
    description: string
    icon?: ReactNode
    steps: TutorialStep[]
}

interface TutorialState {
    isActive: boolean
    currentStepIndex: number
    steps: TutorialStep[]
    hasCompletedTutorial: boolean
    isTutorialEnabled: boolean
    branch: {choice: TutorialChoice, pickerIndex: number | null} | null
    isActionCompleted: boolean
    rememberCompletion: boolean
    initialLayout: EditorLayout | null
}

interface TutorialActions {
    startTutorial: (tour: TutorialStep[] | TutorialChoice, options?: {rememberCompletion?: boolean}) => void
    nextStep: () => void
    prevStep: () => void
    skipTutorial: () => void
    completeTutorial: () => void
    setTutorialEnabled: (enabled: boolean) => void
    setTutorialCompleted: (completed: boolean) => void
    loadBranchSteps: (choice: TutorialChoice) => void
    returnToTopics: () => void
}

type TutorialStore = TutorialState & TutorialActions

function saveProgress({branch, currentStepIndex, steps}: TutorialState, finish = false) {
    const {completedTopicIds, saveSettings, setTutorialCompleted} = useAppSettingsStore.getState();
    if (branch && currentStepIndex === steps.length - 1 && !completedTopicIds.includes(branch.choice.id)) {
        // A final Finish can record both the topic and the startup preference in one write.
        void saveSettings({
            completedTopicIds: [...completedTopicIds, branch.choice.id],
            ...(finish && {tutorialCompleted: true})
        })
    } else if (finish) setTutorialCompleted(true)
}

export const useTutorialStore = create<TutorialStore>((set, get) => ({
    isActive: false,
    currentStepIndex: 0,
    steps: [],
    hasCompletedTutorial: false,
    isTutorialEnabled: true,
    branch: null,
    isActionCompleted: false,

    rememberCompletion: true,
    initialLayout: null,

    startTutorial: (tour, options) => {
        if (get().isActive) get().skipTutorial();
        const steps = Array.isArray(tour) ? tour : tour.steps;
        if (!steps.length) return;

        const initialLayout = useEditorStore.getState().editorLayout;
        steps[0].onEnter?.();
        set({
            isActive: true,
            initialLayout,
            rememberCompletion: options?.rememberCompletion ?? true,
            currentStepIndex: 0,
            steps,
            branch: Array.isArray(tour) ? null : {choice: tour, pickerIndex: null}
        });
        startActionListener(steps[0])
    },

    nextStep: () => {
        const {steps, currentStepIndex, branch} = get();
        if (!steps.length) return;

        if (currentStepIndex >= steps.length - 1) {
            if (branch?.pickerIndex != null) get().returnToTopics();
            else get().completeTutorial();
            return
        }
        steps[currentStepIndex]?.onExit?.();

        const nextIndex = currentStepIndex + 1;
        steps[nextIndex]?.onEnter?.();
        set({currentStepIndex: nextIndex});
        startActionListener(steps[nextIndex])
    },

    prevStep: () => {
        const {steps, currentStepIndex, branch} = get();
        if (!steps.length || currentStepIndex <= 0) return;

        const prevIndex = currentStepIndex - 1;
        if (prevIndex === branch?.pickerIndex) {
            get().returnToTopics();
            return
        }
        steps[currentStepIndex]?.onExit?.();
        steps[prevIndex]?.onEnter?.();
        set({currentStepIndex: prevIndex});
        // Revisiting an open dialog must not immediately push the user forward again.
        startActionListener(steps[prevIndex], true)
    },

    skipTutorial: () => {
        const {steps, currentStepIndex, initialLayout} = get();
        steps[currentStepIndex]?.onExit?.();
        clearActionListener();
        if (initialLayout && initialLayout !== 'standard' && useEditorStore.getState().editorLayout === 'standard') {
            useEditorStore.setState({editorLayout: initialLayout})
        }

        set({
            isActive: false,
            initialLayout: null,
            isActionCompleted: false,
            currentStepIndex: 0,
            steps: [],
            branch: null
        })
    },

    completeTutorial: () => {
        const {isActive, rememberCompletion} = get();
        if (!isActive) return;
        saveProgress(get(), rememberCompletion);
        get().skipTutorial();
        if (rememberCompletion) set({hasCompletedTutorial: true})
    },

    setTutorialEnabled: (enabled: boolean) => {
        set({isTutorialEnabled: enabled})
    },

    setTutorialCompleted: (completed: boolean) => {
        set({hasCompletedTutorial: completed})
    },

    loadBranchSteps: (choice) => {
        const {steps, currentStepIndex} = get();
        if (!steps[currentStepIndex]?.choices || !choice.steps.length) return;

        const start = currentStepIndex + 1;
        set({
            steps: [...steps.slice(0, start), ...choice.steps, ...steps.slice(start)],
            branch: {choice, pickerIndex: currentStepIndex}
        });
        get().nextStep()
    },

    returnToTopics: () => {
        const {steps, currentStepIndex, branch} = get();
        if (branch?.pickerIndex == null) return;
        const {choice, pickerIndex} = branch;
        const last = pickerIndex + choice.steps.length;
        saveProgress(get());
        steps[currentStepIndex]?.onExit?.();
        steps[pickerIndex].onEnter?.();
        // Remove only the inserted lessons, including when a topic is abandoned with Back.
        set({
            steps: [...steps.slice(0, pickerIndex + 1), ...steps.slice(last + 1)],
            currentStepIndex: pickerIndex,
            branch: null
        });
        startActionListener(steps[pickerIndex], true)
    }
}));

let actionListenerCleanup: (() => void) | null = null;

function clearActionListener(): void {
    if (actionListenerCleanup) {
        actionListenerCleanup();
        actionListenerCleanup = null
    }
}

function startActionListener(step?: TutorialStep, revisiting = false): void {
    clearActionListener();
    useTutorialStore.setState({isActionCompleted: false});
    if (!step || step.action.type === 'none') return;

    let handled = false;
    const maybeAdvance = (alreadyComplete = false) => {
        if (handled) return;
        handled = true;
        const state = useTutorialStore.getState();
        const currentStep = state.steps[state.currentStepIndex];
        if (!state.isActive || !currentStep || currentStep.id !== step.id) return;
        if (currentStep.autoAdvance && !(revisiting && alreadyComplete)) {
            state.nextStep()
        } else {
            useTutorialStore.setState({isActionCompleted: true})
        }
    };

    switch (step.action.type) {
        case 'drag-to-canvas': {
            const count = (blocks: Block[]): number =>
                blocks.reduce((sum, block) => sum + 1 + count(block.children), 0);
            const baseline = count(useEditorStore.getState().blocks);
            actionListenerCleanup = useEditorStore.subscribe((nextState, previous) => {
                if (nextState.blocks !== previous.blocks && count(nextState.blocks) > baseline) {
                    maybeAdvance()
                }
            });
            return
        }
        case 'select-block': {
            const baseline = useEditorStore.getState().selectedBlockId;
            actionListenerCleanup = useEditorStore.subscribe((nextState) => {
                if (nextState.selectedBlockId && nextState.selectedBlockId !== baseline) {
                    maybeAdvance()
                }
            });
            return
        }
        case 'change-viewport': {
            const baseline = useEditorStore.getState().viewportMode;
            const targetValue = step.action.targetValue;
            actionListenerCleanup = useEditorStore.subscribe((nextState) => {
                if (targetValue) {
                    if (nextState.viewportMode === targetValue) maybeAdvance();
                    return
                }
                if (nextState.viewportMode !== baseline) maybeAdvance()
            });
            return
        }
        case 'edit-property': {
            const baseline = useEditorStore.getState().blocks;
            actionListenerCleanup = useEditorStore.subscribe((nextState) => {
                if (nextState.blocks !== baseline) {
                    maybeAdvance()
                }
            });
            return
        }
        case 'click': {
            if (!step.target) return;
            const target = step.target;
            const tryAttach = (): boolean => {
                const element = document.querySelector(target);
                if (!element) return false;
                const handler = () => {
                    maybeAdvance()
                };
                element.addEventListener('click', handler, {once: true});
                actionListenerCleanup = () => element.removeEventListener('click', handler);
                return true
            };
            if (tryAttach()) return;
            // Target not in DOM yet (e.g. onEnter triggered a tab switch that hasn't rendered) — poll
            const pollId = window.setInterval(() => {
                if (tryAttach()) window.clearInterval(pollId)
            }, 100);
            actionListenerCleanup = () => window.clearInterval(pollId);
            return
        }
        case 'add-class': {
            const targetClass = step.action.targetValue?.trim();
            const hasClass = (): boolean => {
                const state = useEditorStore.getState();
                const selectedBlockId = state.selectedBlockId;
                if (!selectedBlockId) return false;
                const selectedBlock = state.getBlockById(selectedBlockId);
                if (!selectedBlock) return false;
                if (!targetClass) return selectedBlock.classes.length > 0;
                return selectedBlock.classes.includes(targetClass)
            };

            if (hasClass()) {
                maybeAdvance(true);
                return
            }

            actionListenerCleanup = useEditorStore.subscribe(() => {
                if (hasClass()) maybeAdvance()
            });
            return
        }
        case 'add-event': {
            const targetEvent = step.action.targetValue?.trim() || 'onclick';
            const hasEvent = (): boolean => {
                const state = useEditorStore.getState();
                const selectedBlockId = state.selectedBlockId;

                if (selectedBlockId) {
                    const selectedBlock = state.getBlockById(selectedBlockId);
                    const eventCode = selectedBlock?.events?.[targetEvent];
                    return typeof eventCode === 'string' && eventCode.trim().length > 0
                }

                return false
            };

            if (hasEvent()) {
                maybeAdvance(true);
                return
            }

            actionListenerCleanup = useEditorStore.subscribe(() => {
                if (hasEvent()) maybeAdvance()
            });
            return
        }
        case 'open-theme-editor': {
            const isThemeEditorOpen = () => !!document.querySelector('.theme-editor-dialog');
            if (isThemeEditorOpen()) {
                maybeAdvance(true);
                return
            }

            const intervalId = window.setInterval(() => {
                if (isThemeEditorOpen()) {
                    maybeAdvance()
                }
            }, 200);

            actionListenerCleanup = () => window.clearInterval(intervalId);
            return
        }
        case 'change-theme-color': {
            const baseline = {...useProjectStore.getState().settings?.theme?.colors};
            actionListenerCleanup = useProjectStore.subscribe((nextState) => {
                const nextColors = nextState.settings?.theme?.colors;
                if (!nextColors) return;
                const keys = Object.keys(nextColors) as (keyof typeof nextColors)[];
                if (keys.some((key) => nextColors[key] !== baseline[key])) {
                    maybeAdvance()
                }
            });
            return
        }
        case 'preset-created': {
            const baseline = useProjectStore.getState().customPresets.length;
            actionListenerCleanup = useProjectStore.subscribe((nextState) => {
                if (nextState.customPresets.length > baseline) {
                    maybeAdvance()
                }
            });
            return
        }
        case 'open-create-preset-modal': {
            const isOpen = () => !!document.querySelector('[data-tutorial="create-preset-dialog"]');
            if (isOpen()) {
                maybeAdvance(true);
                return
            }
            const intervalId = window.setInterval(() => {
                if (isOpen()) maybeAdvance()
            }, 200);
            actionListenerCleanup = () => window.clearInterval(intervalId);
            return
        }
        case 'open-asset-manager-modal': {
            const isOpen = () => !!document.querySelector('[data-tutorial="asset-manager-modal"]');
            if (isOpen()) {
                maybeAdvance(true);
                return
            }
            const intervalId = window.setInterval(() => {
                if (isOpen()) maybeAdvance()
            }, 200);
            actionListenerCleanup = () => window.clearInterval(intervalId);
            return
        }
        case 'asset-manager-assets-increased': {
            const getAssetCount = () => document.querySelectorAll('.am-asset-item').length;
            const baseline = getAssetCount();
            const intervalId = window.setInterval(() => {
                if (getAssetCount() > baseline) maybeAdvance()
            }, 200);
            actionListenerCleanup = () => window.clearInterval(intervalId);
            return
        }
        case 'asset-manager-closed': {
            const isClosed = () => !document.querySelector('[data-tutorial="asset-manager-modal"]');
            if (isClosed()) {
                maybeAdvance(true);
                return
            }
            const intervalId = window.setInterval(() => {
                if (isClosed()) maybeAdvance()
            }, 200);
            actionListenerCleanup = () => window.clearInterval(intervalId);
            return
        }
        case 'open-publish-modal': {
            const isOpen = () => !!document.querySelector('[data-tutorial="publish-modal"]');
            if (isOpen()) {
                maybeAdvance(true);
                return
            }
            const intervalId = window.setInterval(() => {
                if (isOpen()) maybeAdvance()
            }, 200);
            actionListenerCleanup = () => window.clearInterval(intervalId);
            return
        }
        case 'publish-provider-selected': {
            const isVisible = () => !!document.querySelector('[data-tutorial="publish-credentials"]');
            if (isVisible()) {
                maybeAdvance(true);
                return
            }
            const intervalId = window.setInterval(() => {
                if (isVisible()) maybeAdvance()
            }, 200);
            actionListenerCleanup = () => window.clearInterval(intervalId);
            return
        }
        case 'media-search-results-loaded': {
            const hasResults = () => document.querySelectorAll('[data-tutorial="media-search-result-item"]').length > 0;
            if (hasResults()) {
                maybeAdvance(true);
                return
            }

            const intervalId = window.setInterval(() => {
                if (hasResults()) maybeAdvance()
            }, 200);
            actionListenerCleanup = () => window.clearInterval(intervalId);
            return
        }
        default:
            return
    }
}
