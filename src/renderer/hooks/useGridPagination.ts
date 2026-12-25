import {useCallback, useLayoutEffect, useMemo, useState} from 'react'

// CSS auto-fill resolves to one pixel length per track, including empty slots.
// Ignore the zero-height implicit rows left briefly when a grid shrinks.
function trackCount(tracks: string): number {
    return tracks.split(' ').filter(track => parseFloat(track) > 0).length
}

export function useGridPagination<T>(items: readonly T[], filter?: string) {
    const [pageSize, setPageSize] = useState(0)
    // Keep an item in view across resizes, even if its page number changes.
    const [anchor, showItem] = useState(0)

    const gridRef = useCallback((grid: HTMLDivElement | null) => {
        if (!grid) return
        const measure = () => {
            const style = getComputedStyle(grid)
            const columns = trackCount(style.gridTemplateColumns)
            const rows = trackCount(style.gridTemplateRows)
            setPageSize(Math.max(1, columns * rows))
        }
        measure()
        if (typeof ResizeObserver === 'undefined') return
        const observer = new ResizeObserver(measure)
        observer.observe(grid)
        return () => observer.disconnect()
    }, [])

    useLayoutEffect(() => showItem(0), [filter])
    const lastIndex = Math.max(0, items.length - 1)
    useLayoutEffect(() => {
        showItem(index => Math.min(index, lastIndex))
    }, [lastIndex])

    const size = Math.max(1, pageSize)
    const currentPage = Math.floor(Math.min(anchor, lastIndex) / size) + 1
    const totalPages = Math.max(1, Math.ceil(items.length / size))
    const startIndex = (currentPage - 1) * size
    const endIndex = Math.min(startIndex + pageSize, items.length)
    const visibleItems = useMemo(() => items.slice(startIndex, endIndex), [items, startIndex, endIndex])

    return {
        gridRef, visibleItems, showItem,
        startIndex, endIndex, total: items.length, currentPage, totalPages,
        previousPage: () => showItem(Math.max(0, startIndex - size)),
        nextPage: () => showItem(Math.min(lastIndex, startIndex + size)),
    }
}
