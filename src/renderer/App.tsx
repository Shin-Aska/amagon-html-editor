import {useUnsavedChangesPrompt} from "./project/unsavedChangesPrompt";
import UnsavedChangesDialog from "./components/UnsavedChangesDialog/UnsavedChangesDialog";
import {useLegacyConversionPrompt} from "./project/legacyConversionPrompt";
import {lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState} from 'react'
import {Group as PanelGroup, Panel, Separator as PanelResizeHandle, useGroupRef} from 'react-resizable-panels'
import {
  DndContext,
  type DragCancelEvent,
  type DragEndEvent,
  DragOverlay,
  type DragStartEvent,
  PointerSensor,
  useSensor,
  useSensors
} from '@dnd-kit/core'
import Sidebar from './components/Sidebar/Sidebar'
import Canvas from './components/Canvas/Canvas'
import Inspector from './components/Inspector/Inspector'
import {AssetPickerVisibility} from './components/AssetManager/AssetPicker'
import Toolbar from './components/Toolbar/Toolbar'
import StatusBar from './components/StatusBar/StatusBar'
import DragOverlayManager, {type DropTargetHint} from './components/DragOverlayManager/DragOverlayManager'
import CommandPalette from './components/CommandPalette/CommandPalette'
import Toast from './components/Toast/Toast'
import BlockIcon from './components/BlockIcon/BlockIcon'
import {useEditorStore} from './store/editorStore'
import {useProjectStore} from './store/projectStore'
import {McpConnection} from './components/Mcp/McpConnection'
import {useToastStore} from './store/toastStore'
import {useAppSettingsStore} from './store/appSettingsStore'
import {useTutorialStore} from './store/tutorialStore'
import {useKeyboardShortcuts} from './hooks/useKeyboardShortcuts'
import type {Block} from './store/types'
import {createBlock} from './store/types'
import {createRegisteredBlock} from './editor/registeredBlock'
import {CanvasToolbar} from './components/Toolbar/CanvasToolbar'
import {useAppIcon} from './brand/Brand'
import WelcomeScreen from './components/WelcomeScreen/WelcomeScreen'
import NewProjectWizard from './components/NewProjectWizard/NewProjectWizard'
import ExportDialog from './components/ExportDialog/ExportDialog'
import {getApi} from './utils/api'
import {projectCommands, useProjectCommandState} from './project/projectCommands'
import KeyboardShortcutsHelp from './components/KeyboardShortcutsHelp/KeyboardShortcutsHelp'
import WelcomeTourDialog from './components/Tutorial/WelcomeTourDialog'
import TutorialOverlay from './components/Tutorial/TutorialOverlay'
import {getTutorialSteps, startMcpTour, whatsNewVersion} from './components/Tutorial/tutorialSteps'
import {OPEN_KEYBOARD_SHORTCUTS_EVENT} from './constants/tutorialEvents'
import {getTemplateByWidgetType, isTemplateWidgetType} from './templates/templateWidgets'

// Lazy load heavy components for performance
const LegacyProjectDialog = lazy(() => import("./components/LegacyProjectDialog/LegacyProjectDialog"));
const CodeEditor = lazy(() => import('./components/CodeEditor/CodeEditor'));
const AssetManager = lazy(() => import('./components/AssetManager/AssetManager'));
const ThemeEditor = lazy(() => import('./components/ThemeEditor/ThemeEditor'));
const PublishDialog = lazy(() => import('./components/PublishDialog/PublishDialog'));
const AboutAmagon = lazy(() => import('./components/AboutAmagon/AboutAmagon'));

// Loading fallback component
const DialogLoader = () => (
    <div style={{
        position: 'fixed',
        inset: 0,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: 'rgba(0,0,0,0.5)',
        zIndex: 9999
    }}>
        <div style={{padding: 20, background: 'var(--color-bg-secondary)', borderRadius: 8}}>
            Loading...
        </div>
    </div>
);

