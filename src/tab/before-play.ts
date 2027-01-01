/**
 * A tab or a score before its first Play (#182): its length on the bar, and a click on a beat (or
 * a drag over a range) that says where the first Play starts. The player stays off until then (a
 * note full of tabs costs nothing until one plays): no sound file, no synthesizer, no worker.
 *
 * What alphaTab 1.9.0 gives with its player off (`PlayerMode.Disabled`): it still makes the
 * score's MIDI when the score loads (`midiLoad`, the MIDI file) and its tick lookup (`tickCache`:
 * the tick of each beat), pure computation, nothing loaded; it still sends the beat mouse events
 * (`beatMouseDown`, `beatMouseMove`, `beatMouseUp`); but it draws no cursor and no selection, and
 * seeking (`tickPosition`, `playbackRange`) does nothing without a player. So the length and the
 * time of a beat are worked out here from that MIDI, the way alphaTab's sequencer counts time
 * (`songTimes`, `timeOfTick`: the same numbers its player shows once it plays), the marks are
 * drawn here where alphaTab draws its own (`startMarks`), and the first Play hands the beat or the
 * range to alphaTab as the music starts (`highlightPlaybackRange`, then
 * `applyPlaybackRangeFromHighlight`: what alphaTab does with a click when its player runs). While
 * the sounds load, alphaTab's cursor stays off when a start is marked (`starting`): it would show
 * on the first beat as soon as the player exists, next to the mark.
 */
import type * as AT from '@coderline/alphatab'
import { html } from '../render/dom.js'

/** alphaTab's `MidiEventType.TempoChange`. */
const TEMPO_CHANGE = 81

/** What `songTimes` reads of alphaTab's MIDI file. */
export interface MidiView {
    division: number
    /** Ticks alphaTab adds before the first beat (notes before it, such as a grace note). */
    tickShift: number
    events: readonly { tick: number; type: number; beatsPerMinute?: number }[]
}

/** A song's tempo changes and length, in milliseconds at 100 %. */
export interface SongTimes {
    division: number
    tickShift: number
    changes: readonly { tick: number; time: number; bpm: number }[]
    /** The length: the time of the last event. */
    endTime: number
}

/**
 * The tempo changes and the length of alphaTab's MIDI, counted as its sequencer counts them
 * (`MidiFileSequencer.createStateFromFile`): 120 BPM until the first tempo change, the time
 * added event by event. Repeats are in the MIDI already (alphaTab plays them out). Divide by the
 * speed for the time shown: alphaTab does.
 */
export function songTimes(midi: MidiView): SongTimes {
    const changes: { tick: number; time: number; bpm: number }[] = []
    let bpm = 120
    let tick = 0
    let time = 0
    for (const event of midi.events) {
        const delta = event.tick - tick
        tick = event.tick
        time += delta * (60000 / (bpm * midi.division))
        if (event.type === TEMPO_CHANGE) {
            bpm = Math.max(Number(event.beatsPerMinute), 1)
            changes.push({ tick, time, bpm })
        }
    }
    return { division: midi.division, tickShift: midi.tickShift, changes, endTime: time }
}

/**
 * The time of one of alphaTab's ticks (the API's, as `tickCache` gives them), in milliseconds at
 * 100 %: what its player shows once it seeks there (`_tickPositionToTimePositionWithSpeed`).
 */
export function timeOfTick(times: SongTimes, apiTick: number): number {
    const tick = apiTick + times.tickShift
    let time = 0
    let bpm = 120
    let from = 0
    for (const change of times.changes) {
        if (tick < change.tick) break
        time = change.time
        bpm = change.bpm
        from = change.tick
    }
    return time + (tick - from) * (60000 / (bpm * times.division))
}

/**
 * The tick (the API's, as `timeOfTick` takes it) at a time in milliseconds at 100 %: the inverse
 * of `timeOfTick`, for a point of the position bar (#99). Never before the first tick.
 */
