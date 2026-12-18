import { afterEach, beforeEach, describe, expect, it } from 'bun:test'
import {
    CLICK_AHEAD,
    CLICK_LATE,
    CLICK_TAIL,
    clickKindOf,
    clickLevelOf,
    feedClicks,
    withClickSound,
    type Click,
    type ClickSound
} from './click.js'
import { lightPlayer, type NoteEvent, type NotePlayer } from './player.js'
import { strumEvents } from '../strum/play.js'
import { parseStrum } from '../strum/pattern.js'
import { scoreOf } from '../strum/play.js'
import { pickingEvents, pickingScore } from '../picking/play.js'
import { parsePicking } from '../picking/pattern.js'
import { progressionEvents } from './progression.js'
import { barPlayer } from './strum-bar.js'
import { renderBlock } from '../render/render-block.js'

/**
 * Timers on a clock the test moves, and an audio context on it: `currentTime` starts at 2 and
 * moves with `advance`. The context keeps the oscillators started and the gains made.
 */
function fakeWindow() {
    const started: { at: number; frequency: number }[] = []
    const gains: { node: { disconnected: boolean }; peaks: number[] }[] = []
    let now = 0
    let id = 0
    const timers = new Map<number, { at: number; fn: () => void }>()
    const param = (value = 1, peaks?: number[]) => ({
        value,
        setValueAtTime() {},
        linearRampToValueAtTime(v: number) {
            peaks?.push(v)
        },
        exponentialRampToValueAtTime() {},
        setTargetAtTime() {}
    })
    const node = () => ({ connect() {}, disconnect() {} })
    class FakeContext {
        get currentTime() {
            return 2 + now / 1000
        }
        sampleRate = 8000
        outputLatency = 0
        destination = node()
        resume = () => Promise.resolve()
        createGain() {
            const peaks: number[] = []
            const made = {
                connect() {},
                disconnected: false,
                disconnect() {
                    made.disconnected = true
                },
                gain: param(1, peaks)
            }
            gains.push({ node: made, peaks })
            return made
        }
        createBuffer(_c: number, length: number) {
            return { getChannelData: () => new Float32Array(length) }
        }
        createBufferSource() {
            return { ...node(), buffer: null, playbackRate: param(), start() {}, stop() {} }
        }
        createOscillator() {
            const osc = {
                ...node(),
                type: 'sine',
                frequency: param(440),
                detune: param(0),
                setPeriodicWave() {},
                start(at: number) {
                    started.push({ at, frequency: osc.frequency.value })
                },
                stop() {}
            }
            return osc
        }
        createPeriodicWave() {
            return {}
        }
        createBiquadFilter() {
            return { ...node(), type: 'lowpass', frequency: param(), Q: param() }
        }
        createConvolver() {
            return { ...node(), buffer: null }
        }
        createDynamicsCompressor() {
            return {
                ...node(),
                threshold: param(),
                knee: param(),
                ratio: param(),
                attack: param(),
                release: param()
            }
        }
        createWaveShaper() {
            return { ...node(), curve: null, oversample: 'none' }
        }
    }
    const win = {
        AudioContext: FakeContext,
        setTimeout: (fn: () => void, ms = 0) => {
            timers.set(++id, { at: now + ms, fn })
            return id
        },
        clearTimeout: (t?: number) => {
            if (t !== undefined) timers.delete(t)
        }
    } as unknown as Window
    /** Moves the clock `ms` on, running the timers due on the way. */
    const advance = (ms: number) => {
        const end = now + ms
        for (;;) {
            const due = [...timers.entries()]
                .filter(([, t]) => t.at <= end)
                .sort((a, b) => a[1].at - b[1].at)[0]
            if (!due) break
            timers.delete(due[0])
            now = Math.max(now, due[1].at)
            due[1].fn()
        }
        now = end
    }
    const context = new FakeContext() as unknown as BaseAudioContext
    return { win, started, gains, advance, context, pending: () => timers.size }
}

const count: NoteEvent[] = [
    { midi: 88, time: 0, duration: 0.05, velocity: 115, kind: 'click', countIn: true },
    { midi: 84, time: 0.5, duration: 0.05, velocity: 95, kind: 'click', countIn: true }
]
const bar: NoteEvent[] = [
    { midi: 88, time: 1, duration: 0.05, velocity: 92, kind: 'click' },
    { midi: 84, time: 1.5, duration: 0.05, velocity: 76, kind: 'click' },
    { midi: 81, time: 1.75, duration: 0.05, velocity: 62, kind: 'click' },
    { midi: 60, time: 1, duration: 0.5 }
]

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

