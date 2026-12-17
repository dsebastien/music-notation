import { describe, expect, it } from 'bun:test'
import * as alphaTab from '@coderline/alphatab'
import { firstPlay, songTimes, startMarks, timeOfTick } from './before-play.js'
import { renderTab, type AlphaTabModule } from './index.js'

/** alphaTab's own MIDI of an alphaTex, its tick lookup, and its score: what its API makes. */
function midiOf(tex: string) {
    const score = alphaTab.importer.ScoreLoader.loadAlphaTex(tex)
    const midi = new alphaTab.midi.MidiFile()
    const handler = new alphaTab.midi.AlphaSynthMidiFileHandler(midi)
    const generator = new alphaTab.midi.MidiFileGenerator(score, new alphaTab.Settings(), handler)
    generator.generate()
    return { score, midi, lookup: generator.tickLookup }
}

/** alphaTab's synthesizer with a silent output: what the player says once it runs. */
function synthOf(midi: alphaTab.midi.MidiFile) {
    const emitter = () => ({ on: () => () => {}, off: () => {}, trigger: () => {} })
    const output = {
        sampleRate: 44100,
        ready: emitter(),
        sampleRequest: emitter(),
        samplesPlayed: emitter(),
        open() {},
        addSamples() {},
        resetSamples() {},
        activate() {},
        play() {},
        pause() {},
        destroy() {}
    }
    const synth = new alphaTab.synth.AlphaSynth(output as never, 500)
    synth.loadMidiFile(midi)
    return synth
}

/** Where alphaTab's player is once it seeks to a tick, at a speed: its position event. */
function playerAt(midi: alphaTab.midi.MidiFile, tick: number, speed: number) {
    const synth = synthOf(midi)
    let last = { currentTime: NaN, endTime: NaN }
    synth.positionChanged.on((e) => (last = e))
    synth.playbackSpeed = speed
    // The API shifts its ticks into the player's (a grace note before the first beat).
    synth.tickPosition = tick + midi.tickShift
    return last
}

const REPEATS_AND_TEMPOS =
    '\\tempo 120 .\n\\ts 4 4\n\\ro :4 0.6 0.6 0.6 0.6 | \\rc 2 \\tempo 60 0.6 0.6 0.6 0.6 | \\ts 3 4 0.6 0.6 0.6'

describe('the length of a piece before the first Play (#182)', () => {
    it("is what alphaTab's player says once it plays, repeats and tempo changes included", () => {
        const { midi } = midiOf(REPEATS_AND_TEMPOS)
        const times = songTimes(midi)
        for (const speed of [1, 0.5, 1.25]) {
            const player = playerAt(midi, 0, speed)
            expect(times.endTime / speed).toBeCloseTo(player.endTime, 6)
        }
        // Bars 1 2 1 2 3: 2 s, 4 s, 2 s, 4 s, then 3 beats at 60.
        expect(Math.round(times.endTime)).toBe(15000)
    })

    it("gives a beat's time as alphaTab's player does when it seeks there", () => {
        const { midi, lookup, score } = midiOf(REPEATS_AND_TEMPOS)
        const times = songTimes(midi)
        const beats = score.tracks[0]!.staves[0]!.bars.flatMap((bar) => bar.voices[0]!.beats)
        for (const beat of beats) {
            const tick = lookup.getBeatStart(beat)
            for (const speed of [1, 0.75]) {
                expect(timeOfTick(times, tick) / speed).toBeCloseTo(
                    playerAt(midi, tick, speed).currentTime,
                    6
                )
            }
        }
    })

    it('counts the ticks alphaTab shifts for notes before the first beat', () => {
        const { midi, lookup, score } = midiOf('\\tempo 90 .\n:4 3.3{gr} 0.6 0.6 0.6 0.6 | 0.6')
        expect(midi.tickShift).toBeGreaterThan(0)
        const times = songTimes(midi)
        expect(times.endTime).toBeCloseTo(playerAt(midi, 0, 1).endTime, 6)
        const beat = score.tracks[0]!.staves[0]!.bars[1]!.voices[0]!.beats[0]!
        const tick = lookup.getBeatStart(beat)
        expect(timeOfTick(times, tick)).toBeCloseTo(playerAt(midi, tick, 1).currentTime, 6)
    })

    it('is 0 for a song with no event', () => {
        expect(songTimes({ division: 960, tickShift: 0, events: [] }).endTime).toBe(0)
    })
})

