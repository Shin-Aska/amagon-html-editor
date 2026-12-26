# Amagon 2.1.0 release checks

Local checks ran on 25 and 26 December 2026 UTC. The final builds use Electron 45.8.2 and the application code from `111117b`. Windows x64 used Node.js 26.11.0 and npm 11.20.0. An isolated Debian 12 x64 container used Node.js 22.24.0 and npm 10.9.9. All 698 tracked files in the Linux source archive matched the Git objects before the build.

## Regression results

| Local check | Windows x64 | Debian 12 x64 |
| --- | --- | --- |
| Dependencies | `npm ls --all` passed | `npm ci` and `npm ls --all` passed |
| Unit and integration tests | 1,503 passed in 131 files | 1,503 passed in 131 files |
| Electron process ownership | 10 passed | 10 passed |
| TypeScript | Both projects passed | Both projects passed |
| Production builds | Desktop and web passed | Desktop and web passed |
| Chromium on the production web editor | 13 passed on an earlier candidate | 13 passed |
| Desktop from source | 61 passed at `7909555` | 36 release tests passed |
| Packaged desktop | 36 passed at `7909555` | 36 passed from the Debian package. Tide Atlas passed in both packages. |

The last two fixes adjusted newly created sections and the timing of screenshots after a scroll. Windows export checks covered the new layouts at `d074537`. The final interactive checks ran under Xvfb on Linux. The extra Windows desktop tests rely on Windows process identification and stopped at that step when tried on Linux. The Linux runs used the [portable suite from the regression workflow](../../../.github/workflows/regression.yml). The final Windows installer was checked by extraction and file comparison. The compiled `styleSection`, `measurePage` and `visualAudit` functions in its `app.asar` matched the final Debian package by SHA-256 after line-ending normalization. The new screenshot timing still needs a live Windows check.

Both web builds warned about JavaScript chunks over 500 kB after minification. Load time on a slow device remains unmeasured. The Linux unit run also logged messages from test doubles and React updates outside `act`. All assertions passed.

## Layout checks

