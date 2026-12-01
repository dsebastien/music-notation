/**
 * The music font a web page's tabs and scores draw with (#164): `tab: { font }` in
 * `window.musicNotationOptions`. `'subset'` is the library's MusicNotationGlyphs from jsDelivr at
 * the bundle's own version (about 12% of Bravura's bytes); another string is the URL of a font
 * file (the subset served by the site itself, say). Without it, alphaTab's full Bravura.
 */
import { musicFontSubsetCdn } from './index.js'

/** The font URL the page asks for, or undefined for alphaTab's full font. */
export function pageTabFont(options: unknown): string | undefined {
    if (!options || typeof options !== 'object' || !('tab' in options)) return undefined
    const tab: unknown = options.tab
    if (!tab || typeof tab !== 'object' || !('font' in tab)) return undefined
    const font: unknown = tab.font
    if (typeof font !== 'string' || !font.trim()) return undefined
    return font.trim() === 'subset' ? musicFontSubsetCdn() : font.trim()
}
