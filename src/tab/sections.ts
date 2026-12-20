/**
 * The parts of a song on the position bar (#99): the sections of the score (`\section`, a Guitar
 * Pro marker), in the order they play. A part runs from the start of its first bar to the start
 * of the next part; the last one to the end of the song; a part played twice (a repeat, a jump) is
 * two parts with the same name. The parts must cover the song: when the first one starts after
 * bar 1, the bars before it are one part without a name, and a line under the position bar says
 * which part to move.
 *
 * On the position bar: a segment for each part in its `parts` layer (for the eye only), and the
 * names in a strip above the track, each as wide as its segment (a toolbar with one tab stop; a
 * name plays its part from the start). In a narrow block on a touch screen the strip gives way to
 * a Parts button and its list (decision 6). The position bar says the part after the bar, Page Up
 * and Page Down go from part to part, and the active part is marked as the music plays.
 *
 * A part's loop (slice 4): an icon after its name, in the strip and in the list, loops the part
 * (the pass it is on, for a part played twice); the same icon again turns that loop off. A name
 * with a loop on (the jump rule): inside the loop it keeps it; outside it switches the loop off and
 * says so, before it plays (the position bar's `seeking`, as a point of the bar).
 */
import type { Translator } from '../i18n/translate.js'
import { iconButton, showPressed } from '../playback/bar-parts.js'
import { barPanel } from '../playback/settings-panel.js'
import { html } from '../render/dom.js'
import type { PlayedBar, PositionBar } from './position-bar.js'
import type { LoopRange } from './range.js'

/** What a part's name is read from: alphaTab's `Section`. */
export interface SectionView {
    marker: string
    text: string
}

/** A part as it plays. */
export interface Part {
    /** Its name; empty for the bars before a first part that starts late. */
    name: string
    /** Its played bars (indexes in the position bar's `bars`): the first, and one past the last. */
    first: number
    end: number
    /** Its ticks: from its first bar's start to the next part's start. */
    start: number
    until: number
}

/** A part's name: the text, else the marker; "[A] Verse 1" with both, as alphaTab draws it. */
export function partName(section: SectionView | null | undefined): string {
    const text = section?.text?.trim() ?? ''
    const marker = section?.marker?.trim() ?? ''
    return marker && text ? `[${marker}] ${text}` : text || marker
}

/** The parts of a song in played order; none when no bar starts a named section. */
export function songParts(
    bars: readonly PlayedBar[],
    sectionOf: (index: number) => SectionView | null | undefined
): Part[] {
    const parts: Part[] = []
    bars.forEach((bar, i) => {
        const name = partName(sectionOf(bar.index))
        const last = parts.at(-1)
        if (name || !last)
            parts.push({ name, first: i, end: i + 1, start: bar.start, until: bar.end })
        else {
            last.end = i + 1
            last.until = bar.end
        }
    })
    return parts.some((part) => part.name) ? parts : []
}

/** A named part as the list shows it: its pass `k` of the `n` times its name plays. */
export interface ShownPart {
    part: Part
    shown: string
    k: number
    n: number
}

/**
 * The named parts as the list shows them, in played order: a part played twice has its pass,
 * "Verse (2)". What a `loop:` line names (slice 7).
 */
export function shownParts(parts: readonly Part[]): ShownPart[] {
    const count = new Map<string, number>()
    for (const part of parts) count.set(part.name, (count.get(part.name) ?? 0) + 1)
    const seen = new Map<string, number>()
    return parts
        .filter((part) => part.name)
        .map((part) => {
            const k = (seen.get(part.name) ?? 0) + 1
            const n = count.get(part.name)!
            seen.set(part.name, k)
            return { part, k, n, shown: n > 1 ? `${part.name} (${k})` : part.name }
        })
}

/**
 * The part a `loop:` line names (slice 7): its name as the list shows it, with its pass ("Chorus
 * (2)"), or its bare name for its first pass; any case, the marker optional ("Verse 1" for "[A]
 * Verse 1"). Null when no part has that name.
 */
export function partNamed(parts: readonly Part[], name: string): Part | null {
    const key = (s: string) => s.normalize('NFC').toLowerCase().replace(/\s+/g, ' ').trim()
    const want = key(name)
    const shown = shownParts(parts)
    // A name as written first: "Chorus" is a part "Chorus" before a part "[V] Chorus".
    for (const bare of [false, true]) {
        const hit = shown.find((s) =>
            [s.shown, s.part.name].some(
                (n) => key(bare ? n.replace(/^\[[^\]]*\]/, '') : n) === want
            )
        )
        if (hit) return hit.part
    }
    return null
}

