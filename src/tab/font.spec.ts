import { describe, expect, it } from 'bun:test'
import { pageTabFont } from './font.js'
import { MUSIC_FONT_SUBSET, MUSIC_NOTATION_VERSION, musicFontSubsetCdn } from './index.js'

describe('the music font subset (#164)', () => {
    it('is on jsDelivr at the given version, else the library own', () => {
        expect(musicFontSubsetCdn('0.27.0')).toBe(
            'https://cdn.jsdelivr.net/npm/@dsebastien/music-notation@0.27.0/dist/font/MusicNotationGlyphs.woff2'
        )
        expect(musicFontSubsetCdn()).toBe(musicFontSubsetCdn(MUSIC_NOTATION_VERSION))
        expect(MUSIC_FONT_SUBSET).toBe('dist/font/MusicNotationGlyphs.woff2')
    })

    it('runs from the source at no version of its own', () => {
        expect(MUSIC_NOTATION_VERSION).toBe('latest')
    })

    it("is a page's choice: tab: { font }", () => {
        expect(pageTabFont({ tab: { font: 'subset' } })).toBe(musicFontSubsetCdn())
        expect(pageTabFont({ tab: { font: ' subset ' } })).toBe(musicFontSubsetCdn())
        expect(pageTabFont({ tab: { font: ' /fonts/glyphs.woff2 ' } })).toBe('/fonts/glyphs.woff2')
    })

    it('leaves the full font when the page says nothing usable', () => {
        for (const options of [
            undefined,
            null,
            'subset',
            {},
            { font: 'subset' },
            { tab: null },
            { tab: 'subset' },
            { tab: { names: true } },
            { tab: { font: '' } },
            { tab: { font: '   ' } },
            { tab: { font: true } },
            { tab: { font: 1 } }
        ])
            expect(pageTabFont(options)).toBeUndefined()
    })
})
