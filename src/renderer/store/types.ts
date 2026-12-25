// ─── Core Data Types ─────────────────────────────────────────────────────────

import {PAGE_THEME_TRANSITION_CSS} from '../themes/pageThemeTransition'
import type {MotionPreviewMode} from '../utils/motionPreview'
import type {WidgetType} from '../../shared/editor/widgetTypes'

export interface FontAsset {
    id: string
    name: string           // Display/family name
    fileName: string       // e.g. "MyFont-Regular.ttf"
    relativePath: string   // "assets/fonts/MyFont-Regular.ttf"
    format: 'ttf' | 'otf' | 'woff' | 'woff2'
    weight?: string        // "400" | "700" etc.
    style?: string         // "normal" | "italic"
    source: 'system' | 'imported' | 'google-fonts'
}

export type AnimationPreset =
    | 'fade'
    | 'slide-up'
    | 'slide-left'
    | 'slide-right'
    | 'scale'
    | 'zoom'
    | 'bounce'

export type AnimationEasing = 'linear' | 'ease' | 'ease-in' | 'ease-out' | 'ease-in-out'

export interface BlockAnimation {
    preset: AnimationPreset
    durationMs: number
    delayMs: number
    easing: AnimationEasing
}

export type HoverEffectPreset =
    | 'lift'
    | 'grow'
    | 'glow'
    | 'shadow'
    | 'fade'
    | 'underline'
    | 'dim'

export interface BlockHoverEffect {
    preset: HoverEffectPreset
}

export type ActionEffectPreset = 'press' | 'pop' | 'pulse' | 'shake'

export interface BlockActionEffect {
    preset: ActionEffectPreset
}

export interface Block {
    id: string
    type: string           // e.g., 'heading', 'image', 'hero-section', 'container'
    tag?: string           // HTML tag override (div, section, article, etc.)
    props: Record<string, unknown>
    styles: Record<string, string>
    classes: string[]
    animation?: BlockAnimation
    hoverEffect?: BlockHoverEffect
    actionEffect?: BlockActionEffect
    events?: Record<string, string>  // JS event handlers, e.g. { onclick: "alert('hi')" }
    content?: string       // Raw HTML escape hatch
    children: Block[]
    locked?: boolean
    /** Linked root. Each instance keeps its own native block IDs. */
    sharedComponent?: { id: string; name: string }
}

export interface Page {
    id: string
    title: string
    pageTitle?: string
    slug: string
    tags?: string[]
    folderId?: string
    blocks: Block[]
    meta: Record<string, string>
    fullWidthFormControls?: boolean
}

export interface PageFolder {
    id: string
    name: string
    tags?: string[]
}

export interface UserBlock {
    id: string
    label: string
    icon?: string
    category?: string
    content: Block
}

export type FrameworkChoice = 'bootstrap-5' | 'tailwind' | 'vanilla'

export type EditorLayout = 'standard' | 'no-sidebar' | 'no-inspector' | 'canvas-only' | 'code-focus' | 'canvas-code' | 'zen'

// ─── Project Theme ────────────────────────────────────────────────────────────

export interface ThemeColors {
    primary: string
    secondary: string
    accent: string
    background: string
    surface: string
    text: string
    textMuted: string
    border: string
    success: string
    warning: string
    danger: string
}

export interface ThemeTypography {
    fontFamily: string
    headingFontFamily: string
    baseFontSize: string        // e.g. '1rem'
    lineHeight: string          // e.g. '1.6'
    headingLineHeight: string   // e.g. '1.2'
}

export interface ThemeSpacing {
    baseUnit: string            // e.g. '0.5rem'
    scale: number[]             // multipliers, e.g. [0.25, 0.5, 1, 1.5, 2, 3, 4, 6, 8]
}

export interface ThemeBorders {
    radius: string              // e.g. '0.375rem'
    width: string               // e.g. '1px'
    color: string               // e.g. '#dee2e6'
}

export interface ComponentTokens {
    button?: {
        borderRadius?: string
        padding?: string
        fontWeight?: string
        textTransform?: string
        shadow?: string
    }
    card?: {
        borderRadius?: string
        shadow?: string
        borderWidth?: string
        padding?: string
    }
    headings?: {
        h1Size?: string
        h2Size?: string
        h3Size?: string
        h4Size?: string
        h5Size?: string
        h6Size?: string
        fontWeight?: string
        letterSpacing?: string
    }
    form?: {
        inputBorderRadius?: string
        inputPadding?: string
        focusRingColor?: string
        focusRingWidth?: string
    }
    shadows?: {
        sm?: string
        md?: string
        lg?: string
        xl?: string
    }
}

export interface CssFile {
    id: string
    name: string
    css: string
    enabled: boolean
}

