import {defineConfig} from '@playwright/test'

const preview = process.env.AMAGON_WEB_PREVIEW === '1'
const server = preview ? 'vite preview --config vite.config.ts' : 'npm run dev:web --'

export default defineConfig({
    testDir: './tests/browser',
    workers: 1,
    timeout: 90_000,
    expect: {timeout: 10_000},
    outputDir: '.omo/evidence/browser-tests',
    reporter: 'list',
    use: {
        baseURL: 'http://127.0.0.1:5174',
        channel: 'chromium',
        trace: 'retain-on-failure',
        screenshot: 'only-on-failure'
    },
    webServer: {
        command: `${server} --host 127.0.0.1 --port 5174 --strictPort`,
        url: 'http://127.0.0.1:5174',
        reuseExistingServer: !preview && !process.env.CI
    }
})
