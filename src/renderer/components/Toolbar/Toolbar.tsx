import {useEffect, useRef, useState} from 'react'
import {
    Check, ChevronDown, Clipboard, CodeXml, Copy, Download, FilePlus, FolderOpen, Image as ImageIcon,
    KeyRound, Layout, Monitor, PanelBottom, PanelLeft, PanelRight, Palette, Play, Redo2,
    Save, Scissors, Trash2, Undo2, Upload
} from 'lucide-react'
import {Brand} from '../../brand/Brand'
import {flushCodeEdits} from '../../utils/codeEditingSession'
import {WorkspaceActions} from './WorkspaceActions'
import {PagePreview} from './PagePreview'
import {getApi} from '../../utils/api'
import {projectCommands, useProjectCommandState} from '../../project/projectCommands'
import {useProjectStore} from '../../store/projectStore'
import {useEditorStore} from '../../store/editorStore'
import {useToastStore} from '../../store/toastStore'
import {cloneBlockTree} from '../../templates/templateFactories'
import type {EditorLayout} from '../../store/types'
import CredentialManager from '../CredentialManager/CredentialManager'
import NewProjectWizard from '../NewProjectWizard/NewProjectWizard'
import ExportDialog from '../ExportDialog/ExportDialog'
import SettingsDialog from '../SettingsDialog/SettingsDialog'
import {
    type GlobalSettingsTab,
    OPEN_GLOBAL_SETTINGS_EVENT,
    type OpenGlobalSettingsDetail
} from '../../utils/settingsNavigation'
import './Toolbar.css'

interface ToolbarProps {
    compact?: boolean
    leftPanelOpen: boolean
    rightPanelOpen: boolean
    codeEditorOpen: boolean
    editorLayout: EditorLayout
    onToggleLeftPanel: () => void
    onToggleRightPanel: () => void
    onToggleCodeEditor: () => void
    onSetEditorLayout: (layout: EditorLayout) => void
    onOpenThemeEditor: () => void
    onOpenAssetManager: () => void
    onOpenPublish: () => void
    onChangeView: (view: 'canvas' | 'code' | 'split') => void
}

const layouts: [EditorLayout, string][] = [
    ['standard', 'Standard'], ['no-sidebar', 'No Sidebar'], ['no-inspector', 'No Inspector'],
    ['canvas-only', 'Canvas Only'], ['code-focus', 'Code Focus'], ['canvas-code', 'Canvas + Code'], ['zen', 'Zen Mode'],
]

