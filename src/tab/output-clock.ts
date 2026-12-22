/**
 * Where a one-time play of alphaTab starts on the page's audio clock (#212), for the app's click.
 *
 * alphaTab's synthesizer fills its output in a worker; at each one-time play its output makes a
 * new AudioWorklet node, which starts empty and plays the samples as they come. So the song's
 * first sample sounds at a time nobody chose, some milliseconds after the play call. The node
 * says on its port how many frames it played from its buffer (`alphaSynth.output.samplesPlayed`,
 * about every 10 ms, empty quanta not counted): the start is the context time of a report less
 * the frames played so far. A report reaches the page a little after its frames were played,
 * never before, and much later when the page's main thread is busy: a late report only makes the
 * start later, so the earliest start of the recent reports is the closest. The reports are read
 * for the whole play, so a start read late is corrected by the next reports, and a gap in the
 * output (its buffer ran dry while the page was busy) moves the start for the clicks after it.
 *
 * `connected` is called as alphaTab connects the new node (room.ts), before the node can send
 * anything: the port is listened to from its first report.
 */
import { outputNodeOf } from './room.js'
import {
    CLICK_TAIL,
    feedClicks,
    lightTick,
    type ClickFeed,
    type ClickSound
} from '../playback/click.js'
import type { NoteEvent } from '../playback/player.js'

/** Seconds of reports the start is read from: older ones are left (a gap moved the start). */
export const START_WINDOW = 0.25

/**
 * Two reports confirm each other when their starts differ by this much at most (s): one render
 * quantum and a little more. Reports read together after a busy main thread differ by the ~10 ms
 * between two reports, so they never confirm each other.
 */
export const START_AGREE = 0.004

/** …and when they were read in two different audio callbacks: this far apart at least (s). */
export const START_APART = 0.005

/** The start of a one-time play, read from its played-frame reports. */
export interface StartEstimate {
    /** A report: the context time it was read at, and the frames played in total since the start. */
    add(at: number, frames: number, sampleRate: number): void
    /**
     * The start on the context's clock: the earliest of the confirmed starts of the last
     * `START_WINDOW` seconds (the last one known when none is left); null before two reports
     * confirmed each other.
     */
    readonly start: number | null
}

/** The start of a play, from its reports (see `StartEstimate`). */
export function startEstimate(): StartEstimate {
    const recent: { at: number; start: number; sure: boolean }[] = []
    let start: number | null = null
    return {
        get start() {
            return start
        },
        add(at, frames, sampleRate) {
            const one = { at, start: at - frames / sampleRate, sure: false }
            for (const other of recent)
                if (
                    Math.abs(other.at - at) >= START_APART &&
                    Math.abs(other.start - one.start) <= START_AGREE
                ) {
                    other.sure = true
                    one.sure = true
                }
            recent.push(one)
            while (recent.length && recent[0]!.at < at - START_WINDOW) recent.shift()
            let best = Infinity
            for (const r of recent) if (r.sure) best = Math.min(best, r.start)
            if (best < Infinity) start = best
        }
    }
}

/** What a play does with its output's reports. */
export interface OutputWatch {
    /** alphaTab connected the play's output node to `entry`, on `ctx`. */
    connected(ctx: BaseAudioContext, entry: AudioNode): void
    /** A report: the context time it was read at, and the frames played in total. */
    report(at: number, frames: number): void
    /** The player is destroyed: its context's clock stands still from now. */
    released?(): void
}

export interface OutputClock {
    /** Watches the next play's output, until the returned function is called. */
    next(watch: OutputWatch): () => void
    /** alphaTab connects a play's output node to `entry` (from `throughRoom`). */
    connected(entry: AudioNode): void
    /** The player is destroyed: every watch ends. */
    release(): void
}

interface PortLike {
    addEventListener(type: 'message', listener: (e: MessageEvent) => void): void
    removeEventListener(type: 'message', listener: (e: MessageEvent) => void): void
}

const portOf = (node: AudioNode): PortLike | null => {
    const port = (node as { port?: unknown }).port
    return typeof port === 'object' &&
        port !== null &&
        typeof (port as PortLike).addEventListener === 'function'
        ? (port as PortLike)
        : null
}

