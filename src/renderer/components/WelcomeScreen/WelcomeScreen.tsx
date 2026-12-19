import {useState} from 'react'
import {ArrowUpRight, FolderOpen, GraduationCap, Keyboard, Moon, Plus, Settings, Sun} from 'lucide-react'
import {Brand} from '../../brand/Brand'
import {OPEN_KEYBOARD_SHORTCUTS_EVENT} from '../../constants/tutorialEvents'
import type {FrameworkChoice} from '../../store/types'
import {startWelcomeTutorial} from '../Tutorial/tutorialSteps'
import {useTutorialStore} from '../../store/tutorialStore'
import {RecentProjects} from './RecentProjects'
import {forgetPreview} from './recentPreviews'
import {projectCommands, useProjectCommandState} from '../../project/projectCommands'
import type {RecentProjectId} from '../../../shared/projects/projectIpcContract'
import {useProjectStore} from '../../store/projectStore'
import {useEditorStore} from '../../store/editorStore'
import {useAppSettingsStore} from '../../store/appSettingsStore'
import NewProjectWizard from '../NewProjectWizard/NewProjectWizard'
import {FRAMEWORK_OPTIONS} from '../NewProjectWizard/frameworkOptions'
import SettingsDialog from '../SettingsDialog/SettingsDialog'
import {
    commandErrorMessage,
    type RecentProjectView,
    parseBrowserRecentProject,
    projectOperationErrorMessage,
    type RecentFailure,
} from './welcomeRecentModel'
import {useWelcomeLaunchMetadata} from './useWelcomeLaunchMetadata'
import './WelcomeScreen.css'

