import { afterEach, describe, expect, it } from 'bun:test'
import * as alphaTab from '@coderline/alphatab'
import { withAlphaTabSheets } from './style-sheets.js'
import { adoptedSheet } from '../styles.js'

/** A document of its own that takes constructed stylesheets, as a browser's does. */
function sheetPage(): Document {
    const doc = document.implementation.createHTMLDocument('page')
    Object.defineProperty(doc, 'defaultView', { value: window })
    doc.adoptedStyleSheets = []
    return doc
}

/** A document of its own without constructed stylesheets (happy-dom's have no window). */
const plainPage = () => document.implementation.createHTMLDocument('plain')

const environment = (alphaTab as unknown as { Environment: { webPlatform: number } }).Environment
type Fonts = { fonts?: unknown }

/**
 * A real alphaTab API in the test DOM: alphaTab refuses to run outside a browser (it tells by its
 * platform) and checks its font through `document.fonts`, which happy-dom lacks.
 */
function realApi(host: HTMLElement): alphaTab.AlphaTabApi {
    const platform = environment.webPlatform
    const fonts = (document as Fonts).fonts
    environment.webPlatform = 0
    ;(document as Fonts).fonts = {
        ready: new Promise(() => {}),
        check: () => false,
        load: () => Promise.resolve([])
    }
    try {
        return new alphaTab.AlphaTabApi(host, {
            core: {
                useWorkers: false,
                smuflFontSources: new Map([
                    [alphaTab.FontFileFormat.Woff2, 'https://example.test/font.woff2']
                ]) as unknown as alphaTab.json.CoreSettingsJson['smuflFontSources']
            },
            player: { playerMode: alphaTab.PlayerMode.Disabled }
        })
    } finally {
        environment.webPlatform = platform
        ;(document as Fonts).fonts = fonts
    }
}

const hostIn = (doc: Document) => doc.body.appendChild(doc.createElement('div'))
const styleIds = (doc: Document) => Array.from(doc.querySelectorAll('style'), (s) => s.id)
const ownAppend = (doc: Document) => Object.prototype.hasOwnProperty.call(doc.head, 'appendChild')

afterEach(() => {
    // alphaTab's shared style stays in the global document: each test starts without it.
    for (const style of Array.from(document.querySelectorAll('style[id^="alphaTabStyle"]')))
        style.remove()
})

describe('alphaTab 1.9 adds its styles the way withAlphaTabSheets expects', () => {
    // If this fails after an alphaTab update, alphaTab adds its styles another way: check
    // `_createStyleElements` in its BrowserUiFacade and fix style-sheets.ts, or pages with a
    // strict Content Security Policy get blocked <style> elements again.
    it('appends a shared and a font <style> element to the heads while its constructor runs', () => {
        const api = realApi(hostIn(document))
        expect(styleIds(document)).toEqual(['alphaTabStyleShared', 'alphaTabStyle'])
        // Taken out when the last block using the font goes (destroy calls element.remove()).
        api.destroy()
        expect(styleIds(document)).toEqual(['alphaTabStyleShared'])
    })
})

describe('withAlphaTabSheets', () => {
    it("adopts alphaTab's styles as sheets of the block's document, with no <style> element", () => {
        const doc = sheetPage()
        const first = withAlphaTabSheets(doc, () => realApi(hostIn(doc)))
        expect(styleIds(doc)).toEqual([])
        // The shared style too: alphaTab puts it in the global document, here it's the block's.
        expect(styleIds(document)).toEqual([])
        const shared = adoptedSheet(doc, 'alphaTabStyleShared')!
        const font = adoptedSheet(doc, 'alphaTabStyle')!
        expect(doc.adoptedStyleSheets).toEqual([shared, font])
        expect(font.cssRules.length).toBeGreaterThan(0)
        expect(Array.from(font.cssRules, (r) => r.cssText).join('')).toContain('.at-surface')
        expect(ownAppend(doc)).toBe(false)
        expect(Object.prototype.hasOwnProperty.call(document.head, 'appendChild')).toBe(false)

        // A second block: alphaTab counts it on the font's entry, no second sheet.
        const second = withAlphaTabSheets(doc, () => realApi(hostIn(doc)))
        expect(doc.adoptedStyleSheets).toEqual([shared, font])
        first.destroy()
        expect(doc.adoptedStyleSheets).toEqual([shared, font])
        // The last block using the font: alphaTab's element.remove() takes the sheet out.
        second.destroy()
        expect(doc.adoptedStyleSheets).toEqual([shared])

        // A block after that adopts the font again, and the shared sheet stays single.
        const third = withAlphaTabSheets(doc, () => realApi(hostIn(doc)))
        expect(doc.adoptedStyleSheets).toHaveLength(2)
        expect(adoptedSheet(doc, 'alphaTabStyle')).not.toBe(font)
        third.destroy()
    })

    it("leaves alphaTab's <style> elements as they were where the document takes no sheets", () => {
        const doc = plainPage()
        const api = withAlphaTabSheets(doc, () => realApi(hostIn(doc)))
        expect(styleIds(doc)).toEqual(['alphaTabStyle'])
        expect(styleIds(document)).toEqual(['alphaTabStyleShared'])
        api.destroy()
    })

    it('passes every other node to the real appendChild', () => {
        const doc = sheetPage()
        withAlphaTabSheets(doc, () => {
            doc.head.appendChild(doc.createElement('meta'))
            const own = doc.createElement('style')
            own.id = 'someone-else'
            own.textContent = '.a { color: red; }'
            doc.head.appendChild(own)
        })
        expect(doc.head.querySelector('meta')).not.toBeNull()
        expect(styleIds(doc)).toEqual(['someone-else'])
        expect(doc.adoptedStyleSheets).toHaveLength(0)
    })

    it('restores the heads after a throw, and after nested calls only once the outer one ends', () => {
        const doc = sheetPage()
        expect(() =>
            withAlphaTabSheets(doc, () => {
                throw new Error('alphaTab failed')
            })
        ).toThrow('alphaTab failed')
        expect(ownAppend(doc)).toBe(false)
        expect(Object.prototype.hasOwnProperty.call(document.head, 'appendChild')).toBe(false)

        withAlphaTabSheets(doc, () => {
            withAlphaTabSheets(doc, () => expect(ownAppend(doc)).toBe(true))
            expect(ownAppend(doc)).toBe(true)
        })
        expect(ownAppend(doc)).toBe(false)
    })
})
