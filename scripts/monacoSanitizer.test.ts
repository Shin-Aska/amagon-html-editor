// @vitest-environment node
import {createRequire} from 'node:module'
import {resolve} from 'node:path'
import {describe, expect, it} from 'vitest'
import {build} from 'vite'
import {isMonacoSanitizer, monacoSanitizer} from './monacoSanitizer'

const entry = resolve('node_modules/monaco-editor/esm/vs/base/browser/dompurify/dompurify.js')

describe('Monaco sanitizer', () => {
    it('only redirects the embedded Monaco copy, including on Windows', () => {
        expect(isMonacoSanitizer(entry)).toBe(true)
        expect(isMonacoSanitizer(entry.replace(/\//g, '\\') + '?v=2')).toBe(true)
        expect(isMonacoSanitizer('/app/src/dompurify/dompurify.js')).toBe(false)
        expect(isMonacoSanitizer('/app/node_modules/dompurify/dist/purify.es.mjs')).toBe(false)
    })

    it('uses the installed sanitizer in the actual renderer bundle', async () => {
        const version = createRequire(entry)('dompurify').version
        const result = await build({
            plugins: [monacoSanitizer()],
            configFile: false,
            logLevel: 'silent',
            build: {
                lib: {entry, formats: ['es'], fileName: 'sanitizer'},
                write: false, minify: false
            }
        })
        const output = Array.isArray(result) ? result[0] : result
        if (!('output' in output)) throw new Error('Expected a complete Vite build')
        const chunk = output.output[0]
        expect(chunk.code).toContain(version)
        expect(chunk.code).not.toContain('DOMPurify 3.4.17')
    })
})
