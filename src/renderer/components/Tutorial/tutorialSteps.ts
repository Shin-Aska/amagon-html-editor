import {createElement} from 'react'
import {Cable, Image, Rocket} from 'lucide-react'
import {useTutorialStore, type TutorialChoice, type TutorialStep} from '../../store/tutorialStore'
import {useAppSettingsStore} from '../../store/appSettingsStore'
import {useProjectStore} from '../../store/projectStore'
import {useEditorStore} from '../../store/editorStore'
import {OPEN_KEYBOARD_SHORTCUTS_EVENT} from '../../constants/tutorialEvents'
import {mcpSteps} from './branches/mcpTutorial'
import {publishSteps} from './branches/publishTutorial'
import {webMediaSearchSteps} from './branches/webMediaSearchTutorial'

const ensureStandardLayout = () => {
    if (useEditorStore.getState().editorLayout !== 'standard') {
        useEditorStore.setState({editorLayout: 'standard'})
    }
};

const clickTarget = (selector: string) => {
    const element = document.querySelector(selector) as HTMLElement | null;
    if (element) element.click()
};

const openSidebarTab = (selector: string) => {
    ensureStandardLayout();
    window.setTimeout(() => clickTarget(selector), 0)
};

const ensureToolbarMenuOpen = () => {
    if (!window.matchMedia('(max-width: 840px)').matches) return;

    const toggleButton = document.querySelector('[aria-label="Toggle toolbar menu"]') as HTMLButtonElement | null;
    const collapsible = document.querySelector('.toolbar-collapsible') as HTMLElement | null;
    if (!toggleButton || !collapsible) return;

    if (collapsible.classList.contains('open')) return;
    toggleButton.click()
};

let keyboardShortcutsLinkCleanup: (() => void) | null = null;

const clearKeyboardShortcutsLinkHandler = () => {
    if (!keyboardShortcutsLinkCleanup) return;
    keyboardShortcutsLinkCleanup();
    keyboardShortcutsLinkCleanup = null
};

const installKeyboardShortcutsLinkHandler = () => {
    clearKeyboardShortcutsLinkHandler();

    const handler = (event: Event) => {
        const target = event.target as HTMLElement | null;
        const link = target?.closest('[data-action="open-shortcuts"]') as HTMLAnchorElement | null;
        if (!link) return;
        event.preventDefault();
        window.dispatchEvent(new CustomEvent(OPEN_KEYBOARD_SHORTCUTS_EVENT))
    };

    document.addEventListener('click', handler);
    keyboardShortcutsLinkCleanup = () => document.removeEventListener('click', handler)
};