export interface ProjectTheme {
    name: string
    isCustom?: boolean           // true for user-created custom presets
    colors: ThemeColors
    typography: ThemeTypography
    spacing: ThemeSpacing
    borders: ThemeBorders
    componentTokens?: ComponentTokens
    customCss: string              // legacy: raw CSS appended after variables
    customCssFiles?: CssFile[]     // multi-file custom CSS (takes precedence over customCss)
}

export type PageThemeMode = 'light' | 'dark'
export type PageThemePreviewMode = 'device' | PageThemeMode

export interface ProjectThemeVariants {
    light: ProjectTheme
    dark: ProjectTheme
    previewMode: PageThemePreviewMode
    readonly transitionEnabled?: boolean
}

export function createDefaultTheme(): ProjectTheme {
    return {
        name: 'Default',
        colors: {
            primary: '#1e66f5',
            secondary: '#6c757d',
            accent: '#7c3aed',
            background: '#ffffff',
            surface: '#f8f9fa',
            text: '#212529',
            textMuted: '#6c757d',
            border: '#dee2e6',
            success: '#198754',
            warning: '#ffc107',
            danger: '#dc3545'
        },
        typography: {
            fontFamily: 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif',
            headingFontFamily: 'inherit',
            baseFontSize: '1rem',
            lineHeight: '1.6',
            headingLineHeight: '1.2'
        },
        spacing: {
            baseUnit: '0.5rem',
            scale: [0.25, 0.5, 1, 1.5, 2, 3, 4, 6, 8]
        },
        borders: {
            radius: '0.375rem',
            width: '1px',
            color: '#dee2e6'
        },
        customCss: '',
        customCssFiles: []
    }
}

export function createDefaultDarkTheme(): ProjectTheme {
    return {
        name: 'Default Dark',
        colors: {
            primary: '#7fb2ff',
            secondary: '#94a3b8',
            accent: '#f59e0b',
            background: '#0f172a',
            surface: '#111827',
            text: '#e5e7eb',
            textMuted: '#94a3b8',
            border: '#334155',
            success: '#34d399',
            warning: '#fbbf24',
            danger: '#f87171'
        },
        typography: {
            fontFamily: 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif',
            headingFontFamily: 'inherit',
            baseFontSize: '1rem',
            lineHeight: '1.6',
            headingLineHeight: '1.2'
        },
        spacing: {
            baseUnit: '0.5rem',
            scale: [0.25, 0.5, 1, 1.5, 2, 3, 4, 6, 8]
        },
        borders: {
            radius: '0.375rem',
            width: '1px',
            color: '#334155'
        },
        customCss: '',
        customCssFiles: []
    }
}

export function cloneTheme(theme: ProjectTheme): ProjectTheme {
    return {
        ...theme,
        colors: {...theme.colors},
        typography: {...theme.typography},
        spacing: {...theme.spacing, scale: [...theme.spacing.scale]},
        borders: {...theme.borders},
        customCssFiles: Array.isArray(theme.customCssFiles)
            ? theme.customCssFiles.map((file) => ({...file}))
            : []
    }
}

export function createDefaultThemeVariants(lightTheme?: ProjectTheme): ProjectThemeVariants {
    return {
        light: cloneTheme(lightTheme ?? createDefaultTheme()),
        dark: createDefaultDarkTheme(),
        previewMode: 'device'
    }
}

export function getThemeVariant(
    baseTheme: ProjectTheme,
    variants: ProjectThemeVariants | undefined,
    mode: PageThemeMode
): ProjectTheme {
    if (!variants) return baseTheme;
    return mode === 'dark' ? variants.dark : variants.light
}

function buildThemeVariableLines(theme: ProjectTheme): string[] {
    const lines: string[] = [];

    lines.push(`  --theme-primary: ${theme.colors.primary};`);
    lines.push(`  --theme-secondary: ${theme.colors.secondary};`);
    lines.push(`  --theme-accent: ${theme.colors.accent};`);
    lines.push(`  --theme-bg: ${theme.colors.background};`);
    lines.push(`  --theme-surface: ${theme.colors.surface};`);
    lines.push(`  --theme-text: ${theme.colors.text};`);
    lines.push(`  --theme-text-muted: ${theme.colors.textMuted};`);
    lines.push(`  --theme-border: ${theme.colors.border};`);
    lines.push(`  --theme-success: ${theme.colors.success};`);
    lines.push(`  --theme-warning: ${theme.colors.warning};`);
    lines.push(`  --theme-danger: ${theme.colors.danger};`);

    lines.push(`  --theme-font-family: ${theme.typography.fontFamily};`);
    lines.push(`  --theme-heading-font-family: ${theme.typography.headingFontFamily};`);
    lines.push(`  --theme-font-size: ${theme.typography.baseFontSize};`);
    lines.push(`  --theme-line-height: ${theme.typography.lineHeight};`);
    lines.push(`  --theme-heading-line-height: ${theme.typography.headingLineHeight};`);

    lines.push(`  --theme-spacing-unit: ${theme.spacing.baseUnit};`);
    const unit = parseFloat(theme.spacing.baseUnit) || 8;
    const unitSuffix = theme.spacing.baseUnit.replace(/[\d.]+/, '') || 'px';
    theme.spacing.scale.forEach((mult, i) => {
        lines.push(`  --theme-space-${i}: ${mult * unit}${unitSuffix};`)
    });

    lines.push(`  --theme-border-radius: ${theme.borders.radius};`);
    lines.push(`  --theme-border-width: ${theme.borders.width};`);
    lines.push(`  --theme-border-color: ${theme.borders.color};`);

    return lines
}

