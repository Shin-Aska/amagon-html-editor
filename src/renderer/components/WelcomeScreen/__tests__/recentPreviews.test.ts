import {afterEach, describe, expect, it, vi} from 'vitest'
import {forgetPreview, readPreviews} from '../recentPreviews'

const key = 'amagon.recent-previews'
const jpeg = 'data:image/jpeg;base64,/9j/2Q=='

afterEach(() => {
    vi.restoreAllMocks()
    localStorage.removeItem(key)
})

describe('recent project thumbnails', () => {
    it('uses the last ten local JPEGs and removes only the selected project', () => {
        const entries = Array.from({length: 12}, (_, i) => [`project-${i}.amg`, jpeg])
        localStorage.setItem(key, JSON.stringify(entries))
        expect([...readPreviews()]).toEqual(entries.slice(2))
        forgetPreview('project-3.amg')
        expect([...readPreviews()]).toEqual(entries.slice(2).filter(([path]) => path !== 'project-3.amg'))
    })

    it('discards external, markup, oversized and malformed entries', () => {
        localStorage.setItem(key, JSON.stringify([
            ['one', 'https://example.invalid/one.jpg'],
            ['two', 'data:image/svg+xml,<svg/>'],
            ['three', jpeg.replace(/==$/, 'A'.repeat(160_000))],
            ['four', 'data:image/jpeg;base64,not-a-jpeg'],
            null, ['five', jpeg],
        ]))
        expect([...readPreviews()]).toEqual([['five', jpeg]])
        localStorage.setItem(key, '[')
        expect(readPreviews().size).toBe(0)
    })

    it('keeps project commands independent of unavailable or full storage', () => {
        vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('unavailable') })
        vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('full') })
        expect(readPreviews().size).toBe(0)
        expect(() => forgetPreview('studio.amg')).not.toThrow()
    })
})