const editorSteps: TutorialStep[] = [
    {
        id: 'welcome',
        target: null,
        title: 'Welcome to Amagon 2.0',
        body: "Explore the canvas, edit a page and see how to save and export. Hands-on steps are optional. Press <kbd>Esc</kbd> to leave the tour.",
        placement: 'bottom',
        arrowDirection: 'none',
        action: {type: 'none'},
        autoAdvance: false,
        onEnter: () => {
            ensureStandardLayout()
        }
    },
    {
        id: 'canvas-intro',
        target: '[data-tutorial="canvas"]',
        title: 'Your canvas',
        body: "This is the page you’re editing. Drag widgets here, select blocks and see your changes as you work.",
        placement: 'left',
        arrowDirection: 'left',
        action: {type: 'none'},
        autoAdvance: false,
        spotlightPadding: 0,
        onEnter: () => ensureStandardLayout()
    },
    {
        id: 'sidebar-pages',
        target: '[data-tutorial="sidebar-tab-pages"]',
        title: 'Pages',
        body: "Manage your site's pages here. Create new pages, organize them into folders, and switch between them.",
        placement: 'right',
        arrowDirection: 'right',
        action: {type: 'none'},
        autoAdvance: false,
        onEnter: () => openSidebarTab('[data-tutorial="sidebar-tab-pages"]')
    },
    {
        id: 'page-context-menu',
        target: '[data-tutorial="page-list-item"]',
        title: 'Page options',
        body: 'Right-click a page to edit its title and URL slug in Page Properties, or move it to a folder.',
        placement: 'right',
        arrowDirection: 'right',
        action: {type: 'none'},
        autoAdvance: false,
        onEnter: () => openSidebarTab('[data-tutorial="sidebar-tab-pages"]')
    },
    {
        id: 'sidebar-widgets',
        target: '[data-tutorial="sidebar-tab-widgets"]',
        title: 'Widgets',
        body: 'Browse all available building blocks. Drag any widget onto the canvas to add it to your page.',
        placement: 'right',
        arrowDirection: 'right',
        action: {type: 'none'},
        autoAdvance: false,
        onEnter: () => openSidebarTab('[data-tutorial="sidebar-tab-widgets"]')
    },
    {
        id: 'drag-widget',
        target: '[data-tutorial="canvas"]',
        additionalTargets: ['[data-tutorial="widget-grid"]'],
        title: 'Drag a widget to the canvas',
        body: "Drag a widget onto the canvas to add it to this page. This edits your project. Use <strong>Skip step</strong> to continue without adding anything.",
        optionalAction: true,
        placement: 'right',
        arrowDirection: 'right',
        action: {type: 'drag-to-canvas'},
        autoAdvance: true,
        onEnter: () => {
            ensureStandardLayout();
            openSidebarTab('[data-tutorial="sidebar-tab-widgets"]')
        }
    },
    {
        id: 'canvas-select',
        target: '[data-tutorial="canvas"]',
        title: 'Select a block',
        body: 'Select a block on the canvas to see its settings. If the page is empty, skip this step.',
        optionalAction: true,
        placement: 'right',
        arrowDirection: 'right',
        action: {type: 'select-block'},
        autoAdvance: true,
        onEnter: () => {
            ensureStandardLayout();
            useEditorStore.getState().selectBlock(null)
        }
    },
    {
        id: 'inspector',
        target: '[data-tutorial="inspector"]',
        title: 'Edit properties',
        body: 'Select a block to edit text, colors and spacing. New widgets are selected for you. For a shared component, check how many pages will update or choose <strong>Detach</strong> to edit just this copy.',
        placement: 'left',
        arrowDirection: 'left',
        action: {type: 'none'},
        autoAdvance: false,
        onEnter: () => ensureStandardLayout()
    },
    {
        id: 'sidebar-layers',
        target: '[data-tutorial="sidebar-tab-layers"]',
        title: 'Layers panel',
        body: 'The Layers panel shows a tree of all blocks on the page. Use it to select, reorder, and nest blocks.',
        placement: 'right',
        arrowDirection: 'right',
        action: {type: 'none'},
        autoAdvance: false,
        onEnter: () => openSidebarTab('[data-tutorial="sidebar-tab-layers"]')
    },
    {
        id: 'toolbar-code',
        target: '[data-tutorial="toolbar-code"]',
        title: 'Edit the source',
        body: 'Open the code editor to work on HTML and CSS alongside the canvas. Use Event Actions in the inspector for JavaScript.',
        placement: 'bottom',
        arrowDirection: 'bottom',
        action: {type: 'none'},
        autoAdvance: false,
        onEnter: ensureToolbarMenuOpen
    },
    {
        id: 'toolbar-save',
        target: '[data-tutorial="toolbar-save"]',
        title: 'Save your project',
        body: 'Save with <kbd>Ctrl+S</kbd>. When you close with unsaved changes, choose <strong>Save</strong> to keep them, <strong>Discard</strong> to close without them, or <strong>Cancel</strong> to keep working.',
        placement: 'bottom',
        arrowDirection: 'bottom',
        action: {type: 'none'},
        autoAdvance: false,
        onEnter: ensureToolbarMenuOpen
    },
    {
        id: 'toolbar-export',
        target: '[data-tutorial="toolbar-export"]',
        title: 'Export your site',
        body: 'Export generates the website files you can open in a browser. Keep your saved project for future edits.',
        placement: 'bottom',
        arrowDirection: 'bottom',
        action: {type: 'none'},
        autoAdvance: false,
        onEnter: () => ensureToolbarMenuOpen()
    },
    {
        id: 'toolbar-viewport',
        target: '[data-tutorial="toolbar-viewport"]',
        title: 'Responsive preview',
        body: 'Switch between Desktop, Tablet, and Mobile to check line breaks, spacing and navigation on different screen sizes.',
        placement: 'bottom',
        arrowDirection: 'bottom',
        action: {type: 'none'},
        autoAdvance: false,
        onEnter: () => ensureToolbarMenuOpen()
    },
    {
        id: 'toolbar-motion-preview',
        target: '[data-tutorial="toolbar-motion-preview"]',
        title: 'Motion preview',
        body: "Choose System, Full, or Reduced to preview motion on the canvas. Your exported sites still respect each visitor’s reduced-motion preference.",
        placement: 'bottom',
        arrowDirection: 'bottom',
        action: {type: 'none'},
        autoAdvance: false,
        onEnter: () => ensureToolbarMenuOpen()
    },
    {
        id: 'toolbar-undo-redo',
        target: '[data-tutorial="toolbar-undo-redo"]',
        title: 'Undo and Redo',
        body: 'Use <kbd>Ctrl+Z</kbd> to undo or <kbd>Ctrl+Y</kbd> to redo. One undo can reverse a shared edit across several pages.',
        placement: 'bottom',
        arrowDirection: 'bottom',
        action: {type: 'none'},
        autoAdvance: false,
        onEnter: () => ensureToolbarMenuOpen()
    },
    {
        id: 'toolbar-layout',
        target: '[data-tutorial="toolbar-layout"]',
        title: 'Layout modes',
        body: 'Hide the sidebar, inspector or both to give the canvas more room. Choose Standard to bring both panels back.',
        placement: 'bottom',
        arrowDirection: 'bottom',
        action: {type: 'none'},
        autoAdvance: false,
        onEnter: () => ensureToolbarMenuOpen()
    },
    {
        id: 'toolbar-zoom',
        target: '[data-tutorial="toolbar-zoom"]',
        title: 'Zoom controls',
        body: 'Use the zoom controls to get a closer look at your design, or zoom out to see the full page.',
        placement: 'bottom',
        arrowDirection: 'bottom',
        action: {type: 'none'},
        autoAdvance: false,
        onEnter: () => ensureToolbarMenuOpen()
    },
    {
        id: 'keyboard-shortcuts',
        target: '[data-tutorial="help-menu-btn"]',
        title: 'Keyboard shortcuts',
        body: "The Help button opens the list of keyboard shortcuts. <a href='#' data-action='open-shortcuts'>Open Keyboard Shortcuts</a>",
        placement: 'bottom',
        arrowDirection: 'bottom',
        action: {type: 'none'},
        autoAdvance: false,
        onEnter: () => {
            ensureToolbarMenuOpen();
            installKeyboardShortcutsLinkHandler()
        },
        onExit: () => {
            clearKeyboardShortcutsLinkHandler()
        }
    }
];

export const whatsNewVersion = '2.0';
const mcpTopic: TutorialChoice = {
    id: 'mcp-server',
    label: 'What’s new in 2.0',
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

export const tutorialSteps = [...editorSteps, topicPicker];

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
    body: "You can restart the editor tour from Global Settings → General. Open a project in the desktop app to explore MCP sharing.",
    placement: 'bottom',
    arrowDirection: 'none',
    action: {type: 'none'},
    autoAdvance: false
};

// The browser build has no desktop sharing, publishing or provider credentials.
// Resolve at launch so preloading this module cannot expose an unavailable tour.
export function getTutorialSteps(desktop = Boolean(window.api?.mcp)): TutorialStep[] {
    return desktop ? tutorialSteps : [...editorSteps, completionStep]
}