function pushThemeVariableBlock(lines: string[], selector: string, theme: ProjectTheme, indent = ''): void {
    lines.push(`${indent}${selector} {`);
    for (const line of buildThemeVariableLines(theme)) {
        lines.push(`${indent}${line}`)
    }
    lines.push(`${indent}}`)
}

export function themeToCSS(
    theme: ProjectTheme,
    variants?: ProjectThemeVariants,
    fonts?: FontAsset[],
    options?: { fontUrlPrefix?: string; componentTokens?: ComponentTokens; motionPreviewMode?: MotionPreviewMode }
): string {
    const lines: string[] = [];

    const normalizedFontUrlPrefix = (() => {
        const prefix = options?.fontUrlPrefix ?? 'app-media://project-asset/';
        if (!prefix) return '';
        if (prefix.endsWith('/') || prefix.endsWith('\\')) return prefix;
        return `${prefix}/`
    })();

    if (fonts && fonts.length > 0) {
        for (const font of fonts) {
            const relativePath = String(font.relativePath || '').trim();

            // Skip system-name stubs that have no physical file — they work via CSS name alone
            if (!relativePath) continue;

            const isAlreadyUrl =
                /^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(relativePath) ||
                relativePath.startsWith('./') ||
                relativePath.startsWith('../');

            const srcUrl = isAlreadyUrl
                ? relativePath
                : `${normalizedFontUrlPrefix}${relativePath.replace(/^\/+/, '')}`;

            lines.push('@font-face {');
            lines.push(`  font-family: "${font.name}";`);
            lines.push(`  src: url("${srcUrl}");`);
            if (font.weight) lines.push(`  font-weight: ${font.weight};`);
            if (font.style) lines.push(`  font-style: ${font.style};`);
            lines.push('}')
        }
        lines.push('')
    }

    const lightTheme = variants?.light ?? theme;
    const darkTheme = variants?.dark;

    pushThemeVariableBlock(lines, ':root', lightTheme);

    if (darkTheme) {
        lines.push('');
        lines.push(':root {');
        lines.push('  color-scheme: light dark;');
        lines.push('}');
        lines.push('');
        pushThemeVariableBlock(lines, 'html[data-page-theme="light"]', lightTheme);
        lines.push('');
        pushThemeVariableBlock(lines, 'html[data-page-theme="dark"]', darkTheme);
        lines.push('');
        lines.push('@media (prefers-color-scheme: dark) {');
        pushThemeVariableBlock(lines, 'html:not([data-page-theme]), html[data-page-theme="device"]', darkTheme, '  ');
        lines.push('}')
    }

    if (variants?.transitionEnabled) lines.push(PAGE_THEME_TRANSITION_CSS[options?.motionPreviewMode ?? 'system']);

    // Base body styles using theme variables
    lines.push('');
    lines.push('body {');
    lines.push('  font-family: var(--theme-font-family);');
    lines.push('  font-size: var(--theme-font-size);');
    lines.push('  line-height: var(--theme-line-height);');
    lines.push('  color: var(--theme-text);');
    lines.push('  background-color: var(--theme-bg);');
    lines.push('}');
    lines.push('');
    lines.push('h1, h2, h3, h4, h5, h6 {');
    lines.push('  font-family: var(--theme-heading-font-family);');
    lines.push('  line-height: var(--theme-heading-line-height);');
    // Tailwind preflight normalizes headings to inherit font-size/font-weight.
    // Define a baseline typographic scale so changing H1->H2 is visually meaningful
    // in the editor, regardless of framework. Utility classes can still override.
    lines.push('  font-weight: 600;');
    lines.push('}');

    // Baseline heading sizes (mirrors browser defaults, scaled from the body font size).
    lines.push('h1 { font-size: 2em; }');
    lines.push('h2 { font-size: 1.5em; }');
    lines.push('h3 { font-size: 1.17em; }');
    lines.push('h4 { font-size: 1em; }');
    lines.push('h5 { font-size: 0.83em; }');
    lines.push('h6 { font-size: 0.67em; }');

    // Component Theme Overrides
    lines.push('');
    lines.push('/* Component Theme Overrides */');
    lines.push('.card, .card-header, .card-body, .card-footer {');
    lines.push('  background-color: var(--theme-surface);');
    lines.push('  border-color: var(--theme-border);');
    lines.push('  color: var(--theme-text);');
    lines.push('}');
    lines.push('.card-title, .card-text, .pricing-card-title, .list-unstyled, .list-unstyled li {');
    lines.push('  color: inherit;');
    lines.push('}');
    lines.push('.accordion, .accordion-item, .accordion-body {');
    lines.push('  background-color: var(--theme-surface);');
    lines.push('  border-color: var(--theme-border);');
    lines.push('  color: var(--theme-text);');
    lines.push('}');
    lines.push('.accordion-button {');
    lines.push('  background-color: var(--theme-surface);');
    lines.push('  color: var(--theme-text);');
    lines.push('  border-color: var(--theme-border);');
    lines.push('  box-shadow: none;');
    lines.push('}');
    lines.push('.accordion-button:not(.collapsed) {');
    lines.push('  background-color: var(--theme-surface);');
    lines.push('  color: var(--theme-text);');
    lines.push('  box-shadow: inset 0 calc(-1 * var(--theme-border-width)) 0 var(--theme-border);');
    lines.push('}');
    lines.push('.accordion-button:focus {');
    lines.push('  border-color: var(--theme-border);');
    lines.push('  box-shadow: none;');
    lines.push('}');
    lines.push('.bg-light {');
    lines.push('  background-color: var(--theme-surface) !important;');
    lines.push('}');
    lines.push('.text-body-emphasis {');
    lines.push('  color: var(--theme-text) !important;');
    lines.push('}');
    lines.push('.text-muted {');
    lines.push('  color: var(--theme-text-muted) !important;');
    lines.push('}');
    lines.push('.border-top, .border {');
    lines.push('  border-color: var(--theme-border) !important;');
    lines.push('}');
    lines.push('.btn-primary {');
    lines.push('  background-color: var(--theme-primary);');
    lines.push('  border-color: var(--theme-primary);');
    lines.push('  color: #fff;');
    lines.push('}');
    lines.push('.btn-primary:hover, .btn-primary:focus {');
    lines.push('  background-color: var(--theme-primary);');
    lines.push('  border-color: var(--theme-primary);');
    lines.push('  filter: brightness(0.9);');
    lines.push('}');
    lines.push('.btn-outline-primary {');
    lines.push('  color: var(--theme-primary);');
    lines.push('  border-color: var(--theme-primary);');
    lines.push('}');
    lines.push('.btn-outline-primary:hover, .btn-outline-primary:focus {');
    lines.push('  background-color: var(--theme-primary);');
    lines.push('  color: #fff;');
    lines.push('}');
    lines.push('.blockquote {');
    lines.push('  color: inherit;');
    lines.push('}');
    lines.push('.blockquote-footer {');
    lines.push('  color: var(--theme-text-muted);');
    lines.push('}');
    lines.push('.form-control, .form-select {');
    lines.push('  background-color: var(--theme-surface);');
    lines.push('  color: var(--theme-text);');
    lines.push('  border-color: var(--theme-border);');
    lines.push('}');
    lines.push('.form-control::placeholder {');
    lines.push('  color: var(--theme-text-muted);');
    lines.push('}');
    lines.push('.form-control:focus, .form-select:focus {');
    lines.push('  background-color: var(--theme-surface);');
    lines.push('  color: var(--theme-text);');
    lines.push('  border-color: var(--theme-primary);');
    lines.push('  box-shadow: 0 0 0 0.25rem rgba(13, 110, 253, 0.15);');
    lines.push('}');
    lines.push('.page-link {');
    lines.push('  background-color: var(--theme-surface);');
    lines.push('  color: var(--theme-primary);');
    lines.push('  border-color: var(--theme-border);');
    lines.push('}');
    lines.push('.page-link:hover, .page-link:focus {');
    lines.push('  background-color: var(--theme-primary);');
    lines.push('  color: #fff;');
    lines.push('  border-color: var(--theme-primary);');
    lines.push('}');
    lines.push('.page-item.active .page-link {');
    lines.push('  background-color: var(--theme-primary);');
    lines.push('  color: #fff;');
    lines.push('  border-color: var(--theme-primary);');
    lines.push('}');

    // Custom Navbar Theme Styles
    lines.push('');
    lines.push('/* Navbar Theme Variants */');
    lines.push('.navbar-theme-light {');
    lines.push('  background-color: var(--theme-surface);');
    lines.push('  color: var(--theme-text);');
    lines.push('}');
    lines.push('.navbar-theme-light .navbar-brand, .navbar-theme-light .nav-link {');
    lines.push('  color: inherit;');
    lines.push('}');
    lines.push('.navbar-theme-light .nav-link:hover, .navbar-theme-light .nav-link:focus {');
    lines.push('  color: var(--theme-primary);');
    lines.push('}');
    lines.push('.navbar-theme-light .navbar-toggler {');
    lines.push('  color: inherit;');
    lines.push('  border-color: currentColor;');
    lines.push('  opacity: 0.5;');
    lines.push('}');
    lines.push('.navbar-theme-light .navbar-toggler-icon {');
    lines.push("  background-image: none;");
    lines.push("  background-color: currentColor;");
    lines.push("  mask-image: url(\"data:image/svg+xml,%3csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 30 30'%3e%3cpath stroke='black' stroke-linecap='round' stroke-miterlimit='10' stroke-width='2' d='M4 7h22M4 15h22M4 23h22'/%3e%3c/svg%3e\");");
    lines.push("  -webkit-mask-image: url(\"data:image/svg+xml,%3csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 30 30'%3e%3cpath stroke='black' stroke-linecap='round' stroke-miterlimit='10' stroke-width='2' d='M4 7h22M4 15h22M4 23h22'/%3e%3c/svg%3e\");");
    lines.push("  mask-repeat: no-repeat;");
    lines.push("  -webkit-mask-repeat: no-repeat;");
    lines.push("  mask-position: center;");
    lines.push("  -webkit-mask-position: center;");
    lines.push("  mask-size: 100%;");
    lines.push("  -webkit-mask-size: 100%;");
    lines.push('}');

    lines.push('.navbar-theme-dark {');
    lines.push('  background-color: #212529;');
    lines.push('  color: #fff;');
    lines.push('}');
    lines.push('.navbar-theme-dark .navbar-brand, .navbar-theme-dark .nav-link {');
    lines.push('  color: inherit;');
    lines.push('  opacity: 0.85;');
    lines.push('}');
    lines.push('.navbar-theme-dark .nav-link:hover, .navbar-theme-dark .nav-link:focus {');
    lines.push('  opacity: 1;');
    lines.push('}');
    lines.push('.navbar-theme-dark .navbar-toggler {');
    lines.push('  color: inherit;');
    lines.push('  border-color: currentColor;');
    lines.push('  opacity: 0.2;');
    lines.push('}');
    lines.push('.navbar-theme-dark .navbar-toggler-icon {');
    lines.push("  background-image: none;");
    lines.push("  background-color: currentColor;");
    lines.push("  mask-image: url(\"data:image/svg+xml,%3csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 30 30'%3e%3cpath stroke='black' stroke-linecap='round' stroke-miterlimit='10' stroke-width='2' d='M4 7h22M4 15h22M4 23h22'/%3e%3c/svg%3e\");");
    lines.push("  -webkit-mask-image: url(\"data:image/svg+xml,%3csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 30 30'%3e%3cpath stroke='black' stroke-linecap='round' stroke-miterlimit='10' stroke-width='2' d='M4 7h22M4 15h22M4 23h22'/%3e%3c/svg%3e\");");
    lines.push("  mask-repeat: no-repeat;");
    lines.push("  -webkit-mask-repeat: no-repeat;");
    lines.push("  mask-position: center;");
    lines.push("  -webkit-mask-position: center;");
    lines.push("  mask-size: 100%;");
    lines.push("  -webkit-mask-size: 100%;");
    lines.push('}');

    lines.push('.navbar-theme-primary {');
    lines.push('  background-color: var(--theme-primary);');
    lines.push('  color: #fff;');
    lines.push('}');
    lines.push('.navbar-theme-primary .navbar-brand, .navbar-theme-primary .nav-link {');
    lines.push('  color: inherit;');
    lines.push('  opacity: 0.85;');
    lines.push('}');
    lines.push('.navbar-theme-primary .nav-link:hover, .navbar-theme-primary .nav-link:focus {');
    lines.push('  opacity: 1;');
    lines.push('}');
    lines.push('.navbar-theme-primary .navbar-toggler {');
    lines.push('  color: inherit;');
    lines.push('  border-color: currentColor;');
    lines.push('  opacity: 0.2;');
    lines.push('}');
    lines.push('.navbar-theme-primary .navbar-toggler-icon {');
    lines.push("  background-image: none;");
    lines.push("  background-color: currentColor;");
    lines.push("  mask-image: url(\"data:image/svg+xml,%3csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 30 30'%3e%3cpath stroke='black' stroke-linecap='round' stroke-miterlimit='10' stroke-width='2' d='M4 7h22M4 15h22M4 23h22'/%3e%3c/svg%3e\");");
    lines.push("  -webkit-mask-image: url(\"data:image/svg+xml,%3csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 30 30'%3e%3cpath stroke='black' stroke-linecap='round' stroke-miterlimit='10' stroke-width='2' d='M4 7h22M4 15h22M4 23h22'/%3e%3c/svg%3e\");");
    lines.push("  mask-repeat: no-repeat;");
    lines.push("  -webkit-mask-repeat: no-repeat;");
    lines.push("  mask-position: center;");
    lines.push("  -webkit-mask-position: center;");
    lines.push("  mask-size: 100%;");
    lines.push("  -webkit-mask-size: 100%;");
    lines.push('}');

    lines.push('.navbar-transparent {');
    lines.push('  background-color: transparent !important;');
    lines.push('}');

    lines.push('.navbar-backdrop-blur-sm {');
    lines.push('  backdrop-filter: blur(4px);');
    lines.push('  -webkit-backdrop-filter: blur(4px);');
    lines.push('  background-color: rgba(255,255,255,0.10) !important;');
    lines.push('}');
    lines.push('.navbar-backdrop-blur-md {');
    lines.push('  backdrop-filter: blur(12px);');
    lines.push('  -webkit-backdrop-filter: blur(12px);');
    lines.push('  background-color: rgba(255,255,255,0.10) !important;');
    lines.push('}');
    lines.push('.navbar-backdrop-blur-lg {');
    lines.push('  backdrop-filter: blur(24px);');
    lines.push('  -webkit-backdrop-filter: blur(24px);');
    lines.push('  background-color: rgba(255,255,255,0.10) !important;');
    lines.push('}');
    lines.push('.navbar-backdrop-frosted {');
    lines.push('  backdrop-filter: blur(12px) saturate(150%);');
    lines.push('  -webkit-backdrop-filter: blur(12px) saturate(150%);');
    lines.push('  background-color: rgba(255,255,255,0.20) !important;');
    lines.push('}');
    lines.push('.navbar-backdrop-darken {');
    lines.push('  backdrop-filter: blur(12px);');
    lines.push('  -webkit-backdrop-filter: blur(12px);');
    lines.push('  background-color: rgba(0,0,0,0.30) !important;');
    lines.push('}');
    lines.push('.navbar-backdrop-lighten {');
    lines.push('  backdrop-filter: blur(12px);');
    lines.push('  -webkit-backdrop-filter: blur(12px);');
    lines.push('  background-color: rgba(255,255,255,0.30) !important;');
    lines.push('}');

    const componentTokens = options?.componentTokens ?? lightTheme.componentTokens;
    if (componentTokens) {
        lines.push('');
        lines.push('/* Component Token Overrides */');

        const variableLines: string[] = [];
        const pushTokenVariable = (name: string, value: string | undefined) => {
            if (!value) return;
            variableLines.push(`  ${name}: ${value};`)
        };

        pushTokenVariable('--theme-button-border-radius', componentTokens.button?.borderRadius);
        pushTokenVariable('--theme-button-padding', componentTokens.button?.padding);
        pushTokenVariable('--theme-button-font-weight', componentTokens.button?.fontWeight);
        pushTokenVariable('--theme-button-text-transform', componentTokens.button?.textTransform);
        pushTokenVariable('--theme-button-shadow', componentTokens.button?.shadow);

        pushTokenVariable('--theme-card-border-radius', componentTokens.card?.borderRadius);
        pushTokenVariable('--theme-card-shadow', componentTokens.card?.shadow);
        pushTokenVariable('--theme-card-border-width', componentTokens.card?.borderWidth);
        pushTokenVariable('--theme-card-padding', componentTokens.card?.padding);

        pushTokenVariable('--theme-heading-h1-size', componentTokens.headings?.h1Size);
        pushTokenVariable('--theme-heading-h2-size', componentTokens.headings?.h2Size);
        pushTokenVariable('--theme-heading-h3-size', componentTokens.headings?.h3Size);
        pushTokenVariable('--theme-heading-h4-size', componentTokens.headings?.h4Size);
        pushTokenVariable('--theme-heading-h5-size', componentTokens.headings?.h5Size);
        pushTokenVariable('--theme-heading-h6-size', componentTokens.headings?.h6Size);
        pushTokenVariable('--theme-heading-font-weight', componentTokens.headings?.fontWeight);
        pushTokenVariable('--theme-heading-letter-spacing', componentTokens.headings?.letterSpacing);

        pushTokenVariable('--theme-input-border-radius', componentTokens.form?.inputBorderRadius);
        pushTokenVariable('--theme-input-padding', componentTokens.form?.inputPadding);
        pushTokenVariable('--theme-focus-ring-color', componentTokens.form?.focusRingColor);
        pushTokenVariable('--theme-focus-ring-width', componentTokens.form?.focusRingWidth);

        pushTokenVariable('--theme-shadow-sm', componentTokens.shadows?.sm);
        pushTokenVariable('--theme-shadow-md', componentTokens.shadows?.md);
        pushTokenVariable('--theme-shadow-lg', componentTokens.shadows?.lg);
        pushTokenVariable('--theme-shadow-xl', componentTokens.shadows?.xl);

        if (variableLines.length > 0) {
            lines.push(':root {');
            lines.push(...variableLines);
            lines.push('}');
        }

        if (componentTokens.button) {
            lines.push('.btn {');
            if (componentTokens.button.borderRadius) lines.push('  border-radius: var(--theme-button-border-radius);');
            if (componentTokens.button.padding) lines.push('  padding: var(--theme-button-padding);');
            if (componentTokens.button.fontWeight) lines.push('  font-weight: var(--theme-button-font-weight);');
            if (componentTokens.button.textTransform) lines.push('  text-transform: var(--theme-button-text-transform);');
            if (componentTokens.button.shadow) lines.push('  box-shadow: var(--theme-button-shadow);');
            lines.push('}');
        }

        if (componentTokens.card) {
            lines.push('.card {');
            if (componentTokens.card.borderRadius) lines.push('  border-radius: var(--theme-card-border-radius);');
            if (componentTokens.card.shadow) lines.push('  box-shadow: var(--theme-card-shadow);');
            if (componentTokens.card.borderWidth) lines.push('  border-width: var(--theme-card-border-width);');
            lines.push('}');
            if (componentTokens.card.padding) {
                lines.push('.card-body, .card-header, .card-footer {');
                lines.push('  padding: var(--theme-card-padding);');
                lines.push('}');
            }
        }

        if (componentTokens.headings) {
            lines.push('h1, h2, h3, h4, h5, h6 {');
            if (componentTokens.headings.fontWeight) lines.push('  font-weight: var(--theme-heading-font-weight);');
            if (componentTokens.headings.letterSpacing) lines.push('  letter-spacing: var(--theme-heading-letter-spacing);');
            lines.push('}');
            if (componentTokens.headings.h1Size) lines.push('h1 { font-size: var(--theme-heading-h1-size); }');
            if (componentTokens.headings.h2Size) lines.push('h2 { font-size: var(--theme-heading-h2-size); }');
            if (componentTokens.headings.h3Size) lines.push('h3 { font-size: var(--theme-heading-h3-size); }');
            if (componentTokens.headings.h4Size) lines.push('h4 { font-size: var(--theme-heading-h4-size); }');
            if (componentTokens.headings.h5Size) lines.push('h5 { font-size: var(--theme-heading-h5-size); }');
            if (componentTokens.headings.h6Size) lines.push('h6 { font-size: var(--theme-heading-h6-size); }');
        }

        if (componentTokens.form) {
            lines.push('.form-control, .form-select, .form-check-input {');
            if (componentTokens.form.inputBorderRadius) lines.push('  border-radius: var(--theme-input-border-radius);');
            if (componentTokens.form.inputPadding) lines.push('  padding: var(--theme-input-padding);');
            lines.push('}');
            if (componentTokens.form.focusRingColor || componentTokens.form.focusRingWidth) {
                lines.push('.form-control:focus, .form-select:focus, .form-check-input:focus {');
                if (componentTokens.form.focusRingColor) lines.push('  border-color: var(--theme-focus-ring-color);');
                if (componentTokens.form.focusRingColor || componentTokens.form.focusRingWidth) {
                    const width = componentTokens.form.focusRingWidth
                        ? 'var(--theme-focus-ring-width)'
                        : '0.25rem';
                    const color = componentTokens.form.focusRingColor
                        ? 'var(--theme-focus-ring-color)'
                        : 'rgba(13, 110, 253, 0.15)';
                    lines.push(`  box-shadow: 0 0 0 ${width} ${color};`);
                }
                lines.push('}');
            }
        }

        if (componentTokens.shadows) {
            if (componentTokens.shadows.sm) lines.push('.shadow-sm { box-shadow: var(--theme-shadow-sm) !important; }');
            if (componentTokens.shadows.md) lines.push('.shadow, .shadow-md { box-shadow: var(--theme-shadow-md) !important; }');
            if (componentTokens.shadows.lg) lines.push('.shadow-lg { box-shadow: var(--theme-shadow-lg) !important; }');
            if (componentTokens.shadows.xl) lines.push('.shadow-xl { box-shadow: var(--theme-shadow-xl) !important; }');
        }
    }

    // Append custom CSS (multi-file takes precedence over legacy single string)
    const cssFiles = lightTheme.customCssFiles && lightTheme.customCssFiles.length > 0
        ? lightTheme.customCssFiles
        : null;

    if (cssFiles) {
        for (const file of cssFiles) {
            if (file.enabled && file.css.trim()) {
                lines.push('');
                lines.push(`/* --- ${file.name} --- */`);
                lines.push(file.css.trim())
            }
        }
    } else if (lightTheme.customCss.trim()) {
        // Legacy fallback: single customCss string
        lines.push('');
        lines.push(lightTheme.customCss.trim())
    }

    return lines.join('\n')
}