export default function Toolbar({
    compact = false, leftPanelOpen, rightPanelOpen, codeEditorOpen, editorLayout,
    onToggleLeftPanel, onToggleRightPanel, onToggleCodeEditor, onChangeView, onSetEditorLayout,
    onOpenThemeEditor, onOpenAssetManager, onOpenPublish,
}: ToolbarProps): JSX.Element {
    const api = getApi();
    const projectCommandState = useProjectCommandState();

    const showToast = useToastStore((s) => s.showToast);

    // Project Store
    const projectName = useProjectStore((s) => s.settings.name);
    const updateSettings = useProjectStore((s) => s.updateSettings);

    // Editor Store
    const selectedBlockId = useEditorStore((s) => s.selectedBlockId);

    const addBlock = useEditorStore((s) => s.addBlock);
    const removeBlock = useEditorStore((s) => s.removeBlock);
    const undo = useEditorStore((s) => s.undo);
    const redo = useEditorStore((s) => s.redo);
    const getBlockById = useEditorStore((s) => s.getBlockById);

    const [showCredentialManager, setShowCredentialManager] = useState(false);
    const [showSettings, setShowSettings] = useState(false);
    const [settingsInitialTab, setSettingsInitialTab] = useState<GlobalSettingsTab>('general');
    const [showNewProject, setShowNewProject] = useState(false);
    const [showExport, setShowExport] = useState(false);
    const [editingName, setEditingName] = useState(false);
    const [tempName, setTempName] = useState(projectName);
    const [showPreview, setShowPreview] = useState(false)
    const [menu, setMenu] = useState<'project' | 'layout' | null>(null)
    const projectToggle = useRef<HTMLButtonElement>(null)
    const layoutToggle = useRef<HTMLButtonElement>(null)
    const canUndo = useEditorStore(s => s.historyIndex > 0)
    const canRedo = useEditorStore(s => s.historyIndex < s.history.length - 1)
    const busy = projectCommandState.busy !== null
    const codeOnly = editorLayout === 'code-focus'

    useEffect(() => {
        if (!menu) return
        const close = (event: KeyboardEvent) => {
            if (event.key !== 'Escape') return
            event.stopPropagation()
            setMenu(null)
            const trigger = menu === 'project' ? projectToggle : layoutToggle
            trigger.current?.focus()
        }
        document.addEventListener('keydown', close, true)
        return () => document.removeEventListener('keydown', close, true)
    }, [menu])

    // Sync temp name when project name changes
    useEffect(() => {
        setTempName(projectName)
    }, [projectName]);

    useEffect(() => {
        const handleOpenSettings = (event: Event) => {
            const customEvent = event as CustomEvent<OpenGlobalSettingsDetail>;
            setSettingsInitialTab(customEvent.detail?.tab ?? 'general');
            setShowSettings(true);
            setShowCredentialManager(false)
        };

        window.addEventListener(OPEN_GLOBAL_SETTINGS_EVENT, handleOpenSettings as EventListener);
        return () => window.removeEventListener(OPEN_GLOBAL_SETTINGS_EVENT, handleOpenSettings as EventListener)
    }, []);

    // Auto-save listener
    useEffect(() => {
        return api.autosave.onTick(() => {
            void projectCommands.autosave()
        })
    }, [api]);

    const ensureBackendReadyAndFlushEdits = async (): Promise<boolean> => {
        const ua = typeof navigator !== 'undefined' ? navigator.userAgent || '' : '';
        const isElectron = /electron/i.test(ua);
        if (isElectron && !window.api) {
            showToast('Electron backend not available (window.api missing)', 'error');
            return false
        }

        const active = document.activeElement as HTMLElement | null;
        active?.blur?.();
        await new Promise((r) => setTimeout(r, 0));

        // If the user is typing in the code editor, wait for the debounce commit.
        // (HTML parse debounce is 800ms; CSS debounce is 500ms.)
        if (useEditorStore.getState().isTypingCode) {
            await new Promise((r) => setTimeout(r, 900))
        }
        return true
    };

    const handleSave = async (silent = false): Promise<void> => {
        const ok = await ensureBackendReadyAndFlushEdits();
        if (!ok) return;
        if (silent) await projectCommands.autosave();
        else await projectCommands.save()
    };

    const handleLoad = async (): Promise<void> => {
        await projectCommands.openProject()
    };

    const handleExport = async (): Promise<void> => {
        const ok = await ensureBackendReadyAndFlushEdits();
        if (!ok) return;
        setShowExport(true)
    };

    const clipboard = useEditorStore(s => s.clipboard)
    const setClipboard = useEditorStore(s => s.setClipboard)

    const handleCopy = () => {
        if (selectedBlockId) {
            const block = getBlockById(selectedBlockId);
            if (block) {
                setClipboard(block)
            }
        }
    };

    const handleCut = () => {
        if (selectedBlockId) {
            const block = getBlockById(selectedBlockId);
            if (block) {
                setClipboard(block);
                removeBlock(selectedBlockId)
            }
        }
    };

    const handlePaste = () => {
        if (clipboard) {
            const newBlock = cloneBlockTree(clipboard);
            addBlock(newBlock, selectedBlockId) // Add as child of selected, or root
        }
    };

    const handleDelete = () => {
        if (selectedBlockId) {
            removeBlock(selectedBlockId)
        }
    };

    // Name Editing
    const saveName = () => {
        if (tempName.trim() && tempName.trim() !== projectName) updateSettings({name: tempName.trim()});
        else setTempName(projectName);
        setEditingName(false)
    };

    const handleNameKeyDown = (e: React.KeyboardEvent) => {
        if (e.key === 'Enter') saveName();
        if (e.key === 'Escape') {
            setTempName(projectName);
            setEditingName(false)
        }
    };

    return (
        <>
            <div className="toolbar">
                <div className="toolbar-section toolbar-left">
                    <button className="toolbar-brand" title="Close project and return to Amagon 2"
                            disabled={busy} onClick={() => void projectCommands.close()}>
                        <Brand symbol/>
                    </button>
                    <div className="toolbar-divider"/>
                    {editingName ? (
                        <input className="toolbar-input-name" aria-label="Project name" autoFocus
                               value={tempName} onChange={e => setTempName(e.target.value)}
                               onBlur={saveName} onKeyDown={handleNameKeyDown}/>
                    ) : (
                        <button className="toolbar-title" title="Click to rename" onClick={() => setEditingName(true)}>
                            {projectName || 'Untitled Project'}
                        </button>
                    )}
                    <div className="toolbar-project-menu" onBlur={e => {
                        if (!e.currentTarget.contains(e.relatedTarget)) setMenu(null)
                    }}>
                        <button ref={projectToggle} className="toolbar-btn" aria-label="Project actions" data-tutorial="project-actions"
                                aria-expanded={menu === 'project'} onClick={() => setMenu(menu === 'project' ? null : 'project')}>
                            <ChevronDown size={14}/>
                        </button>
                        <div className="toolbar-menu" hidden={menu !== 'project'} onClick={() => setMenu(null)}>
                            <button onClick={() => setShowNewProject(true)} disabled={busy} aria-label="Create new project">
                                <FilePlus/>New project
                            </button>
                            <button onClick={handleLoad} disabled={busy} aria-label="Open existing project">
                                <FolderOpen/>Open project <kbd>Ctrl+O</kbd>
                            </button>
                            <button onClick={() => void projectCommands.saveAs()} disabled={busy}>
                                <Save/>Save as…
                            </button>
                            <div className="toolbar-menu-history">
                                <hr/>
                                <button onClick={undo} disabled={!canUndo}><Undo2/>Undo <kbd>Ctrl+Z</kbd></button>
                                <button onClick={redo} disabled={!canRedo}><Redo2/>Redo <kbd>Ctrl+Y</kbd></button>
                            </div>
                            <hr/>
                            <button onClick={handleCut} disabled={!selectedBlockId} aria-label="Cut selected block">
                                <Scissors/>Cut <kbd>Ctrl+X</kbd>
                            </button>
                            <button onClick={handleCopy} disabled={!selectedBlockId} aria-label="Copy selected block">
                                <Copy/>Copy <kbd>Ctrl+C</kbd>
                            </button>
                            <button onClick={handlePaste} disabled={!clipboard} aria-label="Paste block from clipboard">
                                <Clipboard/>Paste <kbd>Ctrl+V</kbd>
                            </button>
                            <button onClick={handleDelete} disabled={!selectedBlockId} aria-label="Delete selected block">
                                <Trash2/>Delete <kbd>Del</kbd>
                            </button>
                            <hr/>
                            <button onClick={() => setShowCredentialManager(true)} title="Credential Manager" aria-label="Open credential manager">
                                <KeyRound/>Credential manager
                            </button>
                            <button disabled={busy} onClick={() => void projectCommands.close()}>
                                <FolderOpen/>Close project
                            </button>
                        </div>
                    </div>
                    <div className="toolbar-divider"/>
                    <div className="toolbar-group toolbar-history" data-tutorial="toolbar-undo-redo">
                        <button className="toolbar-btn" onClick={undo} title="Undo (Ctrl+Z)" disabled={!canUndo} aria-label="Undo last action">
                            <Undo2 size={16}/>
                        </button>
                        <button className="toolbar-btn" onClick={redo} title="Redo (Ctrl+Y)" disabled={!canRedo} aria-label="Redo last undone action">
                            <Redo2 size={16}/>
                        </button>
                    </div>
                    <div className="toolbar-divider"/>
                    <button className="toolbar-btn" onClick={() => handleSave()} disabled={busy}
                            title="Save Project (Ctrl+S)" aria-label="Save project" data-tutorial="toolbar-save">
                        <Save size={16}/>
                    </button>
                    <button className="toolbar-btn" onClick={handleExport} title="Export"
                            aria-label="Export project" data-tutorial="toolbar-export"><Download size={16}/></button>
                    <button className="toolbar-btn" onClick={onOpenPublish} title="Publish to Web" aria-label="Publish to web"
                            data-tutorial="publish-btn"><Upload size={16}/></button>
                    <CredentialManager open={showCredentialManager} onClose={() => setShowCredentialManager(false)}/>
                </div>
                <div className="editor-views" role="group" aria-label="Editor view" data-tutorial="editor-views">
                    <button aria-pressed={!codeOnly && !codeEditorOpen} title="Canvas" onClick={() => onChangeView('canvas')}>
                        <Monitor size={15}/><span>Canvas</span>
                    </button>
                    <button onClick={onToggleCodeEditor} title="Split · Toggle Code Editor (Ctrl+E)"
                            aria-label="Toggle code editor panel" data-tutorial="toolbar-code" aria-pressed={!codeOnly && codeEditorOpen}>
                        <PanelBottom size={15}/><span>Split</span>
                    </button>
                    <button aria-pressed={codeOnly} title="Code" onClick={() => onChangeView('code')}>
                        <CodeXml size={15}/><span>Code</span>
                    </button>
                </div>
                <div className="toolbar-section toolbar-right">
                    {(compact || !leftPanelOpen) && <WorkspaceActions/>}
                    <button className="toolbar-btn" onClick={onOpenAssetManager} title="Asset Manager"
                            aria-label="Open asset manager" data-tutorial="asset-manager-btn"><ImageIcon size={16}/></button>
                    <button className="toolbar-btn" onClick={onOpenThemeEditor} title="Theme Editor"
                            aria-label="Open theme editor" data-tutorial="theme-editor-btn"><Palette size={16}/></button>
                    <div className="toolbar-divider"/>
                    <div className="toolbar-layout-switcher" data-tutorial="toolbar-layout" onBlur={e => {
                        if (!e.currentTarget.contains(e.relatedTarget)) setMenu(null)
                    }}>
                        <button ref={layoutToggle} className="toolbar-btn" title="Change Layout" aria-label="Change editor layout"
                                aria-haspopup="menu" aria-expanded={menu === 'layout'}
                                onClick={() => setMenu(menu === 'layout' ? null : 'layout')}>
                            <Layout size={16}/>
                        </button>
                        {menu === 'layout' && (
                            <div className="toolbar-menu toolbar-layout-menu" role="menu" aria-label="Layouts">
                                {layouts.map(([id, label]) => (
                                    <button key={id} role="menuitem" aria-current={id === editorLayout} onClick={() => {
                                        onSetEditorLayout(id)
                                        setMenu(null)
                                        layoutToggle.current?.focus()
                                    }}>
                                        {label}{id === editorLayout && <Check size={15}/>}
                                    </button>
                                ))}
                            </div>
                        )}
                    </div>
                    <button className="toolbar-btn" aria-pressed={leftPanelOpen} title="Toggle Widgets Panel" data-tutorial="toggle-sidebar"
                            aria-label="Toggle left sidebar panel" onClick={onToggleLeftPanel}><PanelLeft size={16}/></button>
                    <button className="toolbar-btn" aria-pressed={rightPanelOpen} title="Toggle Inspector" data-tutorial="toggle-inspector"
                            aria-label="Toggle right inspector panel" onClick={onToggleRightPanel}><PanelRight size={16}/></button>
                    <div className="toolbar-divider"/>
                    <button className="toolbar-preview" title="Preview" data-tutorial="page-preview" onClick={() => { flushCodeEdits(); setShowPreview(true) }}>
                        <Play size={15}/><span>Preview</span>
                    </button>
                </div>
            </div>

            {showPreview && <PagePreview onClose={() => setShowPreview(false)}/>}
            {showNewProject && (
                <NewProjectWizard onClose={() => setShowNewProject(false)}/>
            )}

            {showExport && (
                <ExportDialog onClose={() => setShowExport(false)}/>
            )}

            {showSettings && (
                <SettingsDialog
                    open={showSettings}
                    onClose={() => setShowSettings(false)}
                    initialTab={settingsInitialTab}
                />
            )}
        </>
    )
}
