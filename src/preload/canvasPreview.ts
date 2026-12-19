import {ipcRenderer} from 'electron'

// Never accept coordinates, paths or a source window from application code.
function visibleCanvas() {
    if (document.hidden || document.querySelector('dialog[open], [role="dialog"], [aria-modal="true"], .tutorial-info-box, .canvas-loading')) return null
    const frame = document.querySelector<HTMLIFrameElement>('#panel-canvas iframe.canvas-iframe')
    if (!frame) return null
    const rect = frame.getBoundingClientRect()
    const x = Math.ceil(rect.left) + 3
    const y = Math.ceil(rect.top) + 3
    const width = Math.floor(rect.right) - x - 3
    const height = Math.min(Math.floor(rect.bottom) - y - 3, Math.round(width / 1.74))
    if (width < 120 || height < 64) return null
    for (const dx of [1, width / 2, width - 1]) {
        for (const dy of [1, height / 2, height - 1]) {
            if (document.elementFromPoint(x + dx, y + dy) !== frame) return null
        }
    }
    return {x, y, width, height}
}

export async function canvasPreview(sessionId: string): Promise<string | null> {
    const area = visibleCanvas()
    if (!area) return null
    const image = await ipcRenderer.invoke('app:canvasPreview', sessionId, area)
    return JSON.stringify(visibleCanvas()) === JSON.stringify(area) ? image : null
}
