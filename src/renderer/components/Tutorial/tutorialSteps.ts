import {createElement} from 'react'
import {Cable, Compass, Image, Rocket} from 'lucide-react'
import {useTutorialStore, type TutorialChoice, type TutorialStep} from '../../store/tutorialStore'
import {useAppSettingsStore} from '../../store/appSettingsStore'
import {useProjectStore} from '../../store/projectStore'
import {useEditorStore} from '../../store/editorStore'
import {mcpSteps} from './branches/mcpTutorial'
import {publishSteps} from './branches/publishTutorial'
import {webMediaSearchSteps} from './branches/webMediaSearchTutorial'

const ensureStandardLayout = () => {
    if (useEditorStore.getState().editorLayout !== 'standard') {
        useEditorStore.setState({editorLayout: 'standard'})
    }
};

// Keep all selectors on stable landmarks. Responsive layouts move these controls.
type LessonOptions = Partial<Omit<TutorialStep, 'id' | 'target' | 'body' | 'title'>>
function lesson(id: string, marker: string | null, title: string, body: string, options: LessonOptions = {}): TutorialStep {
    return {
        id, target: marker ? '[data-tutorial="' + marker + '"]' : null, title, body,
        placement: 'bottom', arrowDirection: marker ? 'top' : 'none',
        action: {type: 'none'}, autoAdvance: false, spotlightPadding: 4, ...options,
    }
}

const sidebar = '[data-tutorial="sidebar-content"]'
const workspaceMode = 'In the Amagon 2 theme, dark mode uses <strong>Prism</strong> and light mode uses <strong>Overprint</strong>. Try switching modes. Your page keeps its own colors.'

