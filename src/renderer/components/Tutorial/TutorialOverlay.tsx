import {useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState} from 'react'
import {createPortal} from 'react-dom'
import SpotlightMask from './SpotlightMask'
import TutorialArrow from './TutorialArrow'
import TutorialInfoBox from './TutorialInfoBox'
import {useEditorStore} from '../../store/editorStore'
import {type TutorialStep, useTutorialStore} from '../../store/tutorialStore'
import {interactionGuards, padRect, placeLesson, type SpotlightRect} from './tutorialPlacement'
import './Tutorial.css'

interface TutorialOverlayProps {
    queryElement?: (selector: string) => Element | null
    onStartEditorTour: () => void
    onDontShowAgain: () => void
}

interface TargetResolution {
    element: Element
    rect: SpotlightRect
}

const defaultQueryElement = (selector: string): Element | null => document.querySelector(selector);
const viewportSize = () => ({width: window.innerWidth, height: window.innerHeight})

function areRectsEqual(a: SpotlightRect | null, b: SpotlightRect | null): boolean {
    if (a === b) return true;
    if (!a || !b) return false;
    return a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height
}

function areRectListsEqual(a: SpotlightRect[], b: SpotlightRect[]): boolean {
    if (a === b) return true;
    if (a.length !== b.length) return false;

    for (let index = 0; index < a.length; index += 1) {
        if (!areRectsEqual(a[index], b[index])) return false
    }

    return true
}

function isOutOfViewport(rect: SpotlightRect): boolean {
    return rect.y + rect.height <= 0 || rect.y >= window.innerHeight || rect.x + rect.width <= 0 || rect.x >= window.innerWidth
}

function findElementInWindow(selector: string, rootWindow: Window | null): Element | null {
    if (!rootWindow) return null;

    const directMatch = rootWindow.document.querySelector(selector);
    if (directMatch) return directMatch;

    const frames = Array.from(rootWindow.document.querySelectorAll('iframe'));
    for (const frame of frames) {
        try {
            const childWindow = frame.contentWindow;
            if (!childWindow || !frame.contentDocument) continue;
            const childMatch = findElementInWindow(selector, childWindow);
            if (childMatch) return childMatch
        } catch {
            // Ignore cross-origin frames and continue searching.
        }
    }

    return null
}

function resolveElementRect(element: Element): SpotlightRect {
    const baseRect = element.getBoundingClientRect();
    let currentRect = {
        x: baseRect.x,
        y: baseRect.y,
        width: baseRect.width,
        height: baseRect.height
    };

    let currentWindow: Window | null = element.ownerDocument?.defaultView ?? null;
    while (currentWindow && currentWindow !== window) {
        const frameElement = currentWindow.frameElement as HTMLIFrameElement | null;
        if (!frameElement) break;

        const frameRect = frameElement.getBoundingClientRect();
        const widthScale = frameRect.width / (frameElement.offsetWidth || frameElement.clientWidth || frameRect.width || 1);
        const heightScale = frameRect.height / (frameElement.offsetHeight || frameElement.clientHeight || frameRect.height || 1);

        currentRect = {
            x: frameRect.left + currentRect.x * widthScale,
            y: frameRect.top + currentRect.y * heightScale,
            width: currentRect.width * widthScale,
            height: currentRect.height * heightScale
        };

        currentWindow = currentWindow.parent
    }

    return currentRect
}

function resolveTarget(selector: string, queryElement: (selector: string) => Element | null): TargetResolution | null {
    const element = queryElement(selector) ?? findElementInWindow(selector, window);
    if (!element) return null
    const rect = resolveElementRect(element)
    return rect.width > 0 && rect.height > 0 ? {element, rect} : null
}

function resolveStep(step: TutorialStep, query: (selector: string) => Element | null) {
    for (const selector of [step.dynamicTarget, step.target, step.fallbackTarget]) {
        if (!selector) continue
        const target = resolveTarget(selector, query)
        if (target) return target
    }
    return null
}

