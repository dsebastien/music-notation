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

const linear = (v: number) => {
    const x = v / 255
    return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4
}

/** sRGB 0-255 to OKLCH (hue in radians). */
function toOklch(c: number[]) {
    const [r, g, b] = c.map(linear) as [number, number, number]
    const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b)
    const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b)
    const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b)
    const a = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s
    const bb = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s
    return {
        l: 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
        c: Math.hypot(a, bb),
        h: Math.atan2(bb, a)
    }
}

/** OKLCH to sRGB 0-255, each channel clipped to the gamut (as Chrome paints it). */
function fromOklch({ l: L, c: C, h }: { l: number; c: number; h: number }) {
    const a = C * Math.cos(h)
    const b = C * Math.sin(h)
    const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3
    const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3
    const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3
    return [
        4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
        -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
        -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s
    ].map((x) => {
        const v = Math.min(1, Math.max(0, x))
        return 255 * (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055)
    })
}

/**
 * Accents of real themes and of users' settings: Obsidian 1.16's default (light themes use
 * --color-accent-1: h - 1, s × 1.01, l × 1.075; dark themes --color-accent), the library's
 * fallback, and light, dark and saturated accents that broke a share of black (#184 review).
 */
const ACCENTS: [string, number[]][] = [
    ['Obsidian light', hsl(257, 88 * 1.01, 66 * 1.075)],
    ['Obsidian dark', hsl(258, 88, 66)],
    ['fallback', hex('#8250df')],
    ['teal', hex('#20c997')],
    ['green', hex('#2f9e44')],
    ['yellow', hex('#ffd400')],
    ['pale pink', hex('#ffc0cb')],
    ['orange', hex('#fd7e14')],
    ['red', hex('#e03131')],
    ['near black', hex('#111111')],
    ['near white', hex('#f5f5f5')],
    ['blue', hex('#0000ff')],
    ['cyan', hex('#00ffff')],
    // #100: the neck's lit notes take a fill of their own from the accent.
    ['lime', hex('#a3e635')],
    ['magenta', hex('#d6336c')],
    ['grey', hex('#868e96')],
    ['navy', hex('#1b2a4a')],
    ['brown', hex('#8b5a2b')],
    ['pale blue', hex('#a5d8ff')]
]

/**
 * The bars: the page's background (the bar is 85% of it over the page), with the text color of
 * the theme: a light page, Obsidian's dark one, a phone's black.
 */
const BARS = [
    { name: 'light', bar: WHITE, fg: hex('#222222') },
    { name: 'dark', bar: hex('#1c1c1c'), fg: hex('#dadada') },
    { name: 'black', bar: hex('#000000'), fg: hex('#dadada') }
]

