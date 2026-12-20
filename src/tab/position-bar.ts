/**
 * The position bar of a tab or a score (#99): a row above the player bar, as wide as the block,
 * with the time played on the left, the track in the middle and the length on the right. The
 * track is in proportion to time (repeats played out, tempo changes counted) and shows the part
 * played and a thumb. A click seeks at once; a drag moves the thumb and the time and seeks at the
 * release (the music is silent while a seek runs: one seek a drag); the keys move by bar and beat.
 * Before the first Play it moves the start mark (`FirstPlay.markAt`), so nothing loads.
 *
 * Costs nothing while nothing plays: made once per draw from what alphaTab already made (its tick
 * lookup, the song's times), widths in percent; no timer, frame loop or observer. While playing,
 * each position event sets the transforms of the played part and the thumb (through the CSSOM: a
 * strict CSP stays clean, #164), and the times' text when the second changes: no layout.
 *
 * The next slices draw in two layers of the track, apart from each other (the plan of #98/#99):
 * `parts` (the segments of the parts, slice 2) and `range` (the loop range and its handles, slice
 * 3), placed in percent with `at(tick)`.
 */
import type * as AT from '@coderline/alphatab'
import type { Translator } from '../i18n/translate.js'
import { html } from '../render/dom.js'
import { tickOfTime, timeOfTick, type FirstPlay, type SongTimes } from './before-play.js'
import { partName } from './sections.js'

/** A bar as it is played (repeats played out), in time order. */
export interface PlayedBar {
    /** Its index in the score. */
    index: number
    /** Its number as printed (`printed`): what the reader sees and writes. */
    number: number
    /** Its ticks (alphaTab's API ticks): from its start to the next bar's start. */
    start: number
    end: number
    /** The ticks of one beat of its time signature. */
    beat: number
}

/** alphaTab's ticks in a quarter note (`MidiUtils.QuarterTime`). */
const QUARTER = 960

/** What `printed` reads of alphaTab's `MasterBar`. */
interface NumberView {
    index: number
    barNumber?: number
}

/**
 * A bar's number as printed (decided on 2026-12-20): alphaTab 1.9's `barNumber`, which follows a
 * custom number (`\barNumber 10`); 0 for a pickup bar, which has none printed (NaN); its index + 1
 * from an alphaTab without it.
 */
export const printed = (bar: NumberView): number => (bar.barNumber ?? bar.index + 1) || 0

/** What `playedBars` reads of alphaTab's tick lookup. */
interface LookupView {
    masterBars: readonly {
        start: number
        end: number
        masterBar: NumberView & { timeSignatureDenominator: number }
    }[]
}

/** The bars in the order they play, from alphaTab's tick lookup; empty when it can't say. */
export function playedBars(lookup: LookupView): PlayedBar[] {
    const bars = lookup.masterBars.map(({ start, end, masterBar }) => ({
        index: masterBar.index,
        number: printed(masterBar),
        start,
        end,
        beat: (QUARTER * 4) / (masterBar.timeSignatureDenominator || 4)
    }))
    return bars.every((bar) => Number.isFinite(bar.start + bar.end + bar.beat + bar.index))
        ? bars
        : []
}

/** The song's last bar as printed: the count the slider and a `loop:` line's message say. */
export const lastBar = (bars: readonly PlayedBar[]): number =>
    Math.max(...bars.map((bar) => bar.number))

/** The song's first bar as printed (0 for a pickup bar). */
export const firstBar = (bars: readonly PlayedBar[]): number =>
    Math.min(...bars.map((bar) => bar.number))

/** Played bars under which a piece without parts has no position bar (decision 2 of #99). */
export const SHORT_PIECE = 8

/** Whether a piece shows a position bar: always on one line; a short riff with no parts doesn't. */
export const positionShown = (played: number, parts: boolean, line: boolean): boolean =>
    line || parts || played >= SHORT_PIECE