export function tickOfTime(times: SongTimes, time: number): number {
    let at = 0
    let bpm = 120
    let from = 0
    for (const change of times.changes) {
        if (time < change.time) break
        at = change.time
        bpm = change.bpm
        from = change.tick
    }
    return Math.max(
        0,
        Math.round(from + (time - at) * ((bpm * times.division) / 60000)) - times.tickShift
    )
}

interface Box {
    x: number
    y: number
    w: number
    h: number
}

/** What `startMarks` reads of alphaTab's `BeatBounds`. */
export interface BeatBoundsView {
    onNotesX: number
    realBounds: Box
    beat: { index: number; voice: { beats: { length: number } } }
    barBounds: {
        masterBarBounds: {
            visualBounds: Box
            realBounds: Box
            staffSystemBounds: { index: number; visualBounds: Box } | null
        }
    }
}

export interface StartMark {
    /** `bar`: the bar that starts; `beat`: the line on its beat; `range`: a part of the range. */
    kind: 'bar' | 'beat' | 'range'
    box: Box
}

/**
 * The marks of the start before the first Play, where alphaTab draws its own once its player
 * runs: the range dragged (as `_cursorSelectRange` draws it: from the first beat to the end of
 * the last, whole bars at their first and last beats, line by line), then the bar and the beat
 * line where it starts (its cursor: the bar's bounds, a 3 px line at the beat's notes). `start`
 * is the earlier beat; `end` is null for a click.
 */
export function startMarks(
    start: BeatBoundsView,
    end: BeatBoundsView | null,
    systems: readonly { visualBounds: Box }[]
): StartMark[] {
    const marks: StartMark[] = []
    const bar = start.barBounds.masterBarBounds
    if (end) {
        const last = end.barBounds.masterBarBounds
        const startX = start.beat.index === 0 ? bar.realBounds.x : start.realBounds.x
        const endX =
            end.beat.index === end.beat.voice.beats.length - 1
                ? last.realBounds.x + last.realBounds.w
                : end.realBounds.x + end.realBounds.w
        const from = bar.staffSystemBounds
        const to = last.staffSystemBounds
        if (!from || !to || from.index === to.index) {
            const box = {
                x: startX,
                y: bar.visualBounds.y,
                w: endX - startX,
                h: bar.visualBounds.h
            }
            marks.push({ kind: 'range', box })
        } else {
            const left = from.visualBounds.x
            const right = from.visualBounds.x + from.visualBounds.w
            marks.push({
                kind: 'range',
                box: { x: startX, y: bar.visualBounds.y, w: right - startX, h: bar.visualBounds.h }
            })
            for (let i = from.index + 1; i < to.index; i++) {
                const system = systems[i]
                if (!system) continue
                const { y, h } = system.visualBounds
                marks.push({ kind: 'range', box: { x: left, y, w: right - left, h } })
            }
            marks.push({
                kind: 'range',
                box: { x: left, y: last.visualBounds.y, w: endX - left, h: last.visualBounds.h }
            })
        }
    }
    const { x, y, w, h } = bar.visualBounds
    marks.push({ kind: 'bar', box: { x, y, w, h } })
    marks.push({ kind: 'beat', box: { x: start.onNotesX - 1.5, y, w: 3, h } })
    return marks
}

/**
 * A beat's ticks (alphaTab's API ticks): its start where a click seeks to it (`_seekToBeat`: the
 * first time its bar plays), its end, and its start inside its bar. The loop range (#98) uses them.
 */
export function beatTicks(
    lookup: AT.midi.MidiTickLookup,
    beat: AT.model.Beat
): [start: number, end: number, into: number] {
    const at = lookup.getMasterBarStart(beat.voice.bar.masterBar)
    const own = lookup.getRelativeBeatPlaybackRange(beat)
    const into = own?.startTick ?? beat.playbackStart
    return [at + into, at + (own?.endTick ?? into + beat.playbackDuration), into]
}

/**
 * Draws marks over the music (`cls`, each part `cls-kind`), first in `surface`: where alphaTab puts
 * its cursors, in its element, which it sets relative too. The loop range (#98) draws with it.
 */
