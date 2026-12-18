/**
 * Hearing the diagrams (#23): what a chord, keyboard or fretboard plays, as timed notes, and a
 * light synthesizer to play them (a plucked string for guitar, a simple piano), with no download.
 * Apps can pass another NotePlayer (a soundfont one) for realistic sound.
 */

import { DEFAULT_GUITAR_TONE, type GuitarTone } from './guitar-tone.js'
import { ampFor, outputFor, type PlayEffects } from './effects.js'
import {
    CLICK_AHEAD,
    CLICK_TAIL,
    clickFrequency,
    feedClicks,
    lightTick,
    type ClickSound
} from './click.js'

export type Sound = 'guitar' | 'piano'

export interface NoteEvent {
    midi: number
    /** Seconds from the start. */
    time: number
    /** Seconds. */
    duration: number
    /** How hard the note is played, MIDI style (1–127); 100 when absent. */
    velocity?: number
    /**
     * A percussive sound in place of the note: `muted`, a dead (muted) string, as in a muted
     * strum's chuck; `click`, a metronome tick (`midi` higher for a stronger beat). Players that
     * don't know it play the note as written (short).
     */
    kind?: 'muted' | 'click'
    /** A click of the count-in (#212), for an app's click sound (`clickSound`). */
    countIn?: boolean
}

export interface PlayHandle {
    stop(): void
    /** The notes that sound take this volume (0 to 1) at once (#85); a stopped play ignores it. */
    setVolume?(volume: number): void
}

export interface NotePlayer {
    /**
     * Plays the notes; `onEnd` runs once they're over (not after stop). `onStart`, when given,
     * runs once when the notes really start sounding (the events' time 0), after any wait for a
     * soundfont; not after stop. The playback bar lights each note from that moment.
     */
    play(
        events: NoteEvent[],
        options: {
            sound: Sound
            volume: number
            onEnd?: () => void
            onStart?: () => void
            /**
             * Runs once when the notes are scheduled (after any wait for sounds), before they're
             * heard (`onStart` follows). Bars count the passes of a loop from it, and end their
             * loading state on it. A player that doesn't know it never calls it: the bars then
             * read `onStart`.
             */
            onScheduled?: () => void
            /**
             * Which guitar plays when `sound` is guitar (#103): steel-string by default. A player
             * that doesn't know it plays its own guitar.
             */
            guitar?: GuitarTone
            /**
             * The room, the ceiling and the amplifier after the notes (#103): the light room by
             * default. A player that doesn't know them plays as it always did.
             */
            effects?: PlayEffects
            /**
             * The app's click (#212): called for each `click` event in place of the player's
             * tick, with the time on the clock the notes play on. Given to every pass of a play
             * that has it, with clicks or not. A player that doesn't know it plays its own tick.
             */
            clickSound?: ClickSound
        }
    ): PlayHandle
    /**
     * True when `play` calls `onStart`: the bar then waits for it before it lights notes.
     * Without it, the bar lights notes from the first `onStart`, or shortly after the play call.
     */
    readonly reportsStart?: boolean
}

/** What a diagram plays: a chord strummed then ringing, or notes one after the other. */
export type PlayKind = 'chord' | 'scale'

export interface SequenceOptions {
    /** Scales: notes per minute (one note per beat). */
    bpm: number
    /** Chords: milliseconds between two strings of the strum. */
    strum: number
    /**
     * Scales: the tonic's pitch class (0–11). The run starts on the lowest tonic drawn, goes up to
     * the highest note, down to the lowest, and back up to that tonic. Without it (or when no
     * tonic is drawn), it runs from the lowest note.
     */
    root?: number | null
    /**
     * Scales: the pitch classes of a chord drawn over the scale; its other notes are passing
     * notes, played slightly softer.
     */
    tones?: readonly number[]
    /** The instrument, for the touch of a chord: guitar (the default) or piano. */
    sound?: Sound
    /**
     * Scales: play the pitches in the order given, then back (a list of notes as written: G F E
     * D C, then D E F G), instead of the scale run.
     */
    ordered?: boolean
}

export const DEFAULT_SEQUENCE: SequenceOptions = { bpm: 90, strum: 12 }

/**
 * Milliseconds between two notes of a chord, by instrument: a guitar strum (about 12 ms a
 * string, a 6-string chord in 60 ms), a piano chord struck as a block.
 */
export const DEFAULT_STRUM: Readonly<Record<Sound, number>> = { guitar: 12, piano: 0 }