const round = (n: number) => Math.round(n * 1000) / 1000

describe("the app's click (#212)", () => {
    it('says which click, and its level is the peak gain of the light tick', () => {
        expect([...count, ...bar.slice(0, 3)].map(clickKindOf)).toEqual([
            'count',
            'count',
            'accent',
            'beat',
            'sub'
        ])
        // 0.5 × velocity / 100: the light tick's peak, at most 0.635.
        expect(clickLevelOf(count[0]!)).toBeCloseTo(0.575)
        expect(clickLevelOf(bar[2]!)).toBeCloseTo(0.31)
        expect(clickLevelOf({ midi: 88, time: 0, duration: 0.05, kind: 'click' })).toBeCloseTo(0.5)
        expect(
            clickLevelOf({ midi: 88, time: 0, duration: 0.05, velocity: 200, kind: 'click' })
        ).toBeCloseTo(0.635)
    })

    it('hands each click in the order it sounds, a short time before it, at its time from the start', () => {
        const { win, advance, context } = fakeWindow()
        const got: Click[] = []
        const destination = {} as AudioNode
        const feed = feedClicks([...bar].reverse(), {
            sound: (c) => void got.push(c),
            context,
            destination,
            start: () => 2.5,
            ahead: 0.2,
            tick: () => {},
            timers: win
        })
        feed.pump()
        // Now 2: the first click (3.5) is more than 0.2 s away; it's handed at 3.3.
        expect(got).toEqual([])
        advance(1299)
        expect(got).toEqual([])
        advance(1)
        expect(got.map((c) => [c.kind, c.time])).toEqual([['accent', 3.5]])
        advance(1200)
        expect(got.map((c) => [c.kind, c.time])).toEqual([
            ['accent', 3.5],
            ['beat', 4],
            ['sub', 4.25]
        ])
        expect(got.every((c) => c.context === context && c.destination === destination)).toBe(true)
        expect([feed.first, feed.last]).toEqual([1, 1.75])
    })

    it('waits for a start, and hands each click at the start known when its turn comes', () => {
        const { win, advance, context } = fakeWindow()
        const got: number[] = []
        let start: number | null = null
        const feed = feedClicks(bar, {
            sound: (c) => void got.push(c.time),
            context,
            destination: {} as AudioNode,
            start: () => start,
            ahead: 0.15,
            tick: () => {},
            timers: win
        })
        feed.pump()
        advance(2000)
        expect(got).toEqual([])
        // Known now: 4.5 (the clock reads 4). A later report corrects it to 4.49.
        start = 4.5
        feed.pump()
        expect(got.map(round)).toEqual([])
        advance(1350)
        expect(got.map(round)).toEqual([5.5])
        start = 4.49
        feed.pump()
        advance(1000)
        expect(got.map(round)).toEqual([5.5, 5.99, 6.24])
    })

    it(`leaves out a click whose turn comes more than ${CLICK_LATE * 1000} ms after its time`, () => {
        const { win, advance, context } = fakeWindow()
        const got: number[] = []
        const ticks: number[] = []
        const feed = feedClicks(bar, {
            sound: (c) => void got.push(c.time),
            context,
            destination: {} as AudioNode,
            start: () => 2,
            ahead: 0.15,
            tick: (_e, time) => ticks.push(time),
            timers: win
        })
        // The page was busy: the first turn comes at 3.02 (the accent at 3 is 20 ms past).
        advance(1020)
        feed.pump()
        expect(got).toEqual([])
        advance(1000)
        expect(got).toEqual([3.5, 3.75])
        expect(ticks).toEqual([])
    })

    it("a function that throws: the library's tick for the clicks from there on, logged once", () => {
        const { win, advance, context } = fakeWindow()
        let calls = 0
        const ticks: number[] = []
        const feed = feedClicks(bar, {
            sound: () => {
                if (++calls === 2) throw new Error('broken')
            },
            context,
            destination: {} as AudioNode,
            start: () => 2,
            ahead: 5,
            tick: (_e, time) => ticks.push(time),
            timers: win
        })
        feed.pump()
        advance(10)
        expect(calls).toBe(2)
        expect(ticks).toEqual([3.5, 3.75])
        expect(feed.failed).toBe(true)
        expect(logged).toHaveLength(1)
    })

    it('an async function that rejects: caught, logged once, the clicks not handed yet get the tick', async () => {
        const { win, advance, context } = fakeWindow()
        const unhandled: unknown[] = []
        const onUnhandled = (e: unknown) => unhandled.push(e)
        process.on('unhandledRejection', onUnhandled)
        try {
            const got: number[] = []
            const ticks: number[] = []
            const feed = feedClicks([...count, ...bar], {
                sound: async (c) => {
                    got.push(c.time)
                    await Promise.resolve()
                    throw new Error('async broken')
                },
                context,
                destination: {} as AudioNode,
                start: () => 2,
                ahead: 0.6,
                tick: (_e, time) => ticks.push(time),
                timers: win
            })
            feed.pump()
            // Handed: the clicks within 0.6 s (2 and 2.5); their promises reject after.
            expect(got).toEqual([2, 2.5])
            await new Promise((r) => setTimeout(r, 10))
            expect(feed.failed).toBe(true)
            expect(logged).toHaveLength(1)
            // A rejected click didn't sound: the tick for the one still ahead (2.5; 2 is now).
            expect(ticks).toEqual([2.5])
            advance(2000)
            // The others are the library's, from the moment it failed.
            expect(got).toEqual([2, 2.5])
            expect(ticks).toEqual([2.5, 3, 3.5, 3.75])
            await new Promise((r) => setTimeout(r, 10))
            expect(unhandled).toEqual([])
        } finally {
            process.off('unhandledRejection', onUnhandled)
        }
    })

    it('an async function that rejects before it sounds: every click handed ahead gets the tick', async () => {
        const { win, advance, context } = fakeWindow()
        // 200 BPM: a count-in of four clicks and a bar of four, all handed 1 s ahead at the start.
        const fast: NoteEvent[] = Array.from({ length: 8 }, (_, i) => ({
            midi: i % 4 ? 84 : 88,
            time: i * 0.3,
            duration: 0.03,
            kind: 'click' as const,
            ...(i < 4 ? { countIn: true } : {})
        }))
        let calls = 0
        const ticks: number[] = []
        const feed = feedClicks(fast, {
            // A sample that does not load: nothing sounds, the promise rejects.
            sound: async () => {
                calls++
                await Promise.resolve()
                throw new Error('sample missing')
            },
            context,
            destination: {} as AudioNode,
            start: () => 2.05,
            ahead: CLICK_AHEAD,
            tick: (_e, time) => ticks.push(round(time)),
            timers: win
        })
        feed.pump()
        expect(calls).toBe(4)
        await new Promise((r) => setTimeout(r, 10))
        advance(3000)
        // No click silent, none twice; the app is not called again.
        expect(ticks).toEqual([2.05, 2.35, 2.65, 2.95, 3.25, 3.55, 3.85, 4.15])
        expect(calls).toBe(4)
        expect(logged).toHaveLength(1)
    })

    it('stays failed for the whole play: the next passes play the tick, the next Play tries again', async () => {
        const { win, advance, context } = fakeWindow()
        let calls = 0
        const sound: ClickSound = () => {
            calls++
            return Promise.reject(new Error('sample missing'))
        }
        const asked: ClickSound[] = []
        const inner: NotePlayer = {
            play(_events, options) {
                asked.push(options.clickSound!)
                return { stop() {} }
            }
        }
        const pass = (given: ClickSound, start: number) => {
            const ticks: number[] = []
            feedClicks(bar, {
                sound: given,
                context,
                destination: {} as AudioNode,
                start: () => start,
                ahead: 1,
                tick: (_e, time) => ticks.push(time),
                timers: win
            }).pump()
            return ticks
        }
        const play = withClickSound(inner, sound)
        play.play(bar, { sound: 'guitar', volume: 1 })
        play.play(bar, { sound: 'guitar', volume: 1 })
        // Pass 1: its first click handed (2 + 1 is 1 s away: start 1.85), its promise rejects.
        const first = pass(asked[0]!, 1.85)
        expect(calls).toBe(1)
        await new Promise((r) => setTimeout(r, 10))
        expect(first).toEqual([2.85])
        // Pass 2 of the same play: the app is not called, the library's tick plays.
        const second = pass(asked[1]!, 1.9)
        advance(3000)
        expect(calls).toBe(1)
        expect(second).toEqual([2.9, 3.4, 3.65])
        expect(logged).toHaveLength(1)
        // The next Play: the app's function again.
        withClickSound(inner, sound).play(bar, { sound: 'guitar', volume: 1 })
        pass(asked[2]!, 5)
        expect(calls).toBe(2)
    })

    it("fail() gives the clicks not handed yet to the library's tick, without a log", () => {
        const { win, context } = fakeWindow()
        const got: number[] = []
        const ticks: number[] = []
        const feed = feedClicks(bar, {
            sound: (c) => void got.push(c.time),
            context,
            destination: {} as AudioNode,
            start: () => 2,
            ahead: 5,
            tick: (_e, time) => ticks.push(time),
            timers: win
        })
        feed.fail()
        expect(got).toEqual([])
        expect(ticks).toEqual([3, 3.5, 3.75])
        expect(logged).toHaveLength(0)
    })

    it('withClickSound gives the function to every pass, with clicks or not', () => {
        const asked: (ClickSound | undefined)[] = []
        const inner: NotePlayer = {
            reportsStart: true,
            play(_events, options) {
                asked.push(options.clickSound)
                return { stop() {} }
            }
        }
        const sound: ClickSound = () => {}
        expect(withClickSound(inner, undefined)).toBe(inner)
        const wrapped = withClickSound(inner, sound)
        expect(wrapped.reportsStart).toBe(true)
        wrapped.play(bar, { sound: 'guitar', volume: 1 })
        wrapped.play([bar[3]!], { sound: 'guitar', volume: 1 })
        // One function for the play (it keeps its failed state), that calls the app's.
        expect(asked).toHaveLength(2)
        expect(asked[1]).toBe(asked[0])
        expect(typeof asked[0]).toBe('function')
    })
})

