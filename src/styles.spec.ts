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

/**
 * The style rules of the sheet in order, each with the at-rules it sits in, outermost first and
 * joined by a space (`@media (pointer: coarse) @container …`), or null outside any.
 */
function rulesOf(css: string) {
    const clean = css.replace(/\/\*[\s\S]*?\*\//g, '')
    const rules: { media: string | null; selectors: string[]; body: string }[] = []
    const within: string[] = []
    let start = 0
    for (let i = 0; i < clean.length; i++) {
        const c = clean[i]
        if (c === '{') {
            const head = clean.slice(start, i).trim()
            if (head.startsWith('@')) {
                within.push(head)
                start = i + 1
                continue
            }
            const end = clean.indexOf('}', i)
            rules.push({
                media: within.length ? within.join(' ') : null,
                selectors: head.split(',').map((s) => s.trim()),
                body: clean.slice(i + 1, end)
            })
            i = end
            start = end + 1
        } else if (c === '}') {
            within.pop()
            start = i + 1
        }
    }
    return rules
}

/**
 * The value the sheet gives `property` on `selector` (the last rule wins), outside any at-rule, or
 * in the one at-rule whose condition contains `media`, or in the nested at-rules written in full
 * as `media` (then the rule outside them when none sets it).
 */
function valueOf(selector: string, property: string, media?: string): string | null {
    const fits = (within: string | null) =>
        within === null ||
        (media !== undefined &&
            (within === media || (!within.includes(' @') && within.includes(media))))
    let found: string | null = null
    for (const rule of rulesOf(STYLES)) {
        if (!rule.selectors.includes(selector)) continue
        if (!fits(rule.media)) continue
        for (const declaration of rule.body.split(';')) {
            const colon = declaration.indexOf(':')
            if (colon > 0 && declaration.slice(0, colon).trim() === property)
                found = declaration.slice(colon + 1).trim()
        }
    }
    return found
}

const px = (value: string | null) => (value === null ? NaN : Number.parseFloat(value))

/** WCAG 2.2 contrast ratio of two sRGB colors (0-255). */
function contrast(a: number[], b: number[]) {
    const lum = (c: number[]) => {
        const [r, g, bl] = c.map((v) => {
            const x = v / 255
            return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4
        })
        return 0.2126 * r! + 0.7152 * g! + 0.0722 * bl!
    }
    const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x)
    return (hi! + 0.05) / (lo! + 0.05)
}

/** hsl() to sRGB 0-255. */
function hsl(h: number, s: number, l: number) {
    const sat = s / 100
    const light = l / 100
    const k = (n: number) => (n + h / 30) % 12
    const a = sat * Math.min(light, 1 - light)
    const f = (n: number) => light - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)))
    return [f(0) * 255, f(8) * 255, f(4) * 255]
}

const hex = (h: string) => [1, 3, 5].map((i) => Number.parseInt(h.slice(i, i + 2), 16))
const WHITE = [255, 255, 255]

