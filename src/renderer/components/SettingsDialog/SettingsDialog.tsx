import { type MouseEvent, useEffect, useRef, useState } from 'react'
import {
    Image as ImageIcon,
    Cable,
    KeyRound,
    LayoutPanelLeft,
    Monitor,
    Settings,
    Palette
} from 'lucide-react'
import { getApi } from '../../utils/api'
import { useAppSettingsStore } from '../../store/appSettingsStore'
import { useTutorialStore } from '../../store/tutorialStore'
import type { EditorLayout } from '../../store/types'
import { getTutorialSteps, startMcpTour, topicPicker } from '../Tutorial/tutorialSteps'
import { useProjectStore } from '../../store/projectStore'
import CredentialEditModal from './CredentialEditModal'
import SettingsWorkspace, { type SettingsSection } from '../SettingsWorkspace/SettingsWorkspace'
import './SettingsDialog.css'
import McpSettings from '../Mcp/McpSettings'
import {useSharing} from '../Mcp/McpConnection'
import AppearanceSettings from './AppearanceSettings'

interface SettingsDialogProps {
    open: boolean
    onClose: () => void
    initialTab?: TabType
}

type TabType = 'appearance' | 'general' | 'keys' | 'mcp' | 'media'

const SETTINGS_SECTIONS: readonly SettingsSection<TabType>[] = [
    { id: 'general', label: 'General', description: 'Personalize your editing workspace.', icon: <Monitor size={18} /> },
    { id: 'appearance', label: 'Appearance', description: 'Color themes for the app and code editor.', icon: <Palette size={18} /> },
    { id: 'keys', label: 'Credentials', description: 'Manage credentials for multimedia and publishing.', icon: <KeyRound size={18} /> },
    { id: 'mcp', label: 'MCP Server', description: 'Connect a local client to the open project.', icon: <Cable size={18} /> },
    { id: 'media', label: 'Media Search', description: 'Choose where to search for images and videos.', icon: <ImageIcon size={18} /> }
]

