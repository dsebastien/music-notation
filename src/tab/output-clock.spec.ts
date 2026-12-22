import { afterEach, beforeEach, describe, expect, it, setSystemTime } from 'bun:test'
import * as alphaTab from '@coderline/alphatab'
import {
    ALPHATAB_AHEAD,
    appClicks,
    CLICK_LEAD,
    outputClock,
    START_WAIT,
    START_WINDOW,
    startEstimate,
    type OutputWatch
} from './output-clock.js'
import { soundfontPlayer } from './index.js'
import type { NoteEvent } from '../playback/player.js'
import { CLICK_TAIL, withClickSound, type Click } from '../playback/click.js'
import { runProgression } from '../playback/progression.js'

const wait = (ms = 0) => new Promise((r) => setTimeout(r, ms))

/** console.error, caught for the test. */
let logged: unknown[][] = []
const realError = console.error
beforeEach(() => {
    logged = []
    console.error = (...args: unknown[]) => logged.push(args)
})
afterEach(() => {
    console.error = realError
})

const SR = 48000

/**
 * alphaTab's output as the clock reads it: a context, its silent source, its worklet node. The
 * context keeps the gains made and the oscillators started (the light tick).
 */
function fakeOutput() {
    const listeners = new Set<(e: MessageEvent) => void>()
    const gains: { gain: { value: number; target: number[] }; to: unknown[]; cut: boolean }[] = []
    const ticks: number[] = []
    const param = () => ({
        value: 0,
        setValueAtTime() {},
        linearRampToValueAtTime() {},
        exponentialRampToValueAtTime() {}
    })
    const ctx = {
        currentTime: 5,
        sampleRate: SR,
        outputLatency: 0.02,
        createGain() {
            const made = {
                gain: {
                    ...param(),
                    value: 1,
                    target: [] as number[],
                    setTargetAtTime(v: number) {
                        made.gain.target.push(v)
                    }
                },
                to: [] as unknown[],
                cut: false,
                context: ctx,
                connect(node: unknown) {
                    made.to.push(node)
                    return node
                },
                disconnect() {
                    made.cut = true
                }
            }
            gains.push(made)
            return made
        },
        createOscillator() {
            return {
                type: 'sine',
                frequency: param(),
                connect() {},
                start(at: number) {
                    ticks.push(at)
                },
                stop() {}
            }
        }
    }
    const worklet = {
        connect() {},
        disconnect() {},
        port: {
            addEventListener: (_t: string, f: (e: MessageEvent) => void) => listeners.add(f),
            removeEventListener: (_t: string, f: (e: MessageEvent) => void) => listeners.delete(f)
        }
    }
    const output = { context: ctx, source: { start() {}, connect() {} }, worklet }
    /** A report of `samples` frames played, read at `at` on the context's clock. */
    const report = (samples: number, at?: number) => {
        if (at !== undefined) ctx.currentTime = at
        for (const f of [...listeners])
            f({ data: { cmd: 'alphaSynth.output.samplesPlayed', samples } } as MessageEvent)
    }
    return { ctx, output, worklet, listeners, report, gains, ticks }
}

/** 512 frames, the size of a report, in seconds. */
const Q = 512 / SR

