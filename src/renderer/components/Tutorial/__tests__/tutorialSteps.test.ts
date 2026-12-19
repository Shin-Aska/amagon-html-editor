import {describe, expect, it} from 'vitest'
import {getTutorialSteps, tutorialSteps} from '../tutorialSteps'

describe('main tutorial toolbar coverage', () => {
    it('distinguishes workspace appearance, page schemes and motion', () => {
        const appearance = tutorialSteps.find(step => step.id === 'app-mode')!
        expect(appearance.body).toContain('Prism')
        expect(appearance.body).toContain('Overprint')
        expect(appearance.highlightOnly).not.toBe(true)
        expect(tutorialSteps.find(step => step.id === 'page-color-scheme')).toMatchObject({
            target: '[data-tutorial="page-color-scheme"]', highlightOnly: true,
        })
    })

    it('covers all three views and the site preview independently of the canvas devices', () => {
        const views = tutorialSteps.find(step => step.id === 'toolbar-code')!
        expect(views.target).toBe('[data-tutorial="editor-views"]')
        for (const name of ['Canvas', 'Split', 'Code']) expect(views.title).toContain(name)
        expect(tutorialSteps.find(step => step.id === 'page-preview')?.target).toBe('[data-tutorial="page-preview"]')
        expect(tutorialSteps.find(step => step.id === 'toolbar-undo-redo')?.fallbackTarget)
            .toBe('[data-tutorial="project-actions"]')
    })

    it('explains the project format available on each platform', () => {
        const saveLesson = (desktop: boolean) => getTutorialSteps(desktop).find(step => step.id === 'toolbar-save')!
        expect(saveLesson(true).body).toContain('.amg')
        expect(saveLesson(false).body).toContain('JSON')
        expect(saveLesson(false).body).not.toContain('.amg')
    })

    it('introduces export before the preview controls', () => {
        const stepIds = tutorialSteps.map((step) => step.id);
        const exportIndex = stepIds.indexOf('toolbar-export');
        const viewportIndex = stepIds.indexOf('toolbar-viewport');

        expect(exportIndex).toBeGreaterThan(stepIds.indexOf('sidebar-layers'));
        expect(exportIndex).toBeLessThan(viewportIndex);
        expect(tutorialSteps[exportIndex]).toMatchObject({
            target: '[data-tutorial="toolbar-export"]',
            title: 'Export your site',
            action: {type: 'none'},
            autoAdvance: false
        })
    });

    it('explains the editor-only motion preference after responsive preview', () => {
        const stepIds = tutorialSteps.map((step) => step.id);
        const motionIndex = stepIds.indexOf('toolbar-motion-preview');

        expect(motionIndex).toBeGreaterThan(stepIds.indexOf('toolbar-viewport'));
        expect(motionIndex).toBeLessThan(stepIds.indexOf('toolbar-undo-redo'));
        expect(tutorialSteps[motionIndex]).toMatchObject({
            target: '[data-tutorial="toolbar-motion-preview"]',
            title: 'Motion preview',
            action: {type: 'none'},
            autoAdvance: false
        });
        expect(tutorialSteps[motionIndex]?.body).toContain('System, Full, or Reduced');
        expect(tutorialSteps[motionIndex]?.body).toContain('exported sites')
    })
});
