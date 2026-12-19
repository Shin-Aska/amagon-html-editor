import type {TutorialStep} from '../../../store/tutorialStore'

const ensureToolbarMenuOpen = () => {
    if (!window.matchMedia('(max-width: 840px)').matches) return;

    const toggleButton = document.querySelector('[aria-label="Toggle toolbar menu"]') as HTMLButtonElement | null;
    const collapsible = document.querySelector('.toolbar-collapsible') as HTMLElement | null;
    if (!toggleButton || !collapsible) return;

    if (collapsible.classList.contains('open')) return;
    toggleButton.click()
};

export const publishSteps: TutorialStep[] = [
    {
        id: 'publish-intro',
        target: null,
        title: 'Publish Your Site',
        body: 'See how to deploy from Amagon. You can finish this tour without entering credentials or publishing your site.',
        placement: 'bottom',
        arrowDirection: 'none',
        action: {type: 'none'},
        autoAdvance: false
    },
    {
        id: 'publish-open',
        target: '[data-tutorial="publish-btn"]',
        dynamicTarget: '[data-tutorial="publish-modal"]',
        title: 'Open Publish',
        body: 'Click the Publish button to open the Publish dialog.',
        placement: 'bottom',
        arrowDirection: 'bottom',
        action: {type: 'open-publish-modal'},
        autoAdvance: true,
        onEnter: () => ensureToolbarMenuOpen()
    },
    {
        id: 'publish-provider',
        target: '[data-tutorial="publish-modal"]',
        title: 'Choose a Provider',
        body: "Select a provider such as GitHub Pages, Cloudflare Pages, Neocities or Amazon S3 to see the fields it needs.",
        placement: 'left',
        arrowDirection: 'left',
        optionalAction: true,
        action: {type: 'publish-provider-selected'},
        autoAdvance: true
    },
    {
        id: 'publish-credentials',
        target: '[data-tutorial="publish-modal"]',
        title: 'Check the destination',
        body: 'Each provider has its own destination and credential fields. When you’re ready to deploy, use <strong>Validate</strong> to check them. Leave them blank for the tour.',
        placement: 'left',
        arrowDirection: 'left',
        action: {type: 'none'},
        autoAdvance: false
    },
    {
        id: 'publish-validate',
        target: '[data-tutorial="publish-modal"]',
        title: 'Publish when ready',
        body: 'The <strong>Publish</strong> button sends your site to the chosen destination and may replace live content. Choose <strong>Next</strong> here to finish the tour safely.',
        placement: 'left',
        arrowDirection: 'left',
        action: {type: 'none'},
        autoAdvance: false
    },
    {
        id: 'completion',
        target: null,
        title: 'Publish Tutorial Complete!',
        body: 'Choose <strong>More topics</strong> to close the publishing dialog and try another lesson, or <strong>Finish</strong> to stay in Publish to Web.',
        placement: 'bottom',
        arrowDirection: 'none',
        action: {type: 'none'},
        autoAdvance: false
    }
];