/** The played bar at a tick (the last one that starts at or before it). */
function barAt(bars: readonly PlayedBar[], tick: number): number {
    let low = 0
    let high = bars.length - 1
    while (low < high) {
        const mid = (low + high + 1) >> 1
        if (bars[mid]!.start <= tick) low = mid
        else high = mid - 1
    }
    return low
}

/** The arrows: Up acts as Right, Down as Left. */
const ARROWS = new Set(['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'])

/**
 * Where a key on the position bar moves the position: Left and Right a bar (Left goes back to the
 * start of the bar, or to the bar before in its first beat), with Shift a beat; Up acts as Right
 * and Down as Left (as on any slider); Page Up and Page Down the previous and the next of `stops`
 * (played bars where parts start), eight bars without; Home the start, End the last bar. Null for
 * any other key.
 */
export function keyTarget(
    bars: readonly PlayedBar[],
    tick: number,
    key: string,
    shift: boolean,
    stops?: readonly number[]
): number | null {
    if (!bars.length) return null
    const i = barAt(bars, tick)
    const bar = bars[i]!
    const last = bars.length - 1
    const startOf = (n: number) => bars[Math.min(last, Math.max(0, n))]!.start
    if (key === 'Home') return startOf(0)
    if (key === 'End') return startOf(last)
    if (key === 'PageUp' || key === 'PageDown') {
        const up = key === 'PageUp'
        if (!stops?.length) return startOf(i + (up ? -8 : 8))
        const next = up ? stops.filter((s) => s < i).at(-1) : stops.find((s) => s > i)
        return startOf(next ?? (up ? 0 : last))
    }
    if (!ARROWS.has(key)) return null
    const right = key === 'ArrowRight' || key === 'ArrowUp'
    const into = tick - bar.start
    if (!shift) {
        if (right) return startOf(i + 1)
        return startOf(into < bar.beat ? i - 1 : i)
    }
    const beat = bar.start + Math.floor(into / bar.beat) * bar.beat
    if (right) {
        if (beat + bar.beat < bar.end) return beat + bar.beat
        // The last beat of the song stays.
        return i < last ? startOf(i + 1) : beat
    }
    if (tick - beat >= bar.beat / 4) return beat
    if (beat > bar.start) return beat - bar.beat
    if (i === 0) return 0
    const before = bars[i - 1]!
    return (
        before.start +
        Math.max(0, Math.ceil((before.end - before.start) / before.beat) - 1) * before.beat
    )
}

