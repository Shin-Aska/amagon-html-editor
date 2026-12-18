import {dirname} from 'node:path'
import type {Plugin} from 'vite'

// Monaco 0.54 imports a copy in its source tree, bypassing the package override.
// Redirect only that file to the installed version in development and builds.
const suffix = '/node_modules/monaco-editor/esm/vs/base/browser/dompurify/dompurify.js'
const replacement = "export {default} from 'dompurify'"
const name = 'amagon-monaco-sanitizer'

export function isMonacoSanitizer(id: string): boolean {
    return id.split('?')[0].replace(/\\/g, '/').endsWith(suffix)
}

export function monacoSanitizer(): Plugin {
    return {
        name,
        enforce: 'pre',
        load(id) {
            if (isMonacoSanitizer(id)) return replacement
        },
        config: () => ({
            optimizeDeps: {
                esbuildOptions: {
                    plugins: [{
                        name,
                        setup(build) {
                            build.onLoad({filter: /dompurify\.js$/}, ({path}) => {
                                if (!isMonacoSanitizer(path)) return undefined
                                return {contents: replacement, loader: 'js', resolveDir: dirname(path)}
                            })
                        }
                    }]
                }
            }
        })
    }
}
