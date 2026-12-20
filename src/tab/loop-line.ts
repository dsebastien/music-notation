/**
 * The `loop:` line of a tab or a score block (#98, slice 7 of the plan "v0.29 Sections and loop
 * range"): bars as printed (`loop: 5-8`, `loop: 5`) or a part's name (`loop: Chorus`, `loop: Chorus
 * (2)` for its second pass). The block is drawn with that range and Loop pressed; nothing plays and
 * nothing loads. A wrong value is said above the music, which is drawn all the same. Keep
 * (`TabOptions.onKeepLoop`) gives an app the line of the loop the reader made, to write it.
 */
import type { Translator } from '../i18n/translate.js'
import { html } from '../render/dom.js'
import { firstBar, lastBar, type PlayedBar, type PositionBar } from './position-bar.js'
import { barsOf, type LoopRange, type Range } from './range.js'
import { partNamed, shownParts, type Part } from './sections.js'

/** A `loop:` line: its value, and its bars as printed (null: a part's name). */
export interface LoopLine {
    value: string
    bars: [number, number] | null
}

/**
 * A `loop:` value: bars as printed (`5-8`, `5 - 8`, `5–8`, `5`, and the chip's own text `Bars 5-8`,
 * `Mes. 5-8`; bar 0 is a pickup bar), or a part's name (any other value with a letter). A comment
 * at its end (`// …`) is no part of it. Null when it is neither: empty, a value with no letter
 * that is not bars, an end before the start.
 */
export function loopLine(value: string): LoopLine | null {
    const v = value.replace(/\/\/.*/, '').trim()
    const m = /^(?:bars?|mes\.)?\s*((\d+)(?:\s*[-–]\s*(\d+))?)$/i.exec(v)
    if (!m) return /\p{L}/u.test(v) ? { value: v, bars: null } : null
    const from = Number(m[2])
    const to = Number(m[3] ?? from)
    return to >= from ? { value: m[1]!, bars: [from, to] } : null
}

/**
 * Whether a `loop:` value reads as bars, right or typed wrong (`5-8`, `8-5`, `5—8`, `5-`, `1.5`,
 * `(5-8)`, `Bars 8-5`): no letter and no `×` or `*`, and two numbers, or a number with a dash, or
 * a number alone; a comment at its end aside. Above a text tab, any other value is a label of the
 * tab (`Loop: x4`, `Loop: ×4`, `Loop: (2)`, `Loop:`; #238). Linear: no regex that backtracks.
 */
export function barsTyped(value: string): boolean {
    const v = value
        .replace(/\/\/.*/, '')
        .trim()
        .replace(/^(?:bars?|mes\.)(?=[\s\p{Nd}])/iu, '')
    if (/[\p{L}×*]/u.test(v)) return false
    const numbers = v.match(/\p{Nd}+/gu)?.length ?? 0
    return numbers > 1 || (numbers === 1 && /[\p{Pd}−]|^\s*\p{Nd}+$/u.test(v))
}

/**
 * The range a line asks for in a drawn song, or the message that says what to write. Bars as
 * printed: from the first time bar `from` plays to the end of the first time bar `to` plays after
 * it. A part: from its first bar's start to the next part's start.
 */
export function lineRange(
    line: LoopLine,
    bars: readonly PlayedBar[],
    parts: readonly Part[],
    tr: Translator
): Range | string {
    const { value } = line
    if (!line.bars) {
        const part = partNamed(parts, value)
        if (part) return { start: part.start, end: part.until }
        // Only the names a line can give: not "1" (a bar) nor "***" (no letter).
        const names = shownParts(parts)
            .filter((s) => loopLine(s.shown)?.bars === null && partNamed(parts, s.shown) === s.part)
            .map((s) => s.shown)
            .join(', ')
        return tr('tab.source.loopPart', { value, names: names || '–' })
    }
    const [from, to] = line.bars
    const i = bars.findIndex((bar) => bar.number === from)
    const j = i < 0 ? -1 : bars.findIndex((bar, k) => k >= i && bar.number === to)
    return j < 0
        ? tr('tab.source.loopBars', { from: firstBar(bars), to: lastBar(bars), value })
        : { start: bars[i]!.start, end: bars[j]!.end }
}

/** No words: `lineValue` only asks whether a line gives a range. */
const silent = (() => '') as Translator

/**
 * The value Keep writes for a range: one that loads that very range, a part's name as the list
 * shows it first, else its bars as printed (`5-8`, `5`); null when no line gives it (a range of
 * beats, a later pass of a repeat).
 */
export function lineValue(
    range: Range,
    bars: readonly PlayedBar[],
    parts: readonly Part[]
): string | null {
    const [from, to] = barsOf(bars, range)
    const values = shownParts(parts).map((s) => s.shown)
    values.push(to === undefined ? `${from}` : `${from}-${to}`)
    return (
        values.find((value) => {
            const line = loopLine(value)
            const r = line && lineRange(line, bars, parts, silent)
            return typeof r === 'object' && r?.start === range.start && r.end === range.end
        }) ?? null
    )
}

/**
 * Keep, in the loop's chip on the position bar, before its clear button: shown while a loop is on
 * whose line is not the block's (`own`); a click gives the app that line, hides it, and says it in
 * the bar's live region, unless the app returns `true` (it draws the block again, and the new one
 * says it); the focus it had goes to the clear button.
 */
export function keepLoop(
    doc: Document,
    tr: Translator,
    loop: LoopRange,
    bar: PositionBar,
    valueOf: (range: Range) => string | null,
    own: string | null,
    keep: (value: string) => unknown
): void {
    const chip = bar.el.querySelector('.mn-tab-chip')
    if (!chip) return
    const button = html(doc, 'button', 'mn-tab-keep-loop', tr('tab.range.keep'))
    button.type = 'button'
    const clear = chip.querySelector<HTMLElement>('.mn-tab-clear')
    let value: string | null = null
    const show = () => {
        const range = loop.looping() ? loop.range() : null
        value = range && valueOf(range)
        button.hidden = value === null || value === own
        if (value) button.setAttribute('aria-label', tr('tab.range.keepName', { value }))
    }
    button.addEventListener('click', () => {
        if (value === null) return
        const focused = doc.activeElement === button
        own = value
        // True: the app draws the block again, and the new one says it (#238).
        const drawn = keep(value) === true
        show()
        if (focused) clear?.focus()
        if (!drawn) bar.say(tr('tab.range.kept'))
    })
    chip.insertBefore(button, clear)
    loop.listen(show)
    show()
}