/** `m:ss` of a time in milliseconds. */
export const clock = (ms: number): string => {
    const s = Math.max(0, Math.round(ms / 1000))
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

export interface PositionBar {
    /** The row (`.mn-tab-position`): placed above the bar, in its area. */
    el: HTMLElement
    /** The layer for the segments of the parts (slice 2), under the played part; drawn only. */
    parts: HTMLElement
    /** The layer for the loop range and its handles (slice 3), over the track. */
    range: HTMLElement
    /** The bars in played order, as the track places them. */
    bars: readonly PlayedBar[]
    /** Where a tick is on the track, 0 to 1 (by time: repeats and tempo changes counted). */
    at(tick: number): number
    /** The position: its tick, the time played and the length, in milliseconds at the speed. */
    show(tick: number, time: number, length: number): void
    /** The name of a bar's part, said after its number (slice 2 sets it); none by default. */
    nameOf: (bar: PlayedBar) => string | null
    /** Says the bar again (`aria-valuetext`), after `nameOf` changed. */
    refresh(): void
    /** The played bars where parts start, for Page Up and Page Down (slice 2 sets it). */
    stops: readonly number[]
    /** Called when the position moves to another played bar (its index in `bars`). */
    barChanged: (index: number) => void
    /** Says a change the reader did not ask for, in a polite live region (slice 3). */
    say(text: string): void
    /**
     * Called before a point chosen on the bar is sought, and before a part's name plays, with that
     * name as shown (the loop range, #98: a loop the point is outside of goes off, said).
     */
    seeking: (tick: number, name?: string) => void
    /** What a press on the `range` layer drags (slice 3's handles); null: not the bar's press. */
    grab: (target: EventTarget | null) => Grab | null
    /** Where a handle pressed and released in place goes (inside a loop); the tick by default. */
    tap: (tick: number) => number
    /** Shows the time of a tick on the left while a range's handle moves; null: the position. */
    peek(tick: number | null): void
    destroy(): void
}

/**
 * A drag that a press on the `range` layer gives (#98): called with the point on the lane (0 to 1,
 * not clamped) at the press, at each move and at the release (`done`), and with NaN at a cancel.
 * Moves count once the pointer went `MOVED` px from the press; a press released before that is a
 * click on the lane there (the drag gets NaN, as at a cancel).
 */
export type Grab = (f: number, done: boolean, shift: boolean) => void

/**
 * How far (px) a pointer goes before a press on a handle is a drag: a finger wobbles more. The
 * ends of the range in the score use it too (`range-handles.ts`).
 */
export const MOVED = { mouse: 3, touch: 8 }

/** Position events the thumb waits, after a seek, for the music to get there (a seek lost). */
const HOLD_EVENTS = 30

/**
 * The position bar: `seek(tick, done)` moves the position, `done` false while a drag runs (move
 * the start mark before the first Play; nothing after it) and true at the release, a click or a
 * key (seek); it says whether the move was taken. `started()` says whether the first Play ran:
 * only then does a seek wait for the player's position (before it, the bar follows the mark).
 */
export function positionBar(
    doc: Document,
    tr: Translator,
    song: SongTimes,
    bars: readonly PlayedBar[],
    count: number,
    seek: (tick: number, done: boolean) => boolean,
    started: () => boolean = () => true
): PositionBar {
    const el = html(doc, 'div', 'mn-tab-position')
    // A press is the bar's: an editor must not take it as a click on the block (`playBar`).
    el.addEventListener('mousedown', (event) => event.stopPropagation())
    const elapsed = html(doc, 'span', 'mn-tab-elapsed')
    const total = html(doc, 'span', 'mn-tab-total')
    const lane = html(doc, 'div', 'mn-tab-lane')
    const parts = html(doc, 'div', 'mn-tab-parts')
    parts.setAttribute('aria-hidden', 'true')
    const track = html(doc, 'div', 'mn-tab-track')
    track.tabIndex = 0
    track.setAttribute('role', 'slider')
    track.setAttribute('aria-label', tr('tab.position.label'))
    track.setAttribute('aria-valuemin', '0')
    const played = html(doc, 'div', 'mn-tab-played')
    const thumb = html(doc, 'div', 'mn-tab-thumb')
    track.append(played, thumb)
    const range = html(doc, 'div', 'mn-tab-range')
    lane.append(parts, track, range)
    // Made with the row: a screen reader may miss a live region added when it first speaks.
    const live = html(doc, 'div', 'mn-tab-hidden')
    live.setAttribute('role', 'status')
    live.setAttribute('aria-live', 'polite')
    // Not atomic (a `status` region is by default): a screen reader reads each new node alone.
    live.setAttribute('aria-atomic', 'false')
    el.append(elapsed, lane, total, live)

    const at = (tick: number) =>
        song.endTime > 0 ? Math.min(1, Math.max(0, timeOfTick(song, tick) / song.endTime)) : 0
    /** The last position the music gave. */
    let last = { tick: 0, time: 0, length: 0 }
    /** What is shown, so an event that changes nothing writes nothing. */
    const shown = { f: NaN, elapsed: '', total: '', now: NaN, max: NaN, bar: -1 }
    /**
     * A drag: where the lane was at its start; `own`, a handle's (`grab`), from `x` (the press)
     * until it `moved`.
     */
    let drag: {
        left: number
        width: number
        id: number
        own: Grab | null
        x: number
        moved: boolean
    } | null = null
    /** A seek sent: the thumb stays there until the music is (or a while has passed). */
    let hold: { tick: number; left: number } | null = null

    function paint(tick: number, time: number, length: number) {
        const f = length > 0 ? Math.min(1, Math.max(0, time / length)) : at(tick)
        if (f !== shown.f) {
            shown.f = f
            // Transforms set through the CSSOM: no layout, a style change of two elements (a
            // custom property on the row cost three times the style work, measured).
            played.style.setProperty('transform', `scaleX(${f})`)
            thumb.style.setProperty('transform', `translateX(${f * 100}%)`)
        }
        const now = clock(time)
        if (now !== shown.elapsed) elapsed.textContent = shown.elapsed = now
        const all = clock(length)
        if (all !== shown.total) total.textContent = shown.total = all
        const seconds = Math.round(time / 1000)
        if (seconds !== shown.now)
            track.setAttribute('aria-valuenow', String((shown.now = seconds)))
        const max = Math.round(length / 1000)
        if (max !== shown.max) track.setAttribute('aria-valuemax', String((shown.max = max)))
        const i = barAt(bars, tick)
        if (i !== shown.bar) {
            shown.bar = i
            describe()
            result.barChanged(i)
        }
    }
    function describe() {
        const bar = bars[shown.bar]
        if (!bar) return
        const text = tr('tab.position.bar', { n: bar.number, count })
        const part = result.nameOf(bar)
        track.setAttribute('aria-valuetext', part ? `${text}, ${part}` : text)
    }
    /** Shows a point the reader chose and tells the host (`done`: seek). */
    function choose(tick: number, done: boolean) {
        const length = last.length || song.endTime
        paint(tick, at(tick) * length, length)
        if (done) result.seeking(tick)
        const taken = seek(tick, done)
        if (!done) return
        // Not taken (another alphaTab): back to where the music is.
        if (!taken) return paint(last.tick, last.time, last.length)
        last = { tick, time: at(tick) * length, length }
        // Only the player's positions come late after a seek: before the first Play, every
        // position is the mark's own (a beat clicked, a speed changed) and shows at once.
        if (started()) hold = { tick, left: HOLD_EVENTS }
    }
    const point = (event: PointerEvent, done: boolean) => {
        if (!drag) return
        const f = (event.clientX - drag.left) / (drag.width || 1)
        const { own } = drag
        drag.moved ||=
            Math.abs(event.clientX - drag.x) >=
            (event.pointerType === 'touch' ? MOVED.touch : MOVED.mouse)
        const { moved } = drag
        if (done) end()
        if (own) {
            if (moved) return own(f, done, event.shiftKey)
            // A handle pressed and released in place: a click on the lane there (#98), kept
            // inside a loop (a tap before a drag must not switch it off).
            if (!done) return
            own(NaN, true, false)
        }
        // Never past the start of the last bar, as End: the very end stops the music, back at 0.
        const tick = Math.min(
            tickOfTime(song, Math.min(1, Math.max(0, f)) * song.endTime),
            bars.at(-1)?.start ?? Infinity
        )
        choose(own ? result.tap(tick) : tick, done)
    }
    const end = () => {
        drag = null
        el.classList.remove('mn-tab-dragging')
    }
    lane.addEventListener('pointerdown', (event) => {
        // A press on the range layer drags a handle (slice 3), or nothing: never a seek.
        const ranged = range.contains(event.target as Node)
        const own = ranged ? result.grab(event.target) : null
        if (drag || event.button > 0 || (ranged && !own)) return
        const box = lane.getBoundingClientRect()
        const x = event.clientX
        drag = { left: box.left, width: box.width, id: event.pointerId, own, x, moved: false }
        el.classList.add('mn-tab-dragging')
        try {
            // The moves and the release come here wherever the pointer goes: no listener on the
            // document (popout windows), none left after the drag.
            lane.setPointerCapture(event.pointerId)
        } catch {
            // A pointer the browser no longer knows: the moves over the lane still count.
        }
        // A handle learns where it was pressed; the lane shows the point at once.
        if (own) own((x - box.left) / (box.width || 1), false, event.shiftKey)
        else point(event, false)
    })
    lane.addEventListener('pointermove', (event) => {
        if (drag?.id === event.pointerId) point(event, false)
    })
    lane.addEventListener('pointerup', (event) => {
        if (drag?.id === event.pointerId) point(event, true)
    })
    const cancel = (event: PointerEvent) => {
        if (drag?.id !== event.pointerId) return
        // Taken by the browser: back to where the music is, no seek.
        const { own } = drag
        end()
        if (own) own(NaN, true, false)
        else paint(last.tick, last.time, last.length)
    }
    lane.addEventListener('pointercancel', cancel)
    lane.addEventListener('lostpointercapture', cancel)
    track.addEventListener('keydown', (event) => {
        const from = hold?.tick ?? last.tick
        const to = keyTarget(bars, from, event.key, event.shiftKey, result.stops)
        if (to === null) return
        event.preventDefault()
        choose(to, true)
    })

    const result: PositionBar = {
        el,
        parts,
        range,
        bars,
        at,
        show(tick, time, length) {
            if (hold) {
                // Positions from before the seek: the thumb stays where the reader put it.
                const there = tick >= hold.tick - 10 && tick - hold.tick < QUARTER * 8
                if (!there && --hold.left > 0) return
                hold = null
            }
            last = { tick, time, length }
            if (!drag) paint(tick, time, length)
        },
        nameOf: () => null,
        refresh: describe,
        stops: [],
        barChanged: () => {},
        say(text) {
            // One node per message (decided on 2026-12-20): a message right after another (a
            // step of the speed trainer just after "Loop kept") does not take its place, no text
            // grows, and the same words said again are a new node, read again. The last two stay.
            live.append(html(doc, 'div', '', text))
            if (live.children.length > 2) live.firstElementChild!.remove()
        },
        seeking: () => {},
        grab: () => null,
        tap: (tick) => tick,
        peek(tick) {
            const length = last.length || song.endTime
            elapsed.textContent = shown.elapsed = clock(
                tick === null ? last.time : at(tick) * length
            )
        },
        destroy() {
            end()
            hold = null
        }
    }
    return result
}

/**
 * The position bar of a drawn tab, or null when it has none: a short riff (decision 2), or an
 * alphaTab that doesn't give what it needs (no tick lookup, no MIDI): the time stays on the bar.
 * Before the first Play a point moves the start mark; after it, a release, a click or a key seeks
 * alphaTab's player, through `go` (the bar's, which waits for the end of a count-in).
 */
export function tabPosition(
    doc: Document,
    tr: Translator,
    api: AT.AlphaTabApi,
    first: FirstPlay,
    line: boolean,
    go: (tick: number) => void = (tick) => (api.tickPosition = tick)
): PositionBar | null {
    try {
        const song = first.song()
        const lookup = api.tickCache
        const score = api.score
        if (!song || !lookup || !score || !(song.endTime > 0)) return null
        const bars = playedBars(lookup)
        // A section without a name starts no part (#99).
        const parts = score.masterBars.some((bar) => partName(bar.section))
        if (!bars.length || !positionShown(bars.length, parts, line)) return null
        return positionBar(
            doc,
            tr,
            song,
            bars,
            lastBar(bars),
            (tick, done) => {
                if (first.times()) return first.markAt(tick)
                if (!done) return true
                try {
                    go(tick)
                    return true
                } catch {
                    // Another alphaTab: the music goes on where it is.
                    return false
                }
            },
            () => !first.times()
        )
    } catch {
        // Another shape of alphaTab: no position bar, the tab plays as before.
        return null
    }
}