describe("the light synthesizer with the app's click (#212)", () => {
    it("plays no tick: the app gets each click at its time from 50 ms after the play call, into the play's volume", async () => {
        const { win, started, gains, advance } = fakeWindow()
        const got: Click[] = []
        let scheduled = 0
        lightPlayer(win, () => 0.5).play(bar, {
            sound: 'piano',
            volume: 0.6,
            effects: { dry: true },
            clickSound: (c) => void got.push(c),
            onScheduled: () => scheduled++
        })
        await Promise.resolve()
        expect(scheduled).toBe(1)
        // Only the piano note's oscillator: no tick.
        expect(started.map((s) => s.at)).toEqual([3.05])
        // Handed up to CLICK_AHEAD before their time.
        expect(got).toEqual([])
        advance((3.05 - CLICK_AHEAD - 2) * 1000 + 1)
        expect(got.map((c) => [c.kind, round(c.time)])).toEqual([['accent', 3.05]])
        advance(1000)
        expect(got.map((c) => [c.kind, round(c.time)])).toEqual([
            ['accent', 3.05],
            ['beat', 3.55],
            ['sub', 3.8]
        ])
        // The play's volume node: the first gain made.
        expect(got[0]!.destination).toBe(gains[0]!.node as unknown as AudioNode)
        expect(got[0]!.level).toBeCloseTo(0.46)
    })

    it("plays the library's tick from the click the app's function threw on", () => {
        const { win, started, advance } = fakeWindow()
        let calls = 0
        lightPlayer(win, () => 0.5).play(bar, {
            sound: 'piano',
            volume: 0.6,
            effects: { dry: true },
            clickSound: () => {
                if (++calls === 2) throw new Error('broken')
            }
        })
        advance(2000)
        expect(started.map((s) => [round(s.at), s.frequency])).toEqual([
            [3.05, expect.any(Number) as unknown as number],
            [3.55, 2100],
            [3.8, 1400]
        ])
        expect(logged).toHaveLength(1)
    })

    it('lets the play go once its last click has rung, not before', () => {
        const { win, gains, advance } = fakeWindow()
        lightPlayer(win, () => 0.5).play(bar, {
            sound: 'piano',
            volume: 0.6,
            effects: { dry: true },
            clickSound: () => {}
        })
        const play = gains[0]!.node
        // The last click at 1.75 s from the start: its node stays CLICK_TAIL after it.
        advance((1.75 + CLICK_TAIL) * 1000)
        expect(play.disconnected).toBe(false)
        advance(300)
        expect(play.disconnected).toBe(true)
    })

    it("without it, every click is the library's tick, as before", () => {
        const { win, started, gains } = fakeWindow()
        lightPlayer(win, () => 0.5).play([...count, ...bar], {
            sound: 'piano',
            volume: 0.6,
            effects: { dry: true }
        })
        expect(
            started.filter((s) => s.frequency >= 1400).map((s) => [round(s.at), s.frequency])
        ).toEqual([
            [2.05, 2800],
            [2.55, 2100],
            [3.05, 2800],
            [3.55, 2100],
            [3.8, 1400]
        ])
        // Each tick peaks at its click's level: the factor an app copies (0.5 × velocity / 100).
        const peaks = gains.slice(1).flatMap((g) => g.peaks)
        expect(peaks.slice(0, 2).map(round)).toEqual([0.575, 0.475])
    })
})

