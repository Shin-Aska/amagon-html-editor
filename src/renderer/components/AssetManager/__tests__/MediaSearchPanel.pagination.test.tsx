import {act} from 'react'
import {createRoot} from 'react-dom/client'
import userEvent from '@testing-library/user-event'
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest'
import MediaSearchPanel from '../MediaSearchPanel'

Reflect.set(globalThis, 'IS_REACT_ACT_ENVIRONMENT', true)

const api = vi.hoisted(() => ({
    app: {isEncryptionSecure: async () => ({secure: true})},
    mediaSearch: {
        getConfig: async () => ({success: true, config: {enabled: true, provider: 'pexels'}}),
        search: vi.fn(),
    },
}))
vi.mock('../../../utils/api', () => ({getApi: () => api}))

describe('Web Search grid pagination', () => {
    const results = Array.from({length: 24}, (_, index) => ({
        id: String(index), alt: `Photo ${index + 1}`, thumbUrl: `/preview-${index}.jpg`,
    }))
    const onSelect = vi.fn()
    let container: HTMLDivElement
    let root: ReturnType<typeof createRoot>
    let resize: () => void

    beforeEach(async () => {
        vi.stubGlobal('ResizeObserver', class {
            constructor(callback: () => void) { resize = callback }
            observe(): void {}
            disconnect(): void {}
        })
        api.mediaSearch.search.mockReset().mockResolvedValueOnce({results: results.slice(0, 20)})
        container = document.createElement('div')
        document.body.append(container)
        root = createRoot(container)
        await act(async () => root.render(<MediaSearchPanel mode="image" onSelect={onSelect} onCancel={() => undefined} multiSelect/>))
    })

    afterEach(() => {
        act(() => root.unmount())
        container.remove()
        vi.unstubAllGlobals()
    })

    it('resizes locally, keeps selections and fills the last page from the next provider batch', async () => {
        const grid = container.querySelector<HTMLDivElement>('.msp-results-grid')!
        const summary = () => container.querySelector('.am-pagination-summary')?.textContent
        const button = (text: string) => [...container.querySelectorAll('button')].find(node => node.textContent === text)!
        const user = userEvent.setup()
        // jsdom does not lay out CSS grids. Supply the resolved tracks the browser would report.
        grid.style.gridTemplateColumns = '150px 150px 150px 150px'
        grid.style.gridTemplateRows = '160px 160px 160px'
        act(resize)
        await act(async () => user.type(container.querySelector('input')!, 'site{Enter}'))
        expect(summary()).toBe('Showing 1-12 of 20')
        act(() => button('Next').click())
        act(() => grid.querySelectorAll<HTMLElement>('.msp-result-item')[7].click())
        expect(summary()).toBe('Showing 13-20 of 20')

        grid.style.gridTemplateColumns = '150px 150px 150px'
        grid.style.gridTemplateRows = '150px 150px 0px'
        act(resize)
        expect(summary()).toBe('Showing 19-20 of 20')
        expect(grid.querySelector('.selected')?.textContent).toBe('Photo 20')
        expect(api.mediaSearch.search).toHaveBeenCalledTimes(1)

        api.mediaSearch.search.mockResolvedValueOnce({results: results.slice(19)})
        await act(async () => button('Load more results').click())
        expect(api.mediaSearch.search).toHaveBeenLastCalledWith({query: 'site', page: 2, perPage: 20, type: 'image'})
        expect(summary()).toBe('Showing 19-24 of 24')
        expect(grid.children).toHaveLength(6)
        act(() => button('Previous').click())
        act(() => grid.querySelector<HTMLElement>('.msp-result-item')!.click())
        act(() => button('Confirm Selection (2)').click())
        expect(onSelect).toHaveBeenCalledWith([results[12], results[19]])

        api.mediaSearch.search.mockResolvedValueOnce({results: results.slice(0, 9)})
        await act(async () => button('Search').click())
        expect(summary()).toBe('Showing 1-6 of 9')
        expect(grid.querySelector('.selected')).toBeNull()
    })
})
