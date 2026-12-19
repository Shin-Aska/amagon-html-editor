import {useEffect, useRef} from 'react'
import type {ProjectSession} from '../../../shared/projects/projectIpcContract'

const storageKey = 'amagon.recent-previews'
const maxPreviews = 10
const isJpeg = (image: unknown): image is string => typeof image === 'string' && image.length <= 160_000
    && /^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/]+=*$/.test(image)

export function readPreviews(): Map<string, string> {
    const previews = new Map<string, string>()
    try {
        const entries: unknown = JSON.parse(localStorage.getItem(storageKey) ?? '[]')
        if (Array.isArray(entries)) {
            for (const entry of entries.slice(-maxPreviews)) {
                if (Array.isArray(entry) && typeof entry[0] === 'string' && isJpeg(entry[1])) previews.set(entry[0], entry[1])
            }
        }
    } catch {
        // Preview storage is optional. Corrupt or unavailable entries use the generated cover.
    }
    return previews
}

function updatePreview(path: string, image?: string) {
    const previews = readPreviews()
    previews.delete(path)
    if (isJpeg(image)) previews.set(path, image)
    try {
        localStorage.setItem(storageKey, JSON.stringify([...previews].slice(-maxPreviews)))
    } catch {
        // Running out of browser storage must never interrupt a save or project switch.
    }
}

export const forgetPreview = (path: string) => updatePreview(path)

export function useRecentPreview(session: ProjectSession | null, ready: boolean) {
    const captured = useRef<string | null>(null)
    useEffect(() => {
        const capture = window.api?.app?.canvasPreview
        if (!ready || !session || !capture) return
        // Hover, selection, and device changes can uncover the same saved canvas many times.
        const revision = `${session.sessionId}:${session.committedRendererGeneration}:${session.committedWorkspaceGeneration}`
        if (captured.current === revision) return
        let stopped = false
        let retries = 0
        let timer: number
        const refresh = async () => {
            const image = await capture(session.sessionId).catch(() => null)
            if (stopped) return
            if (isJpeg(image)) {
                captured.current = revision
                updatePreview(session.displayPath, image)
            } else if (++retries < 3) {
                timer = window.setTimeout(refresh, 1800)
            }
        }
        // Let the preview runtime finish layout and paint after opening or saving.
        timer = window.setTimeout(refresh, 600)
        return () => {
            stopped = true
            window.clearTimeout(timer)
        }
    }, [session, ready])
}
