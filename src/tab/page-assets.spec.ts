import { describe, expect, it } from 'bun:test'
import { pageAlphaTabAssets } from './page-assets.js'
import { alphaTabCdn, musicFontSubsetCdn } from './index.js'

const PAGE = 'https://example.com/notes/page.html'
const FOLDER = 'https://example.com/assets/alphatab/'

describe('what the tab bundle loads for a page (#164)', () => {
    it('loads alphaTab, its font and its soundfont from jsDelivr by default', () => {
        const cdn = alphaTabCdn()
        for (const options of [undefined, {}, { tab: { names: true } }])
            expect(pageAlphaTabAssets(options, PAGE)).toEqual({
                script: cdn.script,
                assets: { scriptFile: null, font: cdn.font, soundFont: cdn.soundFont }
            })
    })

    it("takes everything from the page's folder, the worker's file too", () => {
        expect(pageAlphaTabAssets({ tab: { alphaTab: '/assets/alphatab/' } }, PAGE)).toEqual({
            script: `${FOLDER}alphaTab.min.js`,
            assets: {
                scriptFile: null,
                font: `${FOLDER}font/Bravura.woff2`,
                soundFont: `${FOLDER}soundfont/sonivox.sf3`,
                synthWorker: `${FOLDER}alphaTab.min.js`
            }
        })
    })

    it('lets tab: { font } choose the font over the folder', () => {
        const subset = pageAlphaTabAssets(
            { tab: { alphaTab: '/assets/alphatab/', font: 'subset' } },
            PAGE
        )
        expect(subset.assets.font).toBe(musicFontSubsetCdn())
        expect(subset.assets.soundFont).toBe(`${FOLDER}soundfont/sonivox.sf3`)
        const own = pageAlphaTabAssets(
            { tab: { alphaTab: '/assets/alphatab/', font: '/fonts/glyphs.woff2' } },
            PAGE
        )
        expect(own.assets.font).toBe('/fonts/glyphs.woff2')
    })

    it('keeps the blob worker for a folder on another origin (no worker starts from there)', () => {
        const other = pageAlphaTabAssets({ tab: { alphaTab: 'https://cdn.example.org/at/' } }, PAGE)
        expect(other.script).toBe('https://cdn.example.org/at/alphaTab.min.js')
        expect(other.assets.synthWorker).toBeUndefined()
        expect(other.assets.scriptFile).toBeNull()
    })
})
