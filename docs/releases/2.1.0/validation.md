# Amagon 2.1.0 release checks

These checks cover the application at `86a7ff6`. The release notes, sample and packaging instructions are maintained separately from the application build. The Windows x64 checks used Node.js 26.11.0, npm 11.20.0 and Electron 45.8.2. The clean Debian 12 x64 checkout used Node.js 22.24.0 and npm 10.9.9.

## Regression results

| Local check | Result |
| --- | --- |
| Windows unit and integration tests | 1,495 passed in 131 files |
| Windows Electron process ownership | 10 passed |
| TypeScript and production builds on Windows | Both TypeScript projects, desktop and web passed |
| Chromium on the production web editor | 13 passed |
| Clean Linux install | `npm ci` and `npm ls --all` passed |

The production web build reported large JavaScript chunks. These checks establish that the editor built and ran the tested workflows. They do not measure load time on a slow device.

## Windows package and upgrade

The local NSIS installer was built with publishing disabled and extracted into a test directory. All 90 extracted files matched the unpacked application by SHA-256. `npm run check:package` verified the version, local Monaco bundle, DOMPurify 3.5.1, license files and all 2,124 build files against the extracted `app.asar`.

The upgrade check used the [published 2.0.0 Windows installer](https://github.com/Shin-Aska/amagon-html-editor/releases/tag/v2.0.0) after verifying its published checksum. In an isolated profile, 2.0.0 created a project in light mode and recorded the MCP tour preference. The extracted 2.1.0 application opened it from Recents with the same appearance, without replaying the introduction, starting sharing or changing the file. An edited heading survived Save and a second launch. Reopening and closing preserved the saved file byte for byte. Neither installer was run against the host operating system.

## Compact and standard clients

The [catalog comparison and model trials](../../mcp-compact-plan.md#implementation-and-evaluation) record the original and compact tool lists, compatibility checks and individual task outcomes. The 7,420-byte compact editing list and 49,304-byte standard list describe the serialized tool arrays. They exclude subsequent discovery calls, screenshots and client overhead. The trials used Luna agents with low reasoning effort. Performance on open-weight models remains unmeasured.

The standard endpoint gained page metadata editing and direct saves since 2.0.0. It offers 16 read-only tools and 42 tools when editing is enabled. The compatibility comparison for the compact work used `715249c`, which already included those additions. The compact endpoint offers six and eight tools respectively. Both endpoints share the project, mode, pending review and revocation.

## Tide Atlas

The [sample](Tide-Atlas.amg) was created through the compact endpoint in the extracted application. Its 61 native blocks include a paired illustration, three field notes and two crew profiles. The bundle contains the project, manifest and two local WebP files. The manifest sizes and SHA-256 values matched. The ZIP export retained both original images byte for byte.

- The structural check found no issues. Six offline audits covered 390 × 844, 768 × 1024 and 1366 × 900 in both themes. All 144 measured text comparisons passed, with no reported horizontal overflow. These targeted checks are not a full accessibility review.
- The single HTML file and extracted ZIP each ran offline in Chromium. Across 20 renderings, the checks verified one heading at level one, the expected browser title, one visible illustration with matching alternative text, the responsive column count and all four local links. Eight live color scheme switches also passed. No external requests were observed.
- Visual inspection caught missing margins on the sample’s exported cover. Setting the padding on the native section fixed it. The repeated export checks also verified horizontal and vertical spacing. The [screenshots](notes.md) use the packaged app, disposable profiles and a temporary local sharing session. The page metadata proposal shown in the review was rejected.

## Release files

The [release workflow](../../../.github/workflows/release.yml) produces an unpublished GitHub draft with the Windows x64 installer, Linux x64 AppImage, Debian package and `SHA256SUMS.txt`. GitLab links to the same three packages. Use the checksums from that build for public downloads. Local builds can have different hashes.

The Windows installer is unsigned. Verify the downloaded file with `Get-FileHash -Algorithm SHA256 -LiteralPath <installer>` in PowerShell. On Linux run `sha256sum -c --ignore-missing SHA256SUMS.txt` in the download directory. Amagon uses manual downloads and has no update feed. This release does not include macOS packages.
