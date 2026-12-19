import type {BrowserWindow, NativeImage, Rectangle, ResizeOptions} from 'electron'
import {z} from 'zod'
import {assertTrustedMainFrame} from './projects/projectIpcSecurity'
import type {ProjectSessionRegistry} from './projects/projectSession'

const bounds = z.object({
    x: z.int().nonnegative(), y: z.int().nonnegative(),
    width: z.int().min(120).max(8192), height: z.int().min(64).max(4096),
})

type PreviewHandler = (event: Parameters<typeof assertTrustedMainFrame>[0], sessionId: unknown, area: unknown) => Promise<string | null>
type PreviewIpc = {handle: (channel: string, handler: PreviewHandler) => void}
type PreviewWindow = NonNullable<Parameters<typeof assertTrustedMainFrame>[1]> & Pick<BrowserWindow, 'getContentSize'> & {
    webContents: {
        getZoomFactor(): number
        capturePage(area: Rectangle): Promise<{
            isEmpty(): boolean
            resize(options: ResizeOptions): Pick<NativeImage, 'toJPEG'>
        }>
    }
}

// Only the app's isolated preload measures the visible iframe. The launcher
// receives a small raster image, never project markup or a file-reading API.
export function registerCanvasPreviewIpc(ipc: PreviewIpc, getWindow: () => PreviewWindow | null, sessions: ProjectSessionRegistry) {
    ipc.handle('app:canvasPreview', async (event, sessionId: unknown, area: unknown) => {
        const window = getWindow()
        assertTrustedMainFrame(event, window)
        const active = sessions.active
        const parsed = bounds.safeParse(area)
        if (!window || !parsed.success || active.state !== 'active' || active.id !== sessionId) return null
        const {x, y, width, height} = parsed.data
        const zoom = window.webContents.getZoomFactor()
        const [maxWidth, maxHeight] = window.getContentSize()
        if ((x + width) * zoom > maxWidth || (y + height) * zoom > maxHeight) return null
        const image = await window.webContents.capturePage({
            x: Math.ceil(x * zoom), y: Math.ceil(y * zoom),
            width: Math.floor(width * zoom), height: Math.floor(height * zoom),
        })
        if (window !== getWindow() || active !== sessions.active || active.state !== 'active' || image.isEmpty()) return null
        const thumbnail = image.resize({width: 544, quality: 'good'})
        return 'data:image/jpeg;base64,' + thumbnail.toJPEG(80).toString('base64')
    })
}
