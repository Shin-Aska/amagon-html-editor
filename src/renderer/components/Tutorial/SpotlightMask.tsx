import {useId} from 'react'
import type {SpotlightRect} from './tutorialPlacement'

interface SpotlightMaskProps {
    cutouts: SpotlightRect[]
    viewport: {width: number, height: number}
}

export default function SpotlightMask({cutouts, viewport}: SpotlightMaskProps) {
    const maskId = useId().replace(/:/g, '')
    const {width, height} = viewport
    return (
        <svg className="tutorial-spotlight-mask" width={width} height={height} aria-hidden="true">
            <defs>
                <mask id={maskId} maskUnits="userSpaceOnUse" x="0" y="0" width={width} height={height}>
                    <rect width={width} height={height} fill="white"/>
                    {cutouts.map((rect, index) =>
                        <rect key={index} className="tutorial-spotlight-cutout" {...rect} rx={6} fill="black"/>)}
                </mask>
            </defs>
            <g mask={`url(#${maskId})`}>
                <rect width={width} height={height} className="tutorial-scrim"/>
                {cutouts.map((rect, index) => (
                    <rect key={index} className="tutorial-spotlight-cutout tutorial-outline" {...rect} rx={6} fill="none"/>
                ))}
            </g>
        </svg>
    )
}
