import { describe, expect, it, spyOn } from 'bun:test'
import { readFileSync } from 'node:fs'
import * as alphaTab from '@coderline/alphatab'
import { trainerSteps, TRAINER } from './trainer.js'
import { renderTab, type AlphaTabModule } from './index.js'

describe('the speed trainer, step by step (#98)', () => {
    it('adds the step after every `every` passes, from the start', () => {
        const speeds = [0, 1, 2, 3, 4, 5].map((n) => trainerSteps(0.5, 0.05, 2, 1, n))
        expect(speeds).toEqual([0.5, 0.5, 0.55, 0.55, 0.6, 0.6])
        // Every pass: no float left over (0.5 + 4 × 0.05 is 0.7, not 0.7000000000000001).
        expect([1, 2, 3, 4].map((n) => trainerSteps(0.5, 0.05, 1, 0.7, n))).toEqual([
            0.55, 0.6, 0.65, 0.7
        ])
    })

    it('stops at the target, and never goes past it with a step that does not fall on it', () => {
        expect([4, 5, 9, 99].map((n) => trainerSteps(0.5, 0.05, 1, 0.7, n))).toEqual([
            0.7, 0.7, 0.7, 0.7
        ])
        expect(trainerSteps(0.5, 0.15, 1, 0.7, 2)).toBe(0.7)
    })

    it('a start at or above the target stays: the trainer never slows down', () => {
        expect(trainerSteps(1, 0.05, 1, 1, 3)).toBe(1)
        expect(trainerSteps(1.2, 0.05, 1, 1, 3)).toBe(1.2)
    })

    it('its start values: plus 5 % every 2 passes, up to 100 % (decision 7; Start is the speed now)', () => {
        expect(TRAINER).toEqual({ step: 0.05, every: 2, target: 1 })
    })
})

/** alphaTab's own score, MIDI and tick lookup of an alphaTex: what its API makes. */
function midiOf(tex: string) {
    const score = alphaTab.importer.ScoreLoader.loadAlphaTex(tex)
    const midi = new alphaTab.midi.MidiFile()
    const handler = new alphaTab.midi.AlphaSynthMidiFileHandler(midi)
    const generator = new alphaTab.midi.MidiFileGenerator(score, new alphaTab.Settings(), handler)
    generator.generate()
    return { score, midi, lookup: generator.tickLookup }
}

/** `n` bars of four quarters at 120 BPM: 3840 ticks a bar. */
const bars = (n: number) =>
    '\\tempo 120 .\n' + Array.from({ length: n }, () => ':4 0.6 0.6 0.6 0.6').join(' | ')
const BAR = 3840

type Handler = (e: unknown) => void
const emitter = (replay?: unknown) => {
    const handlers: Handler[] = []
    return {
        on: (h: Handler) => {
            handlers.push(h)
            if (replay !== undefined) h(replay)
            return () => {
                if (handlers.includes(h)) handlers.splice(handlers.indexOf(h), 1)
            }
        },
        fire: (e?: unknown) => handlers.forEach((h) => h(e))
    }
}
type Range = { startTick: number; endTick: number } | null
/**
 * An alphaTab API stand-in with alphaTab's real score, MIDI and tick lookup; draws nothing. Its
 * player keeps a range as alphaTab's does (set, it seeks to its start; `stop()` goes there), and
 * says when a pass ends (`playerFinished`).
 */
