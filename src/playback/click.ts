/**
 * The app's click (#212): an app with its own metronome sounds plays them in place of the
 * library's tick, under every bar that has a click or a count-in. The player calls the app's
 * function for each click a short time before it sounds, with the time on the audio clock the
 * notes play on, and the node the notes go through: the click sounds with the notes, at their
 * volume, and stops with them.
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
     * The peak gain of the library's tick for this click (0 to 0.635: 0.5 × velocity / 100):
     * a sound whose envelope peaks at `level` is as loud as the tick it replaces. The play's
     * volume is not in it: `destination` applies it, so don't apply it again.
     */
    level: number
    /** The audio context the notes play in. */
    context: BaseAudioContext
    /**
     * The node to connect the click to: the notes' volume, room and output. The library cuts it
     * when the play stops and at the end of the pass, so clicks scheduled for later are never
     * heard.
     */
    destination: AudioNode
}

/**
 * Plays one click, in place of the library's tick. Called a short time before the click's time
 * (`CLICK_AHEAD` at most, less through alphaTab). An async function is fine: its promise is
 * caught. A function that throws, or returns a promise that rejects, is not called again until
 * the next Play: the library's tick plays the rest of the play, and the clicks whose promise
 * rejected while their time was still ahead (they didn't sound). The first error is logged once.
 */
export type ClickSound = (click: Click) => void | Promise<void>

/**
 * `player` with the app's click given to every play; `player` itself without one. For
 * `playStrum`, `playPicking` and `playProgression` (their `clickSound` option). Every pass gets
 * it, with clicks or not, so a player that moves its notes for the app's click (alphaTab) moves
 * every pass the same way.
 */
export function withClickSound(player: NotePlayer, sound: ClickSound | undefined): NotePlayer {
    if (typeof sound !== 'function') return player
    const own = clickSoundForPlay(sound)!
    return {
        get reportsStart() {
            return player.reportsStart
        },
        play: (events, options) => player.play(events, { ...options, clickSound: own })
    }
}

/** The state of each play's function (see `clickSoundForPlay`): true once the app's failed. */
const plays = new WeakMap<ClickSound, { failed: boolean }>()

/**
 * `sound` for one play (one Play, every pass of it): once it fails, the library's tick plays the
 * rest of that play. Give each Play its own. None when `sound` is none.
 */
export function clickSoundForPlay(sound: ClickSound | undefined): ClickSound | undefined {
    if (typeof sound !== 'function') return undefined
    const own: ClickSound = (click) => sound(click)
    plays.set(own, { failed: false })
    return own
}

/** The kind of a click event: its count-in mark, else its pitch (88, 84, 81: see the makers). */
export const clickKindOf = (e: NoteEvent): ClickKind =>
    e.countIn ? 'count' : e.midi >= 88 ? 'accent' : e.midi >= 84 ? 'beat' : 'sub'

/** The light tick's peak gain at velocity 100. */
export const TICK_PEAK = 0.5

/** A click event's velocity over 100 (1 when absent): the light synthesizer's level. */
const velocityOf = (e: NoteEvent): number =>
    e.velocity === undefined || !Number.isFinite(e.velocity)
        ? 1
        : Math.min(127, Math.max(0, e.velocity)) / 100

/** A click event's level: the peak gain of the library's light tick for it. */
export const clickLevelOf = (e: NoteEvent): number => TICK_PEAK * velocityOf(e)

/** How long the light tick rings (s). */
const TICK = 0.03

/**
 * The pitch of a light synthesizer click (a tick, not a note): 2.8 kHz from MIDI 88 (the bar's
 * downbeat), 2.1 kHz from 84 (a counted beat), else 1.4 kHz (the other beats).
 */
export const clickFrequency = (midi: number): number =>
    midi >= 88 ? 2800 : midi >= 84 ? 2100 : 1400

/**
 * The library's light tick for click event `e` at `at` on `ctx`, into `out`: a high triangle
 * blip, higher for a stronger beat (2.8 kHz the bar's first beat, 2.1 kHz a counted beat, else
 * 1.4 kHz), peaking at `clickLevelOf(e)`.
 */
export function lightTick(
    ctx: BaseAudioContext,
    out: AudioNode,
    e: NoteEvent,
    at: number
): AudioScheduledSourceNode {
    const env = ctx.createGain()
    env.connect(out)
    const osc = ctx.createOscillator()
    osc.type = 'triangle'
    osc.frequency.value = clickFrequency(e.midi)
    env.gain.setValueAtTime(0, at)
    env.gain.linearRampToValueAtTime(clickLevelOf(e) || 0.0001, at + 0.001)
    env.gain.exponentialRampToValueAtTime(0.0001, at + TICK)
    osc.connect(env)
    osc.start(at)
    osc.stop(at + TICK + 0.02)
    return osc
}

