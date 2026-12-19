import bootstrap from 'bootstrap-icons/icons/bootstrap-fill.svg'
import {CodeXml} from 'lucide-react'
import type {FrameworkChoice} from '../../store/types'

interface FrameworkOption {
    id: FrameworkChoice
    label: string
    desc: string
    icon: JSX.Element
    color: string
}

export const FRAMEWORK_OPTIONS: FrameworkOption[] = [
    {
        id: 'bootstrap-5',
        label: 'Bootstrap 5',
        desc: 'Build with ready-made components.',
        icon: <img src={bootstrap} alt="" draggable={false}/>,
        color: '#7251ca',
    },
    {
        id: 'tailwind',
        label: 'Tailwind CSS',
        desc: 'Style layouts with utility classes.',
        icon: (
            <svg viewBox="0 0 48 48" fill="currentColor" aria-hidden="true">
                <path d="M12 21Q14 9 24 9C34 9 33 17 40 17Q45 17 48 13Q46 25 36 25C26 25 27 17 20 17Q15 17 12 21Z"/>
                <path d="M0 35Q2 23 12 23C22 23 21 31 28 31Q33 31 36 27Q34 39 24 39C14 39 15 31 8 31Q3 31 0 35Z"/>
            </svg>
        ),
        color: '#087e9d',
    },
    {
        id: 'vanilla',
        label: 'Vanilla HTML/CSS',
        desc: 'Start with plain HTML and CSS.',
        icon: <CodeXml aria-hidden="true"/>,
        color: '#c1471b',
    },
]
