# Asset Manifest

These assets are already present in the repository and are safe to use for design review,
Claude prompts, docs, and visual regression setup.

## Product Screenshots

| Asset | Dimensions | Format | Recommended Use |
|-------|------------|--------|-----------------|
| `docs/releases/2.1.0/editor-prism.png` and `editor-overprint.png` | 3160 × 1604 | PNG | Tide Atlas on the canvas with the heading selected and different artwork in each mode |
| `docs/releases/2.1.0/mobile-prism.png` and `mobile-overprint.png` | 2740 × 2040 | PNG | The same page stacked at phone width |
| `docs/releases/2.1.0/compact-prism.png` and `compact-overprint.png` | 1920 × 1514 | PNG | Review access with the compact configuration selected |
| `docs/releases/2.1.0/review-prism.png` and `review-overprint.png` | 1920 × 1418 | PNG | Reviewing a proposed browser title, description and tags before accepting or rejecting |
| `docs/images/welcome-2.png` and `docs/images/welcome-2-light.png` | 1436 × 850 | PNG | Prism and Overprint launchers with four local projects |
| `docs/images/editor-2.png` and `docs/images/editor-2-light.png` | 1436 × 850 | PNG | Split view with the same project and heading in both modes |
| `docs/images/visual-editing.jpg` | 862 x 386 | JPEG | Canvas editing, drag/drop, inspector/sidebar workflow references |
| `docs/images/code-editor.jpg` | 847 x 466 | JPEG | Monaco editor, code sync, split-view workflow references |
| `docs/images/mcp-sharing.png` | 1387 x 839 | PNG | Local sharing controls with read-only access selected |
| `docs/images/mcp-yolo.png` | 1387 x 839 | PNG | YOLO mode and its warning before sharing starts |
| `docs/images/tutorial-frameworks.png` | 1436 × 850 | PNG | Getting started with the three welcome screen frameworks |
| `docs/images/tutorial-mcp.png` | 1436 × 850 | PNG | First desktop project with the editor tour and the offline MCP introduction |
| `docs/images/tutorial-views.png` | 1436 × 850 | PNG | Prism tour highlighting the Canvas, Split and Code switcher |
| `docs/images/tutorial-appearance.png` | 1436 × 850 | PNG | Overprint tour highlighting the workspace appearance control |
| `docs/images/tutorial-topics.png` | 1436 × 850 | PNG | Topic selection with two completed tutorials |
| `docs/images/tutorial-footer.png` | 1436 × 850 | PNG | Offline practice with linked and detached footers |
| `docs/images/mcp-review.png` | 1387 x 839 | PNG | Native widget proposal and diff |
| `docs/images/theme-editor.jpg` | 632 x 368 | JPEG | Theme editor and design-token editing references |

## Brand And App Assets

| Asset | Dimensions | Format | Recommended Use |
|-------|------------|--------|-----------------|
| `docs/images/logo.png` | 512 × 512 | PNG | Prism app icon for documentation |
| `assets/app.png` | 1024 × 1024 | PNG | Prism master for packaging and Linux icon generation |
| `assets/overprint.png` | 256 × 256 | PNG | Light mode window icon on Windows and Linux |
| `src/renderer/brand/*.svg` | Scalable | SVG | Wordmarks, symbols and browser icons for both modes |
| `src/renderer/brand/prism.png` and `src/renderer/brand/overprint.png` | 1774 × 887 | PNG | Standalone promotional illustrations. The welcome screen draws its folds in CSS. |
| `assets/app.ico` | Multi-size Windows icon | ICO | Windows package icon; do not use as design mock source |

## Notes For Claude Design Work

- Treat screenshots as references for current state, not as final design requirements.
- Keep screenshot-relative language concrete: "toolbar", "left block library", "canvas", "right inspector", "bottom status bar".
- When prompting visual redesign tasks, include the specific screenshot path so Claude can target the correct surface.
- Capture the current app in a temporary profile with demonstration projects. Keep private filenames and credentials out of screenshots.

The [Tide Atlas project](../releases/2.1.0/Tide-Atlas.amg) contains the editable blocks and both illustrations from the 2.1 screenshots. The MCP setup and review screenshots use a temporary sharing session with no client credentials visible. The six tutorial screenshots use the 2.1.0 desktop app with sharing off. The footer exercise runs on the built-in Loopform sample while Tide Atlas stays open.

## Asset Gaps

The repo does not currently include:

- Empty-state artwork for new projects.
- Provider logos for publish targets.
- Tutorial illustrations.
- High-resolution app-window mockups for app stores.
- Design-token swatches as standalone images.

If a design test needs these, prefer documenting the desired asset rather than adding remote assets directly.