function editorLessons(desktop: boolean): TutorialStep[] {
    return [
        lesson('welcome', null, 'Explore the editor',
            'Follow the highlights to build, preview and export a page. You can skip the hands-on steps or press <kbd>Esc</kbd> to leave at any time.',
            {onEnter: ensureStandardLayout}),
        lesson('canvas-intro', 'canvas', 'Your canvas',
            'This is the page you’re editing. Select a block to inspect it, or drag in a widget to add something new.',
            {placement: 'left', panel: 'canvas', spotlightPadding: 0}),
        lesson('sidebar-pages', 'sidebar-tab-pages', 'Find a page',
            '<strong>Pages</strong> lists your pages and folders. You can also start a page from a template here.',
            {placement: 'right', panel: 'pages', additionalTargets: [sidebar], highlightOnly: true}),
        lesson('page-context-menu', 'page-list-item', 'Page options',
            'The right-click menu includes <strong>Page Properties</strong>, where you can change the title or URL slug. In the visual library, <strong>…</strong> opens the same menu.',
            {placement: 'right', panel: 'pages', dynamicTarget: '[data-tutorial="page-options"]', fallbackTarget: sidebar, highlightOnly: true}),
        lesson('sidebar-widgets', 'sidebar-tab-widgets', 'Find a widget',
            'Search <strong>Widgets</strong> for a heading, image or button. Clear the search to browse all categories.',
            {placement: 'right', panel: 'widgets', additionalTargets: ['[data-tutorial="widget-search"]']}),
        lesson('drag-widget', 'canvas', 'Drag a widget to the canvas',
            'Search for <strong>Button</strong> and drag it onto the page. This edits your project. Choose <strong>Skip step</strong> to leave it unchanged.',
            {placement: 'right', panel: 'widgets', additionalTargets: [sidebar], spotlightPadding: 0,
                action: {type: 'drag-to-canvas'}, autoAdvance: true, optionalAction: true}),
        lesson('canvas-select', 'canvas', 'Select a block',
            'Click a heading, image or other block on the canvas to see its settings. If the page is empty, skip this step.',
            {placement: 'right', panel: 'canvas', action: {type: 'select-block'}, autoAdvance: true, optionalAction: true,
                onEnter: () => useEditorStore.getState().selectBlock(null)}),
        lesson('inspector', 'inspector', 'Inspect a block',
            'Select a block to see <strong>Content</strong> for text, <strong>Design</strong> for styles and <strong>Advanced</strong> for classes and events. Search covers all three tabs.',
            {placement: 'left', panel: 'inspector', spotlightPadding: 0}),
        lesson('sidebar-layers', 'sidebar-tab-layers', 'Trace the page structure',
            '<strong>Layers</strong> shows how blocks nest. Selecting a row locates its block on the canvas. Dragging rows changes their order.',
            {placement: 'right', panel: 'layers', additionalTargets: [sidebar], highlightOnly: true}),
        lesson('toolbar-code', 'editor-views', 'Canvas, Split and Code',
            'Try <strong>Split</strong> to see the selected block’s HTML alongside the canvas. <strong>Code</strong> shows just the source. <strong>Canvas</strong> returns to visual editing. After the tour, <kbd>Ctrl+E</kbd> toggles Split.'),
        lesson('project-actions', 'project-actions', 'Project actions',
            'The arrow beside the project name opens <strong>Save as…</strong> and <strong>Close project</strong>. The name is editable. The Amagon logo takes you back to the welcome screen.',
            {highlightOnly: true}),
        lesson('toolbar-save', 'toolbar-save', 'Save your project',
            desktop
                ? '<kbd>Ctrl+S</kbd> saves your editable <strong>.amg</strong> project. The status bar shows <strong>Saved</strong> or <strong>Unsaved</strong>.'
                : '<kbd>Ctrl+S</kbd> saves your editable project. <strong>Save as…</strong> in Project actions downloads a JSON copy.',
            {highlightOnly: true}),
        lesson('toolbar-export', 'toolbar-export', 'Export your site',
            'The download arrow opens <strong>Export</strong> (<kbd>Ctrl+Shift+E</kbd>). This generates website files for a browser. Keep the project file for future edits.',
            {highlightOnly: true}),
        lesson('toolbar-viewport', 'toolbar-viewport', 'Check screen widths',
            'Try <strong>Desktop</strong>, <strong>Tablet</strong> and <strong>Mobile</strong> above the canvas. Watch how headings wrap and whether the navigation still fits.',
            {panel: 'canvas'}),
        lesson('toolbar-zoom', 'toolbar-zoom', 'Zoom and outlines',
            'Use <strong>−</strong> and <strong>+</strong> or click the percentage to set a zoom level. The frame icon shows layout outlines on the canvas.',
            {panel: 'canvas', additionalTargets: ['[data-tutorial="layout-outlines"]']}),
        lesson('page-preview', 'page-preview', 'Preview a page',
            'Open <strong>Preview</strong> to switch pages and screen widths without editing. Custom scripts and live navigation are disabled here. Press <kbd>Esc</kbd> to return to this lesson.'),
        lesson('app-mode', 'app-mode', 'Change the editor appearance', workspaceMode, {placement: 'top'}),
        lesson('page-color-scheme', 'page-color-scheme', 'Check the site’s colors',
            'These controls preview the <strong>page</strong> using device, light or dark colors. The project remembers your choice. You can edit both palettes in <strong>Theme Editor</strong>.',
            {placement: 'top', highlightOnly: true}),
        lesson('toolbar-motion-preview', 'toolbar-motion-preview', 'Motion preview',
            'Choose System, Full, or Reduced to test motion on the canvas. Your exported sites still respect each visitor’s reduced-motion preference.',
            {placement: 'top'}),
        lesson('toolbar-undo-redo', 'toolbar-undo-redo', 'Undo and redo',
            '<kbd>Ctrl+Z</kbd> undoes an edit. <kbd>Ctrl+Y</kbd> restores it. On small screens, both commands are in <strong>Project actions</strong>.',
            {fallbackTarget: '[data-tutorial="project-actions"]', highlightOnly: true}),
        lesson('toolbar-layout', 'toolbar-layout', 'Arrange the workspace',
            'The layout menu offers different workspaces. The two panel buttons show or hide the sidebar and inspector. On narrow screens, each opens as a drawer.',
            {additionalTargets: ['[data-tutorial="toggle-sidebar"]', '[data-tutorial="toggle-inspector"]'], highlightOnly: true}),
        lesson('keyboard-shortcuts', 'help-menu-btn', 'Keyboard shortcuts',
            'Use the keyboard icon to look up shortcuts. Replay this tour from <strong>Settings → General → Restart Tutorial</strong>.',
            {placement: 'top'}),
    ]
}

// Identifies the existing tour. A new app version or label should not replay it.
export const whatsNewVersion = '2.0';
const mcpTopic: TutorialChoice = {
    id: 'mcp-server',
    label: 'Explore MCP',
    description: 'Try MCP sharing, browser tests and shared components on a sample site.',
    icon: createElement(Cable, {size: 24}),
    steps: mcpSteps
};

