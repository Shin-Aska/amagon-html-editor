import {describe, expect, it} from 'vitest'
import {interactionGuards, padRect, placeLesson} from '../tutorialPlacement'

const desktop = {width: 1436, height: 850}
const card = {width: 334, height: 206}

describe('tutorial placement', () => {
    it('leaves the full library clear while pointing at the active tab', () => {
        const tab = {x: 71, y: 58, width: 50, height: 42}
        const library = {x: 0, y: 100, width: 251, height: 629}
        const placement = placeLesson(tab, [library], 'right', card, desktop)
        expect(placement.covered).toBe(0)
        expect(placement.left).toBeGreaterThan(library.width)
        expect(placement.direction).toBe('left')
        expect(placement.arrow.top + 7).toBe(tab.y + tab.height / 2)
    })

    it('flips away from the edge and keeps the pointer on the button as the card shifts', () => {
        const button = {x: 1390, y: 820, width: 24, height: 22}
        const placement = placeLesson(button, [], 'bottom', card, desktop)
        expect(placement.covered).toBe(0)
        expect(placement.direction).toBe('bottom')
        expect(placement.left + card.width).toBeLessThan(desktop.width)
        expect(placement.arrow.left + 7).toBe(button.x + button.width / 2)
        expect(placement.arrow.top + 7).toBe(placement.top + card.height)
    })

    it('clips both edges instead of exposing controls outside an offscreen highlight', () => {
        expect(padRect({x: -30, y: 490, width: 110, height: 42}, 4, {width: 375, height: 520}))
            .toEqual({x: 0, y: 486, width: 84, height: 34})
    })

    it('blocks clicks in the gap between two highlights, including when other targets overlap', () => {
        const holes = [
            {x: 0, y: 20, width: 50, height: 50},
            {x: 45, y: 35, width: 10, height: 50},
            {x: 90, y: 40, width: 40, height: 30},
        ]
        const guards = interactionGuards(holes, {width: 140, height: 100})
        const blocked = (x: number, y: number) => guards.some(rect =>
            x >= rect.x && x < rect.x + rect.width && y >= rect.y && y < rect.y + rect.height)
        expect(blocked(10, 40)).toBe(false)
        expect(blocked(52, 50)).toBe(false)
        expect(blocked(100, 60)).toBe(false)
        expect(blocked(60, 45)).toBe(true)
        expect(blocked(20, 90)).toBe(true)
    })
})