/** How long a strummed chord rings, in seconds. */
const RING = 2.5

/** A pitch class (0–11), also of negative numbers. */
const chromaOf = (midi: number) => ((midi % 12) + 12) % 12

/**
 * The order a scale's notes play in, every note drawn at least once: from the lowest tonic up to
 * the highest note, down to the lowest note, and back up to the tonic (the way teachers run a
 * position: root, top, bottom, root). With the tonic at the bottom, that is up and back down;
 * without a tonic, from the lowest note up and back down. The top and bottom notes play once.
 */
export function scaleRun(pitches: readonly number[], root?: number | null): number[] {
    const up = [...new Set(pitches)].sort((a, b) => a - b)
    const down = up.slice(0, -1).reverse()
    const first =
        root === undefined || root === null || !Number.isFinite(root)
            ? -1
            : up.findIndex((midi) => chromaOf(midi) === chromaOf(root))
    if (first < 0) return [...up, ...down]
    return [...up.slice(first), ...down, ...up.slice(1, first + 1)]
}

/**
 * The notes a diagram plays: a chord strums low to high and rings; a scale plays every note drawn
 * (see `scaleRun`), each note one beat long, legato.
 */
export function sequenceOf(
    kind: PlayKind,
    pitches: readonly number[],
    options: SequenceOptions = DEFAULT_SEQUENCE
): NoteEvent[] {
    if (!pitches.length) return []
    if (kind === 'chord') {
        const strum = Number.isFinite(options.strum) ? options.strum : DEFAULT_SEQUENCE.strum
        const gap = Math.min(200, Math.max(0, strum)) / 1000
        const last = pitches.length - 1
        return pitches.map((midi, i) => ({
            midi,
            time: i * gap,
            duration: RING + (last - i) * gap,
            velocity: chordVelocity(i, last, options.sound ?? 'guitar')
        }))
    }
    const bpm = Number.isFinite(options.bpm) ? options.bpm : DEFAULT_SEQUENCE.bpm
    const beat = 60 / Math.min(240, Math.max(20, bpm))
    const root =
        options.root === undefined || options.root === null || !Number.isFinite(options.root)
            ? null
            : chromaOf(options.root)
    const tones = options.tones?.length ? new Set(options.tones.map(chromaOf)) : null
    const run = options.ordered
        ? [...pitches, ...pitches.slice(0, -1).reverse()]
        : scaleRun(pitches, root)
    const low = Math.min(...run)
    const high = Math.max(...run)
    return run.map((midi, i) => ({
        midi,
        time: i * beat,
        // Legato: each note lasts until the next; players add a short release after it.
        duration: beat,
        velocity: runVelocity(i, midi, low, high, root, tones)
    }))
}

/**
 * A chord's touch, note by note (low to high): a guitar's pick hits the low strings a little
 * harder (100 down to 90); a pianist brings out the top note (100) over the bass (92) and the
 * inner notes (84).
 */
function chordVelocity(i: number, last: number, sound: Sound): number {
    if (last === 0) return 100
    if (sound === 'piano') return i === last ? 100 : i === 0 ? 92 : 84
    return Math.round(100 - (10 * i) / last)
}

/**
 * A scale note's touch, as a pianist shapes a run: a smooth contour from 84 on the lowest note to
 * 90 on the highest (a little louder going up, softer coming down), the first note and the
 * tonics 4 above it, and over a chord its tones 3 above the passing notes. No two neighbours
 * differ by more than a few steps, so the run doesn't sound lumpy.
 */
function runVelocity(
    i: number,
    midi: number,
    low: number,
    high: number,
    root: number | null,
    tones: ReadonlySet<number> | null
): number {
    const contour = 84 + (high > low ? (6 * (midi - low)) / (high - low) : 6)
    const chroma = chromaOf(midi)
    const lean = i === 0 || chroma === root ? 4 : tones?.has(chroma) ? 3 : 0
    return Math.round(contour + lean)
}

/** The end of a sequence, in seconds. */
export const lengthOf = (events: readonly NoteEvent[]): number =>
    events.reduce((end, e) => Math.max(end, e.time + e.duration), 0)

const frequency = (midi: number) => 440 * Math.pow(2, (midi - 69) / 12)