export function placeMarks(
    surface: HTMLElement,
    cls: string,
    marks: readonly StartMark[]
): HTMLElement {
    const doc = surface.ownerDocument
    const made = html(doc, 'div', cls)
    made.setAttribute('aria-hidden', 'true')
    for (const { kind, box } of marks) {
        const part = html(doc, 'div', `${cls}-${kind}`)
        part.style.left = `${box.x}px`
        part.style.top = `${box.y}px`
        part.style.width = `${box.w}px`
        part.style.height = `${box.h}px`
        made.appendChild(part)
    }
    surface.style.position = 'relative'
    surface.insertBefore(made, surface.firstChild)
    return made
}

export interface FirstPlay {
    /**
     * Where the first Play starts and the song's length, in milliseconds at 100 % (divide by the
     * speed); null until alphaTab made the MIDI, and once the first Play handed the start over.
     */
    times(): { start: number; length: number } | null
    /** The tick where the first Play starts (alphaTab's ticks): the beat marked, else 0. */
    tick(): number
    /**
     * The song's tempo changes and length (from alphaTab's MIDI), also after the first Play: the
     * position bar maps its points to ticks with them (#99). Null until the MIDI is made.
     */
    song(): SongTimes | null
    /**
     * Marks the start at a tick (a point of the position bar, #99): the beat there is drawn as a
     * click on it is, and the first Play starts at the tick itself (the second time through a
     * repeat too, where a beat would start at its first time). The latest mark wins, a click on a
     * beat or this. Nothing when no beat is there, or after the first Play: false then.
     */
    markAt(tick: number): boolean
    /**
     * Marks a range from its first beat to its last, as a drag over them does (a short riff's
     * `loop:` line, #98): alphaTab takes it at the first Play. False as `markAt`.
     */
    markRange(start: number, end: number): boolean
    /** Called when the start or the length changes. */
    changed: () => void
    /**
     * A drag over beats marks a range (0.28.0). False once the loop range takes the drags (#98,
     * `range.ts`): the mark stays on the beat pressed, the range is the loop range's.
     */
    drags: boolean
    /**
     * The player starts (the first Play, before alphaTab makes its player): whether alphaTab's
     * cursor shows while its sounds load. Not while a start is marked: alphaTab puts its cursor on
     * the beat it was last told (the first) as soon as it makes it, so the mark stays the only
     * one until the hand-over (`play`). Without a mark, its cursor shows as it always did.
     */
    starting(): boolean
    /**
     * The music starts: alphaTab takes the beat or the range, its cursor shows it, and the mark
     * goes. Call `playPause` once it resolves. With the cursor kept off, alphaTab's player first
     * answers the seek to the start (its earlier seeks, to 0, come before: they moved the cursor
     * to beat 1 for a frame), then its cursor turns on there in the same frame as the mark goes.
     * A start that never plays (the sounds fail, the block goes, a cancel) never calls it: its
     * mark stays, and no cursor shows.
     */
    play(): Promise<void>
}

/**
 * Where alphaTab's player can go: a tick at or past the end of its range (a loop) is the range's
 * start, as its loop would go there. alphaTab 1.9.0 clamps such a seek to the range's end but
 * keeps the tick it was sent; its Play then plays nothing and never loops back (guard spec in
 * `range.spec.ts`). Every seek of the library goes through this.
 */
export function inRange(api: AT.AlphaTabApi, tick: number): number {
    try {
        const range = api.playbackRange
        return range && tick >= range.endTick ? range.startTick : tick
    } catch {
        // Another alphaTab: the tick as it is.
        return tick
    }
}

/** The tracks drawn (the mixer's Show, #96); every track when alphaTab doesn't say. */
export function drawnTracks(api: Partial<AT.AlphaTabApi>): Set<number> {
    const drawn = new Set((api.tracks ?? []).map((track) => track.index))
    if (!drawn.size) for (const track of api.score?.tracks ?? []) drawn.add(track.index)
    return drawn
}

/** How far (ticks) alphaTab's player may say it is from the tick it was sent to (rounding). */
const SEEK_SLACK = 10
/** How long the hand-over waits for alphaTab's player to answer the seek (another alphaTab). */
const SEEK_WAIT = 1000

