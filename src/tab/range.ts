/**
 * The loop range of a tab or a score (#98, slice 3 of the plan "v0.29 Sections and loop range"):
 * one range, before and after the first Play, drawn by the library on the score and on the
 * position bar (with a handle at each end), and a chip on the position row with its clear button.
 *
 * A loop plays again and again; a selection does not. Both are the same range: Loop pressed makes
 * it a loop (alphaTab gets it, `api.playbackRange`), Loop off keeps it as a selection, drawn
 * lighter, and alphaTab gets none (a range limits playback even without a loop), so Play goes on
 * past it. alphaTab forgets a range set before its player exists: it gets it once the player is
 * ready (`playerReady`). Each pass of alphaTab's loop starts about 20 ms late: accepted (decision
 * 12 of the plan).
 *
 * Ticks are alphaTab's API ticks in played order (repeats played out, as `PositionBar.bars`); the
 * end of a range is excluded (the first note at it does not play).
 */
import type * as AT from '@coderline/alphatab'
import type { Translator } from '../i18n/translate.js'
import { html } from '../render/dom.js'
import { beatTicks, placeMarks, startMarks, tickOfTime, type FirstPlay } from './before-play.js'
import { positionShown, type PlayedBar, type PositionBar } from './position-bar.js'
import { rangeGrips, snapAt, type GripPlace, type Grips } from './range-handles.js'
import { partName } from './sections.js'

/** A range of alphaTab's ticks, its end excluded. */
export interface Range {
    start: number
    end: number
}

/** The played bar at a tick (the last that starts at or before it). */
const barAt = (bars: readonly PlayedBar[], tick: number): PlayedBar =>
    bars.findLast((bar) => bar.start <= tick) ?? bars[0]!

/** The ends a range snaps to: every bar line, or every beat with `beats`; the song's end last. */
export function snaps(bars: readonly PlayedBar[], beats: boolean): number[] {
    const list: number[] = []
    for (const bar of bars)
        for (let t = bar.start; t < bar.end; t += beats ? bar.beat : bar.end - bar.start)
            list.push(t)
    const last = bars.at(-1)
    if (last) list.push(last.end)
    return list
}

/** The range of the bar at a tick: Loop with no range in a long piece (decision 5). */
export function barRange(bars: readonly PlayedBar[], tick: number): Range {
    const { start, end } = barAt(bars, tick)
    return { start, end }
}

/** A range's first and last bars as printed; one number when it lies in one played bar. */
export function barsOf(bars: readonly PlayedBar[], range: Range): number[] {
    const from = barAt(bars, range.start)
    const to = barAt(bars, range.end - 1)
    return from === to ? [from.number] : [from.number, to.number]
}

/** The range with one end at `to`; never past the other end: one step of `list` from it. */
export function placeEnd(range: Range, end: boolean, to: number, list: readonly number[]): Range {
    return end
        ? {
              start: range.start,
              end: to > range.start ? to : (list.find((t) => t > range.start) ?? range.end)
          }
        : {
              start: to < range.end ? to : (list.findLast((t) => t < range.end) ?? range.start),
              end: range.end
          }
}

/**
 * Where a key moves one end of a range (a handle): Left and Right a bar, with Shift a beat, Up as
 * Right and Down as Left (as on any slider), Home and End as far as it goes. Null for another key.
 */
export function rangeKey(
    bars: readonly PlayedBar[],
    range: Range,
    end: boolean,
    key: string,
    shift: boolean
): Range | null {
    const list = snaps(bars, shift)
    const at = end ? range.end : range.start
    const to =
        key === 'Home'
            ? list[0]
            : key === 'End'
              ? list.at(-1)
              : key === 'ArrowRight' || key === 'ArrowUp'
                ? (list.find((t) => t > at) ?? at)
                : key === 'ArrowLeft' || key === 'ArrowDown'
                  ? (list.findLast((t) => t < at) ?? at)
                  : null
    return to === null || to === undefined ? null : placeEnd(range, end, to, list)
}

/** The loop range of a drawn tab: what the next slices call (loop a part, slice 4). */
export interface LoopRange {
    /** The range, null without one. */
    range(): Range | null
    /** Whether it loops (Loop pressed with a range). */
    looping(): boolean
    /**
     * Sets the range from two ticks (null clears it and releases Loop), and presses or releases
     * Loop (`loop`; it stays as it is when left out). Drawn at once; alphaTab gets it while Loop is
     * pressed, once its player runs.
     */
    set(range: Range | null, loop?: boolean): void
    /** Calls `fn` after each change of the range or of Loop (a part's loop icon, slice 4). */
    listen(fn: () => void): void
    destroy(): void
}