/** Bounds of a beat as alphaTab's lookup gives them, on a system of a given index. */
function boundsOf(
    x: number,
    system: { index: number; y: number },
    beat: { index: number; of: number },
    bar = { x: 100, w: 200 }
) {
    const staffSystemBounds = {
        index: system.index,
        visualBounds: { x: 10, y: system.y, w: 600, h: 80 }
    }
    return {
        onNotesX: x + 5,
        realBounds: { x, y: system.y, w: 20, h: 80 },
        beat: { index: beat.index, voice: { beats: { length: beat.of } } },
        barBounds: {
            masterBarBounds: {
                visualBounds: { x: bar.x, y: system.y + 4, w: bar.w, h: 70 },
                realBounds: { x: bar.x - 2, y: system.y, w: bar.w + 4, h: 80 },
                staffSystemBounds
            }
        }
    }
}

describe('the mark of a beat clicked before the first Play (#182)', () => {
    const first = { index: 0, y: 0 }
    const systems = [0, 100, 200].map((y) => ({ visualBounds: { x: 10, y, w: 600, h: 80 } }))

    it("a click marks the bar and the beat as alphaTab's cursor does", () => {
        const marks = startMarks(boundsOf(150, first, { index: 1, of: 4 }), null, systems)
        expect(marks).toEqual([
            { kind: 'bar', box: { x: 100, y: 4, w: 200, h: 70 } },
            { kind: 'beat', box: { x: 153.5, y: 4, w: 3, h: 70 } }
        ])
    })

    it("a drag on one line marks the range as alphaTab's selection does", () => {
        const marks = startMarks(
            boundsOf(150, first, { index: 1, of: 4 }),
            boundsOf(250, first, { index: 2, of: 4 }),
            systems
        )
        expect(marks).toEqual([
            { kind: 'range', box: { x: 150, y: 4, w: 120, h: 70 } },
            { kind: 'bar', box: { x: 100, y: 4, w: 200, h: 70 } },
            { kind: 'beat', box: { x: 153.5, y: 4, w: 3, h: 70 } }
        ])
    })

    it('a range from the first beat to the last of their bars takes the whole bars', () => {
        const marks = startMarks(
            boundsOf(110, first, { index: 0, of: 4 }),
            boundsOf(250, first, { index: 3, of: 4 }),
            systems
        )
        expect(marks[0]).toEqual({ kind: 'range', box: { x: 98, y: 4, w: 204, h: 70 } })
    })

    it('a range over three lines marks the end of the first, the second, the start of the last', () => {
        const marks = startMarks(
            boundsOf(150, first, { index: 1, of: 4 }),
            boundsOf(250, { index: 2, y: 200 }, { index: 1, of: 4 }),
            systems
        )
        expect(marks.filter((m) => m.kind === 'range').map((m) => m.box)).toEqual([
            { x: 150, y: 4, w: 460, h: 70 },
            { x: 10, y: 100, w: 600, h: 80 },
            { x: 10, y: 204, w: 260, h: 70 }
        ])
    })
})

type Handler = (e: unknown) => void
/** An alphaTab event; `replay` is given to each new listener at once, as some of alphaTab's do. */
const emitter = (replay?: unknown) => {
    const handlers: Handler[] = []
    return {
        on: (h: Handler) => {
            handlers.push(h)
            if (replay !== undefined) h(replay)
            return () => {}
        },
        fire: (e?: unknown) => handlers.forEach((h) => h(e))
    }
}

