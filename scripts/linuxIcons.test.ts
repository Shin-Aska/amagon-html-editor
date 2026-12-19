// @vitest-environment node
import {readFileSync} from 'node:fs';
import path from 'node:path';
import {expect, it} from 'vitest';
import {LINUX_ICON_SIZES, pngSize, verifyIconSet} from './linuxIconContract.mjs';

it('provides square transparent Linux icons from 2048px down to 16px', () => {
  expect(LINUX_ICON_SIZES[0]).toBe(16);
  expect(LINUX_ICON_SIZES.at(-1)).toBe(2048);
  verifyIconSet(path.resolve('assets/icons'));
  for (const size of LINUX_ICON_SIZES) {
    const bytes = readFileSync(path.resolve(`assets/icons/${size}x${size}.png`));
    expect(bytes[25], `${size}px icon retains an alpha channel`).toBe(6);
  }
});

it('uses the square Prism master for the launcher set and ships a matching Overprint window icon', () => {
  const master = readFileSync(path.resolve('assets/app.png'));
  expect(pngSize(master)).toEqual({width: 1024, height: 1024});
  expect(readFileSync(path.resolve('assets/icons/1024x1024.png')).equals(master)).toBe(true);
  expect(pngSize(readFileSync(path.resolve('assets/overprint.png')))).toEqual({width: 256, height: 256});
  const config = JSON.parse(readFileSync('package.json', 'utf8'));
  expect(config.build.linux.icon).not.toBe('assets/app.png');
});

it('keeps the launcher filename and Electron X11/Wayland identity synchronized', () => {
  const config = JSON.parse(readFileSync('package.json', 'utf8'));
  expect(config.desktopName).toBe(`${config.name}.desktop`);
  // electron-builder 27 always derives the launcher filename from desktopName.
  expect(config.build.linux).not.toHaveProperty('syncDesktopName');
  expect(config.build.linux.icon).toBe('assets/icons');
});
