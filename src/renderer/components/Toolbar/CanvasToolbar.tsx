import {useEffect, useRef, useState} from 'react'
import {FileText, Frame, Minus, Monitor, Plus, Smartphone, Tablet} from 'lucide-react'
import {useEditorStore} from '../../store/editorStore'
import {useProjectStore} from '../../store/projectStore'

const devices = [
    {mode: 'desktop', label: 'Desktop', icon: Monitor},
    {mode: 'tablet', label: 'Tablet', icon: Tablet},
    {mode: 'mobile', label: 'Mobile', icon: Smartphone},
] as const

export function CanvasToolbar() {
    const page = useProjectStore(s => s.pages.find(p => p.id === s.currentPageId))
    const viewport = useEditorStore(s => s.viewportMode)
    const setViewport = useEditorStore(s => s.setViewportMode)
    const outlines = useEditorStore(s => s.showLayoutOutlines)
    const setOutlines = useEditorStore(s => s.setLayoutOutlines)
    const zoom = useEditorStore(s => s.zoom)
    const setZoom = useEditorStore(s => s.setZoom)
    const [draft, setDraft] = useState<string | null>(null)
    const [width, setWidth] = useState(0)
    const bar = useRef<HTMLDivElement>(null)

    useEffect(() => {
        const element = bar.current?.parentElement?.querySelector('.canvas-viewport')
        if (!element || typeof ResizeObserver === 'undefined') return
        const observer = new ResizeObserver(([entry]) => setWidth(Math.round(entry.contentRect.width)))
        observer.observe(element)
        return () => observer.disconnect()
    }, [])

    const commitZoom = () => {
        if (draft) setZoom(Number(draft))
        setDraft(null)
    }

    return (
        <div className="canvas-toolbar" ref={bar}>
            <span className="canvas-page" title={page?.title}>
                <FileText size={14}/><span>{page?.title || 'Untitled'}</span>
            </span>
            <div className="toolbar-group canvas-devices" data-tutorial="toolbar-viewport" role="group" aria-label="Viewport">
                {devices.map(({mode, label, icon: Icon}) => (
                    <button key={mode} type="button" className="toolbar-btn" onClick={() => setViewport(mode)}
                            title={`${label} View`} aria-label={`Switch to ${mode} viewport`} aria-pressed={viewport === mode}>
                        <Icon size={15}/>
                    </button>
                ))}
            </div>
            <div className="toolbar-group canvas-scale">
                <span className="canvas-size" title="Page width">{Math.round(width * 100 / zoom)} px</span>
                <button className="toolbar-btn" title="Toggle Layout Outlines" aria-label="Toggle layout outlines" data-tutorial="layout-outlines"
                        aria-pressed={outlines} onClick={() => setOutlines(!outlines)}><Frame size={15}/></button>
                <div className="toolbar-zoom-group" data-tutorial="toolbar-zoom">
                    <button className="toolbar-btn" title="Zoom Out" aria-label="Zoom out" onClick={() => setZoom(zoom - 10)}
                            disabled={zoom <= 25}><Minus size={13}/></button>
                    {draft === null ? (
                        <button className="toolbar-btn toolbar-zoom-text" title="Click to edit zoom"
                                onClick={() => setDraft(String(zoom))}>{zoom}%</button>
                    ) : (
                        <div className="toolbar-zoom-controls" onBlur={e => {
                            if (!e.currentTarget.contains(e.relatedTarget)) commitZoom()
                        }} onKeyDown={e => {
                            if (e.key === 'Enter') commitZoom()
                            if (e.key === 'Escape') { e.stopPropagation(); setDraft(null) }
                        }}>
                            <input autoFocus type="text" inputMode="numeric" maxLength={3}
                                   onFocus={e => e.currentTarget.select()} value={draft} aria-label="Zoom percentage"
                                   onChange={e => setDraft(e.target.value.replace(/\D/g, ''))}/>
                            <input type="range" min={25} max={200} step={5} value={zoom}
                                   onChange={e => { setDraft(e.target.value); setZoom(Number(e.target.value)) }}
                                   aria-label="Zoom slider"/>
                        </div>
                    )}
                    <button className="toolbar-btn" title="Zoom In" aria-label="Zoom in" onClick={() => setZoom(zoom + 10)}
                            disabled={zoom >= 200}><Plus size={13}/></button>
                </div>
            </div>
        </div>
    )
}