// ─── Project Settings ─────────────────────────────────────────────────────────

export interface ProjectSettings {
    name: string
    widgetTypes?: WidgetType[]
    framework: FrameworkChoice
    theme: ProjectTheme
    themes?: ProjectThemeVariants
    fonts?: FontAsset[]
    componentTokens?: ComponentTokens
    globalStyles: Record<string, string>
}

export interface PublisherConfig {
    providerId: string
    encryptedCredentials?: string
    lastPublishedUrl?: string
    lastPublishedAt?: string
}

export interface ProjectData {
    customCss: string
    projectSettings: ProjectSettings
    pages: Page[]
    folders?: PageFolder[]
    userBlocks: UserBlock[]
    customPresets?: ProjectTheme[]
    themePacks?: ThemePack[]
    sectionTemplates?: SectionTemplate[]
    pageTemplates?: PageTemplate[]
    appliedThemePackId?: string | null
    isProjectLoaded?: boolean
    publisherConfig?: PublisherConfig
}

// ─── Editor State Types ──────────────────────────────────────────────────────

/** A style or multi-page transaction attached to one editor history step. Never persisted. */
export interface HistoryChange {
    pageIds?: string[]
    preserveCanvas?: boolean
    /** Rebuild any page snapshots captured by the undo/redo callbacks. */
    withoutMedia?: (url: string) => HistoryChange
    label: string
    language: 'css' | 'json'
    before: string
    after: string
    current: () => string | undefined
    apply: (direction: 'undo' | 'redo') => void
}

