import assert from 'node:assert/strict'
import {readFileSync, readdirSync, statSync} from 'node:fs'
import {join, normalize} from 'node:path'
import {extractFile, listPackage} from '@electron/asar'

const archive = process.argv[2]
assert(archive?.endsWith('app.asar'), 'Pass the path to a packaged app.asar')
const metadata = JSON.parse(extractFile(archive, 'package.json').toString())
const source = JSON.parse(readFileSync('package.json', 'utf8'))
assert.equal(metadata.name, source.name)
assert.equal(metadata.version, source.version)

const entries = listPackage(archive).map(file => file.replaceAll('\\', '/'))
// Vite builds Monaco with our sanitizer. Never ship the unmodified copies
// alongside it, but retain the upstream license and third-party notices.
assert(!entries.some(file => /\/node_modules\/monaco-editor\/(dev|esm|min)\//.test(file)),
    'Found a redundant copy of Monaco in the application archive')
for (const name of ['LICENSE', 'ThirdPartyNotices.txt']) {
    assert(entries.includes('/node_modules/monaco-editor/' + name), 'Missing Monaco ' + name)
}
const editor = entries.find(file => /^\/out\/renderer\/assets\/localMonaco-[^/]+\.js$/.test(file))
assert(editor, 'Missing the local code editor bundle')
const sanitizer = source.overrides['monaco-editor'].dompurify
assert(extractFile(archive, normalize(editor.slice(1))).includes('DOMPurify ' + sanitizer),
    'The code editor did not bundle the pinned DOMPurify version')

let checked = 0
for (const file of readdirSync('out', {recursive: true})) {
    const local = join('out', file)
    if (!statSync(local).isFile()) continue
    const packaged = extractFile(archive, local)
    assert(packaged.equals(readFileSync(local)), 'Packaged output differs from build at ' + local)
    checked++
}
console.log(`Verified Amagon ${metadata.version}, DOMPurify ${sanitizer} and ${checked} build files`)