export const topicPicker: TutorialStep = {
    id: 'branch-choice',
    target: null,
    title: 'Choose your next tour',
    body: 'Explore any topic, then come back here to try another.',
    placement: 'bottom',
    arrowDirection: 'none',
    action: {type: 'none'},
    autoAdvance: false,
    hideSkip: true,
    hidePrimaryAction: true,
    choices: [
        mcpTopic,
        {
            id: 'web-media-search',
            label: 'Web Media Search',
            description: 'Find images with Unsplash, Pexels and Pixabay.',
            icon: createElement(Image, {size: 24}),
            steps: webMediaSearchSteps
        },
        {
            id: 'publish',
            label: 'Publish Your Site',
            description: 'Explore publishing options without deploying your site.',
            icon: createElement(Rocket, {size: 24}),
            steps: publishSteps
        }
    ]
};

export const tutorialSteps = [...editorLessons(true), topicPicker];

export function startWelcomeTutorial(recent: boolean) {
    const basics = [
        lesson('start-project', 'welcome-actions', 'Create or open a project',
            window.api
                ? 'Choose <strong>New Project</strong> to create a portable .amg file. <strong>Open Project</strong> accepts .amg files and older JSON projects.'
                : 'Choose <strong>New Project</strong> to start in this browser. <strong>Open Project</strong> loads a saved JSON file.'),
        recent
            ? lesson('welcome-recents', 'welcome-recents', 'Find recent projects',
                'Search by name, folder or framework. Switch between grid and list views. Use <strong>…</strong> on a project to pin it or remove it from this list.')
            : lesson('welcome-starters', 'welcome-starters', 'Pick a starting point',
                'Choose <strong>Bootstrap 5</strong> for ready-made components, <strong>Tailwind CSS</strong> for utility classes or <strong>Vanilla HTML/CSS</strong> for plain markup.',
                {placement: 'top'}),
        lesson('welcome-mode', 'welcome-mode', 'Choose your workspace', workspaceMode, {placement: 'top'}),
        lesson('welcome-settings', 'welcome-settings', 'Keep learning',
            'Open <strong>Tutorials</strong> here anytime. With a project open, choose <strong>Settings → General → Restart Tutorial</strong> to explore the editor.',
            {placement: 'top', additionalTargets: ['[data-tutorial="welcome-tutorials"]', '[data-tutorial="welcome-shortcuts"]'], highlightOnly: true}),
    ]
    const steps: TutorialStep[] = window.api?.mcp ? [{
        ...topicPicker, title: 'Tutorials', body: 'Choose a tour. You can start either one without a project.',
        choices: [
            {id: 'welcome-basics', label: 'Getting started', description: recent
                ? 'Open a project, find recent work and switch modes.'
                : 'Start a project, choose a framework and switch modes.', icon: createElement(Compass, {size: 22}), steps: basics},
            mcpTopic,
        ],
    }] : basics
    useTutorialStore.getState().startTutorial(steps, {rememberCompletion: false})
}

export function startMcpTour(source: 'startup' | 'welcome' | 'settings') {
    const {startTutorial, loadBranchSteps} = useTutorialStore.getState();
    const {lastWhatsNewVersion, saveSettings} = useAppSettingsStore.getState();
    if (lastWhatsNewVersion !== whatsNewVersion) void saveSettings({lastWhatsNewVersion: whatsNewVersion});
    if (!useProjectStore.getState().isProjectLoaded) {
        // The other topics need a live editor, but Loopform works on the welcome screen.
        startTutorial(mcpTopic, {rememberCompletion: false});
        return
    }
    startTutorial([topicPicker], {rememberCompletion: source !== 'settings'});
    loadBranchSteps(source === 'startup'
        ? {...mcpTopic, steps: [{...mcpSteps[0], welcomeActions: true}, ...mcpSteps.slice(1)]}
        : mcpTopic)
}

export const completionStep: TutorialStep = {
    id: 'completion',
    target: null,
    title: 'Tutorial complete!',
    body: "Replay this tour from Settings → General → Restart Tutorial. The desktop app also includes practice tours for sharing, media search and publishing.",
    placement: 'bottom',
    arrowDirection: 'none',
    action: {type: 'none'},
    autoAdvance: false
};

// The browser build has no desktop sharing, publishing or provider credentials.
// Resolve at launch so preloading this module cannot expose an unavailable tour.
export function getTutorialSteps(desktop = Boolean(window.api?.mcp)): TutorialStep[] {
    return desktop ? tutorialSteps : [...editorLessons(false), completionStep]
}