/** The clicks of a pass: time (ms), pitch, velocity, count-in. */
const clicksOf = (events: readonly NoteEvent[]) =>
    events
        .filter((e) => e.kind === 'click')
        .map((e) => [Math.round(e.time * 1000), e.midi, e.velocity, e.countIn ?? false])

describe("the library's own clicks stay as they were (#212)", () => {
    it('strumming pattern: a bar of count-in clicks', () => {
        const score = scoreOf(parseStrum('tempo: 120\nD D U D'), () => [40, 45, 50])
        expect(clicksOf(strumEvents(score, { bpm: 120, countIn: true }).events)).toEqual([
            [0, 88, 115, true],
            [500, 84, 95, true],
            [1000, 84, 95, true],
            [1500, 84, 95, true]
        ])
    })

    it('picking pattern: the count-in, then a click on each counted beat', () => {
        const score = pickingScore(parsePicking('time: 3/4\ntempo: 120\nchord: C\np i m a i m'))
        expect(
            clicksOf(pickingEvents(score, { bpm: 120, countIn: true, click: true }).events)
        ).toEqual([
            [0, 88, 115, true],
            [500, 84, 95, true],
            [1000, 84, 95, true],
            [1500, 88, 92, false],
            [2000, 84, 76, false],
            [2500, 84, 76, false]
        ])
    })

    it('progression in 6/8: the count-in on every eighth, the click on 1 and 4', () => {
        const events = progressionEvents([{ chord: 'C', pitches: [48, 52, 55] }], {
            bpm: 60,
            beatsPerBar: 6,
            beatUnit: 8,
            countIn: true
        }).events
        expect(clicksOf(events).map(([t, m, , c]) => [t, m, c])).toEqual([
            [0, 88, true],
            [333, 81, true],
            [667, 81, true],
            [1000, 84, true],
            [1333, 81, true],
            [1667, 81, true],
            [2000, 88, false],
            [3000, 84, false]
        ])
    })
})

