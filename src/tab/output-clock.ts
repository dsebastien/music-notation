/**
 * Where a one-time play of alphaTab starts on the page's audio clock (#212), for the app's click.
 *
 * alphaTab's synthesizer fills its output in a worker; at each one-time play its output makes a
 * new AudioWorklet node, which starts empty and plays the samples as they come. So the song's
 * first sample sounds at a time nobody chose, some milliseconds after the play call. The node
 * says on its port how many frames it played from its buffer (`alphaSynth.output.samplesPlayed`,
 * about every 10 ms, empty quanta not counted): the start is the context time of a report less
 * those frames. A report reaches the page a little after its frames were played, never before, so
 * the earliest of a few reports is kept.
 *
 * `connected` is called as alphaTab connects the new node (room.ts), before the node can send
 * anything: the port is listened to from its first report.
 */
import { outputNodeOf } from './room.js'
import { handClicks, type ClickSound } from '../playback/click.js'
import type { NoteEvent } from '../playback/player.js'

/** The reports read before the start is given: the earliest of them is the closest. */
export const START_REPORTS = 2

/** Where the next play starts: the context, the node its sound goes to, and the start time. */
export type StartReady = (ctx: BaseAudioContext, entry: AudioNode, start: number) => void

export interface OutputClock {
    /** Calls `ready` once the next play's start is known; returns what cancels the wait. */
    next(ready: StartReady): () => void
    /** alphaTab connects a play's output node to `entry` (from `throughRoom`). */
    connected(entry: AudioNode): void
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
    let waiting: StartReady | null = null
    let unlisten: (() => void) | null = null
    const seen = new WeakSet<AudioNode>()
    const quit = () => {
        unlisten?.()
        unlisten = null
    }
    return {
        next(ready) {
            quit()
            waiting = ready
            return () => {
                if (waiting === ready) waiting = null
                quit()
            }
        },
        connected(entry) {
            const ready = waiting
            if (!ready) return
            const found = outputNodeOf(player())
            if (!found || seen.has(found.node)) return
            const port = portOf(found.node)
            if (!port) return
            seen.add(found.node)
            waiting = null
            quit()
            const { ctx } = found
            let frames = 0
            let reports = 0
            let start = Infinity
            const listener = (e: MessageEvent) => {
                const data = e.data as { cmd?: unknown; samples?: unknown } | null
                if (data?.cmd !== 'alphaSynth.output.samplesPlayed') return
                const played = Number(data.samples)
                if (!Number.isFinite(played) || played <= 0) return
                frames += played
                start = Math.min(start, ctx.currentTime - frames / ctx.sampleRate)
                if (++reports < START_REPORTS) return
                quit()
                ready(ctx, entry, start)
            }
            port.addEventListener('message', listener)
            unlisten = () => port.removeEventListener('message', listener)
        }
    }
}

/** Seconds the notes come later when the app plays the clicks: the start is known before then. */
export const CLICK_LEAD = 0.05

/** Milliseconds to wait for the start; then the library's clicks play. */
export const START_WAIT = 1000

/** The app's clicks of one play through alphaTab. */
export interface AppClicks {
    /** Set by the player: the app's clicks can't be on time, the library's play instead. */
    failed: () => void
    /** Set by the player: the first note is heard in `delay` seconds. */
    heard: (delay: number) => void
    stop(): void
    setVolume(volume: number): void
}

/**
 * Hands the clicks of `events` (played `lead` seconds late in the song) to `sound` once the
 * play's start is known on the page's clock, into a node of their own at `level` that goes where
 * alphaTab's sound goes, cut at `stop`. When the start isn't known in time, or the app's function
 * throws, the app's clicks are cut and `failed` is called.
 */
export function appClicks(
    clock: OutputClock,
    events: readonly NoteEvent[],
    sound: ClickSound,
    lead: number,
    level: number
): AppClicks {
    let gain: GainNode | null = null
    let done = false
    const cut = (node: GainNode, ctx: BaseAudioContext) => {
        node.gain.setTargetAtTime(0, ctx.currentTime, 0.01)
        setTimeout(() => {
            try {
                node.disconnect()
            } catch {
                // Gone already.
            }
        }, 80)
    }
    const fail = () => {
        if (done) return
        done = true
        cancel()
        self.failed()
        self.heard(0)
    }
    const wait = setTimeout(fail, START_WAIT)
    const first = Math.min(...events.filter((e) => e.kind === 'click').map((e) => e.time))
    const cancel = clock.next((ctx, entry, start) => {
        clearTimeout(wait)
        if (done) return
        // Too late for the first click: none of the app's, rather than one late.
        if (start + lead + first < ctx.currentTime + 0.003) return fail()
        done = true
        const node = ctx.createGain()
        node.gain.value = level
        node.connect(entry)
        gain = node
        if (handClicks(events, sound, ctx, node, start + lead).size) {
            cut(node, ctx)
            gain = null
            self.failed()
        }
        const latency =
            'outputLatency' in ctx && Number.isFinite(ctx.outputLatency)
                ? (ctx.outputLatency as number)
                : 0
        self.heard(Math.max(0, start + lead - ctx.currentTime + latency))
    })
    const self: AppClicks = {
        failed: () => {},
        heard: () => {},
        stop() {
            done = true
            clearTimeout(wait)
            cancel()
            if (gain) cut(gain, gain.context)
            gain = null
        },
        setVolume(volume) {
            gain?.gain.setTargetAtTime(volume, gain.context.currentTime, 0.015)
        }
    }
    return self
}