/** How far ahead of its time a click is handed when the start is exact (s). */
export const CLICK_AHEAD = 1

/** How late a click may be when its turn comes and still sound (s); later ones are left out. */
export const CLICK_LATE = 0.01

/** How long the app's click may ring after its time before the play's node is cut (s). */
export const CLICK_TAIL = 0.5

type Timers = Pick<Window, 'setTimeout' | 'clearTimeout'>

export interface FeedOptions {
    sound: ClickSound
    context: BaseAudioContext
    destination: AudioNode
    /** Where the events' time 0 is on `context`'s clock now; null while it isn't known. */
    start: () => number | null
    /** How far ahead of its time each click is handed (s). */
    ahead: number
    /** The library's tick for click event `e` at `time` (once the app's function failed). */
    tick: (e: NoteEvent, time: number) => void
    timers: Timers
}

/** The clicks of one pass, handed as they come. */
export interface ClickFeed {
    /** Hands the clicks due now (call it when the start changes); sets a timer for the next. */
    pump(): void
    /** The library's tick for every click not handed yet (the app's clicks can't be in time). */
    fail(): void
    /** Hands nothing more. */
    stop(): void
    /** The first click's time from the events' start (Infinity without clicks). */
    readonly first: number
    /** The last click's time from the events' start (-Infinity without clicks). */
    readonly last: number
    /** True once the app's function failed or `fail` was called. */
    readonly failed: boolean
}

const isThenable = (value: unknown): value is PromiseLike<unknown> =>
    (typeof value === 'object' || typeof value === 'function') &&
    value !== null &&
    typeof (value as { then?: unknown }).then === 'function'

/**
 * Hands the click events of `events` to `sound`, in the order they sound, each once its time
 * (`start() + time`) is less than `ahead` seconds away on `context`'s clock. A click whose turn
 * comes more than `CLICK_LATE` after its time is left out (the clock was blocked). Once the
 * function throws or a promise it returned rejects (the first error is logged), the clicks not
 * handed yet get `tick`, and so does a click whose promise rejected while its time was still
 * ahead (it didn't sound); the other clicks already handed stay the app's. A function made by
 * `clickSoundForPlay` that failed in an earlier pass is not called: every click gets `tick`.
 */
export function feedClicks(events: readonly NoteEvent[], options: FeedOptions): ClickFeed {
    const { sound, context, destination, start, ahead, tick, timers } = options
    const clicks = events.filter((e) => e.kind === 'click').sort((a, b) => a.time - b.time)
    // The play's state when the function is one play's, else this pass's own.
    const play = plays.get(sound) ?? { failed: false }
    let next = 0
    let given = false
    let stopped = false
    let timer: ReturnType<Timers['setTimeout']> | undefined
    const failWith = (error: unknown) => {
        if (play.failed) return
        play.failed = true
        console.error(
            "music-notation: the app's clickSound failed; the library's tick plays until the next Play.",
            error
        )
    }
    const self: ClickFeed = {
        get first() {
            return clicks[0]?.time ?? Infinity
        },
        get last() {
            return clicks[clicks.length - 1]?.time ?? -Infinity
        },
        get failed() {
            return given || play.failed
        },
        pump() {
            if (stopped) return
            if (timer !== undefined) timers.clearTimeout(timer)
            timer = undefined
            const at = start()
            if (at === null || !Number.isFinite(at)) return
            const now = context.currentTime
            while (next < clicks.length) {
                const e = clicks[next]!
                const time = at + e.time
                if (time > now + ahead) break
                next++
                if (time < now - CLICK_LATE) continue
                if (self.failed) {
                    tick(e, time)
                    continue
                }
                try {
                    const made: unknown = sound({
                        kind: clickKindOf(e),
                        time,
                        level: clickLevelOf(e),
                        context,
                        destination
                    })
                    if (isThenable(made))
                        made.then(undefined, (error: unknown) => {
                            failWith(error)
                            // It didn't sound: the library's tick, if its time is still ahead.
                            if (!stopped && time > context.currentTime) tick(e, time)
                        })
                } catch (error) {
                    failWith(error)
                    tick(e, time)
                }
            }
            const e = clicks[next]
            if (e)
                timer = timers.setTimeout(
                    () => self.pump(),
                    Math.max(0, (at + e.time - ahead - now) * 1000)
                )
        },
        fail() {
            given = true
            self.pump()
        },
        stop() {
            stopped = true
            if (timer !== undefined) timers.clearTimeout(timer)
            timer = undefined
        }
    }
    return self
}
