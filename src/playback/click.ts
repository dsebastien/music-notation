/**
 * The app's click (#212): an app with its own metronome sounds plays them in place of the
 * library's tick, under every bar that has a click or a count-in. The player calls the app's
 * function once for each click, with the time on the audio clock the notes play on, and the node
 * the notes go through: the click sounds with the notes, at their volume, and stops with them.
 */
import type { NoteEvent, NotePlayer } from './player.js'

/**
 * Which click: `accent`, the bar's first beat; `beat`, another counted beat; `sub`, a click
 * between the counted beats (the 8ths of 6/8 between 1 and 4); `count`, a click of the count-in.
 */
export type ClickKind = 'accent' | 'beat' | 'sub' | 'count'

/** One click, as the app gets it. */
export interface Click {
    kind: ClickKind
    /** When it sounds: seconds on `context`'s clock (`context.currentTime`), with the notes. */
    time: number
    /**
     * How strong the beat is, 0 to 1 (the library's tick plays louder on the bar's first beat).
     * The play's volume is not in it: `destination` carries it.
     */
    level: number
    /** The audio context the notes play in. */
    context: BaseAudioContext
    /**
     * The node to connect the click to: the notes' volume, room and output. The library cuts it
     * when the play stops, so clicks already scheduled for later are never heard.
     */
    destination: AudioNode
}

/**
 * Plays one click, in place of the library's tick. Called before the click's time (up to the
 * whole pass ahead). A function that throws is not called again for the rest of that pass: the
 * library's tick plays the clicks left.
 */
export type ClickSound = (click: Click) => void

/**
 * `player` with the app's click given to each play that has clicks; `player` itself without one.
 * For `playStrum`, `playPicking` and `playProgression` (their `clickSound` option).
 */
export function withClickSound(player: NotePlayer, sound: ClickSound | undefined): NotePlayer {
    if (typeof sound !== 'function') return player
    return {
        get reportsStart() {
            return player.reportsStart
        },
        play: (events, options) =>
            player.play(
                events,
                events.some((e) => e.kind === 'click') ? { ...options, clickSound: sound } : options
            )
    }
}

/** The kind of a click event: its count-in mark, else its pitch (88, 84, 81: see the makers). */
export const clickKindOf = (e: NoteEvent): ClickKind =>
    e.countIn ? 'count' : e.midi >= 88 ? 'accent' : e.midi >= 84 ? 'beat' : 'sub'

/** A click event's level, 0 to 1: its velocity over 127 (100 when absent). */
export const clickLevelOf = (e: NoteEvent): number =>
    e.velocity === undefined || !Number.isFinite(e.velocity)
        ? 100 / 127
        : Math.min(127, Math.max(0, e.velocity)) / 127

/**
 * Hands the click events of `events` to `sound`, each at `start + time` on `context`, in the order
 * they sound. Returns the clicks the library must play itself: none, or every click from the
 * first one the app's function threw on.
 */
export function handClicks(
    events: readonly NoteEvent[],
    sound: ClickSound,
    context: BaseAudioContext,
    destination: AudioNode,
    start: number
): Set<NoteEvent> {
    const clicks = events.filter((e) => e.kind === 'click').sort((a, b) => a.time - b.time)
    const left = new Set<NoteEvent>()
    for (const e of clicks) {
        if (left.size) {
            left.add(e)
            continue
        }
        try {
            sound({
                kind: clickKindOf(e),
                time: start + e.time,
                level: clickLevelOf(e),
                context,
                destination
            })
        } catch {
            left.add(e)
        }
    }
    return left
}
