// @vitest-environment node
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import {expect, it} from 'vitest'
import {frameworkAssets} from '../src/shared/frameworkAssets'

const text = (file: string) => readFileSync(file, 'utf8').replace(/\r\n/g, '\n')

it.each([
    [frameworkAssets.bootstrapCss, 'dist/css/bootstrap.min.css'],
    [frameworkAssets.bootstrapJs, 'dist/js/bootstrap.bundle.min.js'],
    [frameworkAssets.highlightCss, 'styles/github-dark.min.css'],
    [frameworkAssets.iconsCss, 'font/bootstrap-icons.min.css']
])('ships the installed version of %s for offline previews and exports', (asset, source) => {
    const [name, version] = asset.split('/')
    const installed = join('node_modules', name)
    expect(version).toBe(JSON.parse(text(join(installed, 'package.json'))).version)
    const upstream = text(join(installed, source))
    // Icons are distributed with css/ and fonts/ as sibling directories.
    const expected = asset === frameworkAssets.iconsCss ? upstream.replaceAll('"fonts/', '"../fonts/') : upstream
    expect(text(join('public/frameworks', asset))).toBe(expected)
})