/**
 * The loop range of a tab with a position bar. Before the first Play nothing loads: the range is
 * drawn and kept, and the start mark goes into a loop (Play starts there). After it, a range that
 * loops goes to `api.playbackRange`; a click in the score (or a point of the position bar)
 * outside a loop switches the loop off and says so, never in silence.
 */
export function loopRange(
    api: AT.AlphaTabApi,
    tr: Translator,
    first: FirstPlay,
    bar: PositionBar,
    surface: HTMLElement,
    player: {
        bar: HTMLElement
        /** Goes to a tick; during a count-in, at its end (#228). */
        seekTo: (tick: number) => void
        /**
         * A count-in plays: a change of the range waits for its end (#228); `skipped`: alphaTab
         * took no part of the last press (it seeks to a dragged range's start otherwise).
         */
        held?: { now: () => boolean; after: (fn: () => void) => void; skipped: () => boolean }
    }
): LoopRange {
    // The events may be missing from a stand-in or another alphaTab.
    const events = api as Partial<AT.AlphaTabApi>
    const doc = surface.ownerDocument
    const { bars } = bar
    const song = first.song()!
    const score = api.score
    /** Decision 5: Loop with no range loops a short riff whole, else the bar under the cursor. */
    const long = positionShown(
        bars.length,
        Boolean(score?.masterBars.some((b) => partName(b.section))),
        false
    )
    let range: Range | null = null
    /** A range being dragged (in the score or by a handle), shown until the release. */
    let moving: Range | null = null
    /** alphaTab's player is ready: it gets the range from now (fact 1: not before). */
    let given = false
    /** A change made during a count-in, given to alphaTab at its end (#228). */
    let late = false
    let pressed: AT.model.Beat | null = null
    let layer: HTMLElement | null = null
    /** The ends of the range in the score (slice 5), made once the range is wired. */
    let grips: Grips | null = null
    /** Takes back what this listens to (alphaTab's events, the Loop button). */
    const offs: (() => void)[] = []
    /** Told after each change (`listen`). */
    const heard: (() => void)[] = []

    // The bar's Loop (`playerBar`): its click sets alphaTab's `isLooping` first, then this hears it.
    const loop = player.bar.querySelector<HTMLButtonElement>('.mn-tab-loop')!
    const on = () => loop.getAttribute('aria-pressed') === 'true'
    const looping = () => on() && range !== null
    const within = (tick: number, r = range) => r !== null && tick >= r.start && tick < r.end
    /** A beat's ticks, the first time it plays (as alphaTab seeks to it on a click), and in its bar. */
    const ticksOf = (beat: AT.model.Beat) => beatTicks(api.tickCache!, beat)
    /** Where a beat plays: once for each time its bar is played. */
    const passes = (beat: AT.model.Beat) => {
        const into = ticksOf(beat)[2]
        return bars
            .filter((played) => played.index === beat.voice.bar.index)
            .map((played) => played.start + into)
    }
    /** Where a beat plays inside the range (the second time through a repeat too); none outside. */
    const hit = (beat: AT.model.Beat) => passes(beat).find((tick) => within(tick))

    /**
     * alphaTab gets the loop (none for a selection). Its setter seeks to the range's start
     * (`AlphaSynth`): the music already inside the new range goes back where it was, at once.
     */
    function sync() {
        const r = looping() ? range : null
        if (!given) {
            // Before the first Play: it starts in the loop.
            if (r && !within(first.tick(), r)) first.markAt(r.start)
            return
        }
        // alphaTab's setter seeks: during a count-in every note it skips sounds at once (#228).
        if ((late = Boolean(player.held?.now()))) return
        try {
            // The range it has already (a drag released on the same bars): its setter would seek
            // to the start and back, and cut the note that rings.
            const has = api.playbackRange
            if (has?.startTick === r?.start && has?.endTick === r?.end) return
            const now = api.tickPosition
            api.playbackRange = r && { startTick: r.start, endTick: r.end }
            if (r && now > r.start && within(now, r)) api.tickPosition = now
        } catch {
            // Another alphaTab: Loop loops the whole song, as before.
        }
    }
    function set(r: Range | null, pressed = r ? on() : false) {
        range = r
        // Loop pressed or released as a click does it (its listener below shows the range).
        if (pressed !== on()) loop.click()
        else changed()
    }
    /** A range's bars in words: "bars 5 to 8", "bar 5". */
    const words = (r: Range) => {
        const [from, to] = barsOf(bars, r)
        return to ? tr('tab.range.many', { from: from!, to }) : tr('tab.range.one', { n: from! })
    }
    /**
     * Loop off by a point outside it, said in the live region: bar `n` as printed, or the part
     * whose name was pressed (as the list shows it: its pass for a part played twice).
     */
    function off(n: number, name?: string) {
        set(range, false)
        const bars = words(range!)
        bar.say(name ? tr('tab.range.offPart', { name, bars }) : tr('tab.range.off', { n, bars }))
    }

    // On the position bar: the range and a handle at each end.
    const span = html(doc, 'div', 'mn-tab-span')
    const handles = [false, true].map((end) => {
        const h = html(doc, 'div', 'mn-tab-handle')
        h.tabIndex = 0
        h.setAttribute('role', 'slider')
        h.setAttribute('aria-label', tr(end ? 'tab.range.end' : 'tab.range.start'))
        h.addEventListener('keydown', (event) => {
            const r = range && rangeKey(bars, range, end, event.key, event.shiftKey)
            if (!r) return
            event.preventDefault()
            set(r)
        })
        return h
    })
    // The chip, on the position row (decision 13): the bars, and the clear button.
    const chip = html(doc, 'span', 'mn-tab-chip')
    chip.setAttribute('role', 'group')
    const said = html(doc, 'span')
    said.setAttribute('aria-hidden', 'true')
    const clear = html(doc, 'button', 'mn-tab-clear', '×')
    clear.type = 'button'
    clear.setAttribute('aria-label', tr('tab.range.clear'))
    clear.addEventListener('click', () => set(null))
    chip.append(said, clear)

    /** Shows the range (or the one being dragged) on the position bar, the chip and the score. */
    function show() {
        const r = moving ?? range
        const selection = !on()
        bar.range.hidden = chip.hidden = !r
        for (const el of [bar.range, chip]) el.classList.toggle('mn-tab-selection', selection)
        for (const fn of heard) fn()
        draw()
        if (!r) return
        const left = bar.at(r.start) * 100
        const right = bar.at(r.end) * 100
        span.style.setProperty('left', `${left}%`)
        span.style.setProperty('width', `${right - left}%`)
        const [from, to] = barsOf(bars, r)
        said.textContent = to
            ? tr('tab.range.bars', { from: from!, to })
            : tr('tab.range.bar', { n: from! })
        chip.setAttribute(
            'aria-label',
            tr(selection ? 'tab.range.selection' : 'tab.range.loop', { bars: words(r) })
        )
        handles.forEach((h, i) => {
            const tick = i ? r.end - 1 : r.start
            const played = barAt(bars, tick)
            h.style.setProperty('left', `${i ? right : left}%`)
            // In percent of the song (the slider's default bounds, 0 to 100).
            h.setAttribute('aria-valuenow', String(Math.round(i ? right : left)))
            h.setAttribute(
                'aria-valuetext',
                tr('tab.range.at', {
                    n: played.number,
                    beat: Math.floor((tick - played.start) / played.beat) + 1
                })
            )
        })
    }
    /**
     * The range on the score, where alphaTab draws its selection: line by line, and over a repeat
     * bar by bar where it plays (bars that follow on the score drawn as one), so a bar it skips
     * (a first ending) is not drawn.
     */
    function draw() {
        const r = moving ?? range
        layer?.remove()
        layer = null
        /** Where the grips stand (slice 5): the left of the first part, the right of the last. */
        let ends: [GripPlace, GripPlace] | null = null
        try {
            if (!r) return
            const lookup = api.tickCache!
            const bounds = events.renderer!.boundsLookup!
            const tracks = new Set((events.tracks ?? score?.tracks ?? []).map((t) => t.index))
            // alphaTab's lookup finds no beat past the end of the range it plays, which a count-in
            // keeps until its end (#228): the range drawn is this one, not alphaTab's.
            const beat = (tick: number) => {
                const held = lookup.playbackRange
                lookup.playbackRange = null
                try {
                    return bounds.findBeat(lookup.findBeat(tracks, tick)!.beat)!
                } finally {
                    lookup.playbackRange = held
                }
            }
            const runs: PlayedBar[][] = []
            for (const played of bars)
                if (played.end > r.start && played.start < r.end) {
                    const run = runs.at(-1)
                    if (run && run.at(-1)!.index + 1 === played.index) run.push(played)
                    else runs.push([played])
                }
            const marks = runs.flatMap((run) =>
                startMarks(
                    beat(Math.max(r.start, run[0]!.start)),
                    beat(Math.min(r.end, run.at(-1)!.end) - 1),
                    bounds.staffSystems
                )
            )
            const parts = marks.filter((m) => m.kind === 'range')
            // Drawn as the range dragged before the first Play is (`mn-tab-start-range`).
            layer = placeMarks(surface, 'mn-tab-start', parts)
            layer.className = `mn-tab-start mn-tab-spans${on() ? '' : ' mn-tab-selection'}`
            const [a, b] = [parts[0]!.box, parts.at(-1)!.box]
            ends = [
                { x: a.x, y: a.y, h: a.h },
                { x: b.x + b.w, y: b.y, h: b.h }
            ]
        } catch {
            // Bounds of another shape, or a beat not found: the range is on the position bar only.
        } finally {
            grips?.place(ends)
        }
    }
    /**
     * The tick at a point of the screen (a grip dragged, slice 5): the beat there, on the nearest
     * line of music, where it plays nearest the end that moves (a bar played twice); null when
     * alphaTab can't say.
     */
    function pointed(end: boolean, x: number, y: number): number | null {
        try {
            const bounds = events.renderer!.boundsLookup!
            const box = (surface.querySelector('.at-surface') ?? surface).getBoundingClientRect()
            const px = x - box.left
            const py = y - box.top
            const away = ({ y, h }: { y: number; h: number }) =>
                py < y ? y - py : Math.max(0, py - y - h)
            const line = bounds.staffSystems.reduce((a, b) =>
                away(b.realBounds) < away(a.realBounds) ? b : a
            ).realBounds
            const beat = bounds.getBeatAtPos(
                Math.min(Math.max(px, line.x), line.x + line.w - 1),
                Math.min(Math.max(py, line.y), line.y + line.h)
            )!
            const near = end ? range!.end : range!.start
            return passes(beat).reduce((a, b) => (Math.abs(b - near) < Math.abs(a - near) ? b : a))
        } catch {
            return null
        }
    }

    function changed() {
        sync()
        show()
    }
    /**
     * Loop pressed or released. Decision 5: pressed with no range, the bar under the cursor (the
     * start mark before the first Play) becomes the range.
     */
    const pressLoop = () => {
        if (on() && !range && long) range = barRange(bars, given ? api.tickPosition : first.tick())
        changed()
    }
    /** Listens to an alphaTab event, when it has it, until `destroy`. */
    const hear = <A extends unknown[]>(
        emitter: { on(fn: (...a: A) => void): unknown } | undefined,
        fn: (...a: A) => void
    ) => {
        const off = emitter?.on((...a) => {
            try {
                fn(...a)
            } catch {
                // Another alphaTab: the range stays as it was.
            }
        })
        if (typeof off === 'function') offs.push(off as () => void)
    }
    // Wired first, the page changed last: when a step throws (another alphaTab), nothing of the
    // range is left (no chip with no model, alphaTab's selection not hidden): the caller goes on
    // with the Loop of 0.28.0.
    try {
        loop.addEventListener('click', pressLoop)
        offs.push(() => loop.removeEventListener('click', pressLoop))
        hear(events.beatMouseDown, (beat: AT.model.Beat) => {
            pressed = beat
            moving = null
        })
        hear(events.beatMouseMove, (beat: AT.model.Beat) => {
            // Back on the beat pressed: alphaTab keeps the range it had, so does this.
            if (!pressed || beat === pressed) return
            const a = ticksOf(pressed)
            const b = ticksOf(beat)
            moving = { start: Math.min(a[0], b[0]), end: Math.max(a[1], b[1]) }
            show()
        })
        hear(events.beatMouseUp, () => {
            const beat = pressed
            const r = moving
            pressed = moving = null
            if (!beat) return
            if (r) {
                // A drag: the new range, played from its start (alphaTab seeked there, unless a
                // count-in held the press: then the music goes there, at its end if it still runs).
                if (!given) first.markAt(r.start)
                set(r)
                if (given && player.held?.skipped()) player.seekTo(r.start)
                return
            }
            if (!range) return
            const at = hit(beat)
            if (at === undefined) {
                if (!on()) return
                off(barAt(bars, ticksOf(beat)[0]).number)
                // alphaTab kept its seek in the loop (it clamps): now the beat clicked. The
                // loop held while the press lasted, so a slow press never left it.
                if (given) player.seekTo(ticksOf(beat)[0])
            } else if (at !== ticksOf(beat)[0]) {
                // In the second time through a repeat: there, not the first time.
                if (given) player.seekTo(at)
                else first.markAt(at)
            }
        })
        player.held?.after(() => late && sync())
        hear(events.playerReady, () => {
            given = true
            sync()
        })
        // Drawn again (a view, the names, a new width, full screen): the beats moved.
        hear(events.postRenderFinished, draw)
        // Here a click keeps the range (the library decides, see `beatMouseUp`).
        api.settings.player.resetPlaybackRangeOnClick = false
    } catch (error) {
        for (const off of offs) off()
        throw error
    }
    // A drag over beats makes this range, not a mark of the start.
    first.drags = false
    // alphaTab's own selection: the library draws the range (alphaTab draws none for one beat,
    // and a wrong one at a bar line).
    surface.classList.add('mn-tab-ranged')
    bar.range.append(span, ...handles)
    bar.el.append(chip)
    // The ends in the score (slice 5): dragged as the handles of the position bar are, from the
    // beat under the pointer; a tap is a click on the music there, kept inside a loop.
    let kept: AT.IScrollHandler | undefined
    grips = rangeGrips(surface, {
        // alphaTab's own scroll (full screen, one line) waits: the music stays under the pointer.
        // A handler that scrolls nothing for the press, then the one there was (alphaTab's).
        pressed(on) {
            if (on) kept = api.customScrollHandler
            api.customScrollHandler = on
                ? { forceScrollTo() {}, onBeatCursorUpdating() {}, [Symbol.dispose]() {} }
                : kept
        },
        move(end, x, y, beats) {
            const tick = pointed(end, x, y)
            if (tick === null) return
            const list = snaps(bars, beats)
            moving = placeEnd(range!, end, snapAt(list, tick, end), list)
            bar.peek(end ? moving.end : moving.start)
            show()
        },
        done(taken) {
            const r = taken && moving
            moving = null
            bar.peek(null)
            return r ? set(r) : show()
        },
        // A bar played twice: the pass nearest the grip's own end (a loop in the second time
        // through a repeat: its end's grip goes to its last beat, not to its start).
        tap(end, x, y) {
            const tick = pointed(end, x, y)
            if (tick === null) return
            const to = bar.tap(tick)
            if (!first.markAt(to)) player.seekTo(to)
        },
        covered: () => player.bar.parentElement!.getBoundingClientRect().top
    })
    // A handle dragged: it follows the pointer from where it was pressed, snaps to the nearest
    // bar line (a beat with Shift), and sets the range at the release (a seek silences the music
    // while it runs); a press released in place is the lane's click (`PositionBar.grab`).
    bar.grab = (target) => {
        const end = handles.indexOf(target as HTMLDivElement)
        let from = NaN
        // The handles show only with a range.
        return end >= 0
            ? (f, done, shift) => {
                  if (from !== from)
                      return void (from = bar.at(end ? range!.end : range!.start) - f)
                  if (done) {
                      const r = f === f && moving
                      moving = null
                      bar.peek(null)
                      return r ? set(r) : show()
                  }
                  const list = snaps(bars, shift)
                  const tick = tickOfTime(song, (f + from) * song.endTime)
                  const to = list.reduce((a, b) =>
                      Math.abs(b - tick) < Math.abs(a - tick) ? b : a
                  )
                  moving = placeEnd(range!, end > 0, to, list)
                  bar.peek(end ? moving.end : moving.start)
                  show()
              }
            : null
    }
    bar.seeking = (tick, name) => {
        if (looping() && !within(tick)) off(barAt(bars, tick).number, name)
    }
    // A tap on a handle while it loops (a press before a drag, common on a phone): the nearest
    // point inside the loop, its start, or from past its end the start of its last beat (alphaTab
    // reports a tick just before the end as the end: the bar would name the bar after); the loop
    // stays. A selection: there.
    bar.tap = (tick) => {
        if (!looping()) return tick
        const { start, end } = range!
        if (tick < end) return Math.max(tick, start)
        const last = barAt(bars, end - 1)
        return Math.max(
            start,
            last.start + Math.floor((end - 1 - last.start) / last.beat) * last.beat
        )
    }
    show()
    return {
        range: () => range,
        looping,
        set,
        listen: (fn) => void heard.push(fn),
        destroy() {
            for (const off of offs) off()
            moving = null
            layer?.remove()
            grips?.destroy()
        }
    }
}