The Windows and Linux desktop suites each produced 1,242 reports covering Bootstrap 5, Tailwind and vanilla HTML. For each framework the suite tested a landing page, 18 default sections, 24 website themes and 26 customized section recipes at three sizes in both color schemes. Each run recorded 11,278 text contrast measurements, zero uncertain readings, no findings and no horizontal overflow. The source and packaged results matched in all 207 groups on Windows at `7909555`. The same comparison used the final source and extracted Debian package on Linux. See the [breakdown and test limits](../../mcp-compact-plan.md#repeatable-checks).

The first Windows run passed 60 of 61 tests. During the long Bootstrap test, the editor returned `busy` while the test was adding and undoing sections. The layout test now stops the autosave timer for its disposable project. A separate regression checks that an edit during a save leaves the project unchanged and that the client can inspect it again before editing. Real autosave stayed enabled in the dedicated desktop tests. The full rerun passed.

The first Linux run passed 35 of 36 tests. The starter campaign heading occupied four lines at 390 pixels in Bootstrap. The example now reads “Launch your next campaign”. Existing sites keep their own text. The test still checks that a deliberately long headline raises a warning.

Comparing the tablet reports also exposed a column count error. With different font metrics the footer text wrapped, leaving the two centered columns with different top edges. The audit now counts items that overlap vertically in the first row. A regression with three cards first reproduced the incorrect count of one on the old build. The corrected build counted two across and the third below. The Linux rerun also reported the expected two columns in the tablet footer in both themes.

In six earlier reports, first-row counts differed between Windows and Linux. The exported HTML confirmed that text width changed the layout. Short Tailwind credits touched, adjacent gallery captions ran together, and the vanilla split hero could place the description beside its heading. Direct measurements found zero pixels between adjacent cards. New Tailwind team, gallery, feature and process sections now use a grid. New vanilla split heroes stack their text. Tests check the row counts at each width. In the corrected Windows and Linux exports, six credits and six gallery items used one, two and three columns at 390, 768 and 1,366 pixels respectively. The cards had 24 pixels of space between them at all three widths.

On Windows, a focused audit sometimes returned the top of the page while reporting the correct measurements for a section farther down. The audit now waits for a paint cycle before capturing a screenshot. A regression checks the pixels of a tall green block below the fold. An additional Linux check alternated green and magenta targets for 16 captures from source and 16 from the Debian package.

## Windows package and upgrade

The local NSIS installer was built with publishing disabled and extracted into a test directory. All 90 extracted files matched the unpacked application by SHA-256. `npm run check:package` verified the version, local Monaco bundle, DOMPurify 3.5.1, license files and all 2,124 build files against the extracted `app.asar`.

One packaged run timed out waiting for a Playwright screenshot of a hidden export window. The test now keeps that window rendering and captures it through Electron’s `webContents.capturePage()`. It requires two distinct, nonempty frames. Four consecutive packaged runs of that test and two from source passed. Pixel checks confirmed the expected warm and cool colors in all six image pairs.

The Windows upgrade check at `7909555` used the [2.0.0 Windows installer](https://github.com/Shin-Aska/amagon-html-editor/releases/tag/v2.0.0) after verifying its published checksum. In an isolated profile, 2.0.0 created a project in light mode and recorded the MCP tour preference. The extracted 2.1.0 application opened it from Recents with the same appearance, without replaying the introduction, starting sharing or changing the file. An edited heading survived Save and a second launch. Reopening and closing preserved the saved file byte for byte. Neither installer was run against the host operating system.

## Linux packages

The Linux build produced an x64 AppImage and an amd64 Debian package with publishing disabled. The package check matched all 2,124 build files. The Debian check verified the desktop file, executable, window association and 13 launcher icon sizes from 16 to 2,048 pixels.

Both packages were extracted into temporary directories. Each contained byte-for-byte copies of all 88 shared runtime files, including `app.asar`. The Debian package’s additional AppArmor profile matched the one produced by the packaging step. The sample walkthrough ran under Xvfb using the application executable from each extraction. The same upgrade exercise used the published 2.0.0 Debian package after SHA-256 verification and the final 2.1.0 Debian package. These tests did not install the packages on a desktop or mount an AppImage through FUSE.

## Compact and standard clients

The [catalog comparison and model trials](../../mcp-compact-plan.md#implementation-and-evaluation) record the original and compact tool lists, compatibility checks and individual task outcomes. The 7,420-byte compact editing list and 49,304-byte standard list describe the serialized tool arrays. They exclude subsequent discovery calls, screenshots and client overhead. The trials used Luna agents with low reasoning effort. Performance on open-weight models remains unmeasured.

The catalog contains 160 recipes, including 24 marked read-only and ten for team sections. The [contract test](../../../src/main/mcp/server.test.ts) checked each of the 511 example steps against the expected tool input and confirmed that read-only recipes use only read operations. The layout suite rendered the 26 customized section examples. Other recipes include multi-step instructions that need project-specific files, text or block IDs.

The standard endpoint was also compared directly with the server at `v2.0.0`. Both servers ran locally with the same SDK and a recording editor bridge. The comparison covered all three access modes.

| Contract | 2.0.0 | 2.1.0 |
| --- | ---: | ---: |
| Standard read-only tools | 16 | 16 |
| Standard editing tools | 40 | 42 |
| Compact read-only tools | — | 6 |
| Compact editing tools | — | 8 |

All 16 read-only schemas were identical. Of the 40 original editing-mode schemas, 38 were identical and two added optional fields. The original `import_asset` and `export_project` requests reached the bridge unchanged. `save_project` and `update_page` are new. The standard JSON, Codex and token copy formats also matched. The comparison covers the public inputs and configuration formats.

The [comparison with the pre-compact server](../../mcp-compact-plan.md#implementation-and-evaluation) used `715249c`, which already included the file and page changes. The two 2.1 endpoints share the project, mode, pending review and revocation.

## Tide Atlas

The [sample](Tide-Atlas.amg) was created through the compact endpoint in the extracted application. Its 61 native blocks include a paired illustration, three field notes and two crew profiles. The bundle contains the project, manifest and two local WebP files. The manifest sizes and SHA-256 values matched. The ZIP export retained both original images byte for byte.

- A fresh copy opened with sharing off in the Windows application at `7909555` and both final Linux packages. Using **Read only**, the standard client listed 16 tools and the compact client listed six. The compact client found the image by filename, read just that block and verified both descriptions. All six views passed. Both revisions stayed unchanged during inspection. Stopping sharing and closing the project preserved the original file byte for byte.
- The structural check found no issues. Six offline audits covered 390 × 844, 768 × 1024 and 1366 × 900 in both themes. All 144 measured text comparisons passed, with no reported horizontal overflow. A full accessibility review would also cover keyboard interaction, screen readers and user-authored content.
- The single-file HTML exports from Windows at `7909555` and the final Debian package matched after normalizing line endings. The single HTML file and extracted ZIP each ran offline in Chromium. Across 20 renderings, the checks verified one heading at level one, the expected browser title, one visible illustration with matching alternative text, the responsive column count and all four local links. Eight live color scheme switches also passed. No external requests were observed.
- Visual inspection caught missing margins on the sample’s exported cover. Setting the padding on the native section fixed it. The repeated export checks also verified horizontal and vertical spacing. The [screenshots](notes.md) use the packaged app, disposable profiles and a temporary local sharing session. The page metadata proposal shown in the review was rejected.

## Release files

The [release workflow](../../../.github/workflows/release.yml) produces an unpublished GitHub draft with the Windows x64 installer, Linux x64 AppImage, Debian package and `SHA256SUMS.txt`. GitLab links to the same three packages. The local filenames matched the links prepared for both sites. All three SHA-256 digests matched the original build outputs after copying and renaming. Use the checksums from the release workflow for public downloads, since separate builds can have different hashes.

The Windows installer is unsigned. Verify the downloaded file with `Get-FileHash -Algorithm SHA256 -LiteralPath <installer>` in PowerShell. On Linux run `sha256sum -c --ignore-missing SHA256SUMS.txt` in the download directory. Amagon uses manual downloads and has no update feed. This release does not include macOS packages.
