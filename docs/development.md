# Development Guide

## Prerequisites

- Node.js 22.22.2 or later on the 22.x line, 24.15.0 or later on 24.x, or 26+. The regression workflow uses Node 22.
- npm

## Install & Run

```bash
npm ci
npx --no install-electron  # Fetch the pinned desktop runtime before working offline
npm run dev
```

## Build

```bash
npm run build        # Full Electron build
npm run build:web    # Web-only build
npm run typecheck    # Application and build configurations
npm test             # Run tests
```

Use `npx --no playwright install --no-shell chromium` to install the browser, then run `npm run test:e2e:browser` against the development server. To exercise the production web editor, run `npm run build:web`, set `AMAGON_WEB_PREVIEW=1` in your shell and run the same tests. The preview requires a free port 5174. The Linux release workflow checks this build before packaging.

## Distributable Packages

```bash
npm run dist:linux   # AppImage + .deb
npm run dist:mac     # .dmg (x64 + arm64)
npm run dist:win     # NSIS installer (x64)
```

Build first with `npm run build`. To compare a packaged app against the local build, run `npm run check:package -- release/win-unpacked/resources/app.asar` or use the corresponding `linux-unpacked` path. On Linux, `npm run check:linux-package` also checks the desktop entry and launcher icons in the Debian package.

The [release workflow](../.github/workflows/release.yml) runs the regression suite on Windows and Linux before building installers. It collects the three downloads, generates `SHA256SUMS.txt` and uploads them to a GitHub draft for that commit. Publication is a separate manual step. Amagon has no in-app updater. The packaging configuration omits automatic update feeds and leaves signature verification enabled.

### Prepare GitHub and GitLab release notes

Commit the version in both npm files and add `notes.md`, `validation.md` and the example files under `docs/releases/<version>/`. Follow the [2.1 example](releases/2.1.0/notes.md). Keep the paired `<picture>` markup and the `## Downloads` heading. Use paths relative to the notes for screenshots, samples and documentation.

From the repository root, run `node scripts/prepare-release-notes.mjs` at the commit you plan to release. It reads the committed files, checks the versions and references, then writes `github.md`, `gitlab.md` and `gitlab-assets.json` under `release/<version>/drafts/`. It makes no network requests, creates no tags and publishes nothing.

- GitHub gets theme-aware pictures. GitLab gets an inline screenshot and a link to the other mode. Both use the exact source commit for documentation and images.
- The previous version defaults to the nearest version tag on the parent history. Use `--base v2.0.0` to select it explicitly for 2.1.0. A later `--run-id NUMBER` replaces the workflow link with the results of that specific release run.
- Before publishing, compare the GitHub draft’s commit and filenames with the rendered links. Use the checksums from the same build as the downloads. The three GitLab package links point to those GitHub files. Verify the downloads are public before making the GitLab release available.

---

## Linux: Electron Sandbox Setup

### Ubuntu 24.04 and later

Ubuntu 24.04 introduced a stricter AppArmor restriction on unprivileged user namespaces, which Electron's sandbox relies on. Without a fix, the app will crash at startup with:

```
FATAL: The SUID sandbox helper binary was found, but is not configured correctly.
```

Apply this fix once to resolve it permanently for both dev mode and packaged builds:

```bash
echo 'kernel.apparmor_restrict_unprivileged_userns=0' | sudo tee /etc/sysctl.d/60-apparmor-namespace.conf
sudo sysctl -p /etc/sysctl.d/60-apparmor-namespace.conf
```

This takes effect immediately and persists across reboots.

### Other Linux distributions

On distributions that use the SUID sandbox (non-Ubuntu), fix the sandbox binary permissions after `npm install`:

```bash
sudo chown root:root node_modules/electron/dist/chrome-sandbox
sudo chmod 4755 node_modules/electron/dist/chrome-sandbox
```

Note: this needs to be re-run after any `npm install` that updates the `electron` package.


## Font catalog and release preparation

`npm run generate:fonts` downloads Fontsource APIv2 metadata from a pinned upstream commit, validates its shape, and fetches optional Google Fonts popularity ranks. The shipped editor continues to use the checked-in catalog offline. To verify generation without changing that catalog, run `npm run generate:fonts -- --output /tmp/amagon-fonts.json`. Update `METADATA_URL` in `scripts/google-fonts-metadata.ts` when intentionally refreshing the upstream snapshot.

The [2.1 validation report](releases/2.1.0/validation.md) covers packaging, the 2.0 upgrade, compact client compatibility and offline exports. The [2.0 report](releases/2.0.0/validation.md) records the original dependency choices. When updating Bootstrap, Bootstrap Icons or Highlight.js, keep the copies in `public/frameworks` and the paths in `src/shared/frameworkAssets.ts` in sync. The asset tests compare those files with the installed packages.


## Backend test portability

For a low-memory full run, use `npm test -- --maxWorkers=1 --testTimeout=30000`. Filesystem and archive tests use Vitest's Node environment. Build fixture directories with the host's `path.join` / `tmpdir` functions; keep literal Windows paths only when testing Windows reference compatibility.

The AMG reader passes `Uint8Array<ArrayBuffer>` chunks to `DecompressionStream`, preserving support for older Node 22 runtimes that do not accept raw `ArrayBuffer` chunks. Reader, writer-readback, and archive-backed service tests exercise this path with real compressed archives. Keep extraction size/hash checks and bounded streaming intact. The [upstream Node fix](https://github.com/nodejs/node/pull/61913) documents normalization of raw `ArrayBuffer` inputs to byte views.

The HTTPS DNS-pinning test observes the production connector's `https.request` options and executes both forms of its supplied lookup callback. It requires neither a privileged port nor an external network connection; the production HTTPS/port policy remains covered independently.
