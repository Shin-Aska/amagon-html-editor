import type {TutorialStep} from '../../../store/tutorialStore'
import {useEditorStore} from '../../../store/editorStore'

const ensureStandardLayout = () => {
    useEditorStore.setState({editorLayout: 'standard'})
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

export const webMediaSearchSteps: TutorialStep[] = [
    {
        id: 'web-media-intro',
        target: null,
        title: 'Web Media Search',
        body: "Browse images from Unsplash, Pexels and Pixabay. You can skip searching, importing and adding a widget if you prefer to explore offline.",
        placement: 'bottom',
        arrowDirection: 'none',
        action: {type: 'none'},
        autoAdvance: false
    },
    {
        id: 'open-asset-manager',
        target: '[data-tutorial="asset-manager-btn"]',
        dynamicTarget: '[data-tutorial="asset-manager-modal"]',
        title: 'Open Asset Manager',
        body: 'Click to open the Asset Manager where you can browse and import media.',
        placement: 'bottom',
        arrowDirection: 'bottom',
        action: {type: 'open-asset-manager-modal'},
        autoAdvance: true,
        onEnter: () => ensureToolbarMenuOpen()
    },
    {
        id: 'asset-manager-web-search',
        target: '[data-tutorial="am-web-search-tab"]',
        title: 'Web Search',
        body: 'Click the <strong>Web Search</strong> tab to search for images online.',
        placement: 'left',
        arrowDirection: 'left',
        action: {type: 'click'},
        autoAdvance: true
    },
    {
        id: 'media-search-key-check',
        target: '[data-tutorial="asset-manager-modal"]',
        title: 'Configure Media Search',
        body: 'Set up a provider key in <strong>Global Settings → Media Search</strong> when you want to search. For now, you can leave the settings alone.',
        placement: 'left',
        arrowDirection: 'left',
        action: {type: 'none'},
        autoAdvance: false
    },
    {
        id: 'media-search-dog',
        target: '[data-tutorial="asset-manager-modal"]',
        title: 'Search for Images',
        body: 'If a provider is configured, try a search such as <code>dog</code>. This sends the query to that provider.',
        placement: 'left',
        arrowDirection: 'left',
        optionalAction: true,
        action: {type: 'media-search-results-loaded'},
        autoAdvance: true
    },
    {
        id: 'media-search-select',
        target: '[data-tutorial="asset-manager-modal"]',
        title: 'Select Images',
        body: 'Select images and choose <strong>Insert Selected</strong> to import them into your project. Skip this step to leave your assets unchanged.',
        placement: 'left',
        arrowDirection: 'left',
        optionalAction: true,
        action: {type: 'asset-manager-assets-increased'},
        autoAdvance: true
    },
    {
        id: 'close-asset-manager',
        target: '.am-close-btn',
        title: 'Close Asset Manager',
        body: 'Close the Asset Manager to return to the editor.',
        placement: 'left',
        arrowDirection: 'left',
        action: {type: 'asset-manager-closed'},
        autoAdvance: true
    },
    {
        id: 'drag-carousel-widget',
        target: '[data-tutorial="canvas"]',
        additionalTargets: ['[data-tutorial="widget-grid"]'],
        title: 'Add a Carousel',
        body: 'Drag a Carousel widget onto the canvas to add it to this page, or skip to keep the page unchanged.',
        placement: 'right',
        arrowDirection: 'right',
        optionalAction: true,
        action: {type: 'drag-to-canvas'},
        autoAdvance: true,
        onEnter: () => openSidebarTab('[data-tutorial="sidebar-tab-widgets"]')
    },
    {
        id: 'assign-carousel-images',
        target: '[data-tutorial="carousel-field"]',
        title: 'Add Images to Carousel',
        body: 'Select the carousel in the canvas, then click <strong>+ Add Slides</strong> and choose the images you imported.',
        placement: 'left',
        arrowDirection: 'left',
        action: {type: 'none'},
        autoAdvance: false,
        onEnter: () => ensureStandardLayout()
    },
    {
        id: 'completion',
        target: null,
        title: 'Web Media Search Tutorial Complete!',
        body: "Use Asset Manager to find imported media and add it to other pages in this project.",
        placement: 'bottom',
        arrowDirection: 'none',
        action: {type: 'none'},
        autoAdvance: false
    }
];
