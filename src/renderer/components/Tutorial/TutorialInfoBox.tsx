import {CheckCircle2, ChevronLeft, ChevronRight, X} from 'lucide-react'
import type {CSSProperties} from 'react'
import {useEffect, useRef} from 'react'
import {Brand} from '../../brand/Brand'
import {EditorTourOption} from './WelcomeTourDialog'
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
    const tourName = branch?.choice.label ?? (step.id.startsWith('welcome-') || step.id === 'start-project'
        ? 'Getting started' : 'Editor tour')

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

    useEffect(() => {
        // Keep Tab inside the lesson and its live controls. Native dialogs such
        // as Preview own their keyboard navigation until they close.
        const cycleFocus = (event: KeyboardEvent) => {
            const dialog = dialogRef.current
            if (!dialog || event.key !== 'Tab' || event.defaultPrevented || event.altKey ||
                event.ctrlKey || event.metaKey || document.querySelector('dialog[open]')) return

            const roots: HTMLElement[] = [dialog]
            if (step.target && !step.highlightOnly) {
                for (const selector of [step.target, ...(step.additionalTargets ?? [])]) {
                    const target = document.querySelector<HTMLElement>(selector)
                    if (target) roots.push(target)
                }
            }
            const selector = 'button, [href], input, select, textarea, [tabindex]'
            const controls = roots.flatMap(root => [
                root, ...root.querySelectorAll<HTMLElement>(selector),
            ]).filter(element => element.tabIndex >= 0 && !element.matches(':disabled, input[type="radio"]:not(:checked)') &&
                element.getClientRects().length > 0)
            if (controls.length === 0) return
            const index = controls.indexOf(document.activeElement as HTMLElement)
            const next = index < 0 ? 0 : (index + (event.shiftKey ? -1 : 1) + controls.length) % controls.length
            event.preventDefault()
            controls[next].focus()
        }
        window.addEventListener('keydown', cycleFocus)
        return () => window.removeEventListener('keydown', cycleFocus)
    }, [step])

    return (
        <div
            ref={(element) => {
                dialogRef.current = element;
                infoBoxRef?.(element)
            }}
            className="tutorial-info-box"
            data-example={isExample || undefined}
            data-intro={step.welcomeActions || undefined}
            data-choices={isBranchChoice || undefined}
            data-lesson={step.id}
            role="dialog"
            aria-modal={!step.target || !!step.highlightOnly}
            aria-labelledby={`tutorial-step-title-${step.id}`}
            aria-describedby={`tutorial-step-body-${step.id}`}
            style={style}
            tabIndex={-1}
        >
      <span className="tutorial-sr-only" aria-live="polite" aria-atomic="true">
        {isBranchChoice ? title : `Step ${position} of ${total}. ${title}`}
      </span>
            {!step.hideSkip && (
                <button type="button" className="tutorial-close" aria-label="Skip tutorial" onClick={onSkip}>
                    <X size={16}/>
                </button>
            )}

            {step.welcomeActions && <div className="tutorial-start">
                <Brand/>
                <div className="welcome-tour-options">
                    <EditorTourOption onStart={onStartEditorTour}/>
                </div>
            </div>}
            <div className="tutorial-heading" aria-hidden="true">
                {!step.welcomeActions && <Brand symbol/>}
                <span>{isBranchChoice ? 'Amagon 2' : tourName}</span>
                {!isBranchChoice && <span className="tutorial-step-counter">{position} of {total}</span>}
            </div>
            {!isBranchChoice && <div className="tutorial-progress" aria-hidden="true">
                <div style={{width: (position * 100 / total) + '%'}}/>
            </div>}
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
                            {choice.icon && <span className="tutorial-choice-icon" aria-hidden="true">{choice.icon}</span>}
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
                    <div className="tutorial-actions" data-end-of-topic={endOfTopic || undefined}>
                        {step.welcomeActions ? <>
                            <button type="button" className="tutorial-btn tutorial-btn-ghost" onClick={onDontShowAgain}>Don’t show again</button>
                            <button type="button" className="tutorial-btn tutorial-btn-ghost" onClick={onSkip}>Skip for now</button>
                        </> : <button type="button" className="tutorial-btn tutorial-btn-secondary" onClick={onBack}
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
                    </div>
                </>
            )}
        </div>
    )
}