/**
 * Watches a score before its first Play: alphaTab's MIDI for the length, a click or a drag on the
 * music for the start, marked on `surface` (the element alphaTab draws in). Made with the API,
 * before the score loads: alphaTab makes the MIDI while it loads.
 */
export function firstPlay(api: AT.AlphaTabApi, surface: HTMLElement): FirstPlay {
    // The events may be missing from a stand-in.
    const events = api as Partial<AT.AlphaTabApi>
    let song: SongTimes | null = null
    /** `tick`: marked at a tick of the position bar (#99), not by a click on `from`. */
    let mark: { from: AT.model.Beat; to: AT.model.Beat | null; tick?: number } | null = null
    let pressed: AT.model.Beat | null = null
    /** Before the first Play; then alphaTab's own cursor and selection take over. */
    let before = true
    /** alphaTab's cursor shows while the sounds load (no mark at the first Play): it marks. */
    let theirs = false
    /** alphaTab's cursor was kept off at the first Play: the hand-over turns it on. */
    let kept = false
    /** The hand-over, once started. */
    let handing: Promise<void> | null = null
    let layer: HTMLElement | null = null

    /**
     * The beat's tick as alphaTab seeks to it on a click (`_seekToBeat`); NaN when its lookup
     * can't say (another alphaTab: everything here fails soft, as if there were no mark).
     */
    const tickOf = (beat: AT.model.Beat): number => {
        try {
            const lookup = api.tickCache
            return lookup ? beatTicks(lookup, beat)[0] : beat.absolutePlaybackStart
        } catch {
            return NaN
        }
    }
    /** The marked beats, the earlier first. */
    const ordered = (held = mark): [AT.model.Beat, AT.model.Beat | null] | null => {
        if (!held) return null
        const { from, to } = held
        if (!to) return [from, null]
        return tickOf(to) < tickOf(from) ? [to, from] : [from, to]
    }
    /** Where a mark starts: the tick marked on the position bar, else its earlier beat's. */
    const startOf = (held: NonNullable<typeof mark>): number =>
        held.tick ?? tickOf(ordered(held)![0])
    const draw = () => {
        layer?.remove()
        layer = null
        try {
            layer = marks()
        } catch {
            // Bounds of another shape: no mark, the music stays.
            return
        }
    }
    /**
     * Where a beat is drawn. A beat of a track no longer drawn (the track mixer's Show, #96) is
     * marked on the beat of a drawn track at its time: the mark stays, and the start (its tick)
     * doesn't change.
     */
    const drawnBeat = (lookup: AT.rendering.BoundsLookup, beat: AT.model.Beat, tick?: number) => {
        const own = lookup.findBeat(beat)
        if (own) return own
        const other = api.tickCache?.findBeat(drawnTracks(api), tick ?? tickOf(beat))?.beat
        return other ? lookup.findBeat(other) : null
    }
    /** The drawn beat at a tick, before the first Play only. */
    const beatAt = (tick: number): AT.model.Beat | undefined => {
        try {
            return before ? api.tickCache?.findBeat(drawnTracks(api), tick)?.beat : undefined
        } catch {
            // Another alphaTab: no mark, the start stays.
            return undefined
        }
    }
    /** Draws the marks of the start on the page (`placeMarks`); null without a mark. */
    function marks(): HTMLElement | null {
        const beats = ordered()
        const lookup = events.renderer?.boundsLookup
        if (!before || theirs || !beats || !lookup) return null
        const start = drawnBeat(lookup, beats[0], mark?.tick)
        const end = beats[1] ? drawnBeat(lookup, beats[1]) : null
        if (!start || (beats[1] && !end)) return null
        return placeMarks(surface, 'mn-tab-start', startMarks(start, end, lookup.staffSystems))
    }
    const result: FirstPlay = {
        times() {
            if (!before || !song) return null
            const start = mark ? timeOfTick(song, startOf(mark)) : 0
            // A time alphaTab's MIDI doesn't give (NaN): the bar keeps alphaTab's own.
            if (!Number.isFinite(start) || !Number.isFinite(song.endTime)) return null
            return { start, length: song.endTime }
        },
        tick() {
            const tick = mark ? startOf(mark) : 0
            return Number.isFinite(tick) ? tick : 0
        },
        song: () => song,
        markAt(at) {
            const beat = beatAt(at)
            if (!beat) return false
            pressed = null
            mark = { from: beat, to: null, tick: at }
            changed()
            return true
        },
        markRange(start, end) {
            const from = beatAt(start)
            const to = from && beatAt(end - 1)
            if (!to) return false
            pressed = null
            mark = { from, to: to === from ? null : to }
            changed()
            return true
        },
        changed: () => {},
        drags: true,
        starting() {
            if (!before) return true
            kept = ordered() !== null
            // A click while the sounds load moves alphaTab's cursor then: no mark of ours too.
            theirs = !kept
            draw()
            return theirs
        },
        play() {
            if (handing) return handing
            const held = before ? mark : null
            if (!held || !kept) {
                before = false
                handOver(held)
                draw()
                return Promise.resolve()
            }
            const target = held.tick === undefined ? startOf(held) : inRange(api, held.tick)
            const win = surface.ownerDocument.defaultView ?? globalThis
            handing = new Promise<void>((resolve) => {
                let off = () => {}
                let timer: ReturnType<typeof setTimeout> | undefined
                const finish = () => {
                    if (!before) return
                    before = false
                    off()
                    win.clearTimeout(timer)
                    // Its cursor and selection, made now: on the beat it was last told (maybe
                    // the first), then on the start in the same frame (alphaTab places it in one).
                    try {
                        api.settings.player.enableCursor = true
                        api.updateSettings()
                    } catch {
                        // Another alphaTab: no cursor, the music plays.
                    }
                    handOver(held)
                    draw()
                    resolve()
                }
                try {
                    // Before the seek: a new listener gets the player's position at once.
                    const unsubscribe = api.playerPositionChanged.on((e) => {
                        if (e.isSeek && Math.abs(e.currentTick - target) <= SEEK_SLACK) finish()
                    })
                    if (typeof unsubscribe === 'function') off = unsubscribe
                } catch {
                    return finish()
                }
                // Its player answers this seek once it ran all it was sent before.
                if (!Number.isFinite(target) || !handOver(held)) return finish()
                if (before) timer = win.setTimeout(finish, SEEK_WAIT)
            })
            return handing
        }
    }
    /**
     * alphaTab takes the beat or the range: its player seeks there (to the tick itself for a mark
     * of the position bar). False when it can't.
     */
    function handOver(held: typeof mark): boolean {
        const beats = ordered(held)
        if (!held || !beats) return false
        try {
            if (held.tick !== undefined) {
                api.tickPosition = inRange(api, held.tick)
                return true
            }
            api.highlightPlaybackRange(beats[0], beats[1] ?? beats[0])
            api.applyPlaybackRangeFromHighlight()
            return true
        } catch {
            // Another alphaTab: Play starts where its player is, as before.
            return false
        }
    }
    const changed = () => {
        draw()
        result.changed()
    }
    events.midiLoad?.on((midi) => {
        if (!before) return
        // Runs inside alphaTab's loadMidiForScore, which catches nothing: a throw here would stop
        // the drawing, or the player's MIDI at the first Play.
        try {
            song = songTimes(midi)
        } catch {
            song = null
        }
        result.changed()
    })
    events.beatMouseDown?.on((beat) => {
        if (!before) return
        pressed = beat
        mark = { from: beat, to: null }
        changed()
    })
    events.beatMouseMove?.on((beat) => {
        if (!before || !pressed || !mark || !result.drags) return
        const to = beat === pressed ? null : beat
        if (to === mark.to) return
        mark = { from: pressed, to }
        changed()
    })
    events.beatMouseUp?.on(() => {
        pressed = null
    })
    // Drawn again (a view, the names, a new width, full screen): the beats moved.
    events.postRenderFinished?.on(draw)
    return result
}
