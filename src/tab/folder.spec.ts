import { describe, expect, it } from 'bun:test'
import { alphaTabFiles, pageAlphaTabFolder, sameOrigin } from './folder.js'
import { ALPHATAB_VERSION, alphaTabCdn } from './index.js'

const PAGE = 'https://example.com/notes/page.html'

describe("alphaTab from the host's own folder (#164)", () => {
    it("names the script, the font and the soundfont of alphaTab's dist folder", () => {
        expect(alphaTabFiles('https://example.com/assets/alphatab/')).toEqual({
            script: 'https://example.com/assets/alphatab/alphaTab.min.js',
            font: 'https://example.com/assets/alphatab/font/Bravura.woff2',
            soundFont: 'https://example.com/assets/alphatab/soundfont/sonivox.sf3'
        })
    })

    it('keeps jsDelivr as the default, with the same files', () => {
        const base = `https://cdn.jsdelivr.net/npm/@coderline/alphatab@${ALPHATAB_VERSION}/dist`
        expect(alphaTabCdn()).toEqual({
            script: `${base}/alphaTab.min.js`,
            font: `${base}/font/Bravura.woff2`,
            soundFont: `${base}/soundfont/sonivox.sf3`
        })
    })

    it('reads tab: { alphaTab } against the page, with a slash at the end', () => {
        const script = (folder: string) =>
            pageAlphaTabFolder({ tab: { alphaTab: folder } }, PAGE)?.script
        expect(script('/assets/alphatab/')).toBe(
            'https://example.com/assets/alphatab/alphaTab.min.js'
        )
        expect(script('/assets/alphatab')).toBe(
            'https://example.com/assets/alphatab/alphaTab.min.js'
        )
        expect(script(' /assets/alphatab/ ')).toBe(
            'https://example.com/assets/alphatab/alphaTab.min.js'
        )
        expect(script('alphatab')).toBe('https://example.com/notes/alphatab/alphaTab.min.js')
        expect(script('../alphatab/')).toBe('https://example.com/alphatab/alphaTab.min.js')
        expect(script('https://cdn.example.org/at/1.9.0?v=1#x')).toBe(
            'https://cdn.example.org/at/1.9.0/alphaTab.min.js'
        )
        expect(script('//cdn.example.org/at/')).toBe('https://cdn.example.org/at/alphaTab.min.js')
        expect(pageAlphaTabFolder({ tab: { alphaTab: '/at/' } }, PAGE)).toEqual(
            alphaTabFiles('https://example.com/at/')
        )
    })

    it('leaves jsDelivr when the page says nothing usable', () => {
        for (const options of [
            undefined,
            null,
            '/assets/alphatab/',
            {},
            { alphaTab: '/assets/alphatab/' },
            { tab: null },
            { tab: '/assets/alphatab/' },
            { tab: { font: 'subset' } },
            { tab: { alphaTab: '' } },
            { tab: { alphaTab: '   ' } },
            { tab: { alphaTab: true } },
            { tab: { alphaTab: 1 } },
            { tab: { alphaTab: { base: '/assets/alphatab/' } } },
            { tab: { alphaTab: 'javascript:alert(1)' } },
            { tab: { alphaTab: 'data:text/plain,x' } },
            { tab: { alphaTab: 'http://[' } }
        ])
            expect(pageAlphaTabFolder(options, PAGE)).toBeUndefined()
    })

    it("knows when a file is on the page's own origin", () => {
        expect(sameOrigin('https://example.com/at/alphaTab.min.js', PAGE)).toBe(true)
        expect(sameOrigin('/at/alphaTab.min.js', PAGE)).toBe(true)
        expect(sameOrigin('https://cdn.example.org/at/alphaTab.min.js', PAGE)).toBe(false)
        expect(sameOrigin('http://example.com/at/alphaTab.min.js', PAGE)).toBe(false)
        expect(sameOrigin('https://example.com:8443/at/alphaTab.min.js', PAGE)).toBe(false)
        expect(sameOrigin('/at/', 'not a url')).toBe(false)
    })
})
