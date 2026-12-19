import {FolderOpen, Moon, Settings, Sun} from 'lucide-react'
import {projectCommands, useProjectCommandState} from '../../project/projectCommands'
import {useAppSettingsStore} from '../../store/appSettingsStore'
import {openGlobalSettings} from '../../utils/settingsNavigation'

// Stays accessible from the main toolbar when the sidebar is collapsed.
export function WorkspaceActions() {
    const {busy} = useProjectCommandState()
    const mode = useAppSettingsStore(s => s.theme)
    const setMode = useAppSettingsStore(s => s.setTheme)

    return (
        <div className="workspace-actions">
            <button className="toolbar-btn" title="Open Project (Ctrl+O)" disabled={busy !== null}
                    onClick={() => void projectCommands.openProject()}>
                <FolderOpen size={16}/><span>Open project</span>
            </button>
            <button className="toolbar-btn" title="Global Settings" aria-label="Open global settings"
                    data-tutorial="global-settings-btn" onClick={() => openGlobalSettings()}>
                <Settings size={16}/><span>Settings</span>
            </button>
            <button className="toolbar-btn app-mode-toggle" title="Toggle Theme" data-tutorial="app-mode"
                    aria-label={`Switch to ${mode === 'dark' ? 'light' : 'dark'} theme`}
                    onClick={() => setMode(mode === 'dark' ? 'light' : 'dark')}>
                {mode === 'dark' ? <Sun size={16}/> : <Moon size={16}/>}
            </button>
        </div>
    )
}
