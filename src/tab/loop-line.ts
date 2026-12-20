/**
 * The `loop:` line of a tab or a score block (#98, slice 7 of the plan "v0.29 Sections and loop
 * range"): bars as printed (`loop: 5-8`, `loop: 5`) or a part's name (`loop: Chorus`, `loop: Chorus
 * (2)` for its second pass). The block is drawn with that range and Loop pressed; nothing plays and
 * nothing loads. A wrong value is said above the music, which is drawn all the same. Keep
 * (`TabOptions.onKeepLoop`) gives an app the line of the loop the reader made, to write it.
 */
import type { Translator } from '../i18n/translate.js'
import { html } from '../render/dom.js'
import type { PlayedBar } from './position-bar.js'
import { barsOf, type LoopRange, type Range } from './range.js'
import { partNamed, shownParts, type Part } from './sections.js'

/** A `loop:` line: its value as written, and its bars as printed (null: a part's name). */
export interface LoopLine {
    value: string
    bars: [number, number] | null
}

/**
 * A `loop:` value: bars (`5-8`, `5 - 8`, `5–8`, `5`), or a part's name (any value with a letter).
 * Null when it is neither: empty, a value with no letter that is not bars, a bar 0, an end before
 * the start.
 */
export function loopLine(value: string): LoopLine | null {
    const v = value.trim()
    if (/\p{L}/u.test(v)) return { value: v, bars: null }
    const m = /^(\d+)(?:\s*[-–]\s*(\d+))?$/.exec(v)
    const from = Number(m?.[1])
    const to = Number(m?.[2] ?? from)
    return from >= 1 && to >= from ? { value: v, bars: [from, to] } : null
}

/**
 * The range a line asks for in a drawn song, or the message that says what to write. Bars: from
 * the first time bar `from` plays to the end of the first time bar `to` plays after it. A part:
 * from its first bar's start to the next part's start.
 */
export function lineRange(
    line: LoopLine,
    bars: readonly PlayedBar[],
    parts: readonly Part[],
    count: number,
    tr: Translator
): Range | string {
    const { value } = line
    if (!line.bars) {
        if (!parts.length) return tr('tab.source.loopNoPart', { value })
        const part = partNamed(parts, value)
        if (part) return { start: part.start, end: part.until }
        const names = shownParts(parts)
            .map(({ shown }) => shown)
            .join(', ')
        return tr('tab.source.loopPart', { value, names })
    }
    const [from, to] = line.bars
    const i = bars.findIndex((bar) => bar.index === from - 1)
    const j = i < 0 ? -1 : bars.findIndex((bar, k) => k >= i && bar.index === to - 1)
    return j < 0
        ? tr('tab.source.loopBars', { count, value })
        : { start: bars[i]!.start, end: bars[j]!.end }
}

/**
 * The value Keep writes for a range: a part's name as the list shows it when the range is that
 * part's, else its bars as printed (`5-8`, `5`); null when no line gives it (it goes back over a
 * repeat).
 */
export function lineValue(
    range: Range,
    bars: readonly PlayedBar[],
    parts: readonly Part[]
): string | null {
    const part = shownParts(parts).find(
        ({ part }) => part.start === range.start && part.until === range.end
    )
    if (part) return part.shown
    const [from, to] = barsOf(bars, range)
    return !to ? `${from}` : to > from! ? `${from}-${to}` : null
}

/**
 * Keep, in the loop's chip before its clear button: shown while a loop is on whose line is not
 * the block's (`own`); a click gives the app that line and hides it.
 */
export function keepLoop(
    doc: Document,
    tr: Translator,
    loop: LoopRange,
    chip: Element,
    valueOf: (range: Range) => string | null,
    own: string | null,
    keep: (value: string) => void
): void {
    const button = html(doc, 'button', 'mn-tab-keep-loop', tr('tab.range.keep'))
    button.type = 'button'
    button.setAttribute('aria-label', tr('tab.range.keepName'))
    let value: string | null = null
    const show = () => {
        const range = loop.looping() ? loop.range() : null
        value = range && valueOf(range)
        button.hidden = value === null || value === own
        if (value) button.title = tr('tab.range.keepTitle', { value })
    }
    button.addEventListener('click', () => {
        if (value === null) return
        own = value
        keep(value)
        show()
    })
    chip.insertBefore(button, chip.querySelector('.mn-tab-clear'))
    loop.listen(show)
    show()
}
