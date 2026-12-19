import {describe, expect, it, vi} from 'vitest'
import {createTrustedIpcTestFixture} from './__tests__/trustedIpcTestFixture'
import {ProjectSession, ProjectSessionRegistry} from './projects/projectSession'
import {registerCanvasPreviewIpc} from './registerCanvasPreviewIpc'

const area = {x: 50, y: 30, width: 480, height: 250}
function setup() {
    const ipc = createTrustedIpcTestFixture()
    const sessions = new ProjectSessionRegistry()
    sessions.activate(ProjectSession.createAmg({sourcePath: 'project.amg', workspacePath: 'project'}))
    const id = sessions.active.id
    const thumbnail = {toJPEG: vi.fn(() => Buffer.from([0xff, 0xd8, 0xff, 0xd9]))}
    const image = {isEmpty: () => false, resize: vi.fn(() => thumbnail)}
    const capturePage = vi.fn(async () => image)
    const window = {
        webContents: Object.assign(ipc.mainWindow.webContents, {capturePage, getZoomFactor: () => 1.5}),
        getContentSize: () => [900, 600],
    }
    const handle = vi.fn<Parameters<typeof registerCanvasPreviewIpc>[0]['handle']>()
    registerCanvasPreviewIpc({handle}, () => window, sessions)
    const [channel, invoke] = handle.mock.calls[0]
    expect(channel).toBe('app:canvasPreview')
    return {ipc, invoke, id, sessions, capturePage, image, thumbnail}
}

describe('launcher canvas previews', () => {
    it('rejects a different window, embedded frame or missing frame before capturing', async () => {
        const {ipc, invoke, id, capturePage} = setup()
        for (const source of [ipc.childFrameEvent, ipc.foreignEvent, ipc.missingFrameEvent]) {
            await expect(invoke(source, id, area)).rejects.toThrow('trusted')
        }
        expect(capturePage).not.toHaveBeenCalled()
    })

    it('requires an active session and a valid rectangle within the zoomed content', async () => {
        const {ipc, invoke, id, sessions, capturePage} = setup()
        for (const value of [null, {}, {...area, x: -1}, {...area, width: 2.5}, {...area, y: 175}, {...area, x: 160}]) {
            await expect(invoke(ipc.trustedEvent, id, value)).resolves.toBeNull()
        }
        await expect(invoke(ipc.trustedEvent, 'stale-id', area)).resolves.toBeNull()
        sessions.activate(ProjectSession.createNone())
        await expect(invoke(ipc.trustedEvent, null, area)).resolves.toBeNull()
        expect(capturePage).not.toHaveBeenCalled()
    })

    it('returns a resized JPEG and drops in-flight captures after switching projects', async () => {
        const {ipc, invoke, id, sessions, capturePage, image, thumbnail} = setup()
        await expect(invoke(ipc.trustedEvent, id, area)).resolves.toBe('data:image/jpeg;base64,/9j/2Q==')
        expect(capturePage).toHaveBeenCalledWith({x: 75, y: 45, width: 720, height: 375})
        expect(image.resize).toHaveBeenCalledWith({width: 544, quality: 'good'})
        expect(thumbnail.toJPEG).toHaveBeenCalledWith(80)
        const pending = invoke(ipc.trustedEvent, id, area)
        sessions.activate(ProjectSession.createLegacyJson({sourcePath: 'other.json', workspacePath: 'other'}))
        await expect(pending).resolves.toBeNull()
        expect(image.resize).toHaveBeenCalledTimes(1)
    })
})