/** An alphaTab API stand-in with alphaTab's real score, MIDI and tick lookup; draws nothing. */
class FakeApi {
    static made: FakeApi[] = []
    calls: string[] = []
    renderFinished = emitter()
    postRenderFinished = emitter()
    error = emitter()
    playerStateChanged = emitter()
    // alphaTab gives a new listener the player's position: 0:00 / 0:00 while it is off.
    playerPositionChanged = emitter({ currentTime: 0, endTime: 0, currentTick: 0 })
    soundFontLoaded = emitter()
    playerReady = emitter()
    scoreLoaded = emitter()
    midiLoad = emitter()
    beatMouseDown = emitter()
    beatMouseMove = emitter()
    beatMouseUp = emitter()
    renderer = {
        partialRenderFinished: emitter(),
        boundsLookup: {
            staffSystems: [{ visualBounds: { x: 0, y: 0, w: 600, h: 80 } }],
            findBeat: (beat: alphaTab.model.Beat) =>
                boundsOf(
                    100 + beat.index * 40,
                    { index: 0, y: 0 },
                    {
                        index: beat.index,
                        of: beat.voice.beats.length
                    }
                )
        }
    }
    settings: { player: Record<string, unknown>; core: Record<string, unknown> }
    masterVolume = 1
    player: unknown = null
    score: alphaTab.model.Score | null = null
    tickCache: alphaTab.midi.MidiTickLookup | null = null
    playbackSpeed = 1
    constructor(_el: HTMLElement, settings: { player: Record<string, unknown> }) {
        this.settings = { player: { ...settings.player }, core: {} }
        FakeApi.made.push(this)
    }
    tex(text: string) {
        queueMicrotask(() => {
            // Like alphaTab: the score loads, its MIDI is made (the player off too), then it draws.
            const { score, midi, lookup } = midiOf(text)
            this.score = score
            this.scoreLoaded.fire(score)
            this.tickCache = lookup
            this.midiLoad.fire(midi)
            this.renderFinished.fire()
            this.postRenderFinished.fire()
        })
    }
    updateSettings() {
        this.calls.push(`updateSettings ${String(this.settings.player['playerMode'])}`)
    }
    loadSoundFont() {
        this.calls.push('loadSoundFont')
    }
    highlightPlaybackRange(start: alphaTab.model.Beat, end: alphaTab.model.Beat) {
        this.calls.push(`highlight ${start.id} ${end.id}`)
    }
    applyPlaybackRangeFromHighlight() {
        this.calls.push('apply')
    }
    playPause() {
        this.calls.push('playPause')
    }
    render() {}
    destroy() {}
}

const fakeModule = () =>
    ({
        AlphaTabApi: FakeApi,
        FontFileFormat: { Woff2: 3 },
        LogLevel: { Warning: 2 },
        PlayerMode: { Disabled: 0, EnabledSynthesizer: 2 },
        ScrollMode: { Off: 0, Continuous: 1, OffScreen: 2 },
        synth: { PlayerState: { Paused: 0, Playing: 1 } }
    }) as unknown as AlphaTabModule

