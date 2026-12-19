# Amagon 2.0.0 release checks

Tested on Windows x64 on 19 December 2026 UTC. The local checks used Node.js 26.11.0, npm 11.20.0 and Electron 45.8.2. A clean checkout also passed installation, type checking and the web build with Node.js 22.24.0 and npm 10.9.9. The [release workflow](https://github.com/Shin-Aska/amagon-html-editor/actions/workflows/release.yml) runs on Windows and Linux with Node.js 22. Check the run for the exact release commit before publishing.

## Regression results

| Local check | Result |
| --- | --- |
| Clean install and dependency tree | `npm ci` and `npm ls --all` passed |
| TypeScript and production builds | Both TypeScript projects, the desktop app and the web editor passed |
| Unit and integration tests | 1,338 passed in 128 files |
| Electron process ownership | 10 passed |
| Windows desktop | 52 passed |
| Chromium on the production web build | 13 passed |
| Extracted Windows installer | 27 release tests passed |
| Repeated shutdown | 28 clean exits and no changes to the sample files |

The full desktop run covered saving, recovery, legacy conversion, offline assets, code editing, themes, tutorials and project sharing. The packaged tests ran with isolated profiles against the executable extracted from the NSIS installer. All 90 extracted files matched the unpacked build. All 2,119 files in the local desktop build also matched their entries in `app.asar`.

The shutdown checks opened a launcher with ten recent projects 16 times, opened and closed a project six times and quit with active preview frames six times. Both normal and immediate exits returned zero. The packaged app served the local Bootstrap stylesheet and script, and loaded the icon and Inter fonts.

## Upgrading and test isolation

The [published Windows 1.11.1 build](https://github.com/Shin-Aska/amagon-html-editor/releases/tag/v1.11.1) created a project offline in a disposable profile with Ocean light selected. Amagon 2 opened it from Recents without modifying the project file. The app palette and the site's heading color persisted. A heading edited and saved in 2.0 survived a second launch. MCP stayed off and a fixture representing old AI settings stayed unchanged.

Windows can [reuse a parent process ID](https://learn.microsoft.com/en-us/windows/win32/cimwin32prov/win32-process). The Windows test harness verifies the main process by its launch token and profile. It checks the executable and creation time at each level of the process tree, then rechecks each captured process individually before cleanup. The legacy asset repair test passed three consecutive times after this change.

## Welcome, editor and tutorials

- Imported [Iris](Iris.amagon-ui-theme.json), reloaded the editor, switched modes, canceled a preview and restored Prism and Overprint. The welcome artwork followed the palette without fetching the old PNGs. The New Project button reached at least 4.5 to 1 text contrast for seven test accents in each mode. Forced colors were also checked.
- A new regression test caught a resize loop at the minimum panel widths before the fix. It checks that the selected heading and its outline stay aligned and that zooming the mobile canvas keeps its displayed width. A separate run tested 17 window size changes without a resize error.
- The desktop walkthrough uses a sample project. Tests checked startup preferences, all six lessons, replay, unsaved edits and the active sharing session. The browser walkthrough ends after the editor lessons. The drag-and-drop test now checks for resize errors when a floating lesson docks below the editor and moves back. It passed five consecutive runs after the fix.
- The desktop MCP tests covered read-only access, review, YOLO mode, widget and theme proposals, multi-page interactions and revocation. The current server offers 16 read-only tools and 24 additional tools in editing modes. See the [connection guide](../../mcp.md).

## Dependencies

The initial npm audit reported one high and 11 moderate findings in development dependencies. After updating the build tools and lockfile, both `npm audit` and `npm audit --omit=dev` reported zero findings. These results describe the locked dependency tree at test time.

- The exact development dependency [electron-builder 27.0.0-alpha.18](https://github.com/electron-userland/electron-builder/releases/tag/electron-builder%4027.0.0-alpha.18) removes the affected legacy packaging chain that remained on 26.18.0. Recheck the [v27 migration guide](https://www.electron.build/docs/migration/v27-build-changes/) when moving to a stable release.
- Node type declarations stay on 22 to match CI. Tailwind CSS stays on 3.4.19 because the offline browser script uses 3.4.17 and the desktop preview uses the Tailwind 3 PostCSS API.
- The lockfile resolves `tar` 8.1.10 for `node-gyp`. Monaco 0.58.0 uses DOMPurify 3.5.1 in the built editor. The package check verifies that version and excludes redundant, unmodified Monaco bundles while retaining the licenses.
- The bundled Bootstrap 5.3.9, Bootstrap Icons 1.13.2 and Highlight.js 11.13.0 files are checked against their npm packages.

## Multi-page site

The [18 December report](validation-2026-12-18.md#multi-page-site) records the 245-block Loopform site and 2,035-block catalog exercises, including export and offline navigation. Those measurements, earlier tool counts and installer hashes belong to the earlier build.

## Release files

The [release workflow](../../../.github/workflows/release.yml) checks the packages and stages a Windows x64 installer, a Linux x64 AppImage, a Debian package and `SHA256SUMS.txt` on an unpublished draft. Use the checksums attached to that draft or release for those exact files. On Windows run `Get-FileHash -Algorithm SHA256 -LiteralPath <installer>` with the downloaded file path. On Linux run `sha256sum -c --ignore-missing SHA256SUMS.txt` in the download folder.

The Windows installer is unsigned. The tests did not install software into the host operating system. Amagon uses manual downloads and ships no update feed. This release does not include a macOS build.