describe('the start of a one-time play, from its reports (#212)', () => {
    it('needs two reports from two audio callbacks that agree; the earliest of them', () => {
        const e = startEstimate()
        // The song started at 10. On time: read a few ms after their frames were played.
        e.add(10 + Q + 0.002, 512, SR)
        expect(e.start).toBeNull()
        e.add(10 + 2 * Q + 0.0005, 1024, SR)
        expect(e.start).toBeCloseTo(10.0005, 6)
        e.add(10 + 3 * Q + 0.003, 1536, SR)
        expect(e.start).toBeCloseTo(10.0005, 6)
    })

    it('never takes reports read together after a busy main thread, and corrects a late start', () => {
        const e = startEstimate()
        // Blocked 100 ms: the first eight reports are read at once, at 10.11.
        for (let i = 1; i <= 8; i++) e.add(10.11, 512 * i, SR)
        expect(e.start).toBeNull()
        // Then on time: the true start (10) is found, not the blocked one.
        e.add(10 + 9 * Q + 0.001, 512 * 9, SR)
        e.add(10 + 10 * Q + 0.001, 512 * 10, SR)
        expect(e.start).toBeCloseTo(10.001, 6)
    })

    it('never takes two reports read in the same audio callback, even when they agree', () => {
        const e = startEstimate()
        // Read at the same moment (one callback), their starts 1.8 ms apart: no confirmation.
        e.add(10.05, 512, SR)
        e.add(10.05, 600, SR)
        expect(e.start).toBeNull()
        // A report from another callback, 10.7 ms later, agrees: confirmed.
        e.add(10.05 + Q, 1024, SR)
        expect(e.start).toBeCloseTo(10.05 - 600 / SR, 6)
    })

    it('a late report only makes the start later: the earliest of the window stays', () => {
        const e = startEstimate()
        e.add(10 + Q, 512, SR)
        e.add(10 + 2 * Q, 1024, SR)
        expect(e.start).toBeCloseTo(10, 6)
        // Two reports 40 ms late (they agree with each other): the start stays at 10.
        e.add(10 + 3 * Q + 0.04, 1536, SR)
        e.add(10 + 4 * Q + 0.04, 2048, SR)
        expect(e.start).toBeCloseTo(10, 6)
    })

    it(`moves later after a gap in the output, once the reports before it are ${START_WINDOW * 1000} ms old`, () => {
        const e = startEstimate()
        let frames = 0
        // Report n is read as its frames end: 10 + n × Q (plus the gap once there is one).
        const add = (gap: number) => {
            frames += 512
            e.add(10 + gap + (frames / 512) * Q, frames, SR)
        }
        while (frames < 512 * 48) add(0)
        expect(e.start).toBeCloseTo(10, 6)
        // The output ran dry for 30 ms: from now on the frames are 30 ms behind the clock.
        const half = frames + 512 * Math.floor(START_WINDOW / Q / 2)
        while (frames < half) add(0.03)
        expect(e.start).toBeCloseTo(10, 6)
        const past = frames + 512 * Math.ceil(START_WINDOW / Q + 2)
        while (frames < past) add(0.03)
        expect(e.start).toBeCloseTo(10.03, 6)
    })
})

describe("the output's clock (#212)", () => {
    const watcher = () => {
        const reports: [number, number][] = []
        const connected: unknown[] = []
        const watch: OutputWatch = {
            connected: (ctx, entry) => connected.push([ctx, entry]),
            report: (at, frames) => reports.push([at, frames])
        }
        return { watch, reports, connected }
    }

    it("gives the new node's reports for the whole play, frames added up, until cancelled", () => {
        const { ctx, output, report, listeners } = fakeOutput()
        const clock = outputClock(() => ({ output }))
        const { watch, reports, connected } = watcher()
        const entry = {} as AudioNode
        const cancel = clock.next(watch)
        clock.connected(entry)
        expect(connected).toEqual([[ctx, entry]])
        expect(listeners.size).toBe(1)
        for (let i = 1; i <= 30; i++) report(512, 5 + i * Q)
        expect(reports).toHaveLength(30)
        expect(reports[29]![1]).toBe(512 * 30)
        cancel()
        expect(listeners.size).toBe(0)
    })

    it('ignores a node it has seen, a play no one watches, and other messages', () => {
        const { output, report, listeners } = fakeOutput()
        const clock = outputClock(() => ({ output }))
        clock.connected({} as AudioNode)
        expect(listeners.size).toBe(0)
        const { watch, reports } = watcher()
        const cancel = clock.next(watch)
        clock.connected({} as AudioNode)
        for (const f of listeners) f({ data: { cmd: 'other' } } as MessageEvent)
        cancel()
        report(512)
        expect(reports).toEqual([])
        // The same node again: not a new play.
        clock.next(watcher().watch)
        clock.connected({} as AudioNode)
        expect(listeners.size).toBe(0)
    })

    it("an older play's cancel leaves the newer play's listening", () => {
        const one = fakeOutput()
        let output = one.output
        const clock = outputClock(() => ({ output }))
        const first = watcher()
        const cancelFirst = clock.next(first.watch)
        clock.connected({} as AudioNode)
        const two = fakeOutput()
        output = two.output
        const second = watcher()
        clock.next(second.watch)
        clock.connected({} as AudioNode)
        cancelFirst()
        two.report(512)
        expect(second.reports).toHaveLength(1)
    })
})

