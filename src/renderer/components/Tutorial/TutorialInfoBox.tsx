import {ChevronLeft, ChevronRight, X} from 'lucide-react'
import type {CSSProperties, KeyboardEvent} from 'react'
import {useEffect, useRef} from 'react'
import type {TutorialChoice, TutorialStep} from '../../store/tutorialStore'
import {useTutorialStore} from '../../store/tutorialStore'

export interface TutorialInfoBoxProps {
    step: TutorialStep
    currentIndex: number
    totalSteps: number
    onNext: () => void
    onBack: () => void
    onSkip: () => void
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
    const branchLabel = useTutorialStore((state) => state.branchLabel);
    const branchStartIndex = useTutorialStore((state) => state.branchStartIndex);
    const branchStepCount = useTutorialStore((state) => state.branchStepCount);

    const isInBranch = branchStartIndex !== null && currentIndex > branchStartIndex &&
        currentIndex <= branchStartIndex + branchStepCount;
    const position = isInBranch ? currentIndex - branchStartIndex : currentIndex + 1;
    const total = isInBranch ? branchStepCount : totalSteps;
    const isExample = !!step.example;

    const handleChoiceSelect = (choice: TutorialChoice) => {
        onChoiceSelect?.(choice);
        if (choice.steps.length > 0) {
            loadBranchSteps(choice.steps, choice.label)
        }
    };

    const handleDecline = () => {
        completeTutorial()
    };

    useEffect(() => {
        // On steps that require a real click, make the highlighted control
        // reachable with Enter. A disabled Next button cannot receive focus.
        const target = nextDisabled && step.target ? document.querySelector<HTMLElement>(step.target) : null;
        if (target instanceof HTMLButtonElement && !target.disabled) {
            target.focus();
            return
        }
        const firstChoice = dialogRef.current?.querySelector<HTMLElement>('.tutorial-choice-card');
        const primary = primaryActionRef.current;
        const focusTarget = primary && !primary.disabled ? primary : firstChoice ?? dialogRef.current;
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
        Step {position} of {total}. {step.title}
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
                    <span>Amagon 2.0 · MCP tour</span>
                    <span>{position} of {total}</span>
                </div>
            )}
            <div className="tutorial-lesson-content">
                <h3 id={`tutorial-step-title-${step.id}`} className="tutorial-title">{step.title}</h3>
                <p id={`tutorial-step-body-${step.id}`} className="tutorial-body"
                   dangerouslySetInnerHTML={{__html: step.body}}/>
                {step.example}
            </div>

            {isBranchChoice && step.choices ? (
                <div className="tutorial-choices" role="group" aria-label="Choose a tutorial path">
                    {step.choices.map((choice) => (
                        <button
                            key={choice.id}
                            type="button"
                            className="tutorial-choice-card"
                            onClick={() => handleChoiceSelect(choice)}
                            aria-label={choice.label}
                        >
                            {choice.icon && <span className="tutorial-choice-icon">{choice.icon}</span>}
                            <span className="tutorial-choice-label">{choice.label}</span>
                            <span className="tutorial-choice-description">{choice.description}</span>
                        </button>
                    ))}
                    <button
                        type="button"
                        className="tutorial-choice-decline"
                        onClick={handleDecline}
                    >
                        Finish tutorial
                    </button>
                </div>
            ) : (
                <>
                    {!isExample && <div className="tutorial-progress-row">
            <span className="tutorial-step-counter">
              {isInBranch
                  ? `${position} of ${total}${branchLabel ? ` — ${branchLabel}` : ''}`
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

                    <div className="tutorial-actions">
                        <button type="button" className="tutorial-btn tutorial-btn-secondary" onClick={onBack}
                                disabled={isFirstStep}>
                            <ChevronLeft size={14}/>
                            Back
                        </button>
                        {!step.hidePrimaryAction && (
                            <button
                                type="button"
                                className="tutorial-btn tutorial-btn-primary"
                                onClick={onNext}
                                disabled={nextDisabled}
                                ref={primaryActionRef}
                            >
                                {isLastStep ? 'Finish' : step.optionalAction ? 'Skip step' : 'Next'}
                                <ChevronRight size={14}/>
                            </button>
                        )}
                        {!step.hideSkip && !isExample && !step.optionalAction && (
                            <button type="button" className="tutorial-btn tutorial-btn-ghost" onClick={onSkip}>
                                Skip tour
                            </button>
                        )}
                    </div>
                </>
            )}
        </div>
    )
}
