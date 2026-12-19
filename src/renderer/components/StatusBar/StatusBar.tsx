import {McpIndicator} from '../Mcp/McpConnection'
import {useMemo} from 'react'
import {HardDrive, HelpCircle, Keyboard, MonitorCog, Moon, Pause, Play, Sun, SunMoon} from 'lucide-react'
import {useProjectCommandState} from '../../project/projectCommands'
import {OPEN_KEYBOARD_SHORTCUTS_EVENT} from '../../constants/tutorialEvents'
import {componentRegistry} from '../../registry/ComponentRegistry'
import {useEditorStore} from '../../store/editorStore'
import {useAppSettingsStore} from '../../store/appSettingsStore'
import {useProjectStore} from '../../store/projectStore'
import {useTutorialStore} from '../../store/tutorialStore'
import {getTutorialSteps} from '../Tutorial/tutorialSteps'
import type {Block} from '../../store/types'
import {getFrameworkTitle} from '../WelcomeScreen/welcomeRecentModel'
import './StatusBar.css'

const colorModes = [
    {id: 'device', label: 'Preview page with device color scheme', icon: SunMoon},
    {id: 'light', label: 'Preview page with light theme', icon: Sun},
    {id: 'dark', label: 'Preview page with dark theme', icon: Moon},
] as const

const motionModes = [
    {id: 'system', label: 'Preview motion using the system preference', icon: MonitorCog},
    {id: 'full', label: 'Preview full motion', icon: Play},
    {id: 'reduced', label: 'Preview reduced motion', icon: Pause},
] as const

function countBlocks(blocks: Block[]): number {
    let count = blocks.length;
    for (const block of blocks) {
        count += countBlocks(block.children)
    }
    return count
}

export default function StatusBar(): JSX.Element {
    const {session, dirty} = useProjectCommandState()
    const selected = useEditorStore(s => s.selectedBlockId ? s.getBlockById(s.selectedBlockId)?.type : null)
    const previewMode = useProjectStore(s => s.settings.themes?.previewMode ?? 'device')
    const setPreview = useProjectStore(s => s.setThemePreviewMode)
    const motion = useAppSettingsStore(s => s.motionPreviewMode)
    const setMotion = useAppSettingsStore(s => s.setMotionPreviewMode)
    const blocks = useEditorStore((s) => s.blocks);
    const isDirty = useEditorStore((s) => s.isDirty);
    const startTutorial = useTutorialStore((s) => s.startTutorial);
    const showRestartTutorialButton = useAppSettingsStore((s) => s.showRestartTutorialButton);

    const currentPageId = useProjectStore((s) => s.currentPageId);
    const pages = useProjectStore((s) => s.pages);
    const framework = useProjectStore((s) => s.settings.framework);

    const currentPage = useMemo(() =>
            pages.find(p => p.id === currentPageId),
        [pages, currentPageId]
    );

    const blockCount = useMemo(() => countBlocks(blocks), [blocks]);

    const filename = session?.displayPath.split(/[\\/]/).pop()
    const changed = isDirty || dirty

    const handleRestartTutorial = () => {
        startTutorial(getTutorialSteps(), { rememberCompletion: false })
    };

    return (
        <div className="status-bar">
            <div className="status-section status-project">
                <span className="status-file" title={session?.displayPath}>
                    <HardDrive size={14}/><span>{filename || 'Local project'}</span>
                </span>
                <span className="status-page">{currentPage?.title || 'None'}</span>
                {selected && <span className="status-selection">/　{componentRegistry.get(selected)?.label ?? selected}</span>}
                <span className="status-blocks">{blockCount} {blockCount === 1 ? 'block' : 'blocks'}</span>
                <span className={`status-icon${changed ? " is-dirty" : ""}`}>{changed ? '● Unsaved' : 'Saved'}</span>
            </div>
            <div className="status-section status-tools">
                <McpIndicator/>
                <div className="status-group" role="group" aria-label="Page color scheme" data-tutorial="page-color-scheme">
                    {colorModes.map(({id, label, icon: Icon}) => (
                        <button key={id} className="toolbar-btn toolbar-page-theme-btn" title={label} aria-label={label}
                                onClick={() => setPreview(id)} aria-pressed={previewMode === id}><Icon size={14}/></button>
                    ))}
                </div>
                <div className="status-group" role="group" aria-label="Motion preview" data-tutorial="toolbar-motion-preview">
                    {motionModes.map(({id, label, icon: Icon}) => (
                        <button key={id} className="toolbar-btn toolbar-motion-btn" title={label} aria-label={label}
                                onClick={() => setMotion(id)} aria-pressed={motion === id}><Icon size={14}/></button>
                    ))}
                </div>
                <span className="status-framework-badge">{getFrameworkTitle(framework)}</span>
                <span className="status-encoding">UTF-8</span>
                <div className="status-group">
                    {showRestartTutorialButton && (
                        <button className="toolbar-btn status-help-btn" onClick={handleRestartTutorial}
                                title="Restart tutorial" aria-label="Restart tutorial"><HelpCircle size={14}/></button>
                    )}
                    <button className="toolbar-btn" onClick={() => window.dispatchEvent(new Event(OPEN_KEYBOARD_SHORTCUTS_EVENT))}
                            title="Help - Keyboard Shortcuts" aria-label="Open keyboard shortcuts help" data-tutorial="help-menu-btn">
                        <Keyboard size={15}/>
                    </button>
                </div>
            </div>
        </div>
    )
}