describe('play bars: Play stands out, larger targets (#184)', () => {
    const BUTTON = '.mn-play button'
    const PLAY = '.mn-play button.mn-play-toggle'

    it('gives every button and menu of a bar 24 × 24 px at least with a mouse', () => {
        for (const selector of [BUTTON, '.mn-play select']) {
            expect(px(valueOf(selector, 'height'))).toBeGreaterThanOrEqual(24)
            expect(px(valueOf(selector, 'min-width'))).toBeGreaterThanOrEqual(24)
        }
        // The tempo's − and + were narrower than the other buttons.
        expect(px(valueOf('.mn-play .mn-tempo button', 'min-width'))).toBeGreaterThanOrEqual(24)
        expect(
            px(valueOf('.mn-play .mn-settings-panel button', 'min-height'))
        ).toBeGreaterThanOrEqual(24)
    })

    it('keeps a hidden button of a bar hidden (the tempo’s other unit)', () => {
        expect(valueOf('.mn-play button[hidden]', 'display')).toBe('none')
    })

    it('makes Play larger than the other buttons, round and filled with the accent color', () => {
        expect(px(valueOf(PLAY, 'height'))).toBeGreaterThan(px(valueOf(BUTTON, 'height')))
        expect(px(valueOf(PLAY, 'width'))).toBe(px(valueOf(PLAY, 'height')))
        expect(valueOf(PLAY, 'border-radius')).toBe('50%')
        expect(valueOf(PLAY, 'background')).toBe('var(--mn-play-fill)')
        expect(valueOf(PLAY, 'color')).toBe('var(--mn-on-accent)')
        expect(valueOf('.mn-play', '--mn-play-fill')).toContain('var(--mn-accent)')
        // Hover and keyboard focus keep it filled (the other buttons get a grey there).
        for (const state of [':hover', ':focus-visible'])
            expect(valueOf(`${PLAY}${state}`, 'background')).toBe('var(--mn-play-fill)')
        expect(valueOf(`${PLAY}:focus-visible`, 'outline')).toMatch(/2px solid/)
    })

    it('fills Play with a contrast of 3:1 against the bar and 4.5:1 for its icon, light and dark', () => {
        // --mn-play-fill: the accent mixed with black, with light-dark() a share for light themes
        // and one for dark themes (Obsidian sets color-scheme), one share without it.
        const shares = (value: string | null) =>
            [
                ...(value ?? '').matchAll(/color-mix\(in srgb, var\(--mn-accent\) (\d+)%, #000\)/g)
            ].map((m) => Number(m[1]) / 100)
        const fill = valueOf('.mn-play', '--mn-play-fill', 'light-dark')!
        expect(fill).toMatch(/^light-dark\(/)
        expect(shares(fill)).toHaveLength(2)
        const [light, dark] = shares(fill) as [number, number]
        // Without light-dark() (older browsers): one share, between the two.
        const [plain] = shares(valueOf('.mn-play', '--mn-play-fill'))
        expect(plain).toBeGreaterThan(light)
        expect(plain).toBeLessThan(dark)
        const mix = (c: number[], p: number) => c.map((v) => v * p)
        // Obsidian 1.16's default accent (--accent-h 258, -s 88%, -l 66%): light themes use
        // --color-accent-1 (h - 1, s × 1.01, l × 1.075), dark themes --color-accent; the
        // library's fallback #8250df; the bar is the page's background (85% of it over the page).
        const cases = [
            { accent: hsl(257, 88 * 1.01, 66 * 1.075), page: WHITE, share: light },
            { accent: hex('#8250df'), page: WHITE, share: light },
            { accent: hsl(258, 88, 66), page: hex('#1c1c1c'), share: dark },
            { accent: hsl(258, 88, 66), page: hex('#000000'), share: dark },
            { accent: hex('#8250df'), page: hex('#1e1e1e'), share: dark }
        ]
        for (const { accent, page, share } of cases) {
            const filled = mix(accent, share)
            expect(contrast(filled, page)).toBeGreaterThanOrEqual(3)
            expect(contrast(WHITE, filled)).toBeGreaterThanOrEqual(4.5)
        }
    })

    it('gives a touch screen 44 px targets and more room between them', () => {
        const coarse = 'pointer: coarse'
        for (const selector of [BUTTON, '.mn-play select']) {
            expect(px(valueOf(selector, 'height', coarse))).toBe(44)
            expect(px(valueOf(selector, 'min-width', coarse))).toBe(44)
        }
        expect(px(valueOf(PLAY, 'height', coarse))).toBe(44)
        expect(px(valueOf(PLAY, 'width', coarse))).toBe(44)
        // The settings panel's rows and choices follow.
        for (const selector of [
            '.mn-settings-row',
            '.mn-play .mn-settings-panel button.mn-settings-switch',
            '.mn-play .mn-settings-panel button'
        ])
            expect(px(valueOf(selector, 'min-height', coarse))).toBeGreaterThanOrEqual(44)
        // gap: rows, then columns (one value for both).
        const gap = (media?: string) => {
            const [r, c] = (valueOf('.mn-play.mn-play-static', 'gap', media) ?? '').split(' ')
            return [px(r!), px(c ?? r!)]
        }
        const [rows, columns] = gap()
        const [touchRows, touchColumns] = gap(coarse)
        expect(touchRows).toBeGreaterThan(rows!)
        expect(touchColumns).toBeGreaterThanOrEqual(columns!)
        // A narrow tab block on a touch screen: the tempo's buttons narrower but 24 px at least
        // (their height stays 44), and the tab bar's gaps wider than with a mouse.
        const phone = '@media (pointer: coarse) @container mn-tab (max-width: 520px)'
        const narrow = '@container mn-tab (max-width: 520px)'
        expect(px(valueOf('.mn-play .mn-tempo button', 'min-width', phone))).toBeGreaterThanOrEqual(
            24
        )
        const tabBar = '.mn-tab .mn-play.mn-play-static.mn-tab-bar'
        const [narrowRows] = (valueOf(tabBar, 'gap', narrow) ?? '').split(' ').map(px)
        expect(px(valueOf(tabBar, 'gap', phone))).toBeGreaterThan(narrowRows!)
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