export interface HistoryEntry {
    change?: HistoryChange
    blocks: Block[]
    timestamp: number
}

export interface EditorState {
    // Block tree for the current page
    blocks: Block[]

    // Selection
    selectedBlockId: string | null
    hoveredBlockId: string | null

    // History (undo/redo)
    history: HistoryEntry[]
    historyIndex: number

    // Dirty flag
    isDirty: boolean

    isDragging: boolean
    isTypingCode: boolean

    customCss: string

    // View state
    viewportMode: 'desktop' | 'tablet' | 'mobile'
    zoom: number
    theme: 'light' | 'dark'
    showLayoutOutlines: boolean
    editorLayout: EditorLayout

    // Clipboard
    clipboard: Block | null

    // Tab Edit Mode
    activeTabEditBlockId: string | null
    activeTabIndex: number | null
    pageBlocksBackup: Block[] | null
}

export interface EditorActions {
    // Block mutations
    addBlock: (block: Block, parentId?: string | null, index?: number) => void
    updateBlock: (
        id: string,
        patch: Partial<Omit<Block, 'id' | 'children' | 'props' | 'styles' | 'animation' | 'hoverEffect' | 'actionEffect'>> & {
            props?: Record<string, unknown>
            styles?: Record<string, string | undefined>
            animation?: BlockAnimation | undefined
            hoverEffect?: BlockHoverEffect | undefined
            actionEffect?: BlockActionEffect | undefined
        }
    ) => void
    moveBlock: (id: string, newParentId: string | null, newIndex: number) => void
    removeBlock: (id: string) => void

