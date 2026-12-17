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
 * range to alphaTab once its player is ready (`highlightPlaybackRange`, then
 * `applyPlaybackRangeFromHighlight`: what alphaTab does with a click when its player runs).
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

export interface FirstPlay {
    /**
     * Where the first Play starts and the song's length, in milliseconds at 100 % (divide by the
     * speed); null until alphaTab made the MIDI, and once the first Play handed the start over.
     */
    times(): { start: number; length: number } | null
    /** The tick where the first Play starts (alphaTab's ticks): the beat marked, else 0. */
    tick(): number
    /** Called when the start or the length changes. */
    changed: () => void
    /** The player is ready: alphaTab takes the beat or the range, and its cursor shows it. */
    play(): void
}

/**
 * Watches a score before its first Play: alphaTab's MIDI for the length, a click or a drag on the
 * music for the start, marked on `surface` (the element alphaTab draws in). Made with the API,
 * before the score loads: alphaTab makes the MIDI while it loads.
 */
export function firstPlay(api: AT.AlphaTabApi, surface: HTMLElement): FirstPlay {
    // The events may be missing from a stand-in.
    const events = api as Partial<AT.AlphaTabApi>
    let song: SongTimes | null = null
    let mark: { from: AT.model.Beat; to: AT.model.Beat | null } | null = null
    let pressed: AT.model.Beat | null = null
    /** Before the first Play; then alphaTab's own cursor and selection take over. */
    let before = true
    let layer: HTMLElement | null = null

    /**
     * The beat's tick as alphaTab seeks to it on a click (`_seekToBeat`); NaN when its lookup
     * can't say (another alphaTab: everything here fails soft, as if there were no mark).
     */
    const tickOf = (beat: AT.model.Beat): number => {
        try {
            const lookup = api.tickCache
            if (!lookup) return beat.absolutePlaybackStart
            return (
                lookup.getMasterBarStart(beat.voice.bar.masterBar) +
                (lookup.getRelativeBeatPlaybackRange(beat)?.startTick ?? beat.playbackStart)
            )
        } catch {
            return NaN
        }
    }
    /** The marked beats, the earlier first. */
    const ordered = (): [AT.model.Beat, AT.model.Beat | null] | null => {
        if (!mark) return null
        const { from, to } = mark
        if (!to) return [from, null]
        return tickOf(to) < tickOf(from) ? [to, from] : [from, to]
    }
    const draw = () => {
        layer?.remove()
        layer = null
        try {
            layer = marks()
        } catch {
            // Bounds of another shape: no mark, the music stays.
            return
        }
        if (!layer) return
        // Where alphaTab puts its cursors: first in its element, which it sets relative too.
        surface.style.position = 'relative'
        surface.insertBefore(layer, surface.firstChild)
    }
    /** The marks of the start, not yet on the page; null without a mark. */
    function marks(): HTMLElement | null {
        const beats = ordered()
        const lookup = events.renderer?.boundsLookup
        if (!before || !beats || !lookup) return null
        const start = lookup.findBeat(beats[0])
        const end = beats[1] ? lookup.findBeat(beats[1]) : null
        if (!start || (beats[1] && !end)) return null
        const doc = surface.ownerDocument
        const made = html(doc, 'div', 'mn-tab-start')
        made.setAttribute('aria-hidden', 'true')
        for (const { kind, box } of startMarks(start, end, lookup.staffSystems)) {
            const part = html(doc, 'div', `mn-tab-start-${kind}`)
            part.style.left = `${box.x}px`
            part.style.top = `${box.y}px`
            part.style.width = `${box.w}px`
            part.style.height = `${box.h}px`
            made.appendChild(part)
        }
        return made
    }
    const result: FirstPlay = {
        times() {
            if (!before || !song) return null
            const beats = ordered()
            const start = beats ? timeOfTick(song, tickOf(beats[0])) : 0
            // A time alphaTab's MIDI doesn't give (NaN): the bar keeps alphaTab's own.
            if (!Number.isFinite(start) || !Number.isFinite(song.endTime)) return null
            return { start, length: song.endTime }
        },
        tick() {
            const beats = ordered()
            const tick = beats ? tickOf(beats[0]) : 0
            return Number.isFinite(tick) ? tick : 0
        },
        changed: () => {},
        play() {
            if (!before) return
            before = false
            draw()
            const beats = ordered()
            if (!beats) return
            try {
                api.highlightPlaybackRange(beats[0], beats[1] ?? beats[0])
                api.applyPlaybackRangeFromHighlight()
            } catch {
                // Another alphaTab: Play starts where its player is, as before.
            }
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
        if (!before || !pressed || !mark) return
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