class FakeApi {
    static made: FakeApi[] = []
    static shape: (api: FakeApi) => void = () => {}
    calls: string[] = []
    renderFinished = emitter()
    postRenderFinished = emitter()
    error = emitter()
    playerStateChanged = emitter()
    playerPositionChanged = emitter({ currentTime: 0, endTime: 0, currentTick: 0 })
    playerFinished: ReturnType<typeof emitter> | undefined = emitter()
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
            findBeat: () => ({
                onNotesX: 105,
                realBounds: { x: 100, y: 0, w: 20, h: 80 },
                beat: { index: 0, voice: { beats: { length: 4 } } },
                barBounds: {
                    masterBarBounds: {
                        visualBounds: { x: 100, y: 4, w: 200, h: 70 },
                        realBounds: { x: 98, y: 0, w: 204, h: 80 },
                        staffSystemBounds: null
                    }
                }
            })
        }
    }
    settings: { player: Record<string, unknown>; core: Record<string, unknown> }
    masterVolume = 1
    metronomeVolume = 0
    countInVolume = 0
    speed = 1
    looping = false
    player: unknown = null
    score: alphaTab.model.Score | null = null
    tickCache: alphaTab.midi.MidiTickLookup | null = null
    held: Range = null
    constructor(_el: HTMLElement, settings: { player: Record<string, unknown> }) {
        this.settings = { player: { ...settings.player }, core: {} }
        FakeApi.made.push(this)
        FakeApi.shape(this)
    }
    tex(text: string) {
        queueMicrotask(() => {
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
    get isLooping() {
        return this.looping
    }
    set isLooping(on: boolean) {
        this.looping = on
        this.calls.push(`isLooping ${on}`)
    }
    get playbackSpeed() {
        return this.speed
    }
    set playbackSpeed(speed: number) {
        this.speed = speed
        this.calls.push(`speed ${speed}`)
    }
    get playbackRange(): Range {
        return this.held
    }
    set playbackRange(range: Range) {
        this.held = range
        this.calls.push(range ? `range ${range.startTick}-${range.endTick}` : 'range null')
        if (range) this.tickPosition = range.startTick
    }
    at = 0
    get tickPosition(): number {
        return this.at
    }
    set tickPosition(tick: number) {
        this.at = tick
        this.calls.push(`tickPosition ${tick}`)
        queueMicrotask(() =>
            this.playerPositionChanged.fire({
                currentTime: 0,
                endTime: 0,
                currentTick: tick,
                isSeek: true
            })
        )
    }
    highlightPlaybackRange() {}
    applyPlaybackRangeFromHighlight() {}
    playPause() {
        this.calls.push(`playPause ${this.countInVolume}`)
    }
    play() {
        this.calls.push(`play ${this.countInVolume}`)
        return true
    }
    pause() {
        this.calls.push('pause')
    }
    stop() {
        this.at = this.held ? this.held.startTick : 0
        this.calls.push(`stop to ${this.at}`)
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
        LayoutMode: { Page: 0, Horizontal: 1 },
        synth: { PlayerState: { Paused: 0, Playing: 1 } }
    }) as unknown as AlphaTabModule

describe('the speed trainer and the count-in of a loop (#98, slice 6)', () => {
    const assets = { scriptFile: null, font: 'data:font/woff2;base64,', soundFont: 'sonivox.sf3' }
    const tick = () => new Promise((r) => setTimeout(r, 0))

    async function drawn(
        source = bars(64),
        shape: (api: FakeApi) => void = () => {},
        language: 'en' | 'fr' = 'en'
    ) {
        FakeApi.made = []
        FakeApi.shape = shape
        const h = document.createElement('div')
        document.body.appendChild(h)
        const result = renderTab('tab', source, h, { alphaTab: fakeModule(), assets, language })
        await result.ready
        const api = FakeApi.made[0]!
        const q = <E extends Element = HTMLElement>(cls: string) => h.querySelector<E>(cls)
        const loop = q<HTMLButtonElement>('.mn-tab-bar .mn-tab-loop')!
        const playButton = q<HTMLButtonElement>('.mn-tab-bar .mn-play-toggle')!
        const panel = q('.mn-settings-panel')!
        const group = q('.mn-settings-group')
        const trainer = q<HTMLButtonElement>('.mn-tab-trainer')
        /** A row of the trainer by its label: its value, and its − and + buttons. */
        const row = (label: string) => {
            const el = [...panel.querySelectorAll<HTMLElement>('.mn-settings-row')].find(
                (r) => r.querySelector('.mn-settings-label')?.textContent === label
            )!
            const [less, more] = [...el.querySelectorAll<HTMLButtonElement>('button')]
            return {
                el,
                value: () => el.querySelector('.mn-trainer-value')!.textContent,
                less: less!,
                more: more!
            }
        }
        const count = (value: string) =>
            q<HTMLButtonElement>(`.mn-tab-count [data-value="${value}"]`)!.click()
        const tempo = () => q<HTMLInputElement>('.mn-tab-bar .mn-tempo-value')!.value
        const percent = () => q<HTMLButtonElement>('.mn-tab-bar .mn-tempo-unit')!.click()
        const down = () => q<HTMLButtonElement>('.mn-tab-bar .mn-tempo-down')!.click()
        const up = () => q<HTMLButtonElement>('.mn-tab-bar .mn-tempo-up')!.click()
        const pass = () => q('.mn-tab-chip .mn-tab-pass')
        const state = (playing: boolean, stopped = false) =>
            api.playerStateChanged.fire({ state: playing ? 1 : 0, stopped })
        const play = async () => {
            playButton.click()
            api.player = {}
            api.playerReady.fire()
            await tick()
            await tick()
        }
        // The messages said since the last look, one text a node: a message said twice is
        // there twice, and fails a spec that waits for it once.
        const heard = new WeakSet<Element>()
        const said = () => {
            const region = q('.mn-tab-position [role="status"]')
            const added = [...(region?.children ?? [])].filter((n) => !heard.has(n))
            for (const n of added) heard.add(n)
            return added.map((n) => n.textContent ?? '')
        }
        const beat = (bar: number, i = 0) =>
            api.score!.tracks[0]!.staves[0]!.bars[bar - 1]!.voices[0]!.beats[i]!
        return {
            h,
            api,
            result,
            q,
            loop,
            playButton,
            panel,
            group,
            trainer,
            row,
            count,
            tempo,
            percent,
            down,
            up,
            pass,
            state,
            play,
            said,
            beat
        }
    }

    it('a group Loop in the settings panel: the Speed trainer switch, its rows shown only while it is on', async () => {
        const { group, trainer, row, result } = await drawn()
        expect(group!.querySelector('.mn-settings-heading')!.textContent).toBe('Loop')
        expect(trainer!.getAttribute('role')).toBe('switch')
        expect(trainer!.getAttribute('aria-checked')).toBe('false')
        expect(trainer!.textContent).toBe('Speed trainer')
        const labels = ['Start', 'Step', 'Passes per step', 'Up to']
        for (const label of labels) expect(row(label).el.hidden).toBe(true)
        trainer!.click()
        expect(trainer!.getAttribute('aria-checked')).toBe('true')
        for (const label of labels) expect(row(label).el.hidden).toBe(false)
        // Each row: − and + named, and its value, in the unit the bar shows (BPM here).
        const start = row('Start')
        expect(start.less.getAttribute('aria-label')).toBe('Less')
        expect(start.more.getAttribute('aria-label')).toBe('More')
        expect(start.el.querySelector('[role="group"]')!.getAttribute('aria-labelledby')).toBe(
            start.el.querySelector('.mn-settings-label')!.id
        )
        expect(start.value()).toBe('120 BPM')
        expect(row('Step').value()).toBe('6 BPM')
        expect(row('Passes per step').value()).toBe('2')
        expect(row('Up to').value()).toBe('120 BPM')
        result.destroy()
    })

    it('says its names in French', async () => {
        const { group, trainer, row, h, result } = await drawn(bars(64), () => {}, 'fr')
        expect(group!.querySelector('.mn-settings-heading')!.textContent).toBe('Boucle')
        expect(trainer!.textContent).toBe('Montée en tempo')
        trainer!.click()
        for (const label of ['Départ', 'Palier', 'Passages par palier', "Jusqu'à"])
            expect(row(label).el.hidden).toBe(false)
        expect(row('Départ').less.getAttribute('aria-label')).toBe('Moins')
        expect(row('Départ').more.getAttribute('aria-label')).toBe('Plus')
        const names = [...h.querySelectorAll('.mn-tab-count button')].map((b) => b.textContent)
        expect(names).toEqual(['Non', 'Au départ', 'À chaque passage'])
        result.destroy()
    })

    it('turning it on presses Loop (the bar at the start mark) and starts at the speed now; the chip shows the pass', async () => {
        const { loop, trainer, pass, q, result } = await drawn()
        expect(loop.getAttribute('aria-pressed')).toBe('false')
        expect(pass()!.hidden).toBe(true)
        trainer!.click()
        expect(loop.getAttribute('aria-pressed')).toBe('true')
        expect(q('.mn-tab-chip')!.hidden).toBe(false)
        expect(pass()!.hidden).toBe(false)
        expect(q('.mn-tab-chip')!.textContent).toBe('Bar 1 · 1×')
        expect(pass()!.getAttribute('aria-hidden')).toBe('true')
        // Off again: Loop stays as it is, the pass goes.
        trainer!.click()
        expect(loop.getAttribute('aria-pressed')).toBe('true')
        expect(pass()!.hidden).toBe(true)
        result.destroy()
    })

    it('a two-bar loop from 50 to 70 % by 5 % every pass: the speed rises between passes, stops at the target, and is said at each step', async () => {
        const d = await drawn()
        // Passes and presses seconds apart: each message alone in the live region.
        let now = 0
        const time = spyOn(Date, 'now').mockImplementation(() => (now += 2000))
        const { api, trainer, row, percent, down, tempo, pass, play, said, result } = d
        // 50 % on the bar, in percent.
        percent()
        for (let i = 0; i < 10; i++) down()
        expect(tempo()).toBe('50')
        trainer!.click()
        expect(row('Start').value()).toBe('50 %')
        expect(row('Step').value()).toBe('5 %')
        row('Passes per step').less.click()
        expect(row('Passes per step').value()).toBe('1')
        for (let i = 0; i < 6; i++) row('Up to').less.click()
        expect(row('Up to').value()).toBe('70 %')
        // A two-bar loop: the handles' keys.
        d.h
            .querySelectorAll<HTMLElement>('.mn-tab-handle')[1]!
            .dispatchEvent(
                new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true })
            )
        expect(d.q('.mn-tab-chip')!.textContent).toBe('Bars 1-2 · 1×')
        await play()
        expect(api.speed).toBe(0.5)
        expect(api.isLooping).toBe(true)
        expect(api.playbackRange).toEqual({ startTick: 0, endTick: 2 * BAR })
        const speeds: number[] = []
        const texts: string[][] = []
        for (let n = 0; n < 6; n++) {
            api.playerFinished!.fire()
            speeds.push(api.speed)
            texts.push(said())
        }
        expect(speeds).toEqual([0.55, 0.6, 0.65, 0.7, 0.7, 0.7])
        expect(tempo()).toBe('70')
        // Said when it steps, not at each pass.
        expect(texts).toEqual([
            ['Speed 55 %'],
            ['Speed 60 %'],
            ['Speed 65 %'],
            ['Speed 70 %'],
            [],
            []
        ])
        expect(api.calls.filter((c) => c.startsWith('speed')).slice(-4)).toEqual([
            'speed 0.55',
            'speed 0.6',
            'speed 0.65',
            'speed 0.7'
        ])
        expect(pass()!.textContent).toBe(' · 7')
        // No pause and no count-in between passes (the count-in is Off): alphaTab loops itself.
        expect(api.calls.filter((c) => c.startsWith('play ') || c === 'pause')).toEqual([])
        time.mockRestore()
        result.destroy()
    })

    it('in the unit the bar shows: BPM steps of 1 BPM, kept as a factor', async () => {
        const { api, trainer, row, play, result } = await drawn()
        trainer!.click()
        row('Start').less.click()
        expect(row('Start').value()).toBe('119 BPM')
        // The Start of a run is its speed: the bar goes there.
        expect(result.speed()).toBe(119 / 120)
        row('Step').less.click()
        expect(row('Step').value()).toBe('5 BPM')
        row('Passes per step').less.click()
        await play()
        api.playerFinished!.fire()
        expect(api.speed).toBe(1)
        // Up to 120 BPM: it stays there.
        api.playerFinished!.fire()
        expect(api.speed).toBe(1)
        result.destroy()
    })

    it('every 2 passes by default; a speed set by hand during a run restarts it from there', async () => {
        const { api, trainer, row, percent, down, up, pass, play, result } = await drawn()
        percent()
        for (let i = 0; i < 10; i++) down()
        trainer!.click()
        await play()
        const speeds: number[] = []
        for (let n = 0; n < 4; n++) {
            api.playerFinished!.fire()
            speeds.push(api.speed)
        }
        expect(speeds).toEqual([0.5, 0.55, 0.55, 0.6])
        expect(pass()!.textContent).toBe(' · 5')
        // + on the bar: 65 %, the run starts again from there.
        up()
        expect(api.speed).toBe(0.65)
        expect(row('Start').value()).toBe('65 %')
        expect(pass()!.textContent).toBe(' · 1')
        api.playerFinished!.fire()
        expect(api.speed).toBe(0.65)
        api.playerFinished!.fire()
        expect(api.speed).toBe(0.7)
        result.destroy()
    })

    it('counts passes only while Loop is on; Stop takes the run back to its start', async () => {
        const { api, loop, trainer, percent, down, pass, play, q, result } = await drawn()
        percent()
        for (let i = 0; i < 10; i++) down()
        trainer!.click()
        await play()
        api.playerFinished!.fire()
        api.playerFinished!.fire()
        expect(api.speed).toBe(0.55)
        loop.click()
        // The end of the song with Loop off: no pass.
        api.playerFinished!.fire()
        api.playerFinished!.fire()
        expect(api.speed).toBe(0.55)
        expect(pass()!.textContent).toBe(' · 3')
        loop.click()
        q<HTMLButtonElement>('.mn-tab-bar .mn-tab-stop')!.click()
        expect(api.speed).toBe(0.5)
        expect(pass()!.textContent).toBe(' · 1')
        result.destroy()
    })

    it('the count-in row: Off by default, At the start counts in at Play only, Every pass before each pass', async () => {
        const d = await drawn()
        const { api, h, loop, playButton, count, state, play, result } = d
        const names = [...h.querySelectorAll('.mn-tab-count button')].map((b) => [
            b.textContent,
            b.getAttribute('aria-pressed')
        ])
        expect(names).toEqual([
            ['Off', 'true'],
            ['At the start', 'false'],
            ['Every pass', 'false']
        ])
        // The switch of before is gone.
        expect(h.querySelector('[role="switch"].mn-tab-count')).toBeNull()
        loop.click()
        await play()
        expect(api.countInVolume).toBe(0)
        expect(api.isLooping).toBe(true)
        count('start')
        expect(api.countInVolume).toBe(1)
        expect(api.isLooping).toBe(true)
        count('pass')
        // alphaTab's own loop has no count-in: the library plays each pass.
        expect(api.countInVolume).toBe(1)
        expect(api.isLooping).toBe(false)
        state(true)
        const from = api.calls.length
        // The pass ends: alphaTab says finished, then stops at the range's start.
        api.playerFinished!.fire()
        expect(playButton.getAttribute('aria-label')).toBe('Pause')
        state(false, true)
        expect(api.calls.slice(from)).toEqual(['play 1'])
        // The stop between two passes never shows on Play.
        expect(playButton.getAttribute('aria-label')).toBe('Pause')
        // A count-in: alphaTab's click seek is held until its end (its second Playing state).
        expect(api.settings.player['enableSeekToClick']).toBe(false)
        state(true)
        expect(api.settings.player['enableSeekToClick']).toBe(false)
        state(true)
        expect(api.settings.player['enableSeekToClick']).toBe(true)
        expect(playButton.getAttribute('aria-label')).toBe('Pause')
        // Loop off: the end of the song is the end.
        loop.click()
        expect(api.isLooping).toBe(false)
        api.playerFinished!.fire()
        state(false, true)
        expect(api.calls.filter((c) => c.startsWith('play '))).toEqual(['play 1'])
        expect(playButton.getAttribute('aria-label')).toBe('Play')
        result.destroy()
    })

    it("Every pass with the trainer: the speed steps before the pass's count-in", async () => {
        const { api, trainer, count, percent, down, state, play, result } = await drawn()
        percent()
        for (let i = 0; i < 10; i++) down()
        count('pass')
        trainer!.click()
        await play()
        state(true)
        state(true)
        for (const _ of [1, 2]) {
            api.playerFinished!.fire()
            state(false, true)
            state(true)
            state(true)
        }
        expect(api.calls.filter((c) => c.startsWith('speed') || c.startsWith('play'))).toEqual([
            'speed 0.5',
            'playPause 1',
            'play 1',
            'speed 0.55',
            'play 1'
        ])
        result.destroy()
    })

    it("a press held across the end of a pass's count-in: the settings stay off until its release, at every pass", async () => {
        const { api, loop, count, state, play, beat, result } = await drawn()
        const player = api.settings.player
        loop.click()
        count('pass')
        await play()
        state(true)
        state(true)
        for (const n of [1, 2]) {
            api.playerFinished!.fire()
            state(false, true)
            state(true)
            expect(player['enableSeekToClick']).toBe(false)
            api.beatMouseDown.fire(beat(1))
            state(true) // the count-in ends, the press lasts
            expect([player['enableSeekToClick'], player['enablePlaybackRangeSelection']]).toEqual([
                false,
                false
            ])
            const seeks = api.calls.filter((c) => c.startsWith('tickPosition')).length
            api.beatMouseUp.fire(beat(1))
            expect([player['enableSeekToClick'], player['enablePlaybackRangeSelection']]).toEqual([
                true,
                true
            ])
            // The click went to its beat, once (alphaTab took no part of it).
            expect(api.calls.filter((c) => c.startsWith('tickPosition')).length).toBe(seeks + 1)
            expect(n).toBeGreaterThan(0)
        }
        result.destroy()
    })

    it("Pause in a pass's count-in: its rest silent, then paused back at the range's start; the next Play counts in again", async () => {
        const { api, loop, count, playButton, state, play, result } = await drawn()
        loop.click()
        count('pass')
        await play()
        state(true)
        state(true)
        api.playerFinished!.fire()
        state(false, true)
        state(true)
        playButton.click()
        expect(api.masterVolume).toBe(0)
        expect(playButton.getAttribute('aria-label')).toBe('Play')
        state(true) // its end: paused
        expect(api.calls.at(-1)).toBe('pause')
        state(false)
        expect(api.masterVolume).toBe(0.8)
        const from = api.calls.length
        playButton.click()
        await tick()
        await tick()
        expect(api.calls.slice(from)).toEqual(['playPause 1'])
        result.destroy()
    })

    it('with Off or At the start, alphaTab loops by itself: a Pause after the end of a pass pauses, and a stop starts no pass', async () => {
        const { api, loop, count, playButton, state, play, result } = await drawn()
        loop.click()
        await play()
        for (const value of ['off', 'start']) {
            count(value)
            state(true)
            // A pass ends: alphaTab plays the next one itself, with no stop.
            api.playerFinished!.fire()
            const from = api.calls.length
            playButton.click()
            await tick()
            await tick()
            expect(api.calls.slice(from)).toEqual([`playPause ${value === 'off' ? 0 : 1}`])
            state(false)
            expect(api.calls.filter((c) => c.startsWith('play '))).toEqual([])
            expect(playButton.getAttribute('aria-label')).toBe('Play')
            playButton.click()
            await tick()
            await tick()
        }
        result.destroy()
    })

    it("a scroll by hand pauses Follow until the reader's next Play, with Every pass too: a pass the library starts does not end it (owner, 2026-12-20)", async () => {
        const { h, api, loop, count, playButton, state, play, q, result } = await drawn()
        const follow = q('.mn-tab-follow')!
        const paused = () => follow.textContent === 'Follow the music (paused)'
        const passes = (n: number) => {
            for (let i = 0; i < n; i++) {
                api.playerFinished!.fire()
                state(false, true)
                state(true)
                state(true)
            }
        }
        /** The reader's Pause, then Play (with its count-in). */
        const again = async () => {
            playButton.click()
            await tick()
            await tick()
            state(false)
            playButton.click()
            await tick()
            await tick()
            state(true)
            state(true)
        }
        loop.click()
        follow.click()
        for (const value of ['pass', 'start', 'off']) {
            count(value)
            if (value === 'pass') {
                await play()
                state(true)
                state(true)
            } else await again()
            h.dispatchEvent(new Event('wheel', { bubbles: true }))
            expect(paused()).toBe(true)
            if (value === 'pass') passes(2)
            else for (const _ of [1, 2]) api.playerFinished!.fire()
            expect(paused()).toBe(true)
            await again()
            expect(paused()).toBe(false)
        }
        // In full screen too.
        count('pass')
        q<HTMLButtonElement>('.mn-tab-bar .mn-tab-full')!.click()
        q('.mn-tab-surface')!.dispatchEvent(new Event('wheel'))
        expect(paused()).toBe(true)
        passes(2)
        expect(paused()).toBe(true)
        await again()
        expect(paused()).toBe(false)
        result.destroy()
    })

    it('Stop or Pause right at the end of a pass: no next pass', async () => {
        const { api, loop, count, playButton, state, play, q, result } = await drawn()
        loop.click()
        count('pass')
        await play()
        state(true)
        state(true)
        api.playerFinished!.fire()
        q<HTMLButtonElement>('.mn-tab-bar .mn-tab-stop')!.click()
        state(false, true)
        expect(api.calls.filter((c) => c.startsWith('play '))).toEqual([])
        expect(playButton.getAttribute('aria-label')).toBe('Play')
        await play()
        state(true)
        state(true)
        api.playerFinished!.fire()
        playButton.click()
        state(false, true)
        expect(api.calls.filter((c) => c.startsWith('play '))).toEqual([])
        expect(playButton.getAttribute('aria-label')).toBe('Play')
        result.destroy()
    })

    it('Reset goes back for the Loop group too: the trainer off, its values and the count-in as the block has them', async () => {
        const { trainer, row, count, panel, h, result } = await drawn()
        const reset = panel.querySelector<HTMLButtonElement>('.mn-settings-reset')!
        const button = h.querySelector<HTMLButtonElement>('.mn-settings-button')!
        expect(reset.disabled).toBe(true)
        trainer!.click()
        row('Step').more.click()
        row('Passes per step').more.click()
        row('Up to').more.click()
        count('pass')
        expect(button.classList.contains('mn-settings-changed')).toBe(true)
        reset.click()
        expect(trainer!.getAttribute('aria-checked')).toBe('false')
        expect(button.classList.contains('mn-settings-changed')).toBe(false)
        expect(
            [...h.querySelectorAll('.mn-tab-count button')].map((b) =>
                b.getAttribute('aria-pressed')
            )
        ).toEqual(['true', 'false', 'false'])
        trainer!.click()
        expect(row('Step').value()).toBe('6 BPM')
        expect(row('Passes per step').value()).toBe('2')
        expect(row('Up to').value()).toBe('120 BPM')
        result.destroy()
    })

    it('hard rule 1: the trainer, its rows and the count-in row before the first Play load nothing', async () => {
        const { api, trainer, row, count, result } = await drawn()
        trainer!.click()
        for (const label of ['Start', 'Step', 'Passes per step', 'Up to']) {
            row(label).less.click()
            row(label).more.click()
        }
        count('pass')
        count('start')
        trainer!.click()
        expect(api.settings.player['playerMode']).toBe(0)
        expect(api.calls.filter((c) => c.startsWith('updateSettings'))).toEqual([])
        expect(api.calls).not.toContain('loadSoundFont')
        expect(api.calls.filter((c) => c.startsWith('play'))).toEqual([])
        result.destroy()
    })

    it('fails soft: an alphaTab without playerFinished has no trainer and no count-in at every pass', async () => {
        const { group, trainer, h, result } = await drawn(bars(64), (api) => {
            api.playerFinished = undefined
        })
        expect(group).toBeNull()
        expect(trainer).toBeNull()
        expect([...h.querySelectorAll('.mn-tab-count button')].map((b) => b.textContent)).toEqual([
            'Off',
            'At the start'
        ])
        result.destroy()
    })

    // The fix round of the review (#98).

    it("a step said in BPM uses the tempo at the range's start, where the next pass plays, not at its end", async () => {
        // 120 BPM, then 200 BPM from bar 5; a loop on bars 4 and 5.
        const bar = ':4 0.6 0.6 0.6 0.6'
        const list = Array.from({ length: 32 }, (_, i) => (i === 4 ? `\\tempo 200 ${bar}` : bar))
        const source = `\\tempo 120 .\n${list.join(' | ')}`
        const d = await drawn(source)
        const { api, trainer, row, percent, down, tempo, play, said, beat, result } = d
        percent()
        for (let i = 0; i < 8; i++) down()
        percent()
        expect(tempo()).toBe('72')
        trainer!.click()
        row('Passes per step').less.click()
        api.beatMouseDown.fire(beat(4))
        api.beatMouseMove.fire(beat(5))
        api.beatMouseUp.fire(beat(5))
        expect(d.q('.mn-tab-chip')!.textContent).toBe('Bars 4-5 · 1×')
        await play()
        // The music in bar 5 (200 BPM) as the pass ends.
        api.playerPositionChanged.fire({
            currentTime: 0,
            endTime: 0,
            currentTick: 4 * BAR + 960,
            isSeek: false
        })
        expect(tempo()).toBe('120')
        // As in Chrome: at `playerFinished` alphaTab's position is at the range's end or past it
        // (15,376 for an end at 15,360), in bar 6 here (200 BPM).
        api.at = 5 * BAR + 16
        api.playerFinished!.fire()
        expect(said()).toEqual(['Speed 78 BPM'])
        expect(tempo()).toBe('78')
        result.destroy()
    })

    /** `n` bars at `bpm`. */
    const at = (bpm: number, n = 64) => bars(n).replace('120', String(bpm))
    const dot = (h: HTMLElement) =>
        h.querySelector('.mn-settings-button')!.classList.contains('mn-settings-changed')

    it('Step keeps its size when the unit changes, and says it as it is: 11 BPM at 200 BPM is 5.5 %', async () => {
        const { api, trainer, row, percent, down, play, said, result } = await drawn(at(200))
        trainer!.click()
        expect(row('Step').value()).toBe('10 BPM')
        row('Step').more.click()
        expect(row('Step').value()).toBe('11 BPM')
        percent()
        // Written again as the panel opens; a click in it does the same.
        row('Passes per step').less.click()
        expect(row('Step').value()).toBe('5.5 %')
        for (let i = 0; i < 8; i++) down()
        await play()
        api.playerFinished!.fire()
        expect(api.speed).toBe(0.655)
        expect(said()).toEqual(['Speed 66 %'])
        api.playerFinished!.fire()
        expect(api.speed).toBe(0.71)
        percent()
        row('Passes per step').more.click()
        expect(row('Step').value()).toBe('11 BPM')
        result.destroy()
    })

    it('Step: + then − gives back the same value, so no mark is left on Settings (90, 73 and 44 BPM)', async () => {
        for (const [bpm, shown] of [
            [90, '4.5 BPM'],
            [73, '3.7 BPM'],
            // 0.05 + 1/44 − 1/44 is 0.049999999999999996 without rounding.
            [44, '2.2 BPM']
        ] as const) {
            const { h, trainer, row, result } = await drawn(at(bpm))
            trainer!.click()
            trainer!.click()
            expect(dot(h)).toBe(false)
            trainer!.click()
            expect(row('Step').value()).toBe(shown)
            row('Step').more.click()
            expect(dot(h)).toBe(true)
            row('Step').less.click()
            expect(row('Step').value()).toBe(shown)
            trainer!.click()
            expect(dot(h)).toBe(false)
            result.destroy()
        }
    })

    it('says a step that is not a whole number with the decimal sign of its language', async () => {
        const { trainer, row, percent, result } = await drawn(at(90), () => {}, 'fr')
        trainer!.click()
        expect(row('Palier').value()).toBe('4,5 BPM')
        percent()
        row('Palier').more.click()
        expect(row('Palier').value()).toBe('6 %')
        result.destroy()
    })

    it('writes its rows again in the unit of the bar when the panel opens', async () => {
        const { h, trainer, row, percent, result } = await drawn()
        const button = h.querySelector<HTMLButtonElement>('.mn-settings-button')!
        button.click()
        trainer!.click()
        expect(row('Start').value()).toBe('120 BPM')
        button.click()
        percent()
        button.click()
        expect(row('Start').value()).toBe('100 %')
        expect(row('Step').value()).toBe('5 %')
        expect(row('Up to').value()).toBe('100 %')
        result.destroy()
    })

    it('each row stays within its limits, with its − or + off there and named in a title, as the tempo control', async () => {
        const { trainer, row, percent, result } = await drawn()
        percent()
        trainer!.click()
        const limits = (label: string) => [row(label).less.disabled, row(label).more.disabled]
        for (const label of ['Start', 'Step', 'Passes per step', 'Up to']) {
            expect(row(label).less.title).toBe('Less')
            expect(row(label).more.title).toBe('More')
            expect(limits(label)).toEqual([false, false])
        }
        for (let i = 0; i < 40; i++) row('Start').less.click()
        expect(row('Start').value()).toBe('25 %')
        expect(limits('Start')).toEqual([true, false])
        for (let i = 0; i < 40; i++) row('Up to').more.click()
        expect(row('Up to').value()).toBe('150 %')
        expect(limits('Up to')).toEqual([false, true])
        for (let i = 0; i < 60; i++) row('Step').more.click()
        expect(row('Step').value()).toBe('50 %')
        expect(limits('Step')).toEqual([false, true])
        for (let i = 0; i < 60; i++) row('Step').less.click()
        expect(row('Step').value()).toBe('1 %')
        expect(limits('Step')).toEqual([true, false])
        for (let i = 0; i < 40; i++) row('Passes per step').more.click()
        expect(row('Passes per step').value()).toBe('32')
        expect(limits('Passes per step')).toEqual([false, true])
        for (let i = 0; i < 40; i++) row('Passes per step').less.click()
        expect(row('Passes per step').value()).toBe('1')
        expect(limits('Passes per step')).toEqual([true, false])
        result.destroy()
    })

    it('Pause keeps the run, Stop takes it back to its start speed and pass 1 (owner, 2026-12-19)', async () => {
        const { api, trainer, row, percent, down, pass, play, playButton, state, q, result } =
            await drawn()
        percent()
        for (let i = 0; i < 10; i++) down()
        trainer!.click()
        row('Passes per step').less.click()
        await play()
        state(true)
        api.playerFinished!.fire()
        api.playerFinished!.fire()
        playButton.click()
        state(false)
        expect(api.speed).toBe(0.6)
        expect(pass()!.textContent).toBe(' · 3')
        q<HTMLButtonElement>('.mn-tab-bar .mn-tab-stop')!.click()
        expect(api.speed).toBe(0.5)
        expect(pass()!.textContent).toBe(' · 1')
        expect(row('Start').value()).toBe('50 %')
        result.destroy()
    })

    it('turned on with Loop already on, it starts at the speed now', async () => {
        const { loop, trainer, row, percent, down, pass, result } = await drawn()
        loop.click()
        percent()
        for (let i = 0; i < 10; i++) down()
        trainer!.click()
        expect(row('Start').value()).toBe('50 %')
        expect(pass()!.textContent).toBe(' · 1')
        result.destroy()
    })

    it('a − or + that goes off at its limit under the focus gives the focus to the other one of its row, not to the page', async () => {
        const { trainer, row, percent, result } = await drawn()
        percent()
        trainer!.click()
        // Not at a limit, the pressed button keeps the focus: + 2 to 3, then − 3 to 2.
        const passes = row('Passes per step')
        passes.more.focus()
        passes.more.click()
        expect(document.activeElement).toBe(passes.more)
        passes.less.focus()
        passes.less.click()
        expect(passes.less.disabled).toBe(false)
        expect(document.activeElement).toBe(passes.less)
        // Passes per step: 2, then 1 (its limit).
        passes.less.focus()
        passes.less.click()
        expect(passes.less.disabled).toBe(true)
        expect(document.activeElement).toBe(passes.more)
        // Up to, at its top: the focus goes to its −.
        const top = row('Up to')
        top.more.focus()
        for (let i = 0; i < 12; i++) top.more.click()
        expect(top.more.disabled).toBe(true)
        expect(document.activeElement).toBe(top.less)
        // Off with the focus elsewhere: the focus stays where it is.
        top.less.click()
        passes.more.focus()
        for (let i = 0; i < 12; i++) top.more.click()
        expect(document.activeElement).toBe(passes.more)
        result.destroy()
    })

    it('Step goes no lower than one unit: 4.5 BPM at 90 BPM, then 3.5, 2.5, 1.5 and 1', async () => {
        const { trainer, row, result } = await drawn(at(90))
        trainer!.click()
        const shown: string[] = []
        for (let i = 0; i < 4; i++) {
            row('Step').less.click()
            shown.push(row('Step').value())
        }
        expect(shown).toEqual(['3.5 BPM', '2.5 BPM', '1.5 BPM', '1 BPM'])
        expect(row('Step').less.disabled).toBe(true)
        result.destroy()
    })

    it('with the trainer off, a pass of a loop changes nothing: the speed stays and nothing is said', async () => {
        const { api, loop, percent, down, pass, play, said, result } = await drawn()
        percent()
        for (let i = 0; i < 8; i++) down()
        loop.click()
        await play()
        for (let n = 0; n < 4; n++) api.playerFinished!.fire()
        expect(api.speed).toBe(0.6)
        expect(api.calls.filter((c) => c.startsWith('speed'))).toEqual(['speed 0.6'])
        expect(said()).toEqual([])
        expect(pass()!.hidden).toBe(true)
        result.destroy()
    })

    it('a change of Up to restarts the run at pass 1 from the speed now', async () => {
        const { api, trainer, row, percent, down, pass, play, result } = await drawn()
        percent()
        for (let i = 0; i < 10; i++) down()
        trainer!.click()
        row('Passes per step').less.click()
        await play()
        api.playerFinished!.fire()
        api.playerFinished!.fire()
        expect(api.speed).toBe(0.6)
        expect(pass()!.textContent).toBe(' · 3')
        row('Up to').less.click()
        expect(pass()!.textContent).toBe(' · 1')
        expect(row('Start').value()).toBe('60 %')
        api.playerFinished!.fire()
        expect(api.speed).toBe(0.65)
        result.destroy()
    })

    it('the pass shows only on a loop: not on the dashed selection left when Loop goes off', async () => {
        const { loop, trainer, pass, q, result } = await drawn()
        trainer!.click()
        expect(pass()!.hidden).toBe(false)
        loop.click()
        expect(q('.mn-tab-chip')!.hidden).toBe(false)
        expect(q('.mn-tab-chip.mn-tab-selection')).not.toBeNull()
        expect(pass()!.hidden).toBe(true)
        loop.click()
        expect(pass()!.hidden).toBe(false)
        result.destroy()
    })

    it('a new loop range while the trainer runs restarts the run at pass 1 from the speed now (owner, 2026-12-19)', async () => {
        const { api, trainer, row, percent, down, pass, play, beat, q, result } = await drawn()
        percent()
        for (let i = 0; i < 10; i++) down()
        trainer!.click()
        row('Passes per step').less.click()
        await play()
        api.playerFinished!.fire()
        api.playerFinished!.fire()
        expect(api.speed).toBe(0.6)
        expect(pass()!.textContent).toBe(' · 3')
        api.beatMouseDown.fire(beat(9))
        api.beatMouseMove.fire(beat(12))
        api.beatMouseUp.fire(beat(12))
        expect(q('.mn-tab-chip')!.textContent).toBe('Bars 9-12 · 1×')
        expect(row('Start').value()).toBe('60 %')
        expect(api.speed).toBe(0.6)
        api.playerFinished!.fire()
        expect(api.speed).toBe(0.65)
        // Loop off and on again with the same range: the run goes on.
        api.playerFinished!.fire()
        q<HTMLButtonElement>('.mn-tab-bar .mn-tab-loop')!.click()
        q<HTMLButtonElement>('.mn-tab-bar .mn-tab-loop')!.click()
        expect(pass()!.textContent).toBe(' · 3')
        result.destroy()
    })
})

describe('the alphaTab the count-in of each pass relies on (#98)', () => {
    it('still says finished then stops at the end of a pass that does not loop, and counts in at a play from a stop', () => {
        // When this fails after an alphaTab update, measure again (prototype 3 of the plan
        // "v0.29 Sections and loop range"): the count-in before each pass may need a change.
        const source = readFileSync(
            new URL(
                '../../node_modules/@coderline/alphatab/dist/alphaTab.core.mjs',
                import.meta.url
            ),
            'utf8'
        )
        expect(source).toMatch(
            /Finished playback \(main\)"\);\s*this\.finished\.trigger\(\);\s*this\.stop\(\);/
        )
        // A play from a stop (or a pause) counts in; a play while playing is refused.
        expect(source).toMatch(
            /play\(\) \{\s*if \(this\.state !== 0 \|\| !this\._isMidiLoaded\) return false;\s*this\.output\.activate\(\);\s*this\._playInternal\(\);\s*if \(this\._countInVolume > 0\) \{/
        )
        // The speed changes keep the position (the trainer sets it as a pass ends).
        expect(source).toContain('updatePlaybackSpeed')
    })
})
