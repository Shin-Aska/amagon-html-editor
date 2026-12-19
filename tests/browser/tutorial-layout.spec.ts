import {expect, test} from '@playwright/test'
import {lesson, walkEditorTour} from '../tutorialUi'

test('Getting started highlights the active launcher and hands off to the correct wizard', async ({page}) => {
    await page.setViewportSize({width: 375, height: 520})
    await page.goto('/')
    await page.getByRole('button', {name: 'Tutorials', exact: true}).click()
    await expect(lesson(page, 'start-project')).toContainText('JSON')
    await page.keyboard.press('ArrowRight')
    const frameworks = lesson(page, 'welcome-starters')
    await expect(frameworks).toBeVisible()
    await expect(page.locator('.tutorial-outline')).toBeInViewport({ratio: 1})
    await page.keyboard.press('ArrowRight')
    await expect(lesson(page, 'welcome-mode')).toBeVisible()
    await page.keyboard.press('Tab')
    await expect(page.getByRole('button', {name: 'Light mode'})).toBeFocused()
    await page.keyboard.press('Enter')
    await expect(page.getByRole('button', {name: 'Dark mode'})).toBeVisible()
    await page.keyboard.press('ArrowLeft')
    await expect(frameworks).toBeVisible()
    await page.getByRole('button', {name: /Tailwind CSS/}).click()
    await expect(page.locator('.tutorial-info-box')).toHaveCount(0)
    await expect(page.locator('input[name="framework"][value="tailwind"]')).toBeChecked()
})

test('the full editor tour works with drawers and compact toolbar controls', async ({page}) => {
    await page.setViewportSize({width: 375, height: 520})
    await page.goto('/')
    await page.getByRole('button', {name: /New Project/}).click()
    await page.getByLabel('Project Name').fill('Pocket')
    await page.getByRole('button', {name: 'Create Project', exact: true}).click()
    await walkEditorTour(page, {tryCodeView: true})
    await lesson(page, 'completion').getByRole('button', {name: 'Finish'}).click()
    await expect(page.locator('.editor-drawer')).toHaveCount(0)
    await expect(page.locator('[data-tutorial-dock]')).toHaveCount(0)
    await expect(page.getByRole('button', {name: 'Code', exact: true})).toHaveAttribute('aria-pressed', 'true')
    await expect(page.locator('.status-icon')).toHaveText('Saved')
})

test('a search field in a tutorial drawer keeps cursor keys and lets Escape exit the tour', async ({page}) => {
    await page.setViewportSize({width: 390, height: 780})
    await page.goto('/')
    await page.getByRole('button', {name: /New Project/}).click()
    await page.getByLabel('Project Name').fill('Keyboard')
    await page.getByRole('button', {name: 'Create Project', exact: true}).click()
    await page.getByRole('button', {name: 'Explore the editor'}).click()
    for (const id of ['welcome', 'canvas-intro', 'sidebar-pages', 'page-context-menu']) {
        await lesson(page, id).getByRole('button', {name: 'Next'}).click()
    }
    const search = page.locator('.drawer-sidebar').getByPlaceholder('Search widgets...')
    await search.fill('Button')
    await search.press('ArrowLeft')
    await expect(lesson(page, 'sidebar-widgets')).toBeVisible()
    await search.press('Escape')
    await expect(page.locator('.tutorial-overlay')).toHaveCount(0, {timeout: 2500})
    await expect(page.locator('.editor-drawer')).toHaveCount(0)
})

test('resizing during a lesson keeps the right panel visible and allows a real drop', async ({page}) => {
    await page.goto('/')
    await page.getByRole('button', {name: /Vanilla HTML/}).click()
    await page.getByLabel('Project Name').fill('Practice')
    await page.getByRole('button', {name: 'Create Project', exact: true}).click()
    await page.getByRole('button', {name: 'Explore the editor'}).click()
    for (const id of ['welcome', 'canvas-intro', 'sidebar-pages', 'page-context-menu', 'sidebar-widgets']) {
        await lesson(page, id).getByRole('button', {name: 'Next'}).click()
    }
    await expect(lesson(page, 'drag-widget')).toBeVisible()
    await page.evaluate(() => {
        window.addEventListener('error', event => {
            if (event.message.includes('ResizeObserver')) document.body.dataset.tourResizeError = event.message
        })
    })
    await page.setViewportSize({width: 390, height: 780})
    const drawer = page.locator('.drawer-sidebar')
    await expect(drawer.locator('[data-tutorial="sidebar-tab-widgets"]')).toHaveAttribute('aria-pressed', 'true')
    await drawer.getByPlaceholder('Search widgets...').fill('Button')
    const canvas = page.locator('.canvas-iframe')
    const source = drawer.locator('.widget-item[aria-label="Button"]')
    // Moving off the source activates the drag sensor and uncovers the canvas.
    // dragTo would wait for the destination to be exposed before moving at all.
    await source.hover()
    const from = (await source.boundingBox())!
    await page.mouse.down()
    await page.mouse.move(from.x + from.width / 2 + 18, from.y + from.height / 2, {steps: 6})
    await expect(drawer).toBeHidden()
    const to = (await canvas.boundingBox())!
    await page.mouse.move(to.x + 140, to.y + 165, {steps: 12})
    await page.mouse.up()
    await expect(lesson(page, 'inspector')).toBeVisible()
    await expect(page.locator('.drawer-inspector .inspector')).toBeVisible()
    await expect(canvas.contentFrame().getByRole('button', {name: 'Button', exact: true})).toBeVisible()
    await page.setViewportSize({width: 1280, height: 780})
    await expect(page.locator('#panel-right .inspector')).toBeVisible()
    await expect(lesson(page, 'inspector')).toBeVisible()
    await expect(page.locator('body')).not.toHaveAttribute('data-tour-resize-error', /./)
    await page.keyboard.press('Escape')
    await expect(page.locator('.tutorial-overlay')).toHaveCount(0)
})
