import type {ReactNode} from 'react'
import type {useGridPagination} from '../../hooks/useGridPagination'
import './AssetManager.css'

interface MediaPaginationProps {
    page: ReturnType<typeof useGridPagination>
    children?: ReactNode
}

export default function MediaPagination({page, children}: MediaPaginationProps): JSX.Element | null {
    if (!page.total) return null

    return (
        <div className="am-pagination">
            <span className="am-pagination-summary" aria-live="polite">
                Showing {page.startIndex + 1}-{page.endIndex} of {page.total}
            </span>
            {children}
            <div className="am-pagination-controls">
                <button className="am-page-btn" onClick={page.previousPage} disabled={page.currentPage === 1}>
                    Previous
                </button>
                <span className="am-page-status">Page {page.currentPage} of {page.totalPages}</span>
                <button className="am-page-btn" onClick={page.nextPage} disabled={page.currentPage === page.totalPages}>
                    Next
                </button>
            </div>
        </div>
    )
}