describe("the bars give the app's click to the player (#212)", () => {
    it('with the play option, to every pass (clicks or not); without, the options as they were', () => {
        const asked: Parameters<NotePlayer['play']>[1][] = []
        const player: NotePlayer = {
            play(_events, options) {
                asked.push(options)
                return { stop() {} }
            }
        }
        const { win } = fakeWindow()
        const wrap = { ownerDocument: { defaultView: win }, closest: () => null } as never
        const sound: ClickSound = () => {}
        const given = { sound: 'guitar' as const, volume: 1 }
        barPlayer(wrap, win, { player, clickSound: sound }).play(bar, given)
        barPlayer(wrap, win, { player, clickSound: sound }).play([bar[3]!], given)
        barPlayer(wrap, win, { player }).play(bar, given)
        expect(asked[0]!.clickSound).toBe(sound)
        expect(asked[1]!.clickSound).toBe(sound)
        expect(asked[2]).toBe(given)
    })

    for (const [kind, text] of [
        ['strum', 'time: 1/4\ntempo: 240\nD U'],
        ['progression', 'time: 1/4\ntempo: 240\n| C |']
    ] as const)
        it(`${kind}: one function for every pass of a Play, another at the next Play`, async () => {
            const asked: (ClickSound | undefined)[] = []
            const player: NotePlayer = {
                play(_events, options) {
                    asked.push(options.clickSound)
                    return { stop() {} }
                }
            }
            let calls = 0
            const sound: ClickSound = () => void calls++
            const h = document.body.appendChild(document.createElement('div'))
            renderBlock(kind, text, h, { play: { player, clickSound: sound } })
            const button = (cls: string) =>
                h.querySelector(`.mn-play:not(.mn-block-bar) .${cls}`) as HTMLButtonElement
            button('mn-play-loop').click()
            const toggle = button('mn-play-toggle')
            toggle.click()
            await new Promise((r) => setTimeout(r, 600))
            toggle.click()
            const first = asked.length
            expect(first).toBeGreaterThanOrEqual(2)
            expect(new Set(asked).size).toBe(1)
            toggle.click()
            toggle.click()
            expect(asked.length).toBe(first + 1)
            expect(asked[first]).not.toBe(asked[0])
            // Each calls the app's function.
            void asked[0]!({} as Click)
            void asked[first]!({} as Click)
            expect(calls).toBe(2)
            h.remove()
        })
})
