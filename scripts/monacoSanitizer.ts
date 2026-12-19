import type {Plugin} from 'vite'

// Monaco imports a copy in its source tree, bypassing the package override.
// Redirect only that file to the installed version in development and builds.
const suffix = '/node_modules/monaco-editor/esm/vs/base/browser/dompurify/dompurify.js'
const replacement = "export {default} from 'dompurify'"
const name = 'amagon-monaco-sanitizer'

export function isMonacoSanitizer(id: string): boolean {
    return id.split('?')[0].replace(/\\/g, '/').endsWith(suffix)
}

export function monacoSanitizer(): Plugin {
    const sanitizer = {
        name,
        load(id: string) {
            if (isMonacoSanitizer(id)) return replacement
        }
    }
    return {
        ...sanitizer,
        enforce: 'pre',
        config: () => ({optimizeDeps: {rolldownOptions: {plugins: [sanitizer]}}})
    }
}