/** How a string is plucked, for a little variety between notes. */
export interface PluckOptions {
    /** 0 (a soft, dark pluck) to 1 (bright, the default). */
    brightness?: number
    /** Where the pick hits, as a part of the string's length (0 to 0.5; 0, the default: no effect). */
    pick?: number
    /** How fast the string loses its energy, times the usual (1 by default). */
    damping?: number
    /**
     * How hard an amplifier is driven (0, the default: not at all). The string's wave is pressed
     * against a soft ceiling, which adds harmonics and holds the level while the string fades, as
     * an overdriven amplifier does.
     */
    drive?: number
}

/**
 * A plucked string (Karplus-Strong): a burst of noise through a delay line one period long,
 * averaged as it loops, so the tone softens as it decays, like a string. The burst can be
 * darker (a softer pluck) and shaped by the pick's position.
 */
export function pluckedString(
    midi: number,
    sampleRate: number,
    seconds: number,
    random: () => number = Math.random,
    options: PluckOptions = {}
): Float32Array {
    const out = new Float32Array(Math.round(sampleRate * seconds))
    const period = Math.max(2, Math.round(sampleRate / frequency(midi)))
    const line = new Float32Array(period)
    for (let i = 0; i < period; i++) line[i] = random() * 2 - 1
    const bright = Math.min(1, Math.max(0, options.brightness ?? 1))
    if (bright < 1) {
        // A softer pluck: the burst through a low-pass filter.
        const a = 0.2 + 0.8 * bright
        let y = line[period - 1]!
        for (let i = 0; i < period; i++) line[i] = y += a * (line[i]! - y)
    }
    const pick = Math.min(0.5, Math.max(0, options.pick ?? 0))
    const gap = Math.round(pick * period)
    if (gap > 0) {
        // The pick's position: harmonics with a node there are left out (a comb filter).
        const burst = Float32Array.from(line)
        for (let i = 0; i < period; i++) line[i] = burst[i]! - burst[(i - gap + period) % period]!
    }
    if (bright < 1 || gap > 0) {
        // Back to the burst's usual level, without an offset (it would hum as the note fades).
        const mean = line.reduce((sum, v) => sum + v, 0) / period
        const peak = line.reduce((max, v) => Math.max(max, Math.abs(v - mean)), 0) || 1
        for (let i = 0; i < period; i++) line[i] = (line[i]! - mean) / peak
    }
    // Lower notes ring longer, as on a guitar.
    const damping =
        options.damping !== undefined && Number.isFinite(options.damping) ? options.damping : 1
    const loss = (0.004 - Math.min(0.0035, 0.00004 * (90 - midi))) * damping
    const decay = 1 - Math.min(0.02, Math.max(0.0001, loss))
    let at = 0
    for (let i = 0; i < out.length; i++) {
        const next = (at + 1) % period
        const value = line[at]!
        line[at] = decay * 0.5 * (value + line[next]!)
        out[i] = value * 0.5
        at = next
    }
    const drive =
        options.drive !== undefined && Number.isFinite(options.drive)
            ? Math.max(0, options.drive)
            : 0
    if (drive > 0) {
        // A soft ceiling: the loud start is flattened and the tail comes up to it. Its level makes
        // the first tenth of a second as loud as a plain string's (measured: within 1 dB RMS from
        // the low E to the high E), so an overdriven chord starts no louder than a clean one.
        const push = 1 + drive
        for (let i = 0; i < out.length; i++)
            out[i] = Math.tanh(out[i]! * 2 * push) * OVERDRIVE_LEVEL
    }
    return out
}

/** The peak of an overdriven string, well under a plain string's (0.5): it stays there much longer. */
const OVERDRIVE_LEVEL = 0.18

/**
 * How the light synthesizer plucks each guitar (#103), as ranges a note takes its values from:
 * a steel string is bright and rings; a nylon string is darker, plucked nearer the middle, and
 * fades sooner; an electric guitar rings longest, and the overdriven one goes through `drive`.
 */
const TONE_PLUCKS: Readonly<
    Record<
        GuitarTone,
        {
            brightness: readonly [number, number]
            pick: readonly [number, number]
            damping: readonly [number, number]
            drive: number
        }
    >
> = {
    steel: { brightness: [0.55, 0.95], pick: [0.08, 0.2], damping: [0.85, 1.15], drive: 0 },
    nylon: { brightness: [0.05, 0.25], pick: [0.2, 0.34], damping: [2.2, 2.8], drive: 0 },
    clean: { brightness: [0.7, 1], pick: [0.1, 0.18], damping: [0.55, 0.75], drive: 0 },
    overdrive: { brightness: [0.7, 1], pick: [0.1, 0.18], damping: [0.45, 0.6], drive: 5 }
}

