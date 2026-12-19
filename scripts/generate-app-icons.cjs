// Run with Electron so its existing image codecs produce deterministic size variants.
const {app, nativeImage} = require('electron');
const {readFileSync, writeFileSync, mkdirSync, mkdtempSync, rmSync} = require('node:fs');
const path = require('node:path');
const os = require('node:os');

const profile = mkdtempSync(path.join(os.tmpdir(), 'amagon-icon-generator-'));
app.setPath('userData', profile);
app.whenReady().then(async () => {
  const {LINUX_ICON_SIZES, pngSize, verifyIconSet} = await import('./linuxIconContract.mjs');
  const master = readFileSync(path.resolve('assets/app.png'));
  if (pngSize(master).width !== pngSize(master).height) throw new Error('Expected a square PNG master');
  const image = nativeImage.createFromBuffer(master);
  if (image.isEmpty()) throw new Error('Could not decode the existing application icon');
  const directory = path.resolve('assets/icons');
  mkdirSync(directory, {recursive: true});
  for (const size of LINUX_ICON_SIZES) {
    const bytes = size === pngSize(master).width ? master : image.resize({width: size, height: size, quality: 'best'}).toPNG();
    writeFileSync(path.join(directory, `${size}x${size}.png`), bytes);
  }
  verifyIconSet(directory);
  console.log(`Generated ${LINUX_ICON_SIZES.length} transparent icons (${LINUX_ICON_SIZES.join(', ')} px) from the existing ${pngSize(master).width}px logo.`);
  rmSync(profile, {recursive: true, force: true});
  app.exit(0);
}).catch(error => {
  console.error(error);
  rmSync(profile, {recursive: true, force: true});
  app.exit(1);
});