describe('the first Play of a tab (#182)', () => {
    const assets = { scriptFile: null, font: 'data:font/woff2;base64,', soundFont: 'sonivox.sf3' }
    const tex = '\\tempo 120 .\n:4 0.6 0.6 0.6 0.6 | 0.6 0.6 0.6 0.6 | 0.6 0.6 0.6 0.6'

    async function drawn() {
        FakeApi.made = []
        const h = document.createElement('div')
        document.body.appendChild(h)
        const result = renderTab('tab', tex, h, { alphaTab: fakeModule(), assets })
        await result.ready
        const api = FakeApi.made[0]!
        const beats = api.score!.tracks[0]!.staves[0]!.bars.flatMap((b) => b.voices[0]!.beats)
        const time = () => h.querySelector('.mn-tab-time')!.textContent
        const play = h.querySelector<HTMLButtonElement>('.mn-tab-bar .mn-play-toggle')!
        return { h, api, beats, time, play, result }
    }

    it('shows the length as soon as the score is drawn, at the speed set', async () => {
        const { h, time, result } = await drawn()
        expect(time()).toBe('0:00 / 0:06')
        const unit = h.querySelector<HTMLButtonElement>('.mn-tab-bar .mn-tempo-unit')!
        if (unit.textContent === 'BPM') unit.click()
        const speed = h.querySelector<HTMLInputElement>('.mn-tab-bar .mn-tempo-value')!
        speed.value = '50'
        speed.dispatchEvent(new Event('change'))
        expect(time()).toBe('0:00 / 0:12')
        result.destroy()
    })

    it('marks a beat clicked before Play, says its time, and starts there at the first Play', async () => {
        const { h, api, beats, time, play, result } = await drawn()
        api.beatMouseDown.fire(beats[5])
        api.beatMouseUp.fire(beats[5])
        // Bar 2, beat 2: 2.5 s at 120.
        expect(time()).toBe('0:03 / 0:06')
        expect(h.querySelectorAll('.mn-tab-start .mn-tab-start-beat')).toHaveLength(1)
        expect(h.querySelectorAll('.mn-tab-start .mn-tab-start-range')).toHaveLength(0)
        play.click()
        api.player = {}
        api.playerReady.fire()
        await new Promise((r) => setTimeout(r, 0))
        expect(api.calls.slice(-3)).toEqual([
            `highlight ${beats[5]!.id} ${beats[5]!.id}`,
            'apply',
            'playPause'
        ])
        // alphaTab's own cursor takes over.
        expect(h.querySelector('.mn-tab-start')).toBeNull()
        result.destroy()
    })

    it('plays the range dragged before Play, from its earlier beat', async () => {
        const { h, api, beats, time, play, result } = await drawn()
        api.beatMouseDown.fire(beats[9])
        api.beatMouseMove.fire(beats[2])
        api.beatMouseUp.fire(beats[2])
        expect(time()).toBe('0:01 / 0:06')
        expect(h.querySelectorAll('.mn-tab-start .mn-tab-start-range').length).toBeGreaterThan(0)
        play.click()
        api.player = {}
        api.playerReady.fire()
        await new Promise((r) => setTimeout(r, 0))
        expect(api.calls.slice(-3)).toEqual([
            `highlight ${beats[2]!.id} ${beats[9]!.id}`,
            'apply',
            'playPause'
        ])
        result.destroy()
    })

    it('turns no player on before the first Play: player mode 0, no updateSettings, no soundfont', async () => {
        // alphaTab makes its player, its worker and its audio only in updateSettings with a player
        // mode (or the constructor with one). The stand-in makes no worker: the network record in
        // headless Chrome is the proof that nothing loads (see the history of 2026-12-17).
        const { api, beats, time, play, result } = await drawn()
        api.beatMouseDown.fire(beats[1])
        api.beatMouseMove.fire(beats[6])
        api.beatMouseUp.fire(beats[6])
        api.beatMouseDown.fire(beats[3])
        api.beatMouseUp.fire(beats[3])
        expect(time()).toBe('0:02 / 0:06')
        expect(api.settings.player['playerMode']).toBe(0)
        expect(api.calls).toEqual([])
        // The first Play turns the player on.
        play.click()
        expect(api.settings.player['playerMode']).toBe(2)
        expect(api.calls).toEqual(['updateSettings 2'])
        result.destroy()
    })
})