const events: NoteEvent[] = [
    { midi: 88, time: 0, duration: 0.05, velocity: 115, kind: 'click', countIn: true },
    { midi: 84, time: 0.5, duration: 0.05, velocity: 95, kind: 'click', countIn: true },
    { midi: 60, time: 1, duration: 1 }
]

/** Reports on time from a song that started at `start`, read 1 ms after their frames. */
const onTime = (o: ReturnType<typeof fakeOutput>, start: number, from: number, to: number) => {
    for (let i = from; i <= to; i++) o.report(512, start + i * Q + 0.001)
}

describe("the app's clicks of a play through alphaTab (#212)", () => {
    it('are handed a short time before their time, at the start plus the lead, into a node of their own', () => {
        const o = fakeOutput()
        const clock = outputClock(() => ({ output: o.output }))
        const got: Click[] = []
        const clicks = appClicks(clock, events, (c) => void got.push(c), CLICK_LEAD, 0.7)
        let heard = -1
        clicks.heard = (delay) => (heard = delay)
        const entry = {} as AudioNode
        clock.connected(entry)
        const start = 5.003
        onTime(o, start, 1, 2)
        // The first click (start + lead) is within ALPHATAB_AHEAD: handed; the second isn't.
        expect(got.map((c) => [c.kind, c.time])).toEqual([['count', start + 0.001 + CLICK_LEAD]])
        expect(o.gains[0]!.to).toEqual([entry])
        expect(o.gains[0]!.gain.value).toBe(0.7)
        expect(got[0]!.destination).toBe(o.gains[0] as never)
        // Heard after the lead and the output's latency.
        expect(heard).toBeCloseTo(start + 0.001 + CLICK_LEAD - o.ctx.currentTime + 0.02, 6)
        // The second click is handed once its time is ALPHATAB_AHEAD away.
        const second = Math.ceil((0.5 + CLICK_LEAD - ALPHATAB_AHEAD) / Q)
        onTime(o, start, 3, second - 1)
        expect(got).toHaveLength(1)
        onTime(o, start, second, second)
        expect(got).toHaveLength(2)
        expect(got[1]!.time).toBeCloseTo(start + 0.001 + 0.55, 9)
        clicks.setVolume(0.3)
        clicks.stop()
        expect(o.gains[0]!.gain.target).toEqual([0.3, 0])
    })

    it("a player that is destroyed: the clicks end at once, with no timer on the context's clock", async () => {
        const o = fakeOutput()
        const clock = outputClock(() => ({ output: o.output }))
        const got: Click[] = []
        const clicks = appClicks(clock, events, (c) => void got.push(c), CLICK_LEAD, 1)
        let failed = 0
        clicks.failed = () => failed++
        clock.connected({} as AudioNode)
        onTime(o, 5, 1, 2)
        expect(got).toHaveLength(1)
        clock.release()
        // Cut at once (its context closes), and no longer listening.
        expect(o.gains[0]!.cut).toBe(true)
        expect(o.listeners.size).toBe(0)
        // The clock of a closed context stands still: a timer that waits for a click never ends.
        o.ctx.currentTime = 5 + 0.55
        await wait(500)
        expect(got).toHaveLength(1)
        expect(failed).toBe(0)
    })

    it('a player that is destroyed before its output is known: nothing waits for a first report', async () => {
        const clock = outputClock(() => null)
        const clicks = appClicks(clock, events, () => {}, CLICK_LEAD, 1)
        let failed = 0
        clicks.failed = () => failed++
        clock.release()
        await wait(START_WAIT + 50)
        expect(failed).toBe(0)
    })

    it('a first report read late (the page was busy) is corrected before the clicks are handed', () => {
        const o = fakeOutput()
        const clock = outputClock(() => ({ output: o.output }))
        const got: number[] = []
        const lateEvents: NoteEvent[] = [
            { midi: 88, time: 0.4, duration: 0.05, kind: 'click' },
            { midi: 84, time: 0.9, duration: 0.05, kind: 'click' }
        ]
        appClicks(clock, lateEvents, (c) => void got.push(c.time), CLICK_LEAD, 1)
        clock.connected({} as AudioNode)
        // Blocked 100 ms: the first nine reports read at once, at 5.1; then on time.
        for (let i = 1; i <= 9; i++) o.report(512, 5.1)
        expect(got).toEqual([])
        onTime(o, 5, 10, 40)
        expect(got.map((t) => Math.round((t - 5) * 1000))).toEqual([451])
    })

    it("too late for the first click: that click left out, the app's for the rest of the pass", () => {
        const o = fakeOutput()
        const clock = outputClock(() => ({ output: o.output }))
        const got: number[] = []
        const clicks = appClicks(clock, events, (c) => void got.push(c.time), CLICK_LEAD, 1)
        let failed = 0
        clicks.failed = () => failed++
        clock.connected({} as AudioNode)
        // Blocked 150 ms from the start: the first click (50 ms) passed before any report.
        for (let i = 1; i <= 14; i++) o.report(512, 5.15)
        onTime(o, 5, 15, 16)
        expect(got).toEqual([])
        expect(failed).toBe(0)
        onTime(o, 5, 17, 60)
        // The second click (at 0.55 s) is the app's, at its time; the first one is gone.
        expect(got.map((t) => Math.round((t - 5) * 1000))).toEqual([551])
        expect(o.ticks).toEqual([])
    })

    it('a function that throws: the clicks given stay, the rest are light ticks at their times, none twice', () => {
        const o = fakeOutput()
        const clock = outputClock(() => ({ output: o.output }))
        const many: NoteEvent[] = [0, 0.1, 0.2, 0.3].map((time) => ({
            midi: 84,
            time,
            duration: 0.05,
            kind: 'click' as const
        }))
        const got: number[] = []
        let calls = 0
        appClicks(
            clock,
            many,
            (c) => {
                if (++calls === 3) throw new Error('broken')
                got.push(c.time)
            },
            CLICK_LEAD,
            1
        )
        clock.connected({} as AudioNode)
        onTime(o, 5, 1, 40)
        const ms = (ts: number[]) => ts.map((t) => Math.round((t - 5) * 1000))
        expect(ms(got)).toEqual([51, 151])
        expect(ms(o.ticks)).toEqual([251, 351])
        // The node is not cut: the clicks given still sound.
        expect(o.gains[0]!.cut).toBe(false)
        expect(o.gains[0]!.gain.target).toEqual([])
        expect(logged).toHaveLength(1)
    })

    it('a promise that rejects: caught, logged once, light ticks for its click and the clicks not handed yet', async () => {
        const o = fakeOutput()
        const clock = outputClock(() => ({ output: o.output }))
        const got: number[] = []
        appClicks(
            clock,
            events,
            async (c) => {
                got.push(c.time)
                await Promise.resolve()
                throw new Error('async broken')
            },
            CLICK_LEAD,
            1
        )
        clock.connected({} as AudioNode)
        onTime(o, 5, 1, 2)
        await wait(5)
        onTime(o, 5, 3, 60)
        expect(got).toHaveLength(1)
        // The first click rejected before its time (it didn't sound): the light tick plays it.
        expect(o.ticks.map((t) => Math.round((t - 5) * 1000))).toEqual([51, 551])
        expect(logged).toHaveLength(1)
    })

    it(`cuts its node once the last click has rung (${CLICK_TAIL * 1000} ms after it)`, async () => {
        const o = fakeOutput()
        const clock = outputClock(() => ({ output: o.output }))
        const short: NoteEvent[] = [{ midi: 88, time: 0, duration: 0.05, kind: 'click' }]
        appClicks(clock, short, () => {}, CLICK_LEAD, 1)
        clock.connected({} as AudioNode)
        onTime(o, 5, 1, 2)
        await wait((CLICK_LEAD + CLICK_TAIL) * 1000 - 100)
        expect(o.gains[0]!.cut).toBe(false)
        await wait(250)
        expect(o.gains[0]!.gain.target).toEqual([0])
        expect(o.gains[0]!.cut).toBe(true)
    })

    it('cuts its node at the end the moved start gives, after a gap in the output', async () => {
        const o = fakeOutput()
        const clock = outputClock(() => ({ output: o.output }))
        const one: NoteEvent[] = [{ midi: 88, time: 0.6, duration: 0.05, kind: 'click' }]
        appClicks(clock, one, () => {}, CLICK_LEAD, 1)
        clock.connected({} as AudioNode)
        // Started at 5.001: the node would be cut 0.6 + lead + tail after it, about 1.13 s from now.
        onTime(o, 5, 1, 2)
        await wait(800)
        // alphaTab's output ran dry 800 ms (the page was blocked): the reports after the gap
        // move the start to 5.801, and the end of the pass with it.
        onTime(o, 5.8, 3, 30)
        await wait(500)
        expect(o.gains[0]!.gain.target).toEqual([])
        await wait(850)
        expect(o.gains[0]!.gain.target).toEqual([0])
    })

    it(`go back to the library's in the song when no report comes within ${START_WAIT} ms`, async () => {
        const { output } = fakeOutput()
        const clicks = appClicks(
            outputClock(() => ({ output })),
            events,
            () => {},
            0.05,
            1
        )
        let failed = false
        let heard = -1
        clicks.failed = () => (failed = true)
        clicks.heard = (delay) => (heard = delay)
        await wait(START_WAIT + 50)
        expect(failed).toBe(true)
        expect(heard).toBe(0)
    })
})

