import { describe, expect, it } from 'bun:test'
import {
    adoptedSheet,
    adoptSheet,
    adoptsSheets,
    dropSheet,
    injectStyles,
    STYLES
} from './styles.js'

/** A document of its own, so other specs' styles don't count. Without a window: no sheets. */
const page = () => document.implementation.createHTMLDocument('page')

/**
 * A document that takes constructed stylesheets, as a browser's does: happy-dom's documents of
 * their own have no window, and none has `adoptedStyleSheets` until it's set.
 */
function sheetPage(): Document {
    const doc = page()
    Object.defineProperty(doc, 'defaultView', { value: window })
    doc.adoptedStyleSheets = []
    return doc
}

const text = (sheet: CSSStyleSheet) => Array.from(sheet.cssRules, (rule) => rule.cssText).join('')

describe('injectStyles', () => {
    it('adds the stylesheet once, as a style element with a known id, without constructed sheets', () => {
        const doc = page()
        expect(adoptsSheets(doc)).toBe(false)
        injectStyles(doc)
        injectStyles(doc)
        const added = doc.querySelectorAll('#music-notation-styles')
        expect(added).toHaveLength(1)
        expect(added[0]!.tagName).toBe('STYLE')
        expect(added[0]!.textContent).toBe(STYLES)
    })

    it('adopts the stylesheet once and adds no style element when the document takes sheets', () => {
        const doc = sheetPage()
        expect(adoptsSheets(doc)).toBe(true)
        injectStyles(doc)
        injectStyles(doc)
        expect(doc.querySelectorAll('style')).toHaveLength(0)
        expect(doc.adoptedStyleSheets).toHaveLength(1)
        const sheet = doc.adoptedStyleSheets[0]!
        expect(adoptedSheet(doc, 'music-notation-styles')).toBe(sheet)
        expect(sheet.cssRules.length).toBeGreaterThan(0)
        expect(text(sheet)).toContain('.mn-tab')
    })

    it('adds the sheet again when it was taken out', () => {
        const doc = sheetPage()
        injectStyles(doc)
        dropSheet(doc, doc.adoptedStyleSheets[0]!)
        injectStyles(doc)
        expect(doc.adoptedStyleSheets).toHaveLength(1)
        expect(adoptedSheet(doc, 'music-notation-styles')).not.toBeNull()
    })

    it("finds another copy's sheet (the Publish and tab bundles on one page) and adds no second", () => {
        const doc = sheetPage()
        // As the other bundle's copy of the library does, with its own module state.
        adoptSheet(doc, 'music-notation-styles', STYLES)
        injectStyles(doc)
        expect(doc.adoptedStyleSheets).toHaveLength(1)
    })

    it('adds nothing when the page links the stylesheet itself with that id (a strict style-src)', () => {
        for (const doc of [page(), sheetPage()]) {
            const link = doc.createElement('link')
            link.id = 'music-notation-styles'
            // No `rel` here: the test page must not try to load the file. The id is what counts.
            link.href = 'https://example.test/music-notation.css'
            doc.head.appendChild(link)
            injectStyles(doc)
            expect(doc.querySelectorAll('style')).toHaveLength(0)
            expect(doc.adoptedStyleSheets ?? []).toHaveLength(0)
            expect(doc.getElementById('music-notation-styles')).toBe(link)
        }
    })
})

describe('adoptSheet', () => {
    it("adds a named sheet with the document's window constructor, and dropSheet takes it out", () => {
        const doc = sheetPage()
        const sheet = adoptSheet(doc, 'one', '.a { color: red; }')!
        expect(sheet).toBeInstanceOf(window.CSSStyleSheet)
        expect(text(sheet)).toContain('.a')
        expect(adoptedSheet(doc, 'one')).toBe(sheet)
        expect(adoptedSheet(doc, 'two')).toBeNull()
        dropSheet(doc, sheet)
        expect(doc.adoptedStyleSheets).toHaveLength(0)
    })

    it("returns null when the document can't take sheets", () => {
        expect(adoptSheet(page(), 'one', '.a { color: red; }')).toBeNull()
    })
})

describe('the container of the tab bar (#185)', () => {
    /** The stylesheet's innermost rules, as [selector, body], comments out. */
    const rules = () =>
        [...STYLES.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(
            ([, selector, body]) => [selector!.trim(), body!] as const
        )
    const contains = (body: string) => /(^|[;\s])container(-type)?\s*:/.test(body)

    it('never makes the tab block a size container: in a parent sized by its content (inline-block, flex item, table cell, float) it was 0 px wide', () => {
        const onBlock = rules().filter(
            ([selector, body]) =>
                contains(body) &&
                selector.split(',').some((one) => /\.mn-tab(?![\w-])[^\s>+~]*$/.test(one.trim()))
        )
        expect(onBlock).toEqual([])
    })

    it("is the full-width area around the bar, named mn-tab: the bar's buttons and its panel are inside it", () => {
        const area = rules().filter(([selector]) => selector === '.mn-tab-bar-area')
        expect(
            area.some(([, body]) => /container\s*:\s*mn-tab\s*\/\s*inline-size/.test(body))
        ).toBe(true)
        expect(STYLES).toContain('@container mn-tab (max-width: 520px)')
    })
})