describe('firstPlay', () => {
    it('ignores clicks once the first Play handed the mark over, and leaves alphaTab alone', () => {
        FakeApi.made = []
        const surface = document.createElement('div')
        const api = new FakeApi(surface, { player: { playerMode: 0 } })
        const { score, midi, lookup } = midiOf(':4 0.6 0.6 0.6 0.6')
        api.score = score
        api.tickCache = lookup
        const first = firstPlay(api as unknown as alphaTab.AlphaTabApi, surface)
        const rounded = () => {
            const at = first.times()
            return at && { start: Math.round(at.start), length: Math.round(at.length) }
        }
        expect(first.times()).toBeNull()
        api.midiLoad.fire(midi)
        expect(rounded()).toEqual({ start: 0, length: 2000 })
        const beats = score.tracks[0]!.staves[0]!.bars[0]!.voices[0]!.beats
        api.beatMouseDown.fire(beats[2])
        api.beatMouseUp.fire(beats[2])
        expect(rounded()).toEqual({ start: 1000, length: 2000 })
        first.play()
        expect(first.times()).toBeNull()
        api.beatMouseDown.fire(beats[1])
        api.beatMouseUp.fire(beats[1])
        expect(surface.querySelector('.mn-tab-start')).toBeNull()
        expect(api.calls).toEqual([`highlight ${beats[2]!.id} ${beats[2]!.id}`, 'apply'])
    })

    it('hands nothing over without a mark', () => {
        const surface = document.createElement('div')
        const api = new FakeApi(surface, { player: { playerMode: 0 } })
        firstPlay(api as unknown as alphaTab.AlphaTabApi, surface).play()
        expect(api.calls).toEqual([])
    })

    it('fails soft on a MIDI it does not know: no length, no throw into alphaTab', () => {
        const surface = document.createElement('div')
        const api = new FakeApi(surface, { player: { playerMode: 0 } })
        const first = firstPlay(api as unknown as alphaTab.AlphaTabApi, surface)
        // Another shape of MIDI file (no events): alphaTab's emitter catches nothing.
        expect(() => api.midiLoad.fire({ division: 960, tickShift: 0 })).not.toThrow()
        expect(first.times()).toBeNull()
        // A tempo change without its tempo: no NaN on the bar.
        api.midiLoad.fire({
            division: 960,
            tickShift: 0,
            events: [
                { tick: 0, type: 81 },
                { tick: 960, type: 128 }
            ]
        })
        expect(first.times()).toBeNull()
    })

    it('fails soft when the tick lookup or the bounds throw: no mark, no time, no throw', () => {
        const surface = document.createElement('div')
        const api = new FakeApi(surface, { player: { playerMode: 0 } })
        const { score, midi } = midiOf(':4 0.6 0.6 0.6 0.6')
        api.score = score
        const broken = () => {
            throw new TypeError('not a function')
        }
        api.tickCache = {
            getMasterBarStart: broken,
            getRelativeBeatPlaybackRange: broken
        } as unknown as alphaTab.midi.MidiTickLookup
        api.renderer.boundsLookup.findBeat = broken
        const first = firstPlay(api as unknown as alphaTab.AlphaTabApi, surface)
        api.midiLoad.fire(midi)
        const beats = score.tracks[0]!.staves[0]!.bars[0]!.voices[0]!.beats
        expect(() => {
            api.beatMouseDown.fire(beats[2])
            api.beatMouseMove.fire(beats[3])
            api.beatMouseUp.fire(beats[3])
            api.postRenderFinished.fire()
        }).not.toThrow()
        expect(first.times()).toBeNull()
        expect(first.tick()).toBe(0)
        expect(surface.querySelector('.mn-tab-start')).toBeNull()
    })

    it('plays from the start when alphaTab cannot take the mark', () => {
        const surface = document.createElement('div')
        const api = new FakeApi(surface, { player: { playerMode: 0 } })
        const { score, midi, lookup } = midiOf(':4 0.6 0.6 0.6 0.6')
        api.score = score
        api.tickCache = lookup
        api.highlightPlaybackRange = () => {
            throw new TypeError('not a function')
        }
        const first = firstPlay(api as unknown as alphaTab.AlphaTabApi, surface)
        api.midiLoad.fire(midi)
        const beat = score.tracks[0]!.staves[0]!.bars[0]!.voices[0]!.beats[2]
        api.beatMouseDown.fire(beat)
        api.beatMouseUp.fire(beat)
        expect(() => first.play()).not.toThrow()
        expect(surface.querySelector('.mn-tab-start')).toBeNull()
    })
})
