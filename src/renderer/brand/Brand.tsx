import {useEffect} from 'react'
import {useAppSettingsStore} from '../store/appSettingsStore'
import prismWordmark from './prism-wordmark.svg'
import overprintWordmark from './overprint-wordmark.svg'
import prismSymbol from './prism-symbol.svg'
import overprintSymbol from './overprint-symbol.svg'
import prismIcon from './prism-icon.svg'
import overprintIcon from './overprint-icon.svg'

const marks = {
    dark: {wordmark: prismWordmark, symbol: prismSymbol, icon: prismIcon},
    light: {wordmark: overprintWordmark, symbol: overprintSymbol, icon: overprintIcon},
}

export function Brand({symbol = false}: {symbol?: boolean}) {
    const mode = useAppSettingsStore(s => s.theme)
    return <img src={symbol ? marks[mode].symbol : marks[mode].wordmark} alt={symbol ? '' : 'Amagon 2'}
                width={symbol ? 120 : 558} height={symbol ? 100 : 120} draggable={false}/>
}

export function useAppIcon() {
    const mode = useAppSettingsStore(s => s.theme)
    useEffect(() => {
        const icon = document.querySelector<HTMLLinkElement>('link[rel="icon"]')
        if (icon) icon.href = marks[mode].icon
    }, [mode])
}
