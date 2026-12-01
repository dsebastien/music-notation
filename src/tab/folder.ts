/**
 * alphaTab from the host's own folder (#164): `tab: { alphaTab }` in
 * `window.musicNotationOptions` names a folder that holds alphaTab's `dist` files (a copy of
 * `@coderline/alphatab/dist`). The tab bundle then loads alphaTab's script, its music font and its
 * soundfont from there instead of jsDelivr, so alphaTab's worker and audio worklet come from the
 * host's origin: a policy with `script-src 'self'` and `worker-src 'self'` lets them run.
 */

/** The alphaTab files the tab bundle loads from a folder: its UMD script, music font, soundfont. */
export interface AlphaTabFiles {
    script: string
    font: string
    soundFont: string
}

/** The files of alphaTab's `dist` folder at `folder` (a URL that ends with a slash). */
export const alphaTabFiles = (folder: string): AlphaTabFiles => ({
    script: `${folder}alphaTab.min.js`,
    font: `${folder}font/Bravura.woff2`,
    soundFont: `${folder}soundfont/sonivox.sf3`
})

/**
 * The folder the page names, as alphaTab's files: an absolute http(s) URL with a slash at the
 * end, read against `base` (the page's address); undefined for jsDelivr.
 */
export function pageAlphaTabFolder(options: unknown, base: string): AlphaTabFiles | undefined {
    if (!options || typeof options !== 'object' || !('tab' in options)) return undefined
    const tab: unknown = options.tab
    if (!tab || typeof tab !== 'object' || !('alphaTab' in tab)) return undefined
    const folder: unknown = tab.alphaTab
    if (typeof folder !== 'string' || !folder.trim()) return undefined
    let url: URL
    try {
        url = new URL(folder.trim(), base)
    } catch {
        return undefined
    }
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return undefined
    url.search = ''
    url.hash = ''
    if (!url.pathname.endsWith('/')) url.pathname += '/'
    return alphaTabFiles(url.href)
}

/** True when `url` is on the page's own origin (a worker can start from it). */
export function sameOrigin(url: string, base: string): boolean {
    try {
        return new URL(url, base).origin === new URL(base).origin
    } catch {
        return false
    }
}
