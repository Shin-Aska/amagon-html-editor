// Local preparation only. Resolve links at the exact commit used to build the release.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, posix } from 'node:path';
import { parseArgs } from 'node:util';

const { values } = parseArgs({ options: { base: { type: 'string' }, 'run-id': { type: 'string' } } });
const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim();
const sha = git('rev-parse', 'HEAD');
const read = file => git('show', sha + ':' + file);
const { version, name, build } = JSON.parse(read('package.json'));
const lock = JSON.parse(read('package-lock.json'));
assert.match(version, /^\d+\.\d+\.\d+$/);
assert.equal(lock.version, version);
assert.equal(lock.packages[''].version, version);
const tag = 'v' + version;
const previous = values.base ?? git('describe', '--tags', '--abbrev=0', '--match', 'v[0-9]*', 'HEAD^');
assert.match(previous, /^v\d+\.\d+\.\d+$/);
assert.notEqual(previous, tag);
git('merge-base', '--is-ancestor', 'refs/tags/' + previous, sha);
const run = values['run-id'];
if (run !== undefined) assert.match(run, /^[1-9]\d*$/);

const repo = 'Shin-Aska/amagon-html-editor';
const github = 'https://github.com/' + repo;
const raw = 'https://raw.githubusercontent.com/' + repo + '/' + sha + '/';
const base = 'docs/releases/' + version;
const files = new Set(git('ls-tree', '-r', '--name-only', sha, '--', 'docs').split('\n'));
function link(relative) {
  const [file, fragment] = relative.split('#');
  const path = posix.join(base, file);
  assert(files.has(path), 'Missing release reference at ' + sha + ': ' + path);
  const prefix = path.endsWith('.md') ? github + '/blob/' + sha + '/' : raw;
  return prefix + path + (fragment ? '#' + fragment : '');
}

const notes = read(base + '/notes.md').replaceAll('\r\n', '\n');
const heading = '# Amagon ' + version + '\n';
assert(notes.startsWith(heading), 'Release title must match package.json');
const sections = notes.slice(heading.length).split('\n## Downloads\n');
assert.equal(sections.length, 2, 'Expected one Downloads section');
const content = sections[0].trim().replace(/\]\(([^)]+)\)/g, (match, target) =>
  /^https?:\/\//.test(target) ? match : '](' + link(target) + ')');
const picture = /<picture>\s*<source media="\(prefers-color-scheme: dark\)" srcset="([^"]+)">\s*<img src="([^"]+)" alt="([^"]+)">\s*<\/picture>/g;
const hubBody = content.replace(picture, (html, dark, light) =>
  html.replace('srcset="' + dark + '"', 'srcset="' + link(dark) + '"')
    .replace('src="' + light + '"', 'src="' + link(light) + '"'));
// GitLab uses an ordinary image and a link to its alternate color scheme.
let count = 0;
const labBody = content.replace(picture, (_, dark, light, alt) => {
  const mainDark = count++ % 2 === 0;
  return '![' + alt + '](' + link(mainDark ? dark : light) + ')\n\n' +
    '[View in ' + (mainDark ? 'Overprint' : 'Prism') + '](' + link(mainDark ? light : dark) + ')';
});
assert(count > 0 && !labBody.includes('<picture>'), 'Check the picture markup in notes.md');

const product = build.productName.replaceAll(' ', '-');
const download = github + '/releases/download/' + tag + '/';
const links = [
  product + '-Setup-' + version + '.exe',
  product + '-' + version + '.AppImage',
  name + '_' + version + '_amd64.deb',
].map(name => ({ name, url: download + name, link_type: 'package' }));
const workflow = run ? '[Build and test results](' + github + '/actions/runs/' + run + ')'
  : '[Release workflow](' + github + '/actions/workflows/release.yml)';
const footer = `

## Downloads

| Platform | Download |
| --- | --- |
| Windows x64 | [Windows installer](${links[0].url}) |
| Linux x64 | [AppImage](${links[1].url}) · [Debian / Ubuntu](${links[2].url}) |

The Windows installer is unsigned. Verify your download against the [SHA-256 checksums](${download}SHA256SUMS.txt). This release does not include a macOS build.

[Full changelog from ${previous}](${github}/compare/${previous}...${sha}) · [Validation report](${link('validation.md')}) · ${workflow}
`;

const output = join('release', version, 'drafts');
mkdirSync(output, { recursive: true });
writeFileSync(join(output, 'github.md'), hubBody + footer);
writeFileSync(join(output, 'gitlab.md'), labBody + footer);
writeFileSync(join(output, 'gitlab-assets.json'), JSON.stringify(links, null, 2) + '\n');
console.log('Prepared', tag, 'from', sha, 'in', output);