/** The color a value of the sheet gives for an accent, a text color and Play's fill. */
function paint(value: string, accent: number[], fg: number[], fill?: number[]): number[] {
    const v = value.trim()
    if (v === 'var(--mn-accent)') return accent
    if (v === 'var(--mn-play-fill)' && fill) return fill
    const relative = v.match(
        /^oklch\(from var\(--mn-accent\) clamp\(([\d.]+), l, ([\d.]+)\) min\(c, ([\d.]+)\) h\)$/
    )
    if (relative) {
        const { l, c, h } = toOklch(accent)
        const [lo, hi, most] = relative.slice(1).map(Number) as [number, number, number]
        return fromOklch({ l: Math.min(hi, Math.max(lo, l)), c: Math.min(c, most), h })
    }
    const mix = v.match(/^color-mix\(in srgb, var\(--mn-accent\) (\d+)%, (#000|var\(--mn-fg\))\)$/)
    if (mix) {
        const p = Number(mix[1]) / 100
        const other = mix[2] === '#000' ? [0, 0, 0] : fg
        return accent.map((x, i) => x * p + other[i]! * (1 - p))
    }
    throw new Error(`no way to compute ${v}`)
}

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
        // A fixed white icon: the fill is made for it, whatever the theme says.
        expect(valueOf(PLAY, 'color')).toBe('#fff')
        expect(valueOf('.mn-play', '--mn-play-fill')).toContain('var(--mn-accent)')
        // Hover and keyboard focus keep it filled (the other buttons get a grey there).
        for (const state of [':hover', ':focus-visible'])
            expect(valueOf(`${PLAY}${state}`, 'background')).toBe('var(--mn-play-fill)')
        expect(valueOf(`${PLAY}:focus-visible`, 'outline')).toMatch(/2px solid/)
    })

    // The fill: the accent's lightness held in a band (OKLCH), so a white icon and the bar both
    // keep their contrast with any accent, in light and dark themes, with no theme detection.
    const RELATIVE = 'color: oklch(from red l c h)'
    const fillOf = (accent: number[]) =>
        paint(valueOf('.mn-play', '--mn-play-fill', RELATIVE)!, accent, WHITE)

    it('fills Play from the accent with a lightness held in a band, after two fallbacks', () => {
        const declared = rulesOf(STYLES)
            .filter((r) => r.selectors.includes('.mn-play') && r.body.includes('--mn-play-fill'))
            .map((r) => ({
                media: r.media,
                value: valueOf('.mn-play', '--mn-play-fill', r.media ?? undefined)
            }))
        // In order: the accent itself, then a share of black (no relative colors), then the band.
        expect(declared.map((d) => d.media)).toEqual([
            null,
            '@supports (color: color-mix(in srgb, red 50%, blue))',
            `@supports (${RELATIVE})`
        ])
        expect(declared[0]!.value).toBe('var(--mn-accent)')
        expect(declared[1]!.value).toMatch(/^color-mix\(in srgb, var\(--mn-accent\) \d+%, #000\)$/)
        expect(declared[2]!.value).toMatch(/^oklch\(from var\(--mn-accent\) clamp\(/)
    })

    it('keeps 3:1 for the icon and for the fill against the bar with every accent, light and dark', () => {
        for (const [name, accent] of ACCENTS) {
            const fill = fillOf(accent)
            const icon = contrast(WHITE, fill)
            expect({ name, icon: icon >= 3 }).toEqual({ name, icon: true })
            for (const { name: bar, bar: page } of BARS)
                expect({ name, bar, fill: contrast(fill, page) >= 3 }).toEqual({
                    name,
                    bar,
                    fill: true
                })
        }
        // 4.5:1 for the icon with Obsidian's default accent and the library's fallback.
        for (const [, accent] of ACCENTS.slice(0, 3))
            expect(contrast(WHITE, fillOf(accent))).toBeGreaterThanOrEqual(4.5)
    })

    it('rings a pressed button 2 px wide in a color with 3:1 against the bar for every accent', () => {
        const PRESSED = '.mn-play button.mn-on'
        const ring = (valueOf(PRESSED, 'box-shadow') ?? '').match(/^inset 0 0 0 ([\d.]+)px (.+)$/)
        expect(ring).not.toBeNull()
        // Thicker than a plain button's nothing: the pressed state shows without color.
        expect(Number(ring![1])).toBeGreaterThanOrEqual(2)
        for (const [name, accent] of ACCENTS)
            for (const { name: bar, bar: page, fg } of BARS) {
                const color = paint(ring![2]!, accent, fg, fillOf(accent))
                expect({ name, bar, ring: contrast(color, page) >= 3 }).toEqual({
                    name,
                    bar,
                    ring: true
                })
            }
    })

    it("keeps a slider's thumb at 3:1 against the bar for every accent, in Chrome and Firefox", () => {
        const SLIDER = ".mn-play input[type='range']"
        for (const thumb of ['::-webkit-slider-thumb', '::-moz-range-thumb']) {
            const value = valueOf(`${SLIDER}${thumb}`, 'background')
            expect(value).not.toBeNull()
            for (const [name, accent] of ACCENTS)
                for (const { name: bar, bar: page, fg } of BARS) {
                    const color = paint(value!, accent, fg, fillOf(accent))
                    expect({ name, bar, thumb, ok: contrast(color, page) >= 3 }).toEqual({
                        name,
                        bar,
                        thumb,
                        ok: true
                    })
                }
        }
        // No filled part of the track takes the plain accent (it would need the same 3:1).
        for (const part of [
            '',
            '::-webkit-slider-runnable-track',
            '::-moz-range-track',
            '::-moz-range-progress'
        ])
            expect(valueOf(`${SLIDER}${part}`, 'background') ?? '').not.toContain('--mn-accent')
    })

    it('outlines keyboard focus in the text color on buttons, menus and sliders', () => {
        for (const selector of [
            '.mn-play button:focus-visible',
            '.mn-play select:focus-visible',
            '.mn-play input:focus-visible',
            // A class more than the slider's own rule (`all: unset`, later in the sheet).
            ".mn-play input[type='range']:focus-visible"
        ]) {
            expect(valueOf(selector, 'outline')).toBe('2px solid var(--mn-fg)')
            expect(valueOf(selector, 'outline-offset')).toBe('1px')
        }
    })

    it('gives a slider a 44 px touch area without a taller bar', () => {
        const SLIDER = ".mn-play.mn-play-static input[type='range']"
        const coarse = 'pointer: coarse'
        const height = px(valueOf(".mn-play input[type='range']", 'height'))
        const pad = px(valueOf(SLIDER, 'padding-block', coarse))
        expect(height + 2 * pad).toBeGreaterThanOrEqual(44)
        // Negative margins take the padding back out of the line: the bar keeps its height.
        expect(px(valueOf(SLIDER, 'margin-block', coarse))).toBe(-pad)
        // The track stays a line in the middle.
        expect(valueOf(SLIDER, 'background-clip', coarse)).toBe('content-box')
        expect(valueOf(SLIDER, 'background-origin', coarse)).toBe('content-box')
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

describe('the position bar (#99)', () => {
    const ROW = '.mn-tab .mn-tab-position'
    const LANE = '.mn-tab-position .mn-tab-lane'

    it('takes the presses the area lets through, and gives no width of its own', () => {
        expect(valueOf(ROW, 'pointer-events')).toBe('auto')
        expect(valueOf(ROW, 'width')).toBeNull()
        expect(valueOf(ROW, 'min-width')).toBeNull()
    })

    it('has a touch area 24 px high with a mouse and 44 px with touch, where a drag never scrolls', () => {
        expect(valueOf(LANE, 'height')).toBe('24px')
        expect(valueOf(LANE, 'height', 'pointer: coarse')).toBe('44px')
        expect(valueOf(LANE, 'touch-action')).toBe('none')
    })

    it('moves the played part and the thumb by transforms the code sets, never by their place or width', () => {
        expect(valueOf('.mn-tab-position .mn-tab-played', 'transform')).toBe('scaleX(0)')
        expect(valueOf('.mn-tab-position .mn-tab-played', 'transform-origin')).toBe('left center')
        // The thumb's box lies left of the lane: moved right, it never makes the page scroll.
        expect(valueOf('.mn-tab-position .mn-tab-thumb', 'left')).toBe('-100%')
        expect(valueOf('.mn-tab-position .mn-tab-thumb', 'right')).toBe('100%')
        for (const selector of [
            '.mn-tab-position .mn-tab-played',
            '.mn-tab-position .mn-tab-thumb'
        ])
            expect(valueOf(selector, 'transition')).toBeNull()
    })

    it('fills the played part and the thumb as Play is filled: 3:1 against the bar with any accent', () => {
        // The same three steps as the bars' fill, so the checks of #184 hold for it.
        const steps = (selector: string) =>
            [
                undefined,
                'color: color-mix(in srgb, red 50%, blue)',
                'color: oklch(from red l c h)'
            ].map((media) => valueOf(selector, '--mn-play-fill', media))
        // Set once on the block, for the row and the ends of the range in the score (slice 5).
        expect(steps('.mn-tab')).toEqual(steps('.mn-play'))
        expect(valueOf(ROW, '--mn-play-fill')).toBeNull()
        expect(valueOf('.mn-tab-position .mn-tab-played', 'background')).toBe('var(--mn-play-fill)')
    })
})

describe('the parts on the position bar (#99)', () => {
    const PARTED = '.mn-tab .mn-tab-position.mn-tab-with-parts'
    const NARROW_TOUCH = '@media (pointer: coarse) @container mn-tab (max-width: 520px)'

    it("lays the row with parts out in a grid, the loop's chip after the total", () => {
        expect(valueOf(PARTED, 'display')).toBe('grid')
        // The chip of the loop range (#98, slice 3): on the row of the track, in a fifth column
        // after the total, as without parts; never in the top-left cell, nor in the empty cell of
        // the Parts button. Its column is `auto`: no room while the chip is hidden.
        expect(valueOf(PARTED, 'grid-template-columns')).toBe('auto auto minmax(0, 1fr) auto auto')
        expect(valueOf(PARTED, 'grid-template-areas')).toBe(
            "'. . names . .' 'list elapsed lane total chip' 'note note note note note'"
        )
        expect(valueOf('.mn-tab-with-parts .mn-tab-chip', 'grid-area')).toBe('chip')
        expect(valueOf('.mn-tab-with-parts .mn-tab-chip', 'margin-inline-start')).toBe('6px')
        // The grid has no gap: the total keeps the 6 px the row without parts has before it.
        expect(valueOf('.mn-tab-with-parts .mn-tab-total', 'margin-inline-start')).toBe('6px')
        // The list is placed on the whole row, not in a cell.
        for (const [selector, area] of [
            ['.mn-tab-with-parts .mn-tab-part-names', 'names'],
            ['.mn-tab-with-parts .mn-tab-elapsed', 'elapsed'],
            ['.mn-tab-with-parts .mn-tab-lane', 'lane'],
            ['.mn-tab-with-parts .mn-tab-total', 'total'],
            ['.mn-tab-position button.mn-tab-parts-button', 'list'],
            ['.mn-tab-position .mn-tab-parts-note', 'note'],
            ['.mn-tab-position .mn-tab-parts-list', 'auto']
        ])
            expect(valueOf(selector!, 'grid-area')).toBe(area!)
        expect(valueOf('.mn-tab-with-parts .mn-tab-elapsed', 'margin-inline-start')).toBe('0')
        expect(valueOf('.mn-tab-position .mn-tab-parts-list', 'margin')).toBe('0')
    })

    it('draws the names on a strip as opaque as the page, so the score does not show through', () => {
        expect(valueOf('.mn-tab-position .mn-tab-part-names', 'background')).toBe('var(--mn-bg)')
    })

    it('hides the list while closed, and the strip in a narrow block on a touch screen', () => {
        expect(valueOf('.mn-tab-position .mn-tab-parts-list[hidden]', 'display')).toBe('none')
        expect(valueOf('.mn-tab-position .mn-tab-part-names', 'display', NARROW_TOUCH)).toBe('none')
        expect(valueOf('.mn-tab-position button.mn-tab-parts-button', 'display')).toBe('none')
        expect(
            valueOf('.mn-tab-position button.mn-tab-parts-button', 'display', NARROW_TOUCH)
        ).toBe('block')
    })

    it('rings the active part in forced colors, where its tint is gone', () => {
        // A border, not an outline: the outline is the keyboard focus's.
        expect(
            valueOf(
                ".mn-tab-position button[aria-current='true']",
                'border',
                'forced-colors: active'
            )
        ).toBe('2px solid Highlight')
        expect(
            valueOf('.mn-tab-position .mn-tab-part.mn-on', 'background', 'forced-colors: active')
        ).toBe('Highlight')
    })
})

describe('the loop range (#98)', () => {
    const HANDLE = '.mn-tab-handle'
    const END = '.mn-tab-handle + .mn-tab-handle'
    const CLEAR = '.mn-tab-position button.mn-tab-clear'
    const forced = 'forced-colors: active'

    it("hides alphaTab's own selection where the library draws the range", () => {
        expect(valueOf('.mn-tab-ranged .at-selection', 'display')).toBe('none')
    })

    it("lays each handle's hit area outside the range: 14 px with a mouse, 40 px with touch", () => {
        for (const [media, width] of [
            [undefined, 14],
            ['pointer: coarse', 40]
        ] as const) {
            expect(px(valueOf(HANDLE, 'width', media))).toBe(width)
            // The start's area ends, the end's begins, at most 4 px inside the range.
            const start = px(valueOf(HANDLE, 'margin-left', media))
            const end = px(valueOf(END, 'margin-left', media))
            expect(width + start).toBeGreaterThan(0)
            expect(width + start).toBeLessThanOrEqual(4)
            expect(-end).toBeGreaterThan(0)
            expect(-end).toBeLessThanOrEqual(4)
        }
    })

    it('gives the ends of the range in the score the handles’ hit areas, over alphaTab’s cursor, for a finger too (slice 5)', () => {
        const GRIP = '.mn-tab-grip'
        for (const media of [undefined, 'pointer: coarse'] as const) {
            expect(valueOf(GRIP, 'width', media)).toBe(valueOf(HANDLE, 'width', media))
            expect(valueOf(GRIP, 'margin-left', media)).toBe(valueOf(HANDLE, 'margin-left', media))
            expect(valueOf(`${GRIP} + ${GRIP}`, 'margin-left', media)).toBe(
                valueOf(END, 'margin-left', media)
            )
        }
        // No pan, no text selected and no menu while a finger holds it; above alphaTab's cursor.
        expect(valueOf(GRIP, 'touch-action')).toBe('none')
        expect(valueOf(GRIP, 'user-select')).toBe('none')
        expect(valueOf(GRIP, '-webkit-touch-callout')).toBe('none')
        expect(Number(valueOf(GRIP, 'z-index'))).toBeGreaterThan(1000)
        // As tall as its line; wider while it snaps to beats.
        expect(valueOf(GRIP, 'background-size')).toBe('4px 100%')
        expect(valueOf(`${GRIP}.mn-on`, 'background-size')).toBe('8px 100%')
        // Its fill is the position bar's, set on the block (the bar's is not inherited there).
        expect(valueOf('.mn-tab', '--mn-play-fill')).toBe('var(--mn-accent)')
        expect(valueOf('.mn-tab .mn-tab-surface', '--mn-play-fill')).toBeNull()
        expect(valueOf(GRIP, 'forced-color-adjust', forced)).toBe('none')
        expect(valueOf(GRIP, '--mn-play-fill', forced)).toBe('Highlight')
    })

    it("resets the clear button as the position row's buttons: a host's button rule doesn't reach it", () => {
        // A button and two classes (0,2,1) outrank a host's `button:not(.clickable-icon)` (0,1,1).
        expect(valueOf(CLEAR, 'all')).toBe('unset')
        expect(valueOf(CLEAR, 'width')).toBe('24px')
        expect(valueOf(CLEAR, 'width', 'pointer: coarse')).toBe('44px')
    })

    it('outlines keyboard focus on the handles as on the track (#184), and inside the clear button', () => {
        for (const selector of [
            '.mn-tab-position .mn-tab-track:focus-visible',
            '.mn-tab-position .mn-tab-handle:focus-visible'
        ]) {
            expect(valueOf(selector, 'outline')).toBe('2px solid var(--mn-fg)')
            expect(valueOf(selector, 'outline-offset')).toBe('1px')
        }
        // The clear button takes the row's ring, inside it: around it, the ring covered the
        // trainer's pass or the bars just before it ("· 1"), and the chip keeps its width. One
        // pixel further in than the row's, so that it does not touch that text.
        expect(valueOf(`${CLEAR}:focus-visible`, 'outline-offset')).toBe('-3px')
        expect(valueOf('.mn-tab-position button:focus-visible', 'outline')).toBe(
            '2px solid var(--mn-fg)'
        )
        expect(valueOf('.mn-tab-position button:focus-visible', 'outline-offset')).toBe('-2px')
    })

    it('keeps the range, its handles and the chip in forced colors', () => {
        // The handles are a gradient, which forced colors drop: kept, in the system's colors.
        expect(valueOf(HANDLE, 'forced-color-adjust', forced)).toBe('none')
        expect(valueOf(HANDLE, '--mn-play-fill', forced)).toBe('Highlight')
        expect(
            valueOf('.mn-tab-position .mn-tab-handle:focus-visible', 'outline-color', forced)
        ).toBe('CanvasText')
        // The tints go: an outline instead, on the position bar and on the score.
        for (const selector of ['.mn-tab-span', '.mn-tab-spans > div'])
            expect(valueOf(selector, 'outline', forced)).toBe('1px solid Highlight')
        expect(valueOf('.mn-tab-chip', 'outline', forced)).toBe('1px solid CanvasText')
        expect(valueOf('.mn-tab-chip.mn-tab-selection', 'outline-style', forced)).toBe('dashed')
    })
})

describe('the parts and the loop range on one position bar (#99, #98)', () => {
    const NARROW_TOUCH = '@media (pointer: coarse) @container mn-tab (max-width: 520px)'
    const CLEAR = '.mn-tab-position button.mn-tab-clear'
    /** Where the first rule with this selector (outside any at-rule) is in the sheet. */
    const indexOf = (selector: string) =>
        rulesOf(STYLES).findIndex(
            (rule) => rule.media === null && rule.selectors.includes(selector)
        )

    it("gives the clear button the row's hover, then the hand, after its reset, and keeps its focus ring", () => {
        // Same weight (0,2,1): the rule written last wins, so the reset comes first. Written
        // after them, `all: unset` took the hover's tint and the hand away.
        const reset = indexOf(CLEAR)
        expect(reset).toBeGreaterThanOrEqual(0)
        expect(indexOf('.mn-tab-position button:hover')).toBeGreaterThan(reset)
        expect(indexOf('.mn-block .mn-tab-position button')).toBeGreaterThan(reset)
        expect(valueOf(CLEAR, 'all')).toBe('unset')
        expect(valueOf(CLEAR, 'border-radius')).toBe('4px')
        // The row's focus rule (offset -2 px, 0,2,1) comes after the reset (0,2,1), so it wins:
        // the clear button's ring is inside it.
        expect(indexOf('.mn-tab-position button:focus-visible')).toBeGreaterThan(reset)
        expect(valueOf('.mn-tab-position button:focus-visible', 'outline-offset')).toBe('-2px')
        // No later rule takes the hover's background away again.
        const hover = indexOf('.mn-tab-position button:hover')
        rulesOf(STYLES).forEach((rule, i) => {
            if (i > hover && rule.media === null && rule.selectors.includes(CLEAR))
                throw new Error(`the clear button's reset is again after the hover, rule ${i}`)
        })
    })

    it('puts the chip on a line of its own above the lane in a narrow touch block, with or without parts', () => {
        // Without parts: a grid there, the chip's line first; no gap under it while it's hidden.
        expect(valueOf('.mn-tab .mn-tab-position', 'display', NARROW_TOUCH)).toBe('grid')
        expect(valueOf('.mn-tab .mn-tab-position', 'grid-template-areas', NARROW_TOUCH)).toBe(
            "'chip chip chip' 'elapsed lane total'"
        )
        expect(valueOf('.mn-tab .mn-tab-position', 'row-gap', NARROW_TOUCH)).toBe('0')
        // With parts: the chip's line in place of the names' (hidden there).
        expect(
            valueOf(
                '.mn-tab .mn-tab-position.mn-tab-with-parts',
                'grid-template-areas',
                NARROW_TOUCH
            )
        ).toBe("'chip chip chip chip' 'list elapsed lane total' 'note note note note'")
        for (const [selector, area] of [
            ['.mn-tab-position .mn-tab-elapsed', 'elapsed'],
            ['.mn-tab-position .mn-tab-lane', 'lane'],
            ['.mn-tab-position .mn-tab-total', 'total'],
            ['.mn-tab-position .mn-tab-chip', 'chip']
        ])
            expect(valueOf(selector!, 'grid-area', NARROW_TOUCH)).toBe(area!)
        expect(valueOf('.mn-tab-position .mn-tab-chip', 'margin', NARROW_TOUCH)).toBe('4px 0 0')
        // A wide block keeps the chip after the total, with and without parts.
        expect(valueOf('.mn-tab .mn-tab-position', 'display')).toBe('flex')
    })
})

describe('Keep on the loop chip (#98, slice 7)', () => {
    const KEEP = '.mn-tab-position button.mn-tab-keep-loop'

    it("is reset as the row's buttons, before their hover and hand; hidden stays hidden; 44 px with touch", () => {
        const at = (selector: string) =>
            rulesOf(STYLES).findIndex(
                (rule) => rule.media === null && rule.selectors.includes(selector)
            )
        expect(valueOf(KEEP, 'all')).toBe('unset')
        expect(at(KEEP)).toBeGreaterThanOrEqual(0)
        expect(at('.mn-tab-position button:hover')).toBeGreaterThan(at(KEEP))
        expect(at('.mn-block .mn-tab-position button')).toBeGreaterThan(at(KEEP))
        // `all: unset` would show a button with `hidden`.
        expect(valueOf(`${KEEP}[hidden]`, 'display')).toBe('none')
        expect(valueOf(KEEP, 'line-height')).toBe('24px')
        // On the line's top, as tall as the clear button: the chip's line stays 24 px (on the
        // baseline its 11 px text sat 1 px off the clear button's 14 px, and the row grew 1 px).
        expect(valueOf(KEEP, 'display')).toBe('inline-block')
        expect(valueOf(KEEP, 'vertical-align')).toBe('top')
        expect(valueOf(KEEP, 'line-height', 'pointer: coarse')).toBe('44px')
        expect(valueOf(KEEP, 'min-width', 'pointer: coarse')).toBe('44px')
    })
})

describe("a part's loop icon (#99, #98, slice 4)", () => {
    const LOOP = '.mn-tab-position button.mn-tab-part-loop'
    const indexOf = (selector: string) =>
        rulesOf(STYLES).findIndex(
            (rule) => rule.media === null && rule.selectors.includes(selector)
        )

    it("is reset as the row's buttons, before their hover, hand and focus: 24 px with a mouse; with touch 32 px wide in the strip, 44 in the list", () => {
        expect(valueOf(LOOP, 'all')).toBe('unset')
        const reset = indexOf(LOOP)
        expect(reset).toBeGreaterThanOrEqual(0)
        expect(indexOf('.mn-tab-position button:hover')).toBeGreaterThan(reset)
        expect(indexOf('.mn-block .mn-tab-position button')).toBeGreaterThan(reset)
        expect(indexOf('.mn-tab-position button:focus-visible')).toBeGreaterThan(reset)
        expect(valueOf(LOOP, 'width')).toBe('24px')
        // With touch: 32 px wide and 44 high in the strip (WCAG 2.5.8 asks 24), so the names of
        // short parts keep room on a tablet; 44 x 44 in the list, which has room.
        expect(valueOf(LOOP, 'width', 'pointer: coarse')).toBe('32px')
        expect(
            valueOf(
                '.mn-tab-position .mn-tab-parts-row button.mn-tab-part-loop',
                'width',
                'pointer: coarse'
            )
        ).toBe('44px')
        // It never shrinks: the name gives way first.
        expect(valueOf(LOOP, 'flex')).toBe('none')
    })

    it("is pressed as the bar's buttons are (#184): tinted and ringed; in forced colors a border inside its width, as the active part's name", () => {
        expect(valueOf(`${LOOP}.mn-on`, 'box-shadow')).toBe('inset 0 0 0 2px var(--mn-play-fill)')
        expect(valueOf(`${LOOP}.mn-on`, 'background')).toBe(
            valueOf('.mn-play button.mn-on', 'background')
        )
        const forced = 'forced-colors: active'
        expect(valueOf(`${LOOP}.mn-on`, 'border', forced)).toBe('2px solid Highlight')
        // In its width (24, 32 or 44 px): the name next to it does not move.
        expect(valueOf(LOOP, 'box-sizing')).toBe('border-box')
        const CURRENT = ".mn-tab-position button[aria-current='true']"
        expect(valueOf(CURRENT, 'border', forced)).toBe('2px solid Highlight')
        expect(valueOf('.mn-tab-position button.mn-tab-part-name', 'box-sizing')).toBe('border-box')
    })

    it('keeps the keyboard focus seen on a pressed icon and on the active name: their marks and the focus never set the same property, forced colors or not', () => {
        /** The properties a selector's rules set (their family: `outline-offset` is `outline`). */
        const families = (selector: string, media: string | null) => {
            const found = new Set<string>()
            for (const rule of rulesOf(STYLES)) {
                if (!rule.selectors.includes(selector) || rule.media !== media) continue
                for (const declaration of rule.body.split(';')) {
                    const colon = declaration.indexOf(':')
                    if (colon > 0) found.add(declaration.slice(0, colon).trim().split('-')[0]!)
                }
            }
            return found
        }
        const FOCUS = '.mn-tab-position button:focus-visible'
        const focus = families(FOCUS, null)
        expect(focus.has('outline')).toBe(true)
        for (const media of [null, '@media (forced-colors: active)'])
            for (const mark of [`${LOOP}.mn-on`, ".mn-tab-position button[aria-current='true']"]) {
                const set = families(mark, media)
                // The same specificity or more, later in the sheet: it would win over the focus.
                for (const family of [...focus, ...families(FOCUS, media)])
                    expect({ mark, media, family, clash: set.has(family) }).toEqual({
                        mark,
                        media,
                        family,
                        clash: false
                    })
            }
        // In forced colors the focus ring may take the border's color (`Highlight`): on a marked
        // button it lies inside the border, never on it, so the two stay apart.
        for (const mark of [`${LOOP}.mn-on`, ".mn-tab-position button[aria-current='true']"])
            expect(
                valueOf(`${mark}:focus-visible`, 'outline-offset', 'forced-colors: active')
            ).toBe('-4px')
    })

    it("gives way in a name's item too narrow for both: the name keeps its click; a focused icon stays until the focus leaves", () => {
        expect(valueOf('.mn-tab-position .mn-tab-part-item', 'container-type')).toBe('inline-size')
        // Never hidden under the focus: a hidden focused button loses the focus with no event.
        const SHOWN = `${LOOP}:not(:focus)`
        expect(valueOf(SHOWN, 'display', '@container (max-width: 39px)')).toBe('none')
        expect(
            valueOf(SHOWN, 'display', '@media (pointer: coarse) @container (max-width: 47px)')
        ).toBe('none')
    })
})

describe('the neck that follows the music (#100): lit notes in any accent', () => {
    const RELATIVE = 'color: oklch(from red l c h)'
    const NECK = '.mn-tab .mn-neck'
    const fillOf = (property: string, accent: number[]) =>
        paint(valueOf(NECK, property, RELATIVE)!, accent, WHITE)

    it('holds both fills in bands under relative colors, after a share of black, after the accent', () => {
        for (const property of ['--mn-play-fill', '--mn-live-fill']) {
            expect(valueOf(NECK, property)).toBe('var(--mn-accent)')
            expect(valueOf(NECK, property, 'color: color-mix(in srgb, red 50%, blue)')).toMatch(
                /^color-mix\(in srgb, var\(--mn-accent\) \d+%, #000\)$/
            )
            expect(valueOf(NECK, property, RELATIVE)).toMatch(
                /^oklch\(from var\(--mn-accent\) clamp\(/
            )
        }
        // The neck's ring of where the play is uses the bar's own fill.
        expect(valueOf(NECK, '--mn-play-fill', RELATIVE)).toBe(
            valueOf('.mn-play', '--mn-play-fill', RELATIVE)
        )
    })

    it("keeps 4.5:1 for a lit note's white name with every accent", () => {
        expect(valueOf('.mn-svg .mn-live-now .mn-live-dot', 'fill')).toBe('var(--mn-live-fill)')
        expect(valueOf('.mn-svg .mn-live-now .mn-dot-text', 'fill')).toBe('#fff')
        for (const [name, accent] of ACCENTS) {
            const ratio = contrast(WHITE, fillOf('--mn-live-fill', accent))
            expect({ name, ok: ratio >= 4.5 }).toEqual({ name, ok: true })
        }
    })

    it("keeps 4.5:1 for a lit note's white name with every accent without relative colors too", () => {
        // A browser with color-mix but no relative colors (Safari before 18, Firefox before
        // 128) takes a share of black: the name on a lit dot (and a lit key) keeps 4.5:1 there.
        const MIX = 'color: color-mix(in srgb, red 50%, blue)'
        expect(valueOf('.mn-svg .mn-key-white.mn-live-now', 'fill')).toBe('var(--mn-live-fill)')
        for (const [name, accent] of ACCENTS) {
            const fill = paint(valueOf(NECK, '--mn-live-fill', MIX)!, accent, WHITE)
            const ratio = Math.round(contrast(WHITE, fill) * 100) / 100
            expect({ name, ok: ratio >= 4.5 }).toEqual({ name, ok: true })
        }
    })

    it('sets every mark apart from the neck at 3:1, light, dark and black, with every accent', () => {
        // A lit note: its ring in the text color. Where the play is and the bar: a ring of the
        // bar's fill (Play's, 3:1 against the page with any accent).
        expect(valueOf('.mn-svg .mn-live-now .mn-live-dot', 'stroke')).toBe('var(--mn-fg)')
        expect(valueOf('.mn-svg .mn-live-at .mn-live-dot', 'stroke')).toBe('var(--mn-play-fill)')
        expect(valueOf('.mn-svg .mn-live-bar .mn-live-dot', 'stroke')).toBe('var(--mn-play-fill)')
        expect(valueOf('.mn-svg .mn-live-cell .mn-dot-text', 'fill')).toBe('var(--mn-fg)')
        for (const { name: bar, bar: page, fg } of BARS) {
            expect({ bar, ring: contrast(fg, page) >= 3 }).toEqual({ bar, ring: true })
            for (const [name, accent] of ACCENTS) {
                const ring = contrast(fillOf('--mn-play-fill', accent), page)
                expect({ name, bar, ok: ring >= 3 }).toEqual({ name, bar, ok: true })
            }
        }
    })

    it('hides every mark until a class lights it, and stops the attack mark without motion', () => {
        expect(valueOf('.mn-svg .mn-live-cell', 'display')).toBe('none')
        expect(valueOf('.mn-svg .mn-live-cell.mn-live-now', 'display')).toBe('inline')
        expect(STYLES).toContain('@media (prefers-reduced-motion: reduce)')
        expect(
            valueOf(
                '.mn-svg .mn-live-now.mn-live-hit-a .mn-live-dot',
                'animation',
                'prefers-reduced-motion'
            )
        ).toBe('none')
    })
})
