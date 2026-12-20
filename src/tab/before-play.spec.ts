import { describe, expect, it } from 'bun:test'
import * as alphaTab from '@coderline/alphatab'
import { firstPlay, songTimes, startMarks, tickOfTime, timeOfTick } from './before-play.js'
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

describe('the tick of a time, for the position bar (#99)', () => {
    it("is the inverse of timeOfTick: repeats, tempo changes and alphaTab's player at a speed", () => {
        const { midi, lookup, score } = midiOf(REPEATS_AND_TEMPOS)
        const times = songTimes(midi)
        const beats = score.tracks[0]!.staves[0]!.bars.flatMap((bar) => bar.voices[0]!.beats)
        for (const beat of beats) {
            const tick = lookup.getBeatStart(beat)
            expect(tickOfTime(times, timeOfTick(times, tick))).toBe(tick)
            // What the player shows at a speed, times the speed, is the time at 100 %.
            for (const speed of [0.5, 1.5])
                expect(tickOfTime(times, playerAt(midi, tick, speed).currentTime * speed)).toBe(
                    tick
                )
        }
        // The second time through the repeat is later in time and in ticks: bar 1 again at 6 s.
        const again = tickOfTime(times, 6000)
        expect(timeOfTick(times, again)).toBeCloseTo(6000, 6)
        expect(lookup.masterBars[2]!.start).toBe(again)
        // Between two beats, inside the slower part (60 BPM from bar 2).
        const inside = tickOfTime(times, 3000)
        expect(timeOfTick(times, inside)).toBeCloseTo(3000, 0)
    })

    it("counts alphaTab's tick shift, and never gives a tick before the first", () => {
        const { midi, lookup, score } = midiOf('\\tempo 90 .\n:4 3.3{gr} 0.6 0.6 0.6 0.6 | 0.6')
        const times = songTimes(midi)
        const beat = score.tracks[0]!.staves[0]!.bars[1]!.voices[0]!.beats[0]!
        const tick = lookup.getBeatStart(beat)
        expect(tickOfTime(times, timeOfTick(times, tick))).toBe(tick)
        expect(tickOfTime(times, 0)).toBe(0)
        expect(tickOfTime(times, -50)).toBe(0)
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
    /**
     * Where alphaTab's cursor shows: made by `updateSettings` with a player and the cursor on, on
     * the beat it was last told (the first: the draw tells it tick 0); moved by a hand-over (at
     * once while paused) and by its player's positions (a frame later).
     */
    cursor: string | null = null
    private told = 'beat 1'
    private highlighted: alphaTab.model.Beat | null = null
    /** Its player answers one seek of its own (to 0) before the next one sent: alphaTab's. */
    staleSeek = false
    /** Where the cursor showed after each of its player's positions (null: no cursor). */
    shownAt: (string | null)[] = []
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
        const on = this.settings.player['playerMode'] !== 0 && this.settings.player['enableCursor']
        const mode = String(this.settings.player['playerMode'])
        this.calls.push(`updateSettings ${mode}${on ? '' : ' no cursor'}`)
        if (!on) this.cursor = null
        else this.cursor ??= this.told
    }
    loadSoundFont() {
        this.calls.push('loadSoundFont')
    }
    highlightPlaybackRange(start: alphaTab.model.Beat, end: alphaTab.model.Beat) {
        this.calls.push(`highlight ${start.id} ${end.id}`)
        this.highlighted = start
    }
    applyPlaybackRangeFromHighlight() {
        this.calls.push('apply')
        const beat = this.highlighted
        if (!beat) return
        const at = `beat id ${beat.id}`
        this.goTo(at)
        // Its player seeks and says so a moment later, after what it was sent before.
        const tick = this.tickCache?.getBeatStart(beat) ?? 0
        queueMicrotask(() => {
            if (this.staleSeek) {
                this.staleSeek = false
                this.position(0, 'beat 1')
            }
            this.position(tick + 1, at)
        })
    }
    private goTo(at: string) {
        this.told = at
        if (this.cursor !== null) this.cursor = at
    }
    /** Its player's position: listeners first, the cursor after (alphaTab moves it in a frame). */
    private position(tick: number, at: string) {
        this.playerPositionChanged.fire({
            currentTime: 0,
            endTime: 0,
            currentTick: tick,
            isSeek: true
        })
        this.goTo(at)
        this.shownAt.push(this.cursor)
    }
    playPause() {
        this.calls.push('playPause')
    }
    /** A seek of its player (the position bar, #99): answered a moment later, as alphaTab's. */
    set tickPosition(tick: number) {
        this.calls.push(`tickPosition ${tick}`)
        queueMicrotask(() => this.position(tick, `tick ${tick}`))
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
        expect(api.calls).toEqual(['updateSettings 2 no cursor'])
        result.destroy()
    })

    /** The marks that show: the start marked before Play, alphaTab's cursor. */
    const shown = (h: HTMLElement, api: FakeApi) => [
        ...(h.querySelector('.mn-tab-start') ? ['mark'] : []),
        ...(api.cursor !== null ? [`cursor ${api.cursor}`] : [])
    ]
    const tick = () => new Promise((r) => setTimeout(r, 0))

    it('shows one mark while the sounds load, the beat marked, then hands it to alphaTab', async () => {
        const { h, api, beats, play, result } = await drawn()
        // Its player answers a seek of its own (to 0) after it is ready: never on beat 1.
        api.staleSeek = true
        api.beatMouseDown.fire(beats[5])
        api.beatMouseUp.fire(beats[5])
        expect(shown(h, api)).toEqual(['mark'])
        play.click()
        // The player exists and loads its sounds: alphaTab's cursor stays off, not on beat 1.
        expect(api.calls).toEqual(['updateSettings 2 no cursor'])
        expect(shown(h, api)).toEqual(['mark'])
        api.postRenderFinished.fire()
        api.player = {}
        await tick()
        expect(shown(h, api)).toEqual(['mark'])
        api.playerReady.fire()
        await tick()
        // The seek, its answer (after its own to 0), then the cursor turns on, moves to the beat
        // in the same frame, and the music plays.
        expect(api.calls).toEqual([
            'updateSettings 2 no cursor',
            `highlight ${beats[5]!.id} ${beats[5]!.id}`,
            'apply',
            'updateSettings 2',
            `highlight ${beats[5]!.id} ${beats[5]!.id}`,
            'apply',
            'playPause'
        ])
        expect(shown(h, api)).toEqual([`cursor beat id ${beats[5]!.id}`])
        // Its seek to 0 came while the cursor was off; then the cursor showed on the beat only.
        expect(api.shownAt).toEqual([null, `beat id ${beats[5]!.id}`, `beat id ${beats[5]!.id}`])
        result.destroy()
    })

    it("shows alphaTab's cursor on beat 1 at a first Play with no start marked, as before", async () => {
        const { h, api, beats, play, result } = await drawn()
        play.click()
        expect(api.settings.player['enableCursor']).toBe(true)
        expect(shown(h, api)).toEqual(['cursor beat 1'])
        // A click while the sounds load: alphaTab's cursor marks it, no mark of ours next to it.
        api.beatMouseDown.fire(beats[2])
        api.beatMouseUp.fire(beats[2])
        expect(shown(h, api)).toEqual(['cursor beat 1'])
        api.player = {}
        api.playerReady.fire()
        await tick()
        expect(api.calls).toEqual([
            'updateSettings 2',
            `highlight ${beats[2]!.id} ${beats[2]!.id}`,
            'apply',
            'playPause'
        ])
        result.destroy()
    })

    it('keeps the mark and no cursor when the sounds fail', async () => {
        const { h, api, beats, play, result } = await drawn()
        api.beatMouseDown.fire(beats[5])
        api.beatMouseUp.fire(beats[5])
        play.click()
        api.error.fire(new Error('no sound'))
        await tick()
        expect(play.disabled).toBe(true)
        api.playerReady.fire()
        await tick()
        expect(api.calls).toEqual(['updateSettings 2 no cursor'])
        expect(shown(h, api)).toEqual(['mark'])
        result.destroy()
    })

    it('never plays nor turns a cursor on once the block is gone during the wait', async () => {
        const { api, beats, play, result } = await drawn()
        api.beatMouseDown.fire(beats[5])
        api.beatMouseUp.fire(beats[5])
        play.click()
        result.destroy()
        api.player = {}
        expect(() => api.playerReady.fire()).not.toThrow()
        await tick()
        expect(api.calls).toEqual(['updateSettings 2 no cursor'])
        expect(api.cursor).toBeNull()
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
        void first.play()
        expect(first.times()).toBeNull()
        api.beatMouseDown.fire(beats[1])
        api.beatMouseUp.fire(beats[1])
        expect(surface.querySelector('.mn-tab-start')).toBeNull()
        expect(api.calls).toEqual([`highlight ${beats[2]!.id} ${beats[2]!.id}`, 'apply'])
    })

    it('keeps the mark when the track of its beat is no longer drawn (the mixer, #96)', () => {
        const surface = document.createElement('div')
        const api = new FakeApi(surface, { player: { playerMode: 0 } })
        const { score, midi, lookup } = midiOf(
            '\\track "A"\n:4 0.6 0.6 0.6 0.6\n\\track "B"\n:2 3.6 5.6'
        )
        api.score = score
        api.tickCache = lookup
        // The tracks drawn, and bounds only for their beats (as alphaTab's lookup).
        const drawn = { tracks: [...score.tracks] }
        Object.assign(api, drawn)
        const bounds = api.renderer.boundsLookup.findBeat
        const found: number[] = []
        api.renderer.boundsLookup.findBeat = (beat: alphaTab.model.Beat) => {
            if (!(api as unknown as typeof drawn).tracks.includes(beat.voice.bar.staff.track))
                return null as never
            found.push(beat.voice.bar.staff.track.index * 10 + beat.index)
            return bounds(beat)
        }
        const first = firstPlay(api as unknown as alphaTab.AlphaTabApi, surface)
        api.midiLoad.fire(midi)
        const second = score.tracks[1]!.staves[0]!.bars[0]!.voices[0]!.beats[1]!
        api.beatMouseDown.fire(second)
        api.beatMouseUp.fire(second)
        const at = { times: first.times(), tick: first.tick() }
        expect(at.times?.start).toBeCloseTo(1000, 0)
        expect(surface.querySelectorAll('.mn-tab-start-beat')).toHaveLength(1)
        // Track B is hidden, the score drawn again: the mark goes to the beat of A at that time.
        ;(api as unknown as typeof drawn).tracks = [score.tracks[0]!]
        found.length = 0
        api.postRenderFinished.fire()
        expect(surface.querySelectorAll('.mn-tab-start-beat')).toHaveLength(1)
        expect(found).toEqual([2])
        // Its time and the start of the first Play don't change.
        expect({ times: first.times(), tick: first.tick() }).toEqual(at)
        // B drawn again: on its own beat.
        ;(api as unknown as typeof drawn).tracks = [...score.tracks]
        found.length = 0
        api.postRenderFinished.fire()
        expect(found).toEqual([11])
    })

    it('keeps its mark and no alphaTab cursor for a start that waits and never plays', () => {
        const surface = document.createElement('div')
        const api = new FakeApi(surface, { player: { playerMode: 0 } })
        const { score, midi, lookup } = midiOf(':4 0.6 0.6 0.6 0.6')
        api.score = score
        api.tickCache = lookup
        const first = firstPlay(api as unknown as alphaTab.AlphaTabApi, surface)
        api.midiLoad.fire(midi)
        const beats = score.tracks[0]!.staves[0]!.bars[0]!.voices[0]!.beats
        api.beatMouseDown.fire(beats[2])
        api.beatMouseUp.fire(beats[2])
        // The first Play: the cursor stays off. A cancel then simply never calls play().
        expect(first.starting()).toBe(false)
        api.postRenderFinished.fire()
        api.beatMouseDown.fire(beats[3])
        api.beatMouseUp.fire(beats[3])
        expect(surface.querySelectorAll('.mn-tab-start .mn-tab-start-beat')).toHaveLength(1)
        expect(first.tick()).toBe(lookup.getBeatStart(beats[3]!))
        expect(api.calls).toEqual([])
        expect(api.settings.player['enableCursor']).toBeUndefined()
    })

    it('turns the cursor on at the hand-over even when alphaTab cannot take it', async () => {
        const surface = document.createElement('div')
        const api = new FakeApi(surface, { player: { playerMode: 2 } })
        const { score, midi, lookup } = midiOf(':4 0.6 0.6 0.6 0.6')
        api.score = score
        api.tickCache = lookup
        api.updateSettings = () => {
            throw new TypeError('not a function')
        }
        const first = firstPlay(api as unknown as alphaTab.AlphaTabApi, surface)
        api.midiLoad.fire(midi)
        const beat = score.tracks[0]!.staves[0]!.bars[0]!.voices[0]!.beats[1]!
        api.beatMouseDown.fire(beat)
        api.beatMouseUp.fire(beat)
        api.settings.player['enableCursor'] = first.starting()
        await first.play()
        expect(api.settings.player['enableCursor']).toBe(true)
        expect(api.calls).toEqual([
            `highlight ${beat.id} ${beat.id}`,
            'apply',
            `highlight ${beat.id} ${beat.id}`,
            'apply'
        ])
        expect(surface.querySelector('.mn-tab-start')).toBeNull()
    })

    it("hands over at once when alphaTab's player can't say where it is", async () => {
        const surface = document.createElement('div')
        const api = new FakeApi(surface, { player: { playerMode: 2 } })
        const { score, midi, lookup } = midiOf(':4 0.6 0.6 0.6 0.6')
        api.score = score
        api.tickCache = lookup
        Object.assign(api, {
            playerPositionChanged: {
                on: () => {
                    throw new TypeError('not a function')
                },
                // The stand-in's own `position()` still fires it later: nothing to tell.
                fire: () => {}
            }
        })
        const first = firstPlay(api as unknown as alphaTab.AlphaTabApi, surface)
        api.midiLoad.fire(midi)
        const beat = score.tracks[0]!.staves[0]!.bars[0]!.voices[0]!.beats[1]!
        api.beatMouseDown.fire(beat)
        api.beatMouseUp.fire(beat)
        api.settings.player['enableCursor'] = first.starting()
        const done = first.play()
        // No wait: the cursor is on and the mark gone before play() returns.
        expect(api.calls).toEqual(['updateSettings 2', `highlight ${beat.id} ${beat.id}`, 'apply'])
        expect(surface.querySelector('.mn-tab-start')).toBeNull()
        await done
    })

    it('marks the beat at a tick of the position bar (#99), its time the tick itself, and hands that tick over', async () => {
        const surface = document.createElement('div')
        const api = new FakeApi(surface, { player: { playerMode: 2 } })
        const { score, midi, lookup } = midiOf(REPEATS_AND_TEMPOS)
        api.score = score
        api.tickCache = lookup
        const first = firstPlay(api as unknown as alphaTab.AlphaTabApi, surface)
        expect(first.song()).toBeNull()
        api.midiLoad.fire(midi)
        const times = first.song()!
        let told = 0
        first.changed = () => told++
        // The second time through bar 1 (played bars 1 2 1 2 3), one beat in: 6.5 s.
        const tick = lookup.masterBars[2]!.start + 960
        first.markAt(tick)
        expect(told).toBe(1)
        expect(first.tick()).toBe(tick)
        expect(first.times()!.start).toBeCloseTo(6500, 6)
        expect(timeOfTick(times, tick)).toBeCloseTo(6500, 6)
        // The beat under it is marked, as a click on it marks it.
        expect(surface.querySelectorAll('.mn-tab-start .mn-tab-start-beat')).toHaveLength(1)
        // A click on a beat after it wins, as the latest mark always does; the bar again after.
        const beat = score.tracks[0]!.staves[0]!.bars[2]!.voices[0]!.beats[0]!
        api.beatMouseDown.fire(beat)
        api.beatMouseUp.fire(beat)
        expect(first.tick()).toBe(lookup.getBeatStart(beat))
        first.markAt(tick)
        expect(first.tick()).toBe(tick)
        // A tick with no beat (past the end): the mark stays where it was.
        first.markAt(1e9)
        expect(first.tick()).toBe(tick)
        // The first Play seeks alphaTab's player to the tick (a beat would seek to its first time).
        api.settings.player['enableCursor'] = first.starting()
        await first.play()
        expect(api.calls.filter((c) => c.startsWith('tickPosition'))).toEqual([
            `tickPosition ${tick}`,
            `tickPosition ${tick}`
        ])
        expect(api.calls.some((c) => c.startsWith('highlight'))).toBe(false)
        expect(surface.querySelector('.mn-tab-start')).toBeNull()
        // After it: no mark, and the song's times stay for the position bar.
        first.markAt(lookup.masterBars[1]!.start)
        expect(first.times()).toBeNull()
        expect(first.song()).toBe(times)
    })

    it('marks a range of ticks as a drag does (#98): one beat is a beat, and a press before it is let go', () => {
        const surface = document.createElement('div')
        const api = new FakeApi(surface, { player: { playerMode: 2 } })
        const { score, midi, lookup } = midiOf(REPEATS_AND_TEMPOS)
        api.score = score
        api.tickCache = lookup
        const first = firstPlay(api as unknown as alphaTab.AlphaTabApi, surface)
        api.midiLoad.fire(midi)
        const bar = lookup.masterBars[1]!
        // One beat: the beat marked, no range drawn.
        expect(first.markRange(bar.start, bar.start + 960)).toBe(true)
        expect(first.tick()).toBe(bar.start)
        expect(surface.querySelectorAll('.mn-tab-start .mn-tab-start-range')).toHaveLength(0)
        expect(surface.querySelectorAll('.mn-tab-start .mn-tab-start-beat')).toHaveLength(1)
        // A press on the first beat, then the range: a move after it no longer drags from the press.
        const beats = score.tracks[0]!.staves[0]!.bars[0]!.voices[0]!.beats
        api.beatMouseDown.fire(beats[0])
        expect(first.markRange(bar.start, bar.end)).toBe(true)
        api.beatMouseMove.fire(beats[3])
        expect(first.tick()).toBe(bar.start)
        // Past the end: nothing marked, the mark stays.
        expect(first.markRange(1e9, 1e9 + 960)).toBe(false)
        expect(first.tick()).toBe(bar.start)
    })

    it('hands nothing over without a mark', () => {
        const surface = document.createElement('div')
        const api = new FakeApi(surface, { player: { playerMode: 0 } })
        void firstPlay(api as unknown as alphaTab.AlphaTabApi, surface).play()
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