/** The part of a played bar (its index in `parts`), -1 without parts. */
export function partAt(parts: readonly Part[], bar: number): number {
    let at = -1
    for (const [i, part] of parts.entries()) if (part.first <= bar) at = i
    return at
}

export interface TabParts {
    /** Closes the list of parts (the focus back to its button unless `focusBack` is false). */
    close(focusBack?: boolean): void
    /**
     * A loop icon after each name (slice 4): one click loops the part through `range`, the same
     * icon again releases Loop (the range stays, a selection); pressed while its part loops.
     */
    loops(range: LoopRange): void
    destroy(): void
}

/**
 * The parts of a drawn score on its position bar, or null when it has none. `play(tick)` plays
 * from a part's start: a name is a Play.
 */
export function tabParts(
    doc: Document,
    tr: Translator,
    position: PositionBar,
    score: { masterBars: readonly { section: SectionView | null; isAnacrusis?: boolean }[] },
    play: (tick: number) => void
): TabParts | null {
    const { bars } = position
    const parts = songParts(bars, (i) => score.masterBars[i]?.section)
    if (!parts.length) return null
    const row = position.el
    row.classList.add('mn-tab-with-parts')
    const label = tr('tab.parts.label')
    const strip = html(doc, 'div', 'mn-tab-part-names')
    strip.setAttribute('role', 'toolbar')
    strip.setAttribute('aria-label', label)
    const button = html(doc, 'button', 'mn-tab-parts-button', label)
    button.type = 'button'
    const list = html(doc, 'div', 'mn-tab-parts-list')
    /** Per part: its segment, and its name in the strip and in the list. */
    const marks: HTMLElement[][] = []
    /** Percent, to a thousandth. */
    const percent = (f: number) => `${Math.round(f * 1e5) / 1e3}%`
    const place = (el: HTMLElement, part: Part) => {
        const from = position.at(part.start)
        el.style.left = percent(from)
        el.style.width = percent(position.at(part.until) - from)
    }
    /** Each named part as shown: the passes of a part played twice are told apart. */
    const shownOf = new Map(shownParts(parts).map((s) => [s.part, s]))
    /** What a part's name says: "Verse 1, bars 9 to 16", "Verse, pass 2 of 2, from bar 2". */
    const said = ({ part, k, n }: ShownPart) => {
        const named = n > 1 ? tr('tab.parts.pass', { name: part.name, k, count: n }) : part.name
        // "Bars 2 to 4" only when the pass plays each of them; an alternate ending skips some.
        const played = new Set(bars.slice(part.first, part.end).map((bar) => bar.index))
        const a = bars[part.first]!
        const b = bars[part.end - 1]!
        // As printed (a pickup is bar 0); in a row as in the score.
        const from = a.number
        const to = b.number
        if (
            b.index < a.index ||
            played.size !== b.index - a.index + 1 ||
            Math.min(...played) !== a.index
        )
            return tr('tab.parts.from', { name: named, n: from })
        return from === to
            ? tr('tab.parts.partBar', { name: named, n: from })
            : tr('tab.parts.part', { name: named, from, to })
    }
    const name = (text: string, title: string, label: string) => {
        const b = html(doc, 'button', 'mn-tab-part-name', text)
        b.type = 'button'
        b.title = title
        b.setAttribute('aria-label', label)
        return b
    }
    /**
     * A name plays its part. The jump rule first (slice 4): a loop the part is outside of goes off,
     * said with the part's name as shown (its pass too), before any branch of Play (a count-in, a
     * pause that settles, the start mark).
     */
    const go = (part: Part, shown: string) => {
        position.seeking(part.start, shown)
        play(part.start)
    }
    /** Each named part, its name as shown, and where its loop icon goes (the strip, the list). */
    const named: [Part, string, HTMLElement, HTMLElement][] = []
    const partOf = new Map<PlayedBar, Part>()
    for (const part of parts) {
        for (let i = part.first; i < part.end; i++) partOf.set(bars[i]!, part)
        const segment = html(doc, 'div', 'mn-tab-part')
        place(segment, part)
        position.parts.appendChild(segment)
        const own: HTMLElement[] = [segment]
        marks.push(own)
        if (!part.name) continue
        // Seen in the list and the title: "Verse (2)".
        const one = shownOf.get(part)!
        const { shown } = one
        const label = said(one)
        const item = html(doc, 'div', 'mn-tab-part-item')
        place(item, part)
        const inStrip = name(part.name, shown, label)
        inStrip.tabIndex = strip.childElementCount ? -1 : 0
        inStrip.addEventListener('click', () => go(part, shown))
        item.appendChild(inStrip)
        strip.appendChild(item)
        const listRow = html(doc, 'div', 'mn-tab-parts-row')
        const inList = name(shown, shown, label)
        inList.addEventListener('click', () => {
            panel.close()
            go(part, shown)
        })
        listRow.appendChild(inList)
        list.appendChild(listRow)
        own.push(inStrip, inList)
        named.push([part, shown, item, listRow])
    }
    // One tab stop: Left and Right (Home, End) move between the buttons shown, a loop icon's too
    // (a part too narrow for its icon hides it: a key press reads the layout, nothing else does).
    strip.addEventListener('keydown', (event) => {
        const all = [...strip.querySelectorAll('button')].filter((b) => b.getClientRects().length)
        const at = all.indexOf(event.target as HTMLButtonElement)
        const to = { ArrowLeft: at - 1, ArrowRight: at + 1, Home: 0, End: all.length - 1 }[
            event.key
        ]
        if (at < 0 || to === undefined) return
        event.preventDefault()
        const next = all[Math.max(0, Math.min(all.length - 1, to))]!
        for (const b of all) b.tabIndex = b === next ? 0 : -1
        next.focus()
    })
    // The focus gone, the tab stop goes from an icon to its name, which never hides: an icon can
    // hide while the focus is away (a narrower block), and Tab would skip the toolbar.
    strip.addEventListener('focusout', (event) => {
        const icon = strip.querySelector<HTMLElement>('.mn-tab-part-loop[tabindex="0"]')
        if (!icon || strip.contains(event.relatedTarget as Node)) return
        icon.tabIndex = -1
        ;(icon.previousElementSibling as HTMLElement).tabIndex = 0
    })
    // The parts don't cover the song (the first starts late): said under the track. A pickup bar
    // alone before the first part is no gap (the owner's decision of 2026-12-20): it leads in.
    // alphaTab says which bar is one (`isAnacrusis`); without it, a first bar printed 0 is taken
    // for one (a full first bar numbered 0 too).
    const pickup = (bar: PlayedBar) => {
        const said = score.masterBars[bar.index]?.isAnacrusis
        return !bar.index && (typeof said === 'boolean' ? said : !bar.number)
    }
    const gap = parts[0]!.name ? [] : bars.slice(0, parts[1]!.first).filter((bar) => !pickup(bar))
    if (gap.length)
        row.appendChild(
            html(
                doc,
                'div',
                'mn-tab-parts-note',
                tr('tab.parts.gap', {
                    name: parts[1]!.name,
                    n: bars[parts[1]!.first]!.number,
                    first: gap[0]!.number
                })
            )
        )
    row.prepend(button, list, strip)
    const panel = barPanel(doc, button, list, label)
    let active = -1
    position.nameOf = (bar) => partOf.get(bar)?.name || null
    position.stops = parts.map((part) => part.first)
    position.barChanged = (i) => {
        const now = partAt(parts, i)
        if (now === active) return
        for (const el of marks[active] ?? []) mark(el, false)
        for (const el of marks[now] ?? []) mark(el, true)
        active = now
    }
    position.refresh()
    return {
        close: (focusBack) => panel.close(focusBack),
        loops(range) {
            const icons: [HTMLButtonElement, Part][] = []
            for (const [part, shown, ...places] of named)
                for (const place of places) {
                    const b = iconButton(
                        doc,
                        'mn-tab-part-loop',
                        tr('tab.parts.loop', { name: shown }),
                        'loop'
                    )
                    // In the strip, the toolbar's arrows reach it: one tab stop.
                    if (place.parentElement === strip) b.tabIndex = -1
                    // One loop at a time: this part's replaces any other; again, it ends.
                    b.addEventListener('click', () =>
                        range.set(
                            { start: part.start, end: part.until },
                            !(range.looping() && is(range.range(), part))
                        )
                    )
                    place.appendChild(b)
                    icons.push([b, part])
                }
            const pressed = () => {
                const r = range.looping() ? range.range() : null
                for (const [b, part] of icons) showPressed(b, is(r, part))
            }
            range.listen(pressed)
            pressed()
        },
        destroy() {
            panel.close(false)
        }
    }
}

/** Whether a range is exactly a part's. */
const is = (r: { start: number; end: number } | null, part: Part) =>
    r?.start === part.start && r.end === part.until

/** The active part: `aria-current` on its names, `mn-on` on its segment. */
function mark(el: HTMLElement, on: boolean) {
    if (el.tagName !== 'BUTTON') el.classList.toggle('mn-on', on)
    else if (on) el.setAttribute('aria-current', 'true')
    else el.removeAttribute('aria-current')
}