export default function WelcomeScreen(): JSX.Element {
    const isElectron = typeof window.api !== 'undefined';
    const {busy} = useProjectCommandState();
    const setProject = useProjectStore((s) => s.setProject);
    const setCustomCss = useEditorStore((s) => s.setCustomCss);
    const markSaved = useEditorStore((s) => s.markSaved);
    const loadPageBlocks = useEditorStore((s) => s.loadPageBlocks);
    const setEditorLayout = useEditorStore((s) => s.setEditorLayout);

    const [recentFailure, setRecentFailure] = useState<RecentFailure | null>(null);
    const [projectError, setProjectError] = useState<string | null>(null);
    const {appVersion, legacyProjectApi, recentProjects, setRecentProjects, loading} = useWelcomeLaunchMetadata(isElectron)

    const mode = useAppSettingsStore(s => s.theme)
    const setTheme = useAppSettingsStore(s => s.setTheme)
    const [newProject, setNewProject] = useState<FrameworkChoice | null>(null)
    const [showSettings, setShowSettings] = useState(false);

    const handleLoad = async () => {
        setProjectError(null);
        const result = await projectCommands.openProject();
        if (result.ok && !isElectron) {
            setEditorLayout(useAppSettingsStore.getState().defaultLayout);
        }
        setProjectError(commandErrorMessage(result));
    };

    const handleOpenBrowserRecent = async (path: string) => {
        const result = await legacyProjectApi.loadFile(path);
        if (result.success && result.content) {
            try {
                const data = parseBrowserRecentProject(result.content)
                setProject(data, result.filePath)
                const firstPage = data.pages[0]
                if (firstPage) {
                    loadPageBlocks(firstPage.blocks.slice())
                }
                setCustomCss(data.customCss)
                markSaved()

                const defaultLayout = useAppSettingsStore.getState().defaultLayout
                setEditorLayout(defaultLayout)
            } catch (error) {
                const message = error instanceof Error ? error.message : 'The legacy project could not be opened.'
                console.error('Failed to load recent project:', error)
                alert(`Failed to load project: ${message}`)
            }
        } else if (!result.canceled) {
            console.error('Failed to load recent project:', result.error);
            alert(`Failed to load project: ${result.error}`)
        }
    };

    const handleOpenRecent = async (recentId: RecentProjectId) => {
        setProjectError(null);
        const result = await projectCommands.openRecent(recentId);
        const message = commandErrorMessage(result);
        if (message !== null) {
            setRecentFailure({id: recentId, message});
            setProjectError(message);
        }
    };

    const handleRemove = async (recent: RecentProjectView) => {
        if (recent.source === 'electron') {
            const result = await projectCommands.removeRecent(recent.project.id)
            if (!result.success) {
                setProjectError(projectOperationErrorMessage(result.error))
                return
            }
            if (recentFailure?.id === result.removedId) {
                setRecentFailure(null)
                setProjectError(null)
            }
            forgetPreview(recent.project.displayPath)
            setRecentProjects(previous => previous.filter(item => item.source !== 'electron' || item.project.id !== result.removedId))
        } else {
            const result = await legacyProjectApi.removeRecent(recent.project.path)
            if (!result.success) {
                setProjectError('Could not remove this project from the recent list.')
                return
            }
            setRecentProjects(previous => previous.filter(item => item.source !== 'browser' || item.project.path !== recent.project.path))
        }
    }

    return (
        <div className="welcome-screen">
            <div className="welcome-content">
                <div className="welcome-scene" aria-hidden="true">
                    <div className="welcome-folds">
                        <span className="fold-back"/>
                        <span className="fold-face"/>
                        <span className="fold-side"/>
                        <span className="fold-edge"/>
                        <span className="fold-texture"/>
                    </div>
                </div>
                <header className="welcome-hero">
                    <h1><Brand/></h1>
                    <p>Design visually. Own the HTML.</p>
                    <div className="welcome-actions" aria-busy={busy !== null} data-tutorial="welcome-actions"
                         onClickCapture={dismissWelcomeTour}>
                        <button type="button" className="welcome-btn primary-action" disabled={busy !== null}
                                onClick={() => setNewProject('bootstrap-5')}>
                            <Plus size={20}/> New Project
                        </button>
                        <button type="button" className="welcome-btn secondary-action" disabled={busy !== null}
                                onClick={handleLoad}>
                            <FolderOpen size={19}/> Open Project
                        </button>
                    </div>
                </header>

                {projectError && <p className="welcome-error" role="status">{projectError}</p>}
                {!loading && (recentProjects.length ? (
                    <RecentProjects projects={recentProjects} failedId={recentFailure?.id} busy={busy !== null}
                                    onOpen={recent => recent.source === 'electron' ? handleOpenRecent(recent.project.id) : handleOpenBrowserRecent(recent.project.path)}
                                    onRemove={handleRemove}/>
                ) : (
                    <section className="welcome-starters" aria-labelledby="start-title">
                        <h2 id="start-title">Start with a framework</h2>
                        <div className="starter-grid" data-tutorial="welcome-starters" onClickCapture={dismissWelcomeTour}>
                            {FRAMEWORK_OPTIONS.map(option => (
                                <button key={option.id} type="button" className="starter" data-stack={option.id}
                                        disabled={busy !== null} onClick={() => setNewProject(option.id)}>
                                    <span className="starter-art" aria-hidden="true">{option.icon}</span>
                                    <span className="starter-caption">{option.label} <ArrowUpRight size={16}/></span>
                                    <span className="starter-detail">{option.desc}</span>
                                </button>
                            ))}
                        </div>
                    </section>
                ))}

                <footer className="welcome-footer">
                    <button type="button" disabled={busy !== null} title="Global Settings" aria-label="Settings · Global preferences and API keys" data-tutorial="welcome-settings"
                            onClick={() => setShowSettings(true)}><Settings size={16}/> Settings</button>
                    <button type="button" disabled={busy !== null || loading} data-tutorial="welcome-tutorials"
                            onClick={() => startWelcomeTutorial(recentProjects.length > 0)}>
                        <GraduationCap size={18}/> Tutorials
                    </button>
                    <button type="button" disabled={busy !== null} data-tutorial="welcome-shortcuts" onClick={() => window.dispatchEvent(new Event(OPEN_KEYBOARD_SHORTCUTS_EVENT))}>
                        <Keyboard size={17}/> Keyboard shortcuts
                    </button>
                    <div className="welcome-appearance">
                        <button type="button" className="welcome-mode" data-tutorial="welcome-mode" onClick={() => setTheme(mode === 'dark' ? 'light' : 'dark')}>
                            {mode === 'dark' ? <><Sun size={16}/> Light mode</> : <><Moon size={16}/> Dark mode</>}
                        </button>
                        {appVersion && <span className="welcome-version">v{appVersion}</span>}
                    </div>
                </footer>
            </div>
            {newProject && <NewProjectWizard initialFramework={newProject} onClose={() => setNewProject(null)}/>}
            {showSettings && <SettingsDialog open onClose={() => setShowSettings(false)}/>}
        </div>
    )
}

function dismissWelcomeTour(event: React.MouseEvent) {
    if (event.target instanceof Element && event.target.closest('button') && useTutorialStore.getState().isActive) {
        useTutorialStore.getState().skipTutorial()
    }
}
