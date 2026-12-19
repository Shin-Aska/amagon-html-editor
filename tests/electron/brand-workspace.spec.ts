import {mkdtemp, rm} from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import {expect, test} from '@playwright/test'
import {launchPortableEditor, stopPortableEditor} from './portableEditorHarness'
import {createProjectThroughUi, settleEditor} from './projectUi'

test('the Amagon 2 launcher remembers appearance and displays a saved local canvas thumbnail', async ({}, info) => {
    const root = await mkdtemp(path.join(os.tmpdir(), 'amagon-brand-'))
    const harness = await launchPortableEditor(root)
    const {page, app} = harness
    try {
        const welcome = page.locator('.welcome-screen')
        const accent = () => page.locator('body').evaluate(body => body.style.getPropertyValue('--color-accent'))
        await expect(welcome.getByRole('heading', {name: 'Amagon 2'})).toBeVisible()
        await expect.poll(accent).toBe('#78C8FF')
        await welcome.getByRole('button', {name: 'Light mode'}).click()
        await expect.poll(accent).toBe('#BF3011')
        await expect.poll(async () => (await page.evaluate(() => window.api.app.getSettings())).settings?.theme).toBe('light')
        await page.reload()
        await expect(welcome.getByRole('button', {name: 'Dark mode'})).toBeVisible()
        await expect.poll(accent).toBe('#BF3011')
        await createProjectThroughUi({harness, name: 'Studio', filePath: path.join(root, 'Studio.amg')})
        await expect(page.frameLocator('.canvas-iframe').getByRole('heading', {name: 'Welcome to Studio'})).toBeVisible()
        // Dismissing onboarding can leave the pointer over a widget. Previews wait for a clear canvas.
        await page.getByRole('button', {name: 'Save project', exact: true}).hover()
        await expect.poll(() => page.evaluate(() => localStorage.getItem('amagon.recent-previews'))).toContain('data:image/jpeg;base64,')
        await page.getByRole('button', {name: 'Switch to dark theme'}).click()
        await expect.poll(accent).toBe('#78C8FF')
        await page.getByTitle('Close project and return to Amagon 2').click()
        const recent = welcome.locator('.recent-item')
        await expect(recent).toContainText('Studio')
        await expect(recent.locator('img')).toHaveJSProperty('naturalWidth', 544)
        await expect(welcome.locator('iframe')).toHaveCount(0)
        await page.screenshot({path: info.outputPath('prism-recent.png')})
        await welcome.getByTitle('List view').click()
        await expect(welcome.locator('.recent-path')).toBeVisible()
        await recent.click()
        await settleEditor(harness)
        await expect(page.locator('#panel-canvas')).toBeVisible()
        await app.evaluate(({BrowserWindow}) => BrowserWindow.getAllWindows()[0].setContentSize(900, 600))
        await page.getByRole('button', {name: 'Toggle code editor panel'}).click()
        await expect(page.locator('.code-editor .monaco-editor')).toBeVisible({timeout: 40000})
        await expect.poll(async () => (await page.locator('.code-editor-body').boundingBox())?.height).toBeGreaterThan(65)
        await page.screenshot({path: info.outputPath('prism-compact-editor.png')})
        await page.getByTitle('Close project and return to Amagon 2').click()
        await welcome.getByTitle('Options for Studio').click()
        await welcome.getByRole('button', {name: 'Remove from recents'}).click()
        await expect(recent).toHaveCount(0)
        await expect.poll(() => page.evaluate(() => localStorage.getItem('amagon.recent-previews'))).toBe('[]')
        expect(harness.pageErrors).toEqual([])
    } finally {
        await stopPortableEditor(harness)
        await rm(root, {recursive: true, force: true})
    }
})
