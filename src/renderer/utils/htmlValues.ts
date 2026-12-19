export function escapeAttrValue(value: string): string {
    return value
        .replace(/&/g, '&amp;')
        .replace(/"/g, '&quot;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
}

export function stylesToString(styles: Record<string, string>): string {
    return Object.entries(styles)
        .filter(([, v]) => v !== '' && v !== undefined)
        .map(([k, v]) => `${camelToKebab(k)}: ${v}`)
        .join('; ')
}

function camelToKebab(str: string): string {
    return str.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`)
}
