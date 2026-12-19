import {useLayoutEffect, useMemo, useRef, useState} from 'react'
import {Monitor, Smartphone, Tablet, X} from 'lucide-react'
import {useProjectCommandState} from '../../project/projectCommands'
import {useProjectStore} from '../../store/projectStore'
import {useEditorStore} from '../../store/editorStore'
import {useAppSettingsStore} from '../../store/appSettingsStore'
import {themeToCSS} from '../../store/types'
import {hasInvalidHtmlDraft} from '../../utils/codeEditingSession'
import {projectFontUrl} from '../../utils/projectFontUrl'
import {libraryPreviewDocument} from '../Sidebar/libraryPreviewDocument'

const devices = [
    {id: 'desktop', icon: Monitor, width: '100%'},
    {id: 'tablet', icon: Tablet, width: '820px'},
    {id: 'mobile', icon: Smartphone, width: '390px'},
] as const

export function PagePreview({onClose}: {onClose: () => void}) {
    const dialog = useRef<HTMLDialogElement>(null)
    const {pages, folders, settings, fonts, currentPageId} = useProjectStore()
    const sessionId = useProjectCommandState().session?.sessionId
    const motionPreviewMode = useAppSettingsStore(s => s.motionPreviewMode)
    const [pageId, setPageId] = useState(currentPageId)
    const [viewport, setViewport] = useState(() => useEditorStore.getState().viewportMode)
    const page = pages.find(p => p.id === pageId) ?? pages[0]
    const html = useMemo(() => {
        const editor = useEditorStore.getState()
        return libraryPreviewDocument({
            kind: 'preview',
            blocks: page?.id === currentPageId ? editor.getFullBlocks() : page?.blocks ?? [],
            customCss: editor.customCss,
            themeCss: themeToCSS(settings.theme, settings.themes,
                fonts.map(font => ({...font, relativePath: projectFontUrl(font.relativePath, sessionId)})),
                {componentTokens: settings.componentTokens, motionPreviewMode}),
            themeMode: settings.themes?.previewMode ?? 'device',
            renderOptions: {pages, folders, framework: settings.framework, fullWidthFormControls: page?.fullWidthFormControls},
            frameworkBase: window.location.protocol === 'file:' ? 'app-framework://asset/' : new URL('./frameworks/', window.location.href).href,
        })
    }, [page, pages, folders, settings, fonts, currentPageId, sessionId, motionPreviewMode])

    useLayoutEffect(() => {
        const element = dialog.current!
        element.showModal()
        return () => element.close()
    }, [])

    return (
        <dialog className="page-preview" ref={dialog} aria-label="Page preview" onCancel={onClose}
                onKeyDown={e => e.stopPropagation()}>
            <header>
                <select aria-label="Preview page" value={page?.id} onChange={e => setPageId(e.target.value)}>
                    {pages.map(p => <option key={p.id} value={p.id}>{p.title}</option>)}
                </select>
                <div className="toolbar-group" role="group" aria-label="Preview width">
                    {devices.map(({id, icon: Icon}) => (
                        <button key={id} className="toolbar-btn" title={`Preview ${id} width`} aria-pressed={viewport === id}
                                onClick={() => setViewport(id)}><Icon size={16}/></button>
                    ))}
                </div>
                <button className="toolbar-btn" title="Close preview" onClick={onClose}><X size={18}/></button>
            </header>
            {hasInvalidHtmlDraft(pageId) && <p role="status">Showing the last valid version. Fix the HTML errors to preview newer edits.</p>}
            <iframe title="Site preview" sandbox={settings.framework === 'tailwind' ? 'allow-scripts' : ''}
                    srcDoc={html} style={{width: devices.find(device => device.id === viewport)?.width}}/>
        </dialog>
    )
}