function App(): JSX.Element {
    useAppIcon();
    const legacyConversionRequest = useLegacyConversionPrompt(state => state.request);
    const api = getApi();
    const projectCommandState = useProjectCommandState();

    const showToast = useToastStore((s) => s.showToast);

    const [codeEditorOpen, setCodeEditorOpen] = useState(false);
    const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);
    const [showNewProject, setShowNewProject] = useState(false);
    const [showAssetManager, setShowAssetManager] = useState(false);
    const [assetPickerOpen, setAssetPickerOpen] = useState(false);
    const [showExport, setShowExport] = useState(false);
    const [showPublish, setShowPublish] = useState(false);
    const [showKeyboardShortcuts, setShowKeyboardShortcuts] = useState(false);
    const [showThemeEditor, setShowThemeEditor] = useState(false);
    const [showAbout, setShowAbout] = useState(false);
    const [showWelcomeTour, setShowWelcomeTour] = useState(false);

    const addBlock = useEditorStore((s) => s.addBlock);
    const selectBlock = useEditorStore((s) => s.selectBlock);
    const blocks = useEditorStore((s) => s.blocks);
    const isTypingCode = useEditorStore((s) => s.isTypingCode);
    const setIsDragging = useEditorStore((s) => s.setIsDragging);
    const chosenLayout = useEditorStore((s) => s.editorLayout);
    const setEditorLayout = useEditorStore((s) => s.setEditorLayout);
    const userBlocks = useProjectStore((s) => s.userBlocks);
    const isProjectLoaded = useProjectStore((s) => s.isProjectLoaded);
    const settingsLoaded = useAppSettingsStore((s) => s.loaded);
    const tutorialEnabled = useAppSettingsStore((s) => s.tutorialEnabled);
    const tutorialCompleted = useAppSettingsStore((s) => s.tutorialCompleted);
    const lastWhatsNewVersion = useAppSettingsStore((s) => s.lastWhatsNewVersion);
    const saveSettings = useAppSettingsStore((s) => s.saveSettings);
    const startTutorial = useTutorialStore((s) => s.startTutorial);
    const isTutorialActive = useTutorialStore((s) => s.isActive);
    const tutorialPanel = useTutorialStore(s => s.steps[s.currentStepIndex]?.panel)
    const editorLayout = tutorialPanel ? 'standard' : chosenLayout
    const choosingTopic = useTutorialStore(s => !!s.steps[s.currentStepIndex]?.choices);
    const syncTutorialEnabled = useTutorialStore((s) => s.setTutorialEnabled);
    const syncTutorialCompleted = useTutorialStore((s) => s.setTutorialCompleted);

    const prevProjectLoadedRef = useRef(false);
    const shouldEvaluateWelcomeRef = useRef(true);

    useEffect(() => {
        syncTutorialEnabled(tutorialEnabled)
    }, [syncTutorialEnabled, tutorialEnabled]);

    useEffect(() => {
        syncTutorialCompleted(tutorialCompleted)
    }, [syncTutorialCompleted, tutorialCompleted]);

    useEffect(() => {
        if (!isProjectLoaded) {
            shouldEvaluateWelcomeRef.current = true;
            if (prevProjectLoadedRef.current) useTutorialStore.getState().skipTutorial();
            setShowWelcomeTour(false)
        } else if (!prevProjectLoadedRef.current && isProjectLoaded) {
            shouldEvaluateWelcomeRef.current = true
        }

        prevProjectLoadedRef.current = isProjectLoaded
    }, [isProjectLoaded]);

    useEffect(() => {
        if (!isProjectLoaded || !settingsLoaded || !shouldEvaluateWelcomeRef.current) return;

        shouldEvaluateWelcomeRef.current = false;
        if (!tutorialEnabled) return;
        if (window.api?.mcp && lastWhatsNewVersion !== whatsNewVersion) {
            startMcpTour('startup')
        } else if (!tutorialCompleted) setShowWelcomeTour(true)
    }, [isProjectLoaded, settingsLoaded, tutorialEnabled, tutorialCompleted, lastWhatsNewVersion]);

    useEffect(() => {
        // A topic can leave its modal open when the user navigates back to the picker.
        if (choosingTopic || !isProjectLoaded) {
            setShowPublish(false);
            setShowAssetManager(false)
        }
    }, [choosingTopic, isProjectLoaded]);

    const handleStartWelcomeTour = useCallback(() => {
        setShowWelcomeTour(false);
        startTutorial(getTutorialSteps())
    }, [startTutorial]);

    const handleSkipWelcomeTour = useCallback(() => {
        setShowWelcomeTour(false)
    }, []);

    const handleDontShowTourAgain = useCallback(() => {
        void saveSettings({tutorialEnabled: false, tutorialCompleted: true});
        if (useTutorialStore.getState().isActive) useTutorialStore.getState().skipTutorial();
        setShowWelcomeTour(false)
    }, [saveSettings]);

    // Sync menu state with the main process based on project load status
    useEffect(() => {
        if (window.api && window.api.menu && window.api.menu.setProjectLoaded) {
            window.api.menu.setProjectLoaded(isProjectLoaded)
        }
    }, [isProjectLoaded, api]);

    const centerGroupRef = useGroupRef();
    const [compact, setCompact] = useState(() => window.innerWidth <= 800)
    const [drawer, setDrawer] = useState<'sidebar' | 'inspector' | null>(null)
    useEffect(() => {
        // Switching the inspector between panel and drawer unmounts its active
        // field. Let the picker resize independently until the user finishes.
        if (assetPickerOpen) return
        const measure = () => setCompact(window.innerWidth <= 800)
        measure()
        window.addEventListener('resize', measure)
        return () => window.removeEventListener('resize', measure)
    }, [assetPickerOpen])
    useEffect(() => setDrawer(null), [compact, chosenLayout, isProjectLoaded])
    const sideBySide = editorLayout === 'canvas-code' && !compact;
    const previousCanvasLayout = useRef<typeof editorLayout>('standard');
    useEffect(() => {
        if (chosenLayout !== 'code-focus') previousCanvasLayout.current = chosenLayout
    }, [chosenLayout]);

    const showEditingView = useCallback((view: 'canvas' | 'split' | 'code') => {
        setDrawer(null)
        if (view === 'code') {
            setEditorLayout('code-focus')
            return
        }
        const layout = editorLayout === 'code-focus' ? previousCanvasLayout.current : editorLayout
        const fullWidth = layout === 'canvas-code' || layout === 'canvas-only'
        const next = fullWidth ? (view === 'split' ? 'canvas-code' : 'canvas-only') : layout
        setCodeEditorOpen(view === 'split')
        if (next !== editorLayout) setEditorLayout(next)
    }, [editorLayout, setEditorLayout]);

    const handleToggleCodeEditor = useCallback(() => {
        const split = sideBySide || (editorLayout !== 'canvas-only' && editorLayout !== 'code-focus' && codeEditorOpen)
        showEditingView(split ? 'canvas' : 'split')
    }, [sideBySide, editorLayout, codeEditorOpen, showEditingView]);

    useEffect(() => {
        if (!sideBySide || !isProjectLoaded) return;
        const frame = requestAnimationFrame(() => {
            centerGroupRef.current?.setLayout({'panel-canvas': 50, 'panel-code': 50})
        });
        return () => cancelAnimationFrame(frame)
    }, [sideBySide, isProjectLoaded, centerGroupRef]);

    // Layouts dedicated to code open the editor automatically.
    useEffect(() => {
        if (editorLayout === 'code-focus' || editorLayout === 'canvas-code') {
            setCodeEditorOpen(true)
        }
    }, [editorLayout]);

    const sensors = useSensors(
        useSensor(PointerSensor, {
            activationConstraint: {distance: 6}
        })
    );

    // Handlers for keyboard shortcuts - direct API calls
    const handleNewProject = useCallback(() => {
        setShowNewProject(true)
    }, []);

    const ensureBackendReadyAndFlushEdits = useCallback(async (): Promise<boolean> => {
        const ua = typeof navigator !== 'undefined' ? navigator.userAgent || '' : '';
        const isElectron = /electron/i.test(ua);
        if (isElectron && !window.api) {
            showToast('Electron backend not available (window.api missing)', 'error');
            return false
        }

        const active = document.activeElement as HTMLElement | null;
        active?.blur?.();
        await new Promise((r) => setTimeout(r, 0));

        if (useEditorStore.getState().isTypingCode) {
            await new Promise((r) => setTimeout(r, 900))
        }
        return true
    }, [showToast]);

    const handleSave = useCallback(async () => {
        const ok = await ensureBackendReadyAndFlushEdits();
        if (!ok) return;
        await projectCommands.save()
    }, [ensureBackendReadyAndFlushEdits]);

    const handleSaveAs = useCallback(async () => {
        const ok = await ensureBackendReadyAndFlushEdits();
        if (!ok) return;
        await projectCommands.saveAs()
    }, [ensureBackendReadyAndFlushEdits]);

    const handleLoad = useCallback(async () => {
        await projectCommands.openProject()
    }, []);

    const handleExport = useCallback(() => {
        setShowExport(true)
    }, []);

    const getLayoutPanels = useCallback((layout: typeof editorLayout) => {
        const sidebar = layout === 'standard' || layout === 'no-inspector';
        const inspector = layout === 'standard' || layout === 'no-sidebar' || layout === 'zen';
        return {sidebar, inspector}
    }, []);

    const layoutFromPanels = useCallback(
        (sidebar: boolean, inspector: boolean): typeof editorLayout => {
            if (sidebar && inspector) return 'standard';
            if (!sidebar && inspector) return 'no-sidebar';
            if (sidebar && !inspector) return 'no-inspector';
            return 'canvas-only'
        },
        []
    );

    const handleToggleSidebar = useCallback(() => {
        if (compact) {
            setDrawer(current => current === 'sidebar' ? null : 'sidebar')
            return
        }
        const {sidebar, inspector} = getLayoutPanels(editorLayout);
        setEditorLayout(layoutFromPanels(!sidebar, inspector))
    }, [compact, editorLayout, getLayoutPanels, layoutFromPanels, setEditorLayout]);

    const handleToggleInspector = useCallback(() => {
        if (compact) {
            setDrawer(current => current === 'inspector' ? null : 'inspector')
            return
        }
        const {sidebar, inspector} = getLayoutPanels(editorLayout);
        setEditorLayout(layoutFromPanels(sidebar, !inspector))
    }, [compact, editorLayout, getLayoutPanels, layoutFromPanels, setEditorLayout]);

    // Derived panel visibility from layout
    const panels = getLayoutPanels(editorLayout)
    // A lesson can reveal a drawer even if the viewport changes mid-tour.
    // Keep the user's own drawer choice separate so it returns when the tour ends.
    const visibleDrawer = !isTutorialActive ? drawer
        : tutorialPanel === 'inspector' ? 'inspector'
        : tutorialPanel && tutorialPanel !== 'canvas' ? 'sidebar' : null
    const showSidebar = compact ? visibleDrawer === 'sidebar' : panels.sidebar
    const showInspector = compact ? visibleDrawer === 'inspector' : panels.inspector
    const showCodeEditor = sideBySide || editorLayout === 'code-focus' || (editorLayout !== 'canvas-only' && codeEditorOpen);
    const showCanvas = editorLayout !== 'code-focus';  // Hide canvas in code-focus layout
    useKeyboardShortcuts({
        enabled: isProjectLoaded,
        onSave: handleSave,
        onSaveAs: handleSaveAs,
        onOpen: handleLoad,
        onExport: handleExport,
        onToggleCodeEditor: handleToggleCodeEditor,
        onToggleLeftPanel: handleToggleSidebar,
        onToggleRightPanel: handleToggleInspector,
        leftPanelOpen: showSidebar,
        rightPanelOpen: showInspector,
        codeEditorOpen: showCodeEditor,
        onNewProject: handleNewProject,
        onSetEditorLayout: setEditorLayout
    });

    // Command palette keyboard handler
    useEffect(() => {
        const handleKeyDown = (e: KeyboardEvent) => {
            if (!e.ctrlKey && !e.metaKey) return;
            if (useTutorialStore.getState().isActive || document.querySelector('dialog[open]')) return;
            if (e.key.toLowerCase() === 'k') {
                e.preventDefault();
                setCommandPaletteOpen(prev => !prev)
            }
            // Keyboard shortcuts help: Ctrl+?
            if (e.key === '?') {
                e.preventDefault();
                setShowKeyboardShortcuts(prev => !prev)
            }
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown)
    }, []);

    useEffect(() => {
        const handleOpenKeyboardShortcuts = () => {
            setShowKeyboardShortcuts(true)
        };

        window.addEventListener(OPEN_KEYBOARD_SHORTCUTS_EVENT, handleOpenKeyboardShortcuts);
        return () => window.removeEventListener(OPEN_KEYBOARD_SHORTCUTS_EVENT, handleOpenKeyboardShortcuts)
    }, []);

    // Electron menu action listener
    useEffect(() => {
        return api.menu.onAction((action: string) => {
            if (useUnsavedChangesPrompt.getState().prompt) return;
            // Native menu accelerators can bypass the renderer’s shortcut handler.
            // Closing still goes through the ordinary save/discard/cancel prompt.
            if (action !== 'close-project' && (useTutorialStore.getState().isActive || document.querySelector('.welcome-tour-dialog'))) return;
            switch (action) {
                case 'new-project':
                    handleNewProject();
                    break;
                case 'open-project':
                    handleLoad();
                    break;
                case 'close-project': {
                    void projectCommands.close();
                    break
                }
                case 'save':
                    handleSave();
                    break;
                case 'save-as':
                    handleSaveAs();
                    break;
                case 'export':
                    handleExport();
                    break;
                case 'publish':
                    setShowPublish(true);
                    break;
                case 'undo':
                    useEditorStore.getState().undo();
                    break;
                case 'redo':
                    useEditorStore.getState().redo();
                    break;
                case 'cut':
                case 'copy':
                case 'paste':
                case 'duplicate':
                case 'delete':
                    // These are handled by keyboard shortcuts via accelerators;
                    // dispatch a synthetic keydown so the existing handler picks them up
                    break;
                case 'toggle-sidebar':
                    handleToggleSidebar();
                    break;
                case 'toggle-inspector':
                    handleToggleInspector();
                    break;
                case 'toggle-code-editor':
                    handleToggleCodeEditor();
                    break;
                case 'command-palette':
                    setCommandPaletteOpen(prev => !prev);
                    break;
                case 'keyboard-shortcuts':
                    setShowKeyboardShortcuts(prev => !prev);
                    break;
                case 'about':
                    setShowAbout(true);
                    break
            }
        })
    }, [api, handleNewProject, handleLoad, handleSave, handleSaveAs, handleExport, handleToggleSidebar, handleToggleInspector, handleToggleCodeEditor]);

    const [activeWidget, setActiveWidget] = useState<{
        widgetType: string;
        label?: string;
        icon?: string
    } | null>(null);
    const [dropHint, setDropHint] = useState<DropTargetHint | null>(null);

    const findParentAndIndex = useCallback((tree: Block[], targetId: string): {
        parentId: string | null;
        index: number
    } | null => {
        const walk = (nodes: Block[], parentId: string | null): { parentId: string | null; index: number } | null => {
            for (let i = 0; i < nodes.length; i++) {
                const node = nodes[i];
                if (node.id === targetId) return {parentId, index: i};
                const found = walk(node.children, node.id);
                if (found) return found
            }
            return null
        };
        return walk(tree, null)
    }, []);

    // Helper to deep clone a block and regenerate IDs
    const cloneBlockWithNewIds = useCallback((block: Block): Block => {
        const newBlock = createBlock(block.type, {
            props: {...block.props},
            classes: [...block.classes],
            styles: {...block.styles},
            animation: block.animation ? {...block.animation} : undefined,
            hoverEffect: block.hoverEffect ? {...block.hoverEffect} : undefined,
            actionEffect: block.actionEffect ? {...block.actionEffect} : undefined,
            events: block.events ? {...block.events} : undefined,
            content: block.content,
            tag: block.tag,
            locked: block.locked
        });

        if (block.children) {
            newBlock.children = block.children.map(child => cloneBlockWithNewIds(child))
        }

        return newBlock
    }, []);

    const cloneBlocksWithFreshIds = useCallback((templateBlocks: Block[]): Block[] => {
        const cloneNode = (block: Block): Block => {
            const cloned = createBlock(block.type, {
                props: {...block.props},
                classes: [...block.classes],
                styles: {...block.styles},
                animation: block.animation ? {...block.animation} : undefined,
                hoverEffect: block.hoverEffect ? {...block.hoverEffect} : undefined,
                actionEffect: block.actionEffect ? {...block.actionEffect} : undefined,
                events: block.events ? {...block.events} : undefined,
                content: block.content,
                tag: block.tag,
                locked: block.locked
            });

            cloned.children = block.children.map(cloneNode);
            return cloned
        };

        return templateBlocks.map(cloneNode)
    }, []);

    const createBlockFromWidget = useCallback((widgetType: string): Block | null => {
        if (isTemplateWidgetType(widgetType)) {
            const template = getTemplateByWidgetType(widgetType);
            if (!template || template.type !== 'section') return null;

            const clonedBlocks = cloneBlocksWithFreshIds(template.blocks);
            if (clonedBlocks.length === 1) {
                return clonedBlocks[0]
            }

            const wrapper = createBlock('container', {
                props: {},
                classes: [],
                styles: {}
            });
            wrapper.children = clonedBlocks;
            return wrapper
        }

        // Check for User Block
        if (widgetType.startsWith('user:')) {
            const userBlockId = widgetType.replace('user:', '');
            const userBlock = userBlocks.find(ub => ub.id === userBlockId);
            if (!userBlock) return null;
            return cloneBlockWithNewIds(userBlock.content)
        }

        return createRegisteredBlock(widgetType)
    }, [cloneBlocksWithFreshIds, cloneBlockWithNewIds, userBlocks]);

    const onDragStart = useCallback((event: DragStartEvent) => {
        if (isTypingCode) return;
        setIsDragging(true);
        const data = event.active.data.current as unknown as {
            widgetType?: string;
            label?: string;
            icon?: string
        } | undefined;
        if (data?.widgetType) {
            setActiveWidget({widgetType: data.widgetType, label: data.label, icon: data.icon})
        }
    }, [isTypingCode, setIsDragging]);

    const onDragCancel = useCallback((_event: DragCancelEvent) => {
        setIsDragging(false);
        setActiveWidget(null);
        setDropHint(null)
    }, [setIsDragging]);

    const onDragEnd = useCallback(
        (_event: DragEndEvent) => {
            setIsDragging(false);
            if (!activeWidget?.widgetType) {
                setActiveWidget(null);
                setDropHint(null);
                return
            }

            const newBlock = createBlockFromWidget(activeWidget.widgetType);
            if (!newBlock) {
                setActiveWidget(null);
                setDropHint(null);
                return
            }

            let parentId: string | null = null;
            let index = -1;

            if (dropHint) {
                if (dropHint.mode === 'inside') {
                    parentId = dropHint.targetBlockId;
                    index = -1
                } else {
                    const loc = findParentAndIndex(blocks, dropHint.targetBlockId);
                    if (loc) {
                        parentId = loc.parentId;
                        index = dropHint.mode === 'before' ? loc.index : loc.index + 1
                    }
                }
            }

            addBlock(newBlock, parentId, index);
            selectBlock(newBlock.id);

            setActiveWidget(null);
            setDropHint(null)
        },
        [activeWidget?.widgetType, addBlock, blocks, createBlockFromWidget, dropHint, findParentAndIndex, selectBlock, setIsDragging]
    );

    const dragOverlayPreview = useMemo(() => {
        if (!activeWidget) return null;
        const iconString = typeof activeWidget.icon === 'string' ? activeWidget.icon.trim() : '';
        const previewIcon = iconString.startsWith('lucide:')
            ? <BlockIcon name={iconString.replace(/^lucide:/, '')}/>
            : activeWidget.widgetType.startsWith('user:')
                ? (iconString || <BlockIcon name="user-block"/>)
                : isTemplateWidgetType(activeWidget.widgetType)
                    ? <BlockIcon name="layout-template"/>
                : <BlockIcon name={activeWidget.widgetType}/>;

        return (
            <div className="widget-drag-preview">
                <div className="widget-drag-preview__icon">{previewIcon}</div>
                <div className="widget-drag-preview__label">{activeWidget.label ?? activeWidget.widgetType}</div>
            </div>
        )
    }, [activeWidget]);

    const renderEditorContent = () => {
        if (!isProjectLoaded) {
            return <WelcomeScreen/>
        }

        return (
            <DndContext sensors={sensors} onDragStart={onDragStart} onDragCancel={onDragCancel} onDragEnd={onDragEnd}>
                <div className="app-container">
                    <Toolbar
                        compact={compact}
                        leftPanelOpen={showSidebar}
                        rightPanelOpen={showInspector}
                        codeEditorOpen={showCodeEditor}
                        editorLayout={editorLayout}
                        onChangeView={showEditingView}
                        onToggleLeftPanel={handleToggleSidebar}
                        onToggleRightPanel={handleToggleInspector}
                        onToggleCodeEditor={handleToggleCodeEditor}
                        onSetEditorLayout={setEditorLayout}
                        onOpenThemeEditor={() => setShowThemeEditor(true)}
                        onOpenAssetManager={() => setShowAssetManager(true)}
                        onOpenPublish={() => setShowPublish(true)}
                    />
                    <PanelGroup
                        id="html-editor-layout"
                        orientation="horizontal"
                        className="editor-layout"
                        style={{display: 'flex', flex: 1, overflow: 'hidden'}}
                    >
                        {showSidebar && !compact && (
                            <>
                                <Panel
                                    defaultSize="17.5%"
                                    minSize="240px"
                                    maxSize="40%"
                                    className="panel panel-left"
                                    id="panel-left"
                                >
                                    <Sidebar/>
                                </Panel>
                                <PanelResizeHandle className="panel-resize-handle"/>
                            </>
                        )}

                        <Panel className="panel panel-center" id="panel-center" defaultSize="63.5%">
                            <PanelGroup id="html-editor-center" groupRef={centerGroupRef}
                                orientation={sideBySide ? 'horizontal' : 'vertical'}
                                className={sideBySide ? 'canvas-code-layout' : undefined}>
                                {showCanvas && (
                                    <Panel className="canvas-area" id="panel-canvas" defaultSize={sideBySide ? "50%" : "70%"} minSize={sideBySide ? "20%" : "10%"}>
                                        <div className="canvas-workspace">
                                            <CanvasToolbar/>
                                            <Canvas pausePreview={showWelcomeTour || isTutorialActive}/>
                                            <DragOverlayManager onDropTargetChange={setDropHint}/>
                                        </div>
                                    </Panel>
                                )}

                                {showCodeEditor && showCanvas && (
                                    <PanelResizeHandle aria-label="Resize canvas and code" className={sideBySide ? "panel-resize-handle" : "panel-resize-handle-horizontal"}/>
                                )}

                                {showCodeEditor && (
                                    <Panel
                                        defaultSize={sideBySide ? "50%" : "30%"}
                                        minSize={sideBySide ? "20%" : "10%"}
                                        maxSize={showCanvas ? "80%" : "100%"}
                                        className="code-editor-area"
                                        id="panel-code"
                                    >
                                        <Suspense fallback={<div style={{padding: 20}}>Loading editor...</div>}>
                                            <CodeEditor/>
                                        </Suspense>
                                    </Panel>
                                )}
                            </PanelGroup>
                        </Panel>

                        {showInspector && !compact && (
                            <>
                                <PanelResizeHandle className="panel-resize-handle"/>
                                <Panel
                                    defaultSize="19%"
                                    minSize="265px"
                                    maxSize="45%"
                                    className="panel panel-right"
                                    id="panel-right"
                                >
                                    <Inspector/>
                                </Panel>
                            </>
                        )}
                        {compact && visibleDrawer && (
                            <aside className={`editor-drawer drawer-${visibleDrawer}${activeWidget ? ' is-dragging' : ''}`}
                                   aria-label={visibleDrawer === 'sidebar' ? 'Sidebar' : 'Inspector'}
                                   onKeyDown={event => {
                                       // A lesson owns its drawer. Let Escape reach the tutorial.
                                       if (!isTutorialActive && event.key === 'Escape' && !event.defaultPrevented) {
                                           event.stopPropagation()
                                           setDrawer(null)
                                       }
                                   }}>
                                {visibleDrawer === 'sidebar' ? <Sidebar/> : <Inspector/>}
                            </aside>
                        )}
                    </PanelGroup>
                    <StatusBar/>
                </div>
                <DragOverlay dropAnimation={null}>{dragOverlayPreview}</DragOverlay>
            </DndContext>
        )
    };

    return (
        <>
            <AssetPickerVisibility.Provider value={setAssetPickerOpen}>
                {renderEditorContent()}
            </AssetPickerVisibility.Provider>

            <UnsavedChangesDialog/>
            {legacyConversionRequest && <Suspense fallback={<DialogLoader/>}><LegacyProjectDialog/></Suspense>}
            <McpConnection openExport={handleExport}/>
            <Toast/>

            {(projectCommandState.progress?.busy || projectCommandState.message?.tone === 'error') && (
                <div className="project-command-feedback">
                    {projectCommandState.progress?.busy && (
                        <div role="status" aria-live="polite" className="project-command-status">
                            {projectCommandState.progress.operation}: {projectCommandState.progress.phase}
                            {projectCommandState.progress.total === undefined
                                ? ''
                                : ` ${projectCommandState.progress.completed}/${projectCommandState.progress.total}`}
                        </div>
                    )}

                    {projectCommandState.message?.tone === 'error' && (
                        <div role="alert" className="project-command-error">
                            <strong>{projectCommandState.message.title}</strong>
                            <span>{projectCommandState.message.detail}</span>
                            {projectCommandState.message.locations.length > 0 && (
                                <ul>{projectCommandState.message.locations.map((location) => <li key={location}>{location}</li>)}</ul>
                            )}
                        </div>
                    )}
                </div>
            )}

            <WelcomeTourDialog
                open={showWelcomeTour}
                onStartTour={handleStartWelcomeTour}
                onStartMcpTour={window.api?.mcp ? () => {
                    setShowWelcomeTour(false);
                    startMcpTour('welcome')
                } : undefined}
                onSkipForNow={handleSkipWelcomeTour}
                onDontShowAgain={handleDontShowTourAgain}
            />

            {/* Help owns Escape while open. Remounting returns focus to the current lesson. */}
            {isTutorialActive && !showKeyboardShortcuts && <TutorialOverlay
                onStartEditorTour={handleStartWelcomeTour}
                onDontShowAgain={handleDontShowTourAgain}
            />}

            {commandPaletteOpen && (
                <CommandPalette
                    isOpen={commandPaletteOpen}
                    onClose={() => setCommandPaletteOpen(false)}
                    onNewProject={handleNewProject}
                    onOpen={handleLoad}
                    onSave={handleSave}
                    onExport={handleExport}
                    onToggleCodeEditor={handleToggleCodeEditor}
                    onToggleLeftPanel={handleToggleSidebar}
                    onToggleRightPanel={handleToggleInspector}
                />
            )}

            <Suspense fallback={<DialogLoader/>}>
                {showAssetManager && (
                    <AssetManager onClose={() => setShowAssetManager(false)}/>
                )}
            </Suspense>

            {showNewProject && <NewProjectWizard onClose={() => setShowNewProject(false)}/>}
            {showExport && <ExportDialog onClose={() => setShowExport(false)}/>}

            <Suspense fallback={<DialogLoader/>}>
                <PublishDialog open={showPublish} onClose={() => setShowPublish(false)}/>
            </Suspense>

            <KeyboardShortcutsHelp
                isOpen={showKeyboardShortcuts}
                onClose={() => setShowKeyboardShortcuts(false)}
            />

            <Suspense fallback={<DialogLoader/>}>
                {showThemeEditor && (
                    <ThemeEditor
                        isOpen={showThemeEditor}
                        onClose={() => setShowThemeEditor(false)}
                    />
                )}
            </Suspense>

            <Suspense fallback={<DialogLoader/>}>
                {showAbout && (
                    <AboutAmagon
                        isOpen={showAbout}
                        onClose={() => setShowAbout(false)}
                    />
                )}
            </Suspense>
        </>
    )
}

export default App
