import {readFileSync} from 'node:fs'
import {createRequire} from 'node:module'
import {dirname, resolve} from 'node:path'
import type {Plugin} from 'vite'

const moduleSuffix = '/node_modules/monaco-editor/esm/vs/editor/contrib/wordHighlighter/browser/wordHighlighter.js'
const marker = '// Amagon: scoped Monaco 0.58 word-highlighter cancellation fix (#5294).'
const editor = createRequire(import.meta.url).resolve('monaco-editor/editor')
const packagePath = resolve(dirname(editor), '../../package.json')
const installedVersion: unknown = JSON.parse(readFileSync(packagePath, 'utf8')).version

export const isMonacoWordHighlighter = (id: string): boolean =>
    id.split('?')[0].replace(/\\/g, '/').endsWith(moduleSuffix)

// https://github.com/microsoft/monaco-editor/issues/5294
// These promises are owned by the highlighter. Monaco's error handler ignores
// CancellationError and continues reporting every other unexpected error.
export function handleMonacoHighlightCancellation(source: string, version: unknown = installedVersion): string {
    if (version !== '0.58.0') {
        throw new Error('Monaco version changed; review the scoped cancellation fix before upgrading.')
    }
    if (source.includes(marker)) return source
    // 0.58 already catches cancellation of the Delayer. Its callbacks still
    // start async _run calls without forwarding their promises to the Delayer.
    const delayed = /this\.runDelayer\.trigger\(([^\n]+)\)\.catch\(onUnexpectedError\);/g
    const running = /this\._run\(([^)]*)\);/g
    if (!/^import.*\bonUnexpectedError\b.*from/m.test(source)
        || [...source.matchAll(delayed)].length !== 3
        || [...source.matchAll(running)].length !== 8) {
        throw new Error('Monaco word-highlighter source changed; review the scoped cancellation fix before upgrading.')
    }
    return source
        .replace(running, 'this._run($1).catch(onUnexpectedError);') + `\n${marker}\n`
}

export function monacoCancellation(): Plugin {
    const highlighter = {
        name: 'monaco-highlight-cancellation',
        transform(source: string, id: string) {
            if (!isMonacoWordHighlighter(id)) return undefined
            return {code: handleMonacoHighlightCancellation(source), map: null}
        }
    }
    return {
        ...highlighter,
        enforce: 'pre',
        config: () => ({optimizeDeps: {rolldownOptions: {plugins: [highlighter]}}})
    }
}