/** A simple piano tone: a few harmonics with a struck attack, the higher ones fading first. */
export function pianoTone(midi: number, sampleRate: number, seconds: number): Float32Array {
    const out = new Float32Array(Math.round(sampleRate * seconds))
    const f = frequency(midi)
    const harmonics = [1, 0.5, 0.3, 0.15, 0.08, 0.04]
    for (let i = 0; i < out.length; i++) {
        const t = i / sampleRate
        const attack = Math.min(1, t / 0.005)
        let value = 0
        harmonics.forEach((amp, k) => {
            const n = k + 1
            if (f * n > sampleRate / 2) return
            value += amp * Math.exp(-t * (1.2 + n * 0.8)) * Math.sin(2 * Math.PI * f * n * t)
        })
        out[i] = 0.3 * attack * value
    }
    return out
}

/** How long a dead string sounds, in seconds. */
const DEAD = 0.07

export { clickFrequency }

/**
 * A percussive note of the light synthesizer: a dead string (the plucked string's attack, damped
 * at once and dulled: a muted strum's chuck; a short piano note on piano) or a metronome click (a
 * high tick, higher for a stronger beat).
 */
function percussive(
    ctx: AudioContext,
    out: AudioNode,
    e: NoteEvent,
    start: number,
    sound: Sound,
    stringBuffer: (ctx: AudioContext, midi: number) => AudioBuffer
): AudioScheduledSourceNode {
    const at = start + e.time
    const level =
        e.velocity === undefined || !Number.isFinite(e.velocity)
            ? 1
            : Math.min(127, Math.max(0, e.velocity)) / 100
    if (e.kind === 'click') return lightTick(ctx, out, e, at)
    const env = ctx.createGain()
    env.connect(out)
    let source: AudioScheduledSourceNode
    {
        const dull = ctx.createBiquadFilter()
        dull.type = 'lowpass'
        dull.frequency.value = sound === 'guitar' ? 1800 : 2500
        dull.connect(env)
        if (sound === 'guitar') {
            const buffer = ctx.createBufferSource()
            buffer.buffer = stringBuffer(ctx, e.midi)
            source = buffer
        } else {
            const osc = ctx.createOscillator()
            osc.type = 'triangle'
            osc.frequency.value = frequency(e.midi)
            source = osc
        }
        env.gain.setValueAtTime(1.2 * level || 0.0001, at)
        env.gain.exponentialRampToValueAtTime(0.0001, at + DEAD)
        source.connect(dull)
    }
    source.start(at)
    source.stop(at + DEAD + 0.02)
    return source
}

type AudioContextClass = typeof AudioContext

/** One audio context per window, made on the first play (browsers need a user gesture). */
const contexts = new WeakMap<object, AudioContext>()

export function contextFor(
    win: Window & { AudioContext?: AudioContextClass }
): AudioContext | null {
    const existing = contexts.get(win)
    if (existing) return existing
    const Ctor = win.AudioContext
    if (!Ctor) return null
    const ctx = new Ctor()
    contexts.set(win, ctx)
    return ctx
}

/** How long a guitar note's buffer lasts; each note is cut to its own length when it plays. */
const STRING_SECONDS = 4

/** The partials of the simple piano tone (fundamental first). */
const PIANO_PARTIALS = [0, 1, 0.5, 0.3, 0.15, 0.08, 0.04]

/** Recordings made per string pitch: each note takes one at random, so repeats differ. */
const PLUCKS = 4

/**
 * Seconds a note takes to fade after its end (a finger lifting off a string, a piano's damper),
 * at most half the note (a muted strum stays short).
 */
export const RELEASE: Readonly<Record<Sound, number>> = { guitar: 0.15, piano: 0.3 }

/** The release of a note of `duration` seconds. */
export const releaseOf = (sound: Sound, duration: number): number =>
    Math.min(RELEASE[sound], Math.max(0.03, duration / 2))

/**
 * How long (s) a light piano note takes to fall to about a third: lower notes ring longer, as on
 * a piano.
 */
const pianoDecay = (midi: number) => Math.min(2.5, Math.max(0.35, Math.pow(2, (60 - midi) / 24)))