/** The clock of the output of `player` (alphaTab's player, read at each play). */
export function outputClock(player: () => unknown): OutputClock {
    let waiting: OutputWatch | null = null
    const seen = new WeakSet<AudioNode>()
    /** What stops each watch's listening. */
    const listening = new Map<OutputWatch, () => void>()
    const quit = (watch: OutputWatch) => {
        listening.get(watch)?.()
        listening.delete(watch)
    }
    return {
        next(watch) {
            waiting = watch
            return () => {
                if (waiting === watch) waiting = null
                quit(watch)
            }
        },
        connected(entry) {
            const watch = waiting
            if (!watch) return
            const found = outputNodeOf(player())
            if (!found || seen.has(found.node)) return
            const port = portOf(found.node)
            if (!port) return
            seen.add(found.node)
            waiting = null
            const { ctx } = found
            watch.connected(ctx, entry)
            let frames = 0
            const listener = (e: MessageEvent) => {
                const data = e.data as { cmd?: unknown; samples?: unknown } | null
                if (data?.cmd !== 'alphaSynth.output.samplesPlayed') return
                const played = Number(data.samples)
                if (!Number.isFinite(played) || played <= 0) return
                frames += played
                watch.report(ctx.currentTime, frames)
            }
            port.addEventListener('message', listener)
            listening.set(watch, () => port.removeEventListener('message', listener))
        },
        release() {
            for (const watch of [waiting, ...listening.keys()]) watch?.released?.()
        }
    }
}

/** Seconds the notes come later when the app plays the clicks: the start is known before then. */
export const CLICK_LEAD = 0.05

/** Milliseconds to wait for the first report; then the library's clicks play in the song. */
export const START_WAIT = 1000

/**
 * How far ahead of its time a click is handed through alphaTab (s): late enough that a start
 * corrected by later reports still reaches it, early enough for a main thread a little busy.
 */
export const ALPHATAB_AHEAD = 0.15

/** The app's clicks of one play through alphaTab. */
export interface AppClicks {
    /** Set by the player: no report came, the library's clicks play in the song instead. */
    failed: () => void
    /** Set by the player: the first note is heard in `delay` seconds. */
    heard: (delay: number) => void
    stop(): void
    setVolume(volume: number): void
}

/**
 * Hands the clicks of `events` (played `lead` seconds late in the song) to `sound` as the play's
 * start becomes known on the page's clock, each `ALPHATAB_AHEAD` before its time, into a node of
 * their own at `level` that goes where alphaTab's sound goes, cut at `stop` and after the last
 * click has rung. A click whose time passed before the start was known (the page was busy) is
 * left out; the app's function plays the others. The library's light tick plays the clicks left
 * when the app's function fails. No report within `START_WAIT`: `failed`.
 */
export function appClicks(
    clock: OutputClock,
    events: readonly NoteEvent[],
    sound: ClickSound,
    lead: number,
    level: number
): AppClicks {
    const estimate = startEstimate()
    let gain: GainNode | null = null
    let feed: ClickFeed | null = null
    let ctx: BaseAudioContext | null = null
    let known = false
    let done = false
    let end: ReturnType<typeof setTimeout> | undefined
    /** The start the end timer was set from. */
    let ended: number | null = null
    const cut = (node: GainNode, context: BaseAudioContext) => {
        node.gain.setTargetAtTime(0, context.currentTime, 0.01)
        setTimeout(() => {
            try {
                node.disconnect()
            } catch {
                // Gone already.
            }
        }, 80)
    }
    const finish = () => {
        done = true
        clearTimeout(wait)
        clearTimeout(end)
        feed?.stop()
        cancel()
        if (gain && ctx) cut(gain, ctx)
        gain = null
    }
    const wait = setTimeout(() => {
        if (done || known) return
        // No report: the start can't be known, the song's own clicks play.
        finish()
        self.failed()
        self.heard(0)
    }, START_WAIT)
    const cancel = clock.next({
        connected(context, entry) {
            if (done) return
            ctx = context
            const node = context.createGain()
            node.gain.value = level
            node.connect(entry)
            gain = node
            feed = feedClicks(events, {
                sound,
                context,
                destination: node,
                start: () => (estimate.start === null ? null : estimate.start + lead),
                ahead: ALPHATAB_AHEAD,
                tick: (e, time) => lightTick(context, node, e, time),
                // The global object itself: a browser's timers refuse another `this`.
                timers: globalThis
            })
        },
        report(at, frames) {
            if (done || !ctx || !feed) return
            estimate.add(at, frames, ctx.sampleRate)
            const start = estimate.start
            if (start === null) return
            if (!known) {
                known = true
                clearTimeout(wait)
                const latency =
                    'outputLatency' in ctx && Number.isFinite(ctx.outputLatency)
                        ? (ctx.outputLatency as number)
                        : 0
                self.heard(Math.max(0, start + lead - at + latency))
            }
            // The node is let go once the last click has rung, from the start known now (a gap in
            // the output moves it, and the end of the pass with it).
            if (start !== ended) {
                ended = start
                clearTimeout(end)
                end = setTimeout(
                    finish,
                    Math.max(0, start + lead + feed.last + CLICK_TAIL - at) * 1000
                )
            }
            feed.pump()
        },
        // No fade: the context closes, and a timer on its clock would never end.
        released() {
            gain?.disconnect()
            gain = null
            finish()
        }
    })
    const self: AppClicks = {
        failed: () => {},
        heard: () => {},
        stop: finish,
        setVolume(volume) {
            if (gain && ctx) gain.gain.setTargetAtTime(volume, ctx.currentTime, 0.015)
        }
    }
    return self
}