export default function SettingsDialog({
    open,
    onClose,
    initialTab = 'general'
}: SettingsDialogProps) {
    const [activeTab, setActiveTab] = useState<TabType>(initialTab)
    const sharing = useSharing(s => s.status.running)
    const overlayRef = useRef<HTMLDivElement>(null)

    const defaultLayout = useAppSettingsStore((s) => s.defaultLayout);
    const setDefaultLayout = useAppSettingsStore((s) => s.setDefaultLayout);
    const libraryPreviewMode = useAppSettingsStore((s) => s.libraryPreviewMode);
    const libraryPreviewCacheSlots = useAppSettingsStore((s) => s.libraryPreviewCacheSlots);
    const saveSettings = useAppSettingsStore((s) => s.saveSettings);
    const [previewCacheSlotsDraft, setPreviewCacheSlotsDraft] = useState(String(libraryPreviewCacheSlots));
    const showTabChildSelectionWarning = useAppSettingsStore((s) => s.showTabChildSelectionWarning);
    const setShowTabChildSelectionWarning = useAppSettingsStore((s) => s.setShowTabChildSelectionWarning);
    const projectOpen = useProjectStore(s => s.isProjectLoaded);
    const tutorialEnabled = useAppSettingsStore((s) => s.tutorialEnabled && !s.tutorialCompleted);
    const showRestartTutorialButton = useAppSettingsStore((s) => s.showRestartTutorialButton);
    const setShowRestartTutorialButton = useAppSettingsStore((s) => s.setShowRestartTutorialButton);
    const startTutorial = useTutorialStore((s) => s.startTutorial);

    useEffect(() => {
        setPreviewCacheSlotsDraft(String(libraryPreviewCacheSlots))
    }, [libraryPreviewCacheSlots, open]);

    const applyPreviewCacheSlots = (): void => {
        const value = Number(previewCacheSlotsDraft);
        if (previewCacheSlotsDraft.trim() && Number.isSafeInteger(value) && value >= 0) {
            if (value !== libraryPreviewCacheSlots) void saveSettings({libraryPreviewCacheSlots: value})
        } else {
            setPreviewCacheSlotsDraft(String(libraryPreviewCacheSlots))
        }
    };

    const [mediaProvider, setMediaProvider] = useState('unsplash')

    const [credentials, setCredentials] = useState<CredentialRecordInfo[]>([])
    const [definitions, setDefinitions] = useState<CredentialDefinitionInfo[]>([])
    const [credentialLoading, setCredentialLoading] = useState(false)

    const [modalOpen, setModalOpen] = useState(false)
    const [modalMode, setModalMode] = useState<'create' | 'edit'>('create')
    const [modalCredential, setModalCredential] = useState<CredentialRecordInfo | null>(null)
    const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null)

    const refreshCredentials = async (): Promise<void> => {
        setCredentialLoading(true)
        try {
            const api = getApi()
            const result = await api.app.getCredentials()
            if (result.success) {
                setCredentials(Array.isArray(result.credentials) ? result.credentials : [])
                setDefinitions(Array.isArray(result.definitions) ? result.definitions : [])
            }
        } finally {
            setCredentialLoading(false)
        }
    }

    const refreshFeatureConfigs = async (): Promise<void> => {
        const api = getApi()
        const result = await api.mediaSearch.getConfig()
        if (result.success && result.config) {
            setMediaProvider(result.config.provider || 'unsplash')
        }
    }

    const refreshCredentialsAndFeatureConfigs = async (): Promise<void> => {
        await Promise.all([refreshCredentials(), refreshFeatureConfigs()])
    }

    useEffect(() => {
        if (open) {
            setActiveTab(initialTab)
            void refreshCredentialsAndFeatureConfigs()
        }
    }, [open, initialTab])

    useEffect(() => {
        if (!open || modalOpen) return
        const handler = (e: KeyboardEvent) => {
            if (e.key === 'Escape' && !e.defaultPrevented) onClose()
        }
        document.addEventListener('keydown', handler)
        return () => document.removeEventListener('keydown', handler)
    }, [open, modalOpen, onClose])

    const handleOverlayClick = (e: MouseEvent<HTMLDivElement>) => {
        if (e.target === overlayRef.current) {
            onClose()
        }
    }

    const handleSaveMedia = async (provider = mediaProvider) => {
        const api = getApi()
        await api.mediaSearch.setConfig({ provider, apiKey: '' })
    }

    const handleDeleteCredential = async (id: string) => {
        const api = getApi()
        const result = await api.app.deleteCredential(id)
        if (!result.success) {
            setConfirmDeleteId(null)
            return
        }
        await refreshCredentialsAndFeatureConfigs()
        setConfirmDeleteId(null)
    }

    const openCreateModal = () => {
        setModalMode('create')
        setModalCredential(null)
        setModalOpen(true)
    }

    const openEditModal = (credential: CredentialRecordInfo) => {
        setModalMode('edit')
        setModalCredential(credential)
        setModalOpen(true)
    }

    const handleRestartTutorial = () => {
        onClose()
        startTutorial(getTutorialSteps(), { rememberCompletion: false })
    }

    const handleMcpTour = () => {
        onClose()
        startMcpTour('settings')
    }

    if (!open) return null

    return (
        <>
            <div className="settings-dialog-overlay" ref={overlayRef} onClick={handleOverlayClick}>
                <SettingsWorkspace
                    title="App Settings"
                    subtitle={activeTab === "mcp" ? "Sharing applies to the open project" : "Applies across projects"}
                    icon={<Settings size={28} />}
                    scope="application"
                    className="settings-dialog settings-dialog--wide"
                    closeClassName="settings-dialog-close"
                    tutorial="settings-dialog"
                    sections={SETTINGS_SECTIONS}
                    activeSection={activeTab}
                    onSectionChange={setActiveTab}
                    onClose={onClose}
                    footer={(
                        <>
                            <span className="settings-preferences-note">{activeTab === 'mcp'
                                ? sharing ? 'Closing settings keeps sharing active.' : 'Sharing is off until you start it.'
                                : 'Preferences apply immediately'}</span>
                            <button type="button" className="settings-btn-primary" onClick={onClose}>Done</button>
                        </>
                    )}
                >
                            {activeTab === 'mcp' && <McpSettings onStartTour={handleMcpTour} />}
                            {activeTab === 'appearance' && <AppearanceSettings />}
                            {activeTab === 'general' && (
                                <div className="settings-section settings-section--general animate-fade-in">
                                    <div className="settings-row">
                                        <div className="settings-label">
                                            <span className="settings-label-title">Default Layout</span>
                                            <span className="settings-label-desc">Initial layout for new projects</span>
                                        </div>
                                        <div className="settings-control">
                                            <div className="select-wrapper">
                                                <LayoutPanelLeft size={14} className="select-icon" />
                                                <select
                                                    aria-label="Default Layout"
                                                    value={defaultLayout}
                                                    onChange={(e) => setDefaultLayout(e.target.value as EditorLayout)}
                                                    className="settings-select"
                                                >
                                                    <option value="standard">Standard (All panels)</option>
                                                    <option value="no-sidebar">No Left Sidebar</option>
                                                    <option value="no-inspector">No Right Inspector</option>
                                                    <option value="canvas-only">Canvas Only</option>
                                                    <option value="code-focus">Code Focus</option>
                                                    <option value="canvas-code">Canvas + Code (Side by side)</option>
                                                    <option value="zen">Zen Mode</option>
                                                </select>
                                            </div>
                                        </div>
                                    </div>

                                    <div className="settings-row">
                                        <div className="settings-label">
                                            <label className="settings-label-title" htmlFor="library-preview-mode">Preview mode</label>
                                            <span className="settings-label-desc" id="library-preview-mode-description">Choose how pages and widgets appear in the sidebar</span>
                                        </div>
                                        <div className="settings-control">
                                            <select
                                                id="library-preview-mode"
                                                aria-describedby="library-preview-mode-description"
                                                value={libraryPreviewMode}
                                                onChange={(e) => void saveSettings({libraryPreviewMode: e.target.value === 'classic' ? 'classic' : 'live'})}
                                                className="settings-select"
                                            >
                                                <option value="live">Live</option>
                                                <option value="classic">Classic</option>
                                            </select>
                                        </div>
                                    </div>

                                    <div className="settings-row">
                                        <div className="settings-label">
                                            <label className="settings-label-title" htmlFor="library-preview-cache-slots">Preview cache slots</label>
                                            <span className="settings-label-desc" id="library-preview-cache-description">Keep this many recent previews ready. Set 0 to turn off caching.</span>
                                        </div>
                                        <div className="settings-control">
                                            <input
                                                id="library-preview-cache-slots"
                                                type="number"
                                                min={0}
                                                step={1}
                                                aria-describedby="library-preview-cache-description"
                                                className="settings-input settings-input--cache-slots"
                                                value={previewCacheSlotsDraft}
                                                onChange={(event) => setPreviewCacheSlotsDraft(event.target.value)}
                                                onBlur={applyPreviewCacheSlots}
                                                onKeyDown={(event) => {
                                                    if (event.key === 'Enter') event.currentTarget.blur()
                                                }}
                                            />
                                        </div>
                                    </div>

                                    <div className="settings-row">
                                        <div className="settings-label">
                                            <span className="settings-label-title">Tab Child Selection Warning</span>
                                            <span className="settings-label-desc">Show an informational warning when selecting content rendered inside a tab component</span>
                                        </div>
                                        <div className="settings-control">
                                            <label className="settings-toggle">
                                                <input
                                                    type="checkbox"
                                                    aria-label="Tab Child Selection Warning"
                                                    checked={showTabChildSelectionWarning}
                                                    onChange={(e) => setShowTabChildSelectionWarning(e.target.checked)}
                                                />
                                                <span>{showTabChildSelectionWarning ? 'On' : 'Off'}</span>
                                            </label>
                                        </div>
                                    </div>

                                    <div className="settings-row">
                                        <div className="settings-label">
                                            <span className="settings-label-title">Show Tutorial on Startup</span>
                                            <span className="settings-label-desc">Show the quick onboarding prompt after a project is loaded</span>
                                        </div>
                                        <div className="settings-control">
                                            <label className="settings-toggle">
                                                <input
                                                    type="checkbox"
                                                    aria-label="Show Tutorial on Startup"
                                                    checked={tutorialEnabled}
                                                    onChange={(e) => {
                                                        void saveSettings(e.target.checked
                                                            ? {tutorialEnabled: true, tutorialCompleted: false}
                                                            : {tutorialEnabled: false})
                                                    }}
                                                />
                                                <span>{tutorialEnabled ? 'On' : 'Off'}</span>
                                            </label>
                                        </div>
                                    </div>

                                    <div className="settings-row">
                                        <div className="settings-label">
                                            <span className="settings-label-title">Show Restart Tutorial Button</span>
                                            <span className="settings-label-desc">Display the restart-tutorial button in the status bar</span>
                                        </div>
                                        <div className="settings-control">
                                            <label className="settings-toggle">
                                                <input
                                                    type="checkbox"
                                                    aria-label="Show Restart Tutorial Button"
                                                    checked={showRestartTutorialButton}
                                                    onChange={(e) => setShowRestartTutorialButton(e.target.checked)}
                                                />
                                                <span>{showRestartTutorialButton ? 'On' : 'Off'}</span>
                                            </label>
                                        </div>
                                    </div>

                                    <div className="settings-row settings-tour-row">
                                        <div className="settings-label">
                                            <span className="settings-label-title">Tutorials</span>
                                            <span className="settings-label-desc">
                                                {projectOpen ? 'Replay a tour without changing your startup preference.' : 'Open a project to take the editor tour.'}
                                            </span>
                                        </div>
                                        <div className="settings-control settings-tour-actions">
                                            <button type="button" className="settings-btn-secondary"
                                                disabled={!projectOpen} onClick={handleRestartTutorial}>
                                                Restart Tutorial
                                            </button>
                                            {window.api?.mcp && <button type="button" className="settings-btn-secondary" onClick={handleMcpTour}>
                                                What’s new in 2.0
                                            </button>}
                                            {window.api?.mcp && projectOpen && <button type="button" className="settings-btn-secondary" onClick={() => {
                                                onClose()
                                                startTutorial([topicPicker], { rememberCompletion: false })
                                            }}>
                                                Tutorial topics
                                            </button>}
                                        </div>
                                    </div>
                                </div>
                            )}

                            {activeTab === 'keys' && (
                                <div className="settings-section animate-fade-in">
                                    <div className="settings-heading-row">
                                        <button className="settings-btn-primary" onClick={openCreateModal}>
                                            Add Credential
                                        </button>
                                    </div>

                                    {credentialLoading && credentials.length === 0 ? (
                                        <p className="settings-subcopy">Loading credentials…</p>
                                    ) : credentials.length === 0 ? (
                                        <p className="settings-subcopy">No credentials saved yet.</p>
                                    ) : (
                                        <table className="cred-table">
                                            <thead>
                                                <tr>
                                                    <th>Type</th>
                                                    <th>Provider</th>
                                                    <th>Actions</th>
                                                </tr>
                                            </thead>
                                            <tbody>
                                                {credentials.map((cred) => (
                                                    <tr key={cred.id}>
                                                        <td>
                                                            <span className={`cred-pill cred-pill--${cred.category}`}>
                                                                {cred.categoryLabel}
                                                            </span>
                                                        </td>
                                                        <td className="cred-table-provider">{cred.label}</td>
                                                        <td>
                                                            <div className="cred-table-actions">
                                                                {confirmDeleteId === cred.id ? (
                                                                    <>
                                                                        <span
                                                                            className="cred-confirm-text">Are you sure?</span>
                                                                        <button
                                                                            className="settings-btn-danger"
                                                                            onClick={() => handleDeleteCredential(cred.id)}
                                                                        >
                                                                            Yes, Delete
                                                                        </button>
                                                                        <button
                                                                            className="settings-btn-secondary"
                                                                            onClick={() => setConfirmDeleteId(null)}
                                                                        >
                                                                            Cancel
                                                                        </button>
                                                                    </>
                                                                ) : (
                                                                    <>
                                                                        <button
                                                                            className="settings-btn-secondary"
                                                                            onClick={() => openEditModal(cred)}
                                                                        >
                                                                            Edit
                                                                        </button>
                                                                        <button
                                                                            className="settings-btn-danger"
                                                                            onClick={() => setConfirmDeleteId(cred.id)}
                                                                        >
                                                                            Remove
                                                                        </button>
                                                                    </>
                                                                )}
                                                            </div>
                                                        </td>
                                                    </tr>
                                                ))}
                                            </tbody>
                                        </table>
                                    )}

                                    {credentialLoading && credentials.length > 0 && (
                                        <p className="settings-subcopy">Refreshing credentials…</p>
                                    )}
                                </div>
                            )}

                            {activeTab === 'media' && (
                                <div className="settings-section animate-fade-in">
                                    <div className="settings-card">
                                        <div className="settings-field">
                                            <label>Default Provider</label>
                                            <select
                                                aria-label="Default Provider"
                                                value={mediaProvider}
                                                onChange={(e) => {
                                                    const nextProvider = e.target.value
                                                    setMediaProvider(nextProvider)
                                                    void handleSaveMedia(nextProvider)
                                                }}
                                                className="settings-input"
                                            >
                                                <option value="unsplash">Unsplash</option>
                                                <option value="pexels">Pexels</option>
                                                <option value="pixabay">Pixabay</option>
                                            </select>
                                        </div>
                                        <div className="settings-info-notice">
                                            <span>API keys are managed in the </span>
                                            <button className="settings-notice-link"
                                                onClick={() => setActiveTab('keys')}>Credentials tab
                                            </button>
                                        </div>
                                    </div>
                                </div>
                            )}
                </SettingsWorkspace>
            </div>

            <CredentialEditModal
                open={modalOpen}
                mode={modalMode}
                credential={modalCredential}
                definitions={definitions}
                onClose={() => setModalOpen(false)}
                onSaved={refreshCredentialsAndFeatureConfigs}
            />
        </>
    )
}