export default function TutorialOverlay({queryElement = defaultQueryElement, onStartEditorTour, onDontShowAgain}: TutorialOverlayProps): JSX.Element | null {
    const isActive = useTutorialStore((s) => s.isActive);
    const currentStepIndex = useTutorialStore((s) => s.currentStepIndex);
    const steps = useTutorialStore((s) => s.steps);
    const nextStep = useTutorialStore((s) => s.nextStep);
    const prevStep = useTutorialStore((s) => s.prevStep);
    const skipTutorial = useTutorialStore((s) => s.skipTutorial);
    const isActionCompleted = useTutorialStore((s) => s.isActionCompleted);
    const editorLayout = useEditorStore((s) => s.editorLayout);
    const dragging = useEditorStore((s) => s.isDragging);

    const infoBoxElementRef = useRef<HTMLDivElement | null>(null);
    const revealedTarget = useRef<Element | null>(null)
    const lastNavDirectionRef = useRef<'forward' | 'backward' | null>(null);

    const [targetRect, setTargetRect] = useState<SpotlightRect | null>(null);
    const [dialogRect, setDialogRect] = useState<SpotlightRect | null>(null)
    const [additionalTargetRects, setAdditionalTargetRects] = useState<SpotlightRect[]>([]);
    const [box, setBox] = useState({width: 320, height: 190})
    const [viewport, setViewport] = useState(viewportSize)

    const handleNext = useCallback(() => {
        lastNavDirectionRef.current = 'forward';
        nextStep()
    }, [nextStep]);

    const handleBack = useCallback(() => {
        lastNavDirectionRef.current = 'backward';
        prevStep()
    }, [prevStep]);

    const step = steps[currentStepIndex];
    const insideDialog = !!step?.target && !!dialogRect
    const docked = insideDialog ? viewport.width < 940 : !!step?.panel && viewport.width <= 800
    const cutouts = useMemo(() => step?.target && targetRect
        ? [targetRect, ...additionalTargetRects].map(rect => padRect(rect, step.spotlightPadding ?? 8, viewport))
        : [], [targetRect, additionalTargetRects, step, viewport])
    const position = targetRect && step?.target && !docked
        ? placeLesson(targetRect, dialogRect ? [dialogRect] : additionalTargetRects, step.placement, box, viewport) : null

    const recalculate = useCallback(() => {
        if (!isActive || !step) return;

        const resolvedTarget = step.target && resolveStep(step, queryElement)
        if (!resolvedTarget) {
            revealedTarget.current = null
            setDialogRect(null)
            setTargetRect((previousRect) => (previousRect === null ? previousRect : null));
            setAdditionalTargetRects((previousRects) => (previousRects.length === 0 ? previousRects : []));
            return
        }

        const {element} = resolvedTarget;
        let elementRect = resolvedTarget.rect;
        // A page or search field may be inside the viewport but clipped by a
        // scrolled library. Reveal it on entry, then respect scrolling within it.
        if (revealedTarget.current !== element || isOutOfViewport(elementRect)) {
            revealedTarget.current = element
            element.scrollIntoView?.({behavior: 'instant', block: 'nearest', inline: 'nearest'})
            elementRect = resolveElementRect(element)
        }
        const dialog = element.closest('[data-tutorial="asset-manager-modal"], [data-tutorial="publish-modal"]')
        const bounds = dialog ? resolveElementRect(dialog) : null
        setDialogRect(previous => areRectsEqual(previous, bounds) ? previous : bounds)

        const resolvedAdditionalRects = (step.additionalTargets ?? [])
            .map((selector) => resolveTarget(selector, queryElement))
            .filter((resolved): resolved is TargetResolution => resolved !== null)
            .map((resolved) => resolved.rect);

        setTargetRect((previousRect) => (areRectsEqual(previousRect, elementRect) ? previousRect : elementRect));
        setAdditionalTargetRects((previousRects) => (
            areRectListsEqual(previousRects, resolvedAdditionalRects) ? previousRects : resolvedAdditionalRects
        ));
    }, [isActive, queryElement, step]);

    useEffect(() => {
        if (!isActive || !step?.target || targetRect) return;

        if (resolveStep(step, queryElement)) return;
        // Opening a sidebar or dialog renders its target on a later frame.
        // Cancel the timer on navigation so it cannot skip an unrelated lesson.
        const timer = window.setTimeout(() => {
            if (!resolveStep(step, queryElement)) {
                if (lastNavDirectionRef.current === 'backward') prevStep();
                else nextStep()
            }
        }, 700);
        return () => window.clearTimeout(timer)
    }, [isActive, step, targetRect, queryElement, nextStep, prevStep]);

    useLayoutEffect(() => {
        if (docked) document.body.dataset.tutorialDock = 'true'
        if (insideDialog) document.body.dataset.tutorialDialog = 'true'
        const element = infoBoxElementRef.current
        const measure = () => {
            const size = viewportSize()
            setViewport(prev => prev.width === size.width && prev.height === size.height ? prev : size)
            if (!element) return
            const width = element.offsetWidth, height = element.offsetHeight
            setBox(prev => prev.width === width && prev.height === height ? prev : {width, height})
            recalculate()
        }
        measure()
        const observer = new ResizeObserver(measure)
        // Docked lessons have a fixed CSS height. Measuring the newly docked
        // card again during the panel resize can restart resize delivery.
        if (element && step?.target && !docked) observer.observe(element)
        window.addEventListener('resize', measure)
        return () => {
            delete document.body.dataset.tutorialDock
            delete document.body.dataset.tutorialDialog
            observer.disconnect()
            window.removeEventListener('resize', measure)
        }
    }, [recalculate, step, editorLayout, docked, dragging, insideDialog])

    useEffect(() => {
        if (isActive) {
            document.body.dataset.tutorialActive = 'true'
        } else {
            delete document.body.dataset.tutorialActive
        }
        return () => {
            delete document.body.dataset.tutorialActive
        }
    }, [isActive]);

    useEffect(() => {
        if (!isActive || !step?.target) return;

        const handleScroll = () => recalculate();

        window.addEventListener('scroll', handleScroll, true);

        const intervalId = window.setInterval(() => {
            recalculate()
        }, 250);

        return () => {
            window.removeEventListener('scroll', handleScroll, true);
            window.clearInterval(intervalId)
        }
    }, [isActive, recalculate, step?.target]);

    useEffect(() => {
        if (!isActive) return;

        const handleKeyDown = (event: KeyboardEvent) => {
            if (event.defaultPrevented || event.altKey || event.metaKey || event.ctrlKey) return;
            if (event.key !== 'Escape' && event.target instanceof Element &&
                event.target.closest('input, select, textarea, [contenteditable="true"], [role="textbox"]')) return;
            if (event.key === 'Escape') {
                event.preventDefault();
                skipTutorial()
            }

            if (event.key === 'ArrowLeft') {
                event.preventDefault();
                handleBack()
            }

            if (event.key === 'ArrowRight' && !step?.choices && (step?.action.type === 'none' || step?.optionalAction || isActionCompleted)) {
                event.preventDefault();
                handleNext()
            }
        };

        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown)
    }, [isActive, handleNext, handleBack, skipTutorial, step, isActionCompleted]);

    if (!isActive || !step || (dragging && step.action.type === 'drag-to-canvas')) return null;

    const guards = interactionGuards(step.highlightOnly ? [] : cutouts, viewport)

    const overlay = (
        <>
            <div className="tutorial-overlay" data-step={step.id}>
                {guards.map(({x, y, width, height}, index) => (
                    <div key={index} className="tutorial-interaction-guard" aria-hidden="true"
                         style={{left: x, top: y, width, height}}/>
                ))}
                <SpotlightMask cutouts={cutouts} viewport={viewport}/>
            </div>

            {position && <TutorialArrow direction={position.direction} style={position.arrow}/>}

            <TutorialInfoBox
                key={step.id}
                step={step}
                currentIndex={currentStepIndex}
                totalSteps={steps.length}
                onNext={handleNext}
                onBack={handleBack}
                onSkip={skipTutorial}
                onStartEditorTour={onStartEditorTour}
                onDontShowAgain={onDontShowAgain}
                style={docked ? {} : position ? {left: position.left, top: position.top}
                    : {left: "50%", top: "50%", translate: "-50% -50%"}}
                infoBoxRef={(element) => {
                    infoBoxElementRef.current = element
                }}
                nextDisabled={step.action.type !== 'none' && !isActionCompleted && !step.optionalAction}
            />
        </>
    );

    if (typeof document === 'undefined') {
        return overlay
    }

    return createPortal(overlay, document.body)
}