/**
 * Sends a play's notes on (#103): through an electric guitar's amplifier when one is asked for
 * (`clean` and `overdrive` only), then to the context's room and ceiling, or straight to the
 * output for `dry`. Returns what lets the play go once its sound is over: its node leaves the
 * chain, and its amplifier too (an amplifier left connected stayed in the chain for good, one
 * more with each play).
 */
export function sendOut(
    ctx: BaseAudioContext,
    from: AudioNode,
    guitar: GuitarTone | null,
    effects: PlayEffects | undefined
): () => void {
    const out = outputFor(ctx, effects)
    const amp =
        !effects?.dry && (guitar === 'clean' || guitar === 'overdrive')
            ? ampFor(ctx, effects?.amp)
            : null
    const cut = (node: AudioNode) => {
        try {
            node.disconnect()
        } catch {
            // Gone already.
        }
    }
    if (!amp) {
        from.connect(out)
        return () => cut(from)
    }
    from.connect(amp.input)
    amp.output.connect(out)
    return () => {
        cut(from)
        cut(amp.output)
    }
}

/**
 * The light synthesizer: computed sound, a few KB, no download. No two notes sound quite the
 * same: each guitar note takes one of a few plucks of its string (brightness, pick position,
 * decay), and every note varies a little in pitch (a few cents) and level. `random` (0–1) is
 * for tests.
 */
