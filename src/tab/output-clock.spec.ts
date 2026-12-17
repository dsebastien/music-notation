import { describe, expect, it } from 'bun:test'
import * as alphaTab from '@coderline/alphatab'
import { appClicks, CLICK_LEAD, outputClock, START_WAIT } from './output-clock.js'
import { soundfontPlayer } from './index.js'
import type { NoteEvent } from '../playback/player.js'
import type { Click } from '../playback/click.js'

const wait = (ms = 0) => new Promise((r) => setTimeout(r, ms))

/** alphaTab's output as the clock reads it: a context, its silent source, its worklet node. */
function fakeOutput() {
    const listeners = new Set<(e: MessageEvent) => void>()
    const gains: { gain: { value: number; target: number[] }; to: unknown[]; cut: boolean }[] = []
    const ctx = {
        currentTime: 5,
        sampleRate: 48000,
        outputLatency: 0.02,
        createGain() {
            const made = {
                gain: {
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
                },
                disconnect() {
                    made.cut = true
                }
            }
            gains.push(made)
            return made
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
    const report = (samples: number) => {
        for (const f of [...listeners])
            f({ data: { cmd: 'alphaSynth.output.samplesPlayed', samples } } as MessageEvent)
    }
    return { ctx, output, worklet, listeners, report, gains }
}

describe('the start of a one-time play on the page clock (#212)', () => {
    it('is the earliest report less the frames played, read from the new node', () => {
        const { ctx, output, report, listeners } = fakeOutput()
        const clock = outputClock(() => ({ output }))
        const got: number[] = []
        const entry = {} as AudioNode
        clock.next((c, e, start) => {
            expect(c).toBe(ctx as never)
            expect(e).toBe(entry)
            got.push(start)
        })
        clock.connected(entry)
        expect(listeners.size).toBe(1)
        // 512 frames played at 5.0167 (late by a few ms), then 1024 at 5.0213.
        ctx.currentTime = 5.0167
        report(512)
        expect(got).toEqual([])
        ctx.currentTime = 5.0213
        report(512)
        expect(got).toHaveLength(1)
        expect(got[0]).toBeCloseTo(5.0213 - 1024 / 48000, 6)
        expect(listeners.size).toBe(0)
    })

    it('ignores a node it has seen, a play no one waits for, and other messages', () => {
        const { output, report, listeners } = fakeOutput()
        const clock = outputClock(() => ({ output }))
        clock.connected({} as AudioNode)
        expect(listeners.size).toBe(0)
        const got: number[] = []
        const cancel = clock.next((_c, _e, start) => got.push(start))
        clock.connected({} as AudioNode)
        for (const f of listeners) f({ data: { cmd: 'other' } } as MessageEvent)
        cancel()
        report(512)
        report(512)
        expect(got).toEqual([])
        // The same node again: not a new play.
        clock.next((_c, _e, start) => got.push(start))
        clock.connected({} as AudioNode)
        expect(listeners.size).toBe(0)
    })
})

const events: NoteEvent[] = [
    { midi: 88, time: 0, duration: 0.05, velocity: 115, kind: 'click', countIn: true },
    { midi: 84, time: 0.5, duration: 0.05, velocity: 95, kind: 'click', countIn: true },
    { midi: 60, time: 1, duration: 1 }
]

describe("the app's clicks of a play through alphaTab (#212)", () => {
    it('are handed at the start plus the lead, into a node of their own, cut at stop', async () => {
        const { output, report, gains, ctx } = fakeOutput()
        const clock = outputClock(() => ({ output }))
        const got: Click[] = []
        const clicks = appClicks(clock, events, (c) => got.push(c), CLICK_LEAD, 0.7)
        let heard = -1
        clicks.heard = (delay) => (heard = delay)
        const entry = {} as AudioNode
        clock.connected(entry)
        ctx.currentTime = 5.012
        report(480)
        report(480)
        const start = 5.012 - 960 / 48000
        expect(got.map((c) => [c.kind, c.time])).toEqual([
            ['count', start + CLICK_LEAD],
            ['count', start + CLICK_LEAD + 0.5]
        ])
        expect(gains[0]!.to).toEqual([entry])
        expect(gains[0]!.gain.value).toBe(0.7)
        expect(got[0]!.destination).toBe(gains[0] as never)
        // Heard after the lead and the output's latency.
        expect(heard).toBeCloseTo(start + CLICK_LEAD - 5.012 + 0.02, 6)
        clicks.setVolume(0.3)
        clicks.stop()
        expect(gains[0]!.gain.target).toEqual([0.3, 0])
        await wait(100)
        expect(gains[0]!.cut).toBe(true)
    })

    it("go back to the library's when the start comes too late or the function throws", () => {
        const late = fakeOutput()
        const clock = outputClock(() => ({ output: late.output }))
        let failed = 0
        const clicks = appClicks(clock, events, () => {}, CLICK_LEAD, 1)
        clicks.failed = () => failed++
        clock.connected({} as AudioNode)
        // Reported 60 ms after the start: the first click (at 50 ms) has passed.
        late.ctx.currentTime = 5.06
        late.report(1440)
        late.report(1440)
        expect(failed).toBe(1)
        expect(late.gains).toHaveLength(0)

        const broken = fakeOutput()
        const again = outputClock(() => ({ output: broken.output }))
        const throwing = appClicks(
            again,
            events,
            () => {
                throw new Error('broken')
            },
            CLICK_LEAD,
            1
        )
        throwing.failed = () => failed++
        again.connected({} as AudioNode)
        broken.report(480)
        broken.report(480)
        expect(failed).toBe(2)
        expect(broken.gains[0]!.gain.target).toEqual([0])
    })

    it(`go back to the library's when no start comes within ${START_WAIT} ms`, async () => {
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

    it('silences its clicks and plays the song after the lead; without it, as before', () => {
        const { api, volumes, played } = fakeApi()
        const { output } = fakeOutput()
        const player = soundfontPlayer(
            alphaTab,
            () => api as never,
            outputClock(() => ({ output }))
        )
        player.play(events, { sound: 'guitar', volume: 1, clickSound: () => {} }).stop()
        expect(volumes).toEqual([[9, 0]])
        expect(noteTicks(played())).toEqual([
            [9, 0.05],
            [9, 0.55],
            [0, 1.05]
        ])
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