describe("the soundfont player with the app's click (#212)", () => {
    type Midi = { tracks: { events: { tick: number; channel?: number }[] }[]; division: number }
    const fakeApi = () => {
        const volumes: [number, number][] = []
        let played: Midi | null = null
        const api = {
            masterVolume: 1,
            playbackSpeed: 1,
            player: {
                playOneTimeMidiFile: (midi: Midi) => (played = midi),
                setChannelVolume: (channel: number, volume: number) =>
                    volumes.push([channel, volume]),
                stop() {}
            }
        }
        return { api, volumes, played: () => played! }
    }
    const noteTicks = (midi: Midi) =>
        midi.tracks
            .flatMap((t) => t.events)
            .filter((e) => e.constructor.name === 'NoteOnEvent')
            .map((e) => [e.channel, e.tick / midi.division])

    for (const countIn of [false, true])
        for (const passes of [2, 3])
            it(`keeps ${passes} passes of a loop a pass apart, ${countIn ? 'after' : 'without'} a count-in`, () => {
                const T0 = Date.UTC(2026, 11, 18)
                setSystemTime(new Date(T0))
                // Timers on a clock the test moves (the passes' own timers).
                let now = T0
                let id = 0
                const due = new Map<number, { at: number; fn: () => void }>()
                const timers = {
                    setTimeout: (fn: () => void, ms = 0) => {
                        due.set(++id, { at: now + ms, fn })
                        return id
                    },
                    clearTimeout: (t?: number) => {
                        if (t !== undefined) due.delete(t)
                    }
                } as unknown as Pick<Window, 'setTimeout' | 'clearTimeout'>
                const played: { at: number; midi: Midi }[] = []
                const { api } = fakeApi()
                api.player.playOneTimeMidiFile = (midi: Midi) => {
                    played.push({ at: now - T0, midi })
                    return midi
                }
                const { output } = fakeOutput()
                const player = withClickSound(
                    soundfontPlayer(
                        alphaTab,
                        () => api as never,
                        outputClock(() => ({ output }))
                    ),
                    () => {}
                )
                // Count-in clicks on the first pass only, no click after: the passes after the
                // first have no click at all.
                const handle = runProgression(
                    [{ chord: 'C', pitches: [48] }],
                    { beatsPerBar: 4, beatUnit: 4, strum: 'bar', pattern: null },
                    () => player,
                    () => ({
                        bpm: 60,
                        loop: true,
                        countIn,
                        click: false,
                        sound: 'piano',
                        volume: 1
                    }),
                    timers
                )
                while (played.length < passes) {
                    const next = [...due.entries()].sort((a, b) => a[1].at - b[1].at)[0]!
                    due.delete(next[0])
                    now = next[1].at
                    setSystemTime(new Date(now))
                    next[1].fn()
                }
                handle.stop()
                setSystemTime()
                // When each pass's chord sounds: its play call plus its place in the song.
                const chords = played.map(({ at, midi }) => {
                    const notes = noteTicks(midi).filter(([channel]) => channel === 0)
                    return Math.round(at + notes[0]![1]! * 1000)
                })
                const gaps = chords.slice(1).map((t, i) => t - chords[i]!)
                // A bar (4 s at 60) apart, the 50 ms lead on every pass.
                expect(gaps).toEqual(Array.from({ length: passes - 1 }, () => 4000))
                expect(chords[0]).toBe((countIn ? 4000 : 0) + CLICK_LEAD * 1000)
            })

    it('silences its clicks and plays every pass after the lead, clicks or not; without it, as before', () => {
        const { api, volumes, played } = fakeApi()
        const { output } = fakeOutput()
        const player = soundfontPlayer(
            alphaTab,
            () => api as never,
            outputClock(() => ({ output }))
        )
        let scheduled = 0
        player
            .play(events, {
                sound: 'guitar',
                volume: 1,
                clickSound: () => {},
                onScheduled: () => scheduled++
            })
            .stop()
        expect(scheduled).toBe(1)
        expect(volumes).toEqual([[9, 0]])
        expect(noteTicks(played())).toEqual([
            [9, 0.05],
            [9, 0.55],
            [0, 1.05]
        ])
        // A pass without clicks (after the count-in): the same lead.
        player.play([events[2]!], { sound: 'guitar', volume: 1, clickSound: () => {} }).stop()
        expect(noteTicks(played())).toEqual([[0, 1.05]])
        player.play(events, { sound: 'guitar', volume: 1 }).stop()
        expect(volumes).toEqual([
            [9, 0],
            [9, 1]
        ])
        expect(noteTicks(played())).toEqual([
            [9, 0],
            [9, 0.5],
            [0, 1]
        ])
        // Without a clock (another host), the library's click: nothing changes.
        const bare = fakeApi()
        soundfontPlayer(alphaTab, () => bare.api as never)
            .play(events, { sound: 'guitar', volume: 1, clickSound: () => {} })
            .stop()
        expect(bare.volumes).toEqual([])
        expect(noteTicks(bare.played())[0]).toEqual([9, 0])
    })
})
