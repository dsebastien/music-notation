import { describe, expect, it } from 'bun:test'
import {
    clickKindOf,
    clickLevelOf,
    handClicks,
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

/** An audio context that keeps the oscillators started and the gains made; `currentTime` is 2. */
function fakeWindow() {
    const started: { at: number; frequency: number }[] = []
    const gains: { node: object; values: number[]; disconnected: boolean }[] = []
    const param = (value = 1) => ({
        value,
        setValueAtTime() {},
        linearRampToValueAtTime() {},
        exponentialRampToValueAtTime() {},
        setTargetAtTime() {}
    })
    const node = () => ({ connect() {}, disconnect() {} })
    class FakeContext {
        currentTime = 2
        sampleRate = 8000
        outputLatency = 0
        destination = node()
        resume = () => Promise.resolve()
        createGain() {
            const made = { ...node(), gain: param() }
            gains.push({ node: made, values: [], disconnected: false })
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
        setTimeout: () => 0,
        clearTimeout() {}
    } as unknown as Window
    return { win, started, gains }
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

describe("the app's click (#212)", () => {
    it('says which click: the count-in, the first beat, a counted beat, between the beats', () => {
        expect([...count, ...bar.slice(0, 3)].map(clickKindOf)).toEqual([
            'count',
            'count',
            'accent',
            'beat',
            'sub'
        ])
        expect(clickLevelOf(count[0]!)).toBeCloseTo(115 / 127)
        expect(clickLevelOf({ midi: 88, time: 0, duration: 0.05, kind: 'click' })).toBeCloseTo(
            100 / 127
        )
    })

    it('hands each click in the order it sounds, at its time from the start', () => {
        const got: Click[] = []
        const context = {} as BaseAudioContext
        const destination = {} as AudioNode
        const left = handClicks([...bar].reverse(), (c) => got.push(c), context, destination, 10)
        expect(left.size).toBe(0)
        expect(got.map((c) => [c.kind, c.time])).toEqual([
            ['accent', 11],
            ['beat', 11.5],
            ['sub', 11.75]
        ])
        expect(got.every((c) => c.context === context && c.destination === destination)).toBe(true)
    })

    it('a function that throws leaves the clicks from there on to the library', () => {
        let calls = 0
        const left = handClicks(
            bar,
            () => {
                if (++calls === 2) throw new Error('broken')
            },
            {} as BaseAudioContext,
            {} as AudioNode,
            0
        )
        expect(calls).toBe(2)
        expect([...left].map((e) => e.time)).toEqual([1.5, 1.75])
    })

    it('withClickSound gives the function to plays that have clicks, and nothing else', () => {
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
        expect(asked).toEqual([sound, undefined])
    })
})

describe("the light synthesizer with the app's click (#212)", () => {
    it("plays no tick: the app gets each click 50 ms after the play call, into the play's volume", () => {
        const { win, started, gains } = fakeWindow()
        const got: Click[] = []
        lightPlayer(win, () => 0.5).play(bar, {
            sound: 'piano',
            volume: 0.6,
            effects: { dry: true },
            clickSound: (c) => got.push(c)
        })
        // Only the piano note's oscillator: no tick.
        expect(started.map((s) => s.at)).toEqual([3.05])
        expect(got.map((c) => [c.kind, Math.round(c.time * 1000) / 1000])).toEqual([
            ['accent', 3.05],
            ['beat', 3.55],
            ['sub', 3.8]
        ])
        // The play's volume node: the first gain made.
        expect(got[0]!.destination).toBe(gains[0]!.node as AudioNode)
        expect(got[0]!.level).toBeCloseTo(92 / 127)
    })

    it("plays the library's tick from the click the app's function threw on", () => {
        const { win, started } = fakeWindow()
        let calls = 0
        lightPlayer(win, () => 0.5).play(bar, {
            sound: 'piano',
            volume: 0.6,
            effects: { dry: true },
            clickSound: () => {
                if (++calls === 2) throw new Error('broken')
            }
        })
        expect(started.map((s) => [Math.round(s.at * 1000) / 1000, s.frequency])).toEqual([
            [3.55, 2100],
            [3.8, 1400],
            [3.05, expect.any(Number) as unknown as number]
        ])
    })

    it("without it, every click is the library's tick, as before", () => {
        const { win, started } = fakeWindow()
        lightPlayer(win, () => 0.5).play([...count, ...bar], {
            sound: 'piano',
            volume: 0.6,
            effects: { dry: true }
        })
        expect(
            started
                .filter((s) => s.frequency >= 1400)
                .map((s) => [Math.round(s.at * 1000) / 1000, s.frequency])
        ).toEqual([
            [2.05, 2800],
            [2.55, 2100],
            [3.05, 2800],
            [3.55, 2100],
            [3.8, 1400]
        ])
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
    it('with the play option, to each pass that has clicks; without, the options as they were', () => {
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
        expect(asked[1]).toBe(given)
        expect(asked[2]).toBe(given)
    })
})