export function lightPlayer(win: Window, random: () => number = Math.random): NotePlayer {
    // A few buffers per string pitch and guitar: notes of any length reuse them.
    const strings = new Map<string, AudioBuffer>()
    const waves = new WeakMap<AudioContext, PeriodicWave>()
    /** A number between `lo` and `hi`, at random. */
    const between = (lo: number, hi: number) => lo + (hi - lo) * random()
    const stringBuffer = (ctx: AudioContext, midi: number, pluck: number, tone: GuitarTone) => {
        const key = `${tone}:${midi * PLUCKS + pluck}`
        let buffer = strings.get(key)
        if (!buffer) {
            const ranges = TONE_PLUCKS[tone]
            const data = pluckedString(midi, ctx.sampleRate, STRING_SECONDS, random, {
                brightness: between(ranges.brightness[0], ranges.brightness[1]),
                pick: between(ranges.pick[0], ranges.pick[1]),
                damping: between(ranges.damping[0], ranges.damping[1]),
                ...(ranges.drive ? { drive: ranges.drive } : {})
            })
            buffer = ctx.createBuffer(1, data.length, ctx.sampleRate)
            buffer.getChannelData(0).set(data)
            strings.set(key, buffer)
        }
        return buffer
    }
    const pianoWave = (ctx: AudioContext) => {
        let wave = waves.get(ctx)
        if (!wave) {
            const real = new Float32Array(PIANO_PARTIALS.length)
            wave = ctx.createPeriodicWave(real, Float32Array.from(PIANO_PARTIALS))
            waves.set(ctx, wave)
        }
        return wave
    }
    return {
        reportsStart: true,
        play(events, { sound, volume, onEnd, onStart, onScheduled, guitar, effects, clickSound }) {
            const ctx = contextFor(win)
            if (!ctx || !events.length) return { stop() {} }
            const tone = guitar ?? DEFAULT_GUITAR_TONE
            const resumed = ctx.resume()
            // Each note's pluck and variations, chosen (and buffers made) before the start time is
            // read, so the first notes aren't late.
            const touches = events.map(() => ({
                pluck: Math.min(PLUCKS - 1, Math.floor(random() * PLUCKS)),
                cents: between(-4, 4),
                level: between(0.93, 1.07),
                decay: between(0.9, 1.1)
            }))
            // Strings only: a click has no string, and a muted note takes the first pluck.
            if (sound === 'guitar')
                events.forEach((e, i) => {
                    if (e.kind === 'muted') stringBuffer(ctx, e.midi, 0, tone)
                    else if (!e.kind) stringBuffer(ctx, e.midi, touches[i]!.pluck, tone)
                })
            const gain = ctx.createGain()
            gain.gain.value = Number.isFinite(volume) ? Math.min(1, Math.max(0, volume)) : 0.8
            const letGo = sendOut(ctx, gain, sound === 'guitar' ? tone : null, effects)
            const start = ctx.currentTime + 0.05
            const sources: AudioScheduledSourceNode[] = []
            // The app's clicks (#212), on this clock and into this play's volume, each a little
            // before its time; the library's tick for those left when its function fails.
            const feed = clickSound
                ? feedClicks(events, {
                      sound: clickSound,
                      context: ctx,
                      destination: gain,
                      start: () => start,
                      ahead: CLICK_AHEAD,
                      tick: (e, time) => sources.push(lightTick(ctx, gain, e, time)),
                      timers: win
                  })
                : null
            const made = events.flatMap((e, i) => {
                if (feed && e.kind === 'click') return []
                if (e.kind)
                    return [
                        percussive(ctx, gain, e, start, sound, (c, m) =>
                            stringBuffer(c, m, 0, tone)
                        )
                    ]
                const touch = touches[i]!
                const at = start + e.time
                const end = at + e.duration
                const release = releaseOf(sound, e.duration)
                // Each note fades out after its end, so it doesn't stop dead (or click).
                const env = ctx.createGain()
                env.connect(gain)
                // Velocity scales the note's level (100, the default, is the level as computed).
                const level =
                    (e.velocity === undefined || !Number.isFinite(e.velocity)
                        ? 1
                        : Math.min(127, Math.max(0, e.velocity)) / 100) * touch.level
                let source: AudioScheduledSourceNode
                if (sound === 'guitar') {
                    const buffer = ctx.createBufferSource()
                    buffer.buffer = stringBuffer(ctx, e.midi, touch.pluck, tone)
                    buffer.playbackRate.value = Math.pow(2, touch.cents / 1200)
                    source = buffer
                    env.gain.setValueAtTime(level, at)
                    env.gain.setValueAtTime(level, end)
                } else {
                    // A struck tone: a quick attack, then a decay, as a piano string.
                    const osc = ctx.createOscillator()
                    osc.setPeriodicWave(pianoWave(ctx))
                    osc.frequency.value = frequency(e.midi)
                    osc.detune.value = touch.cents
                    source = osc
                    env.gain.setValueAtTime(0, at)
                    env.gain.linearRampToValueAtTime(0.35 * level, at + 0.005)
                    // The string decays at its own pace, whatever the note's length.
                    env.gain.setTargetAtTime(0, at + 0.005, pianoDecay(e.midi) * touch.decay)
                }
                // The release: about 98% gone at its end.
                env.gain.setTargetAtTime(0, Math.max(at + 0.006, end), release / 4)
                source.connect(env)
                source.start(at)
                source.stop(Math.max(at + 0.006, end) + release)
                return [source]
            })
            sources.push(...made)
            feed?.pump()
            const finish = () => letGo()
            let stopped = false
            let heard: ReturnType<typeof win.setTimeout> | undefined
            // The first note sounds at `start` on the audio clock, which only runs once the context
            // has resumed; plus the time the sound takes to reach the speakers.
            const announce = () => {
                if (stopped) return
                onScheduled?.()
                if (!onStart) return
                const latency = Number.isFinite(ctx.outputLatency) ? ctx.outputLatency : 0
                heard = win.setTimeout(
                    () => {
                        if (!stopped) onStart()
                    },
                    Math.max(0, start - ctx.currentTime + latency) * 1000
                )
            }
            if (onStart || onScheduled) void Promise.resolve(resumed).then(announce, announce)
            // The notes are over at their end (a loop starts again then); their releases still
            // ring a little while, then the sound is let go (the app's last click too).
            const timer = win.setTimeout(() => onEnd?.(), (lengthOf(events) + 0.15) * 1000)
            const tails = events.reduce(
                (end, e) => Math.max(end, e.time + e.duration + releaseOf(sound, e.duration)),
                feed ? feed.last + CLICK_TAIL : 0
            )
            let cleanup = win.setTimeout(finish, (tails + 0.15) * 1000)
            return {
                stop() {
                    if (stopped) return
                    stopped = true
                    feed?.stop()
                    win.clearTimeout(timer)
                    win.clearTimeout(heard)
                    win.clearTimeout(cleanup)
                    // A quick fade, not a click.
                    const now = ctx.currentTime
                    gain.gain.setTargetAtTime(0, now, 0.01)
                    for (const s of sources) {
                        try {
                            s.stop(now + 0.05)
                        } catch {
                            // Already stopped.
                        }
                    }
                    cleanup = win.setTimeout(finish, 80)
                },
                setVolume(next) {
                    if (stopped || !Number.isFinite(next)) return
                    // A short glide (no click), from now, for the notes that sound and those to come.
                    gain.gain.setTargetAtTime(
                        Math.min(1, Math.max(0, next)),
                        ctx.currentTime,
                        0.015
                    )
                }
            }
        }
    }
}