    setIsDragging: (value: boolean) => void
    setIsTypingCode: (value: boolean) => void

    setCustomCss: (css: string) => void

    setViewportMode: (mode: 'desktop' | 'tablet' | 'mobile') => void
    setZoom: (zoom: number) => void
    setTheme: (theme: 'light' | 'dark') => void
    setLayoutOutlines: (show: boolean) => void
    setClipboard: (block: Block | null) => void

    // Editor layout preference
    setEditorLayout: (layout: EditorLayout) => void
    setPageBlocks: (blocks: Block[], change?: HistoryChange | null) => void

    // Load blocks for page switching / project load (should reset selection + history without marking dirty)
    loadPageBlocks: (blocks: Block[]) => void

    // Mark the current state as saved (clears dirty indicator)
    markDirty: () => void
    markSaved: () => void

    // Selection
    selectBlock: (id: string | null) => void
    hoverBlock: (id: string | null) => void

    // History
    recordHistoryChange: (change: HistoryChange) => void
    undo: () => void
    redo: () => void

    // Utility
    getBlockById: (id: string) => Block | null
    getBlockPath: (id: string) => string[]
    getFullBlocks: () => Block[]

    // Tab edit mode
    enterTabEditMode: (blockId: string, tabIndex: number) => void
    exitTabEditMode: () => void
}

// ─── Utility ─────────────────────────────────────────────────────────────────

let _idCounter = 0;

export function generateBlockId(): string {
    _idCounter++;
    return `blk_${Date.now().toString(36)}_${_idCounter.toString(36)}`
}

export function createBlock(
    type: string,
    overrides?: Partial<Block>
): Block {
    return {
        id: generateBlockId(),
        type,
        props: {},
        styles: {},
        classes: [],
        events: {},
        children: [],
        ...overrides
    }
}

export interface ThemePack {
    id: string
    name: string
    [key: string]: any
}

export interface SectionTemplate {
    id: string
    name: string
    [key: string]: any
}

export interface PageTemplate {
    id: string
    name: string
    [key: string]: any
}
