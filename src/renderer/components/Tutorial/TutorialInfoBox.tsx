import {CheckCircle2, ChevronLeft, ChevronRight, Compass, X} from 'lucide-react'
import type {CSSProperties, KeyboardEvent} from 'react'
import {useEffect, useRef} from 'react'
import type {TutorialChoice, TutorialStep} from '../../store/tutorialStore'
import {useTutorialStore} from '../../store/tutorialStore'
import {useAppSettingsStore} from '../../store/appSettingsStore'

export interface TutorialInfoBoxProps {
    step: TutorialStep
    currentIndex: number
    totalSteps: number
    onNext: () => void
    onBack: () => void
    onSkip: () => void
    onStartEditorTour: () => void
    onDontShowAgain: () => void
    style: CSSProperties
    infoBoxRef?: (element: HTMLDivElement | null) => void
    nextDisabled?: boolean
    onChoiceSelect?: (choice: TutorialChoice) => void
}

export default function TutorialInfoBox({
                                            step,
                                            currentIndex,
                                            totalSteps,
                                            onNext,
                                            onBack,
                                            onSkip,
                                            onStartEditorTour,
                                            onDontShowAgain,
                                            style,
                                            infoBoxRef,
                                            nextDisabled = false,
                                            onChoiceSelect
                                        }: TutorialInfoBoxProps): JSX.Element {
    const isFirstStep = currentIndex === 0;
    const isLastStep = currentIndex === totalSteps - 1;
    const isCompletion = step.id === 'completion';
    const isBranchChoice = !!step.choices?.length;
    const dialogRef = useRef<HTMLDivElement | null>(null);
    const primaryActionRef = useRef<HTMLButtonElement | null>(null);
    const loadBranchSteps = useTutorialStore((state) => state.loadBranchSteps);
    const completeTutorial = useTutorialStore((state) => state.completeTutorial);
    const branch = useTutorialStore((state) => state.branch);
    const completed = useAppSettingsStore((state) => state.completedTopicIds);
    const nextTopic = step.choices?.find(choice => !completed.includes(choice.id));
    const allTopicsComplete = isBranchChoice && !nextTopic;
    const title = allTopicsComplete ? 'All topics complete' : step.title;
    const body = allTopicsComplete ? 'Replay a topic or finish the tutorial.' : step.body;
    const pickerIndex = branch?.pickerIndex;
    const isInBranch = branch && pickerIndex != null && currentIndex > pickerIndex &&
        currentIndex <= pickerIndex + branch.choice.steps.length;
    const position = isInBranch ? currentIndex - pickerIndex : currentIndex + 1;
    const total = isInBranch ? branch.choice.steps.length : totalSteps;
    const endOfTopic = isInBranch && isLastStep;
    const isExample = !!step.example;

    const handleChoiceSelect = (choice: TutorialChoice) => {
        onChoiceSelect?.(choice);
        if (choice.steps.length > 0) {
            loadBranchSteps(choice)
        }
    };

    useEffect(() => {
        // On steps that require a real click, make the highlighted control
        // reachable with Enter. A disabled Next button cannot receive focus.
        const target = nextDisabled && step.target ? document.querySelector<HTMLElement>(step.target) : null;
        if (target instanceof HTMLButtonElement && !target.disabled) {
            target.focus();
            return
        }
        const primary = primaryActionRef.current;
        const focusTarget = primary && !primary.disabled ? primary : dialogRef.current;
        focusTarget?.focus()
    }, [step, nextDisabled]);

    const getFocusableElements = () => {
        const root = dialogRef.current;
        if (!root) return [] as HTMLElement[];
        return Array.from(
            root.querySelectorAll<HTMLElement>(
                'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
            )
        ).filter((element) => !element.hasAttribute('disabled') && element.tabIndex >= 0)
    };

    const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
        if (event.key === 'Escape') {
            event.preventDefault();
            event.stopPropagation();
            onSkip();
            return
        }

        if (event.key !== 'Tab') return;

        const focusableElements = getFocusableElements();

        if (focusableElements.length === 0) {
            event.preventDefault();
            return
        }

        const activeElement = document.activeElement as HTMLElement | null;
        const currentFocusIndex = focusableElements.indexOf(activeElement ?? (document.body as HTMLElement));
        const nextIndex = event.shiftKey
            ? (currentFocusIndex <= 0 ? focusableElements.length - 1 : currentFocusIndex - 1)
            : (currentFocusIndex === -1 || currentFocusIndex === focusableElements.length - 1 ? 0 : currentFocusIndex + 1);

        if (currentFocusIndex === -1 || currentFocusIndex === 0 || currentFocusIndex === focusableElements.length - 1) {
            event.preventDefault();
            focusableElements[nextIndex]?.focus()
        }
    };

    return (
        <div
            ref={(element) => {
                dialogRef.current = element;
                infoBoxRef?.(element)
            }}
            className="tutorial-info-box"
            data-example={isExample || undefined}
            data-choices={isBranchChoice || undefined}
            role="dialog"
            aria-modal={!step.target}
            aria-labelledby={`tutorial-step-title-${step.id}`}
            aria-describedby={`tutorial-step-body-${step.id}`}
            style={style}
            tabIndex={-1}
            onKeyDown={handleKeyDown}
        >
      <span className="tutorial-sr-only" aria-live="polite" aria-atomic="true">
        {isBranchChoice ? title : `Step ${position} of ${total}. ${title}`}
      </span>
            {isCompletion && (
                <div className="tutorial-confetti" aria-hidden="true">
                    {Array.from({length: 8}).map((_, index) => (
                        <span key={`confetti-${index}`} className="tutorial-confetti-dot"/>
                    ))}
                </div>
            )}
            {!step.hideSkip && (
                <button type="button" className="tutorial-close" aria-label="Skip tutorial" onClick={onSkip}>
                    <X size={16}/>
                </button>
            )}

            {isExample && (
                <div className="tour-example-header" aria-hidden="true">
                    <span>What’s new in 2.0 · MCP Server</span>
                    <span>{position} of {total}</span>
                </div>
            )}
            <div className="tutorial-lesson-content">
                <h3 id={`tutorial-step-title-${step.id}`} className="tutorial-title">{title}</h3>
                <p id={`tutorial-step-body-${step.id}`} className="tutorial-body"
                   dangerouslySetInnerHTML={{__html: body}}/>
                {step.example}
            </div>

            {isBranchChoice && step.choices ? (
                <div className="tutorial-choices" role="group" aria-label="Choose a tutorial path">
                    {step.choices.map((choice) => (
                        <button
                            key={choice.id}
                            type="button"
                            className="tutorial-choice-card"
                            ref={choice === nextTopic ? primaryActionRef : undefined}
                            onClick={() => handleChoiceSelect(choice)}
                            aria-label={choice.label}
                            aria-describedby={`topic-description-${choice.id}`}
                        >
                            {choice.icon && <span className="tutorial-choice-icon">{choice.icon}</span>}
                            <span className="tutorial-choice-label">{choice.label}</span>
                            <span className="tutorial-choice-description" id={`topic-description-${choice.id}`}>
                                {choice.description}
                                {completed.includes(choice.id) && <span className="tutorial-choice-done">
                                    <CheckCircle2 size={14} aria-hidden/> Completed
                                </span>}
                            </span>
                        </button>
                    ))}
                    <button
                        type="button"
                        ref={allTopicsComplete ? primaryActionRef : undefined}
                        className={allTopicsComplete ? 'tutorial-btn tutorial-btn-primary' : 'tutorial-choice-decline'}
                        onClick={completeTutorial}
                    >
                        Finish tutorial
                    </button>
                </div>
            ) : (
                <>
                    {!isExample && <div className="tutorial-progress-row">
            <span className="tutorial-step-counter">
              {isInBranch
                  ? `${position} of ${total} — ${branch.choice.label}`
                  : `${currentIndex + 1} of ${totalSteps}`}
            </span>
                        <div className="tutorial-progress-dots" aria-hidden="true">
                            {Array.from({length: total}).map((_, index) => {
                                const activeIndex = position - 1;
                                return (
                                    <span
                                        key={`${step.id}-dot-${index}`}
                                        className={`tutorial-progress-dot ${
                                            index < activeIndex ? 'is-complete' : index === activeIndex ? 'is-current' : ''
                                        }`}
                                    />
                                )
                            })}
                        </div>
                    </div>}

                    <div className="tutorial-actions" data-end-of-topic={endOfTopic || undefined}>
                        {step.welcomeActions ? (
                            <button type="button" className="tutorial-btn tutorial-btn-secondary" onClick={onStartEditorTour}>
                                <Compass size={15} aria-hidden/> Explore the editor
                            </button>
                        ) : <button type="button" className="tutorial-btn tutorial-btn-secondary" onClick={onBack}
                                disabled={isFirstStep}>
                            <ChevronLeft size={14}/>
                            Back
                        </button>}
                        {endOfTopic && (
                            <button type="button" className="tutorial-btn tutorial-btn-ghost" onClick={completeTutorial}>
                                Finish
                            </button>
                        )}
                        {!step.hidePrimaryAction && (
                            <button
                                type="button"
                                className="tutorial-btn tutorial-btn-primary"
                                onClick={onNext}
                                disabled={nextDisabled}
                                ref={primaryActionRef}
                            >
                                {endOfTopic ? 'More topics' : isLastStep ? 'Finish' : step.optionalAction ? 'Skip step' : 'Next'}
                                <ChevronRight size={14}/>
                            </button>
                        )}
                        {!step.hideSkip && !isExample && !step.optionalAction && !endOfTopic && (
                            <button type="button" className="tutorial-btn tutorial-btn-ghost" onClick={onSkip}>
                                Skip tour
                            </button>
                        )}
                    </div>
                    {step.welcomeActions && <div className="tour-welcome-options">
                        <button type="button" className="tutorial-btn tutorial-btn-ghost" onClick={onDontShowAgain}>Don’t show again</button>
                        <button type="button" className="tutorial-btn tutorial-btn-ghost" onClick={onSkip}>Skip for now</button>
                    </div>}
                </>
            )}
        </div>
    )
}
