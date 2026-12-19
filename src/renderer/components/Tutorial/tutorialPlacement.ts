import type {TutorialPlacement} from '../../store/tutorialStore'

interface Size {
    width: number
    height: number
}

export interface SpotlightRect extends Size {
    x: number
    y: number
}

const edge = 12
const gap = 16

function clamp(value: number, min: number, max: number) {
    return Math.max(min, Math.min(value, max))
}

export function padRect(rect: SpotlightRect, padding: number, viewport: Size): SpotlightRect {
    const x = clamp(rect.x - padding, 0, viewport.width)
    const y = clamp(rect.y - padding, 0, viewport.height)
    return {
        x, y,
        width: clamp(rect.x + rect.width + padding, x, viewport.width) - x,
        height: clamp(rect.y + rect.height + padding, y, viewport.height) - y,
    }
}

// Cut one hole at a time. A single bounding box around multiple targets would
// also allow clicks on unrelated controls in between (e.g. widgets and canvas).
export function interactionGuards(holes: SpotlightRect[], viewport: Size): SpotlightRect[] {
    let areas = [{x: 0, y: 0, ...viewport}]
    for (const hole of holes) {
        areas = areas.flatMap(area => {
            const {x, y, width, height} = area
            const left = Math.max(x, hole.x), top = Math.max(y, hole.y)
            const right = Math.min(x + width, hole.x + hole.width)
            const bottom = Math.min(y + height, hole.y + hole.height)
            if (left >= right || top >= bottom) return [area]
            return [
                {x, y, width, height: top - y},
                {x, y: bottom, width, height: y + height - bottom},
                {x, y: top, width: left - x, height: bottom - top},
                {x: right, y: top, width: x + width - right, height: bottom - top},
            ].filter(rect => rect.width > 0 && rect.height > 0)
        })
    }
    return areas
}

// Prefer the requested side, then the first clear side. When a large surface
// fills the viewport, keep the origin of a drag clear and cover as little as possible.
export function placeLesson(target: SpotlightRect, others: SpotlightRect[], preferred: TutorialPlacement,
                            box: Size, viewport: Size) {
    const x = target.x + target.width / 2
    const y = target.y + target.height / 2
    const group = [target, ...others]
    const sides = {
        top: {left: x - box.width / 2, top: Math.min(...group.map(r => r.y)) - box.height - gap},
        bottom: {left: x - box.width / 2, top: Math.max(...group.map(r => r.y + r.height)) + gap},
        left: {left: Math.min(...group.map(r => r.x)) - box.width - gap, top: y - box.height / 2},
        right: {left: Math.max(...group.map(r => r.x + r.width)) + gap, top: y - box.height / 2},
    }
    const opposite = {left: 'right', right: 'left', bottom: 'top', top: 'bottom'} as const
    const order = new Set<TutorialPlacement>([preferred, opposite[preferred], 'bottom', 'top', 'right', 'left'])
    const candidates = [...order].map(side => {
        const left = clamp(sides[side].left, edge, viewport.width - box.width - edge)
        const top = clamp(sides[side].top, edge, viewport.height - box.height - edge)
        const right = left + box.width
        const bottom = top + box.height
        const overlap = (rect: SpotlightRect) =>
            Math.max(0, Math.min(right, rect.x + rect.width + gap) - Math.max(left, rect.x - gap)) *
            Math.max(0, Math.min(bottom, rect.y + rect.height + gap) - Math.max(top, rect.y - gap))
        const covered = others.reduce((area, rect) => area + overlap(rect), overlap(target))
        // Use final coordinates, never the previous lesson's animated DOM bounds.
        const arrow = {
            left: side === 'left' ? right - 7 : side === 'right' ? left - 7 : clamp(x, left + 18, right - 18) - 7,
            top: side === 'top' ? bottom - 7 : side === 'bottom' ? top - 7 : clamp(y, top + 18, bottom - 18) - 7,
        }
        return {left, top, covered, arrow, direction: covered ? 'none' as const : opposite[side]}
    })
    return candidates.reduce((best, candidate) => candidate.covered < best.covered ? candidate : best)
}
