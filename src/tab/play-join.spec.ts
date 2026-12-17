import { describe, expect, it } from 'bun:test'
import * as alphaTab from '@coderline/alphatab'
import { renderTab, type AlphaTabModule } from './index.js'
import { LOADING_DELAY } from '../playback/loading.js'

/**
 * The Play button of a tab with both the loading state (#183) and the start marked before the
 * first Play (#182): a cancel (Play again, Stop, the block gone) before the sounds are in or during
 * the hand-over of the mark never plays, keeps the mark, and shows no cursor on beat 1.
 */

/** alphaTab's own score, MIDI tick lookup: what its API makes. */
function midiOf(tex: string) {
    const score = alphaTab.importer.ScoreLoader.loadAlphaTex(tex)
    const midi = new alphaTab.midi.MidiFile()
    const handler = new alphaTab.midi.AlphaSynthMidiFileHandler(midi)
    const generator = new alphaTab.midi.MidiFileGenerator(score, new alphaTab.Settings(), handler)
    generator.generate()
    return { score, midi, lookup: generator.tickLookup }
}

type Handler = (e: unknown) => void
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

/** An alphaTab API stand-in whose player answers a seek when the spec lets it (`hold`). */
class FakeApi {
    static made: FakeApi[] = []
    calls: string[] = []
    renderFinished = emitter()
    postRenderFinished = emitter()
    error = emitter()
    playerStateChanged = emitter()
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
            findBeat: (beat: alphaTab.model.Beat) => {
                const x = 100 + beat.index * 40
                return {
                    onNotesX: x + 5,
                    realBounds: { x, y: 0, w: 20, h: 80 },
                    beat: {
                        index: beat.index,
                        voice: { beats: { length: beat.voice.beats.length } }
                    },
                    barBounds: {
                        masterBarBounds: {
                            visualBounds: { x: 100, y: 4, w: 200, h: 70 },
                            realBounds: { x: 98, y: 0, w: 204, h: 80 },
                            staffSystemBounds: {
                                index: 0,
                                visualBounds: { x: 10, y: 0, w: 600, h: 80 }
                            }
                        }
                    }
                }
            }
        }
    }
    settings: { player: Record<string, unknown>; core: Record<string, unknown> }
    masterVolume = 1
    player: unknown = null
    score: alphaTab.model.Score | null = null
    tickCache: alphaTab.midi.MidiTickLookup | null = null
    playbackSpeed = 1
    /** Where alphaTab's cursor shows (null: none); made by `updateSettings` on the beat last told. */
    cursor: string | null = null
    private told = 'beat 1'
    private highlighted: alphaTab.model.Beat | null = null
    /** Its player keeps its answers to seeks until `answer()`: a hand-over that takes a while. */
    hold = false
    private held: (() => void)[] = []
    constructor(_el: HTMLElement, settings: { player: Record<string, unknown> }) {
        this.settings = { player: { ...settings.player }, core: {} }
        FakeApi.made.push(this)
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
        const on = this.settings.player['playerMode'] !== 0 && this.settings.player['enableCursor']
        this.calls.push(
            `updateSettings ${String(this.settings.player['playerMode'])}${on ? '' : ' no cursor'}`
        )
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
        const tick = this.tickCache?.getBeatStart(beat) ?? 0
        const reply = () => {
            this.playerPositionChanged.fire({
                currentTime: 0,
                endTime: 0,
                currentTick: tick + 1,
                isSeek: true
            })
            this.goTo(at)
        }
        if (this.hold) this.held.push(reply)
        else queueMicrotask(reply)
    }
    /** Its player answers the seeks it kept. */
    answer() {
        this.hold = false
        const held = this.held
        this.held = []
        held.forEach((reply) => reply())
    }
    private goTo(at: string) {
        this.told = at
        if (this.cursor !== null) this.cursor = at
    }
    playPause() {
        this.calls.push('playPause')
    }
    stop() {
        this.calls.push('stop')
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

const assets = { scriptFile: null, font: 'data:font/woff2;base64,', soundFont: 'sonivox.sf3' }
const tex = '\\tempo 120 .\n:4 0.6 0.6 0.6 0.6 | 0.6 0.6 0.6 0.6 | 0.6 0.6 0.6 0.6'
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))
const tick = () => sleep(0)
/** Past the delay of the loading state. */
const later = () => sleep(LOADING_DELAY + 60)
/** Past the longest wait of a hand-over (1 s). */
const longer = () => sleep(1100)

async function drawn() {
    FakeApi.made = []
    const h = document.body.appendChild(document.createElement('div'))
    const result = renderTab('tab', tex, h, { alphaTab: fakeModule(), assets })
    await result.ready
    const api = FakeApi.made[0]!
    const beats = api.score!.tracks[0]!.staves[0]!.bars.flatMap((b) => b.voices[0]!.beats)
    const play = h.querySelector<HTMLButtonElement>('.mn-tab-bar .mn-play-toggle')!
    const stop = h.querySelector<HTMLButtonElement>('.mn-tab-bar .mn-tab-stop')!
    const mark = (i: number) => {
        api.beatMouseDown.fire(beats[i])
        api.beatMouseUp.fire(beats[i])
    }
    /** The files are in: alphaTab's player is ready. */
    const ready = () => {
        api.player = {}
        api.playerReady.fire()
    }
    /** The marks that show: the start marked before Play, alphaTab's cursor. */
    const shown = () => [
        ...(h.querySelector('.mn-tab-start') ? ['mark'] : []),
        ...(api.cursor !== null ? [`cursor ${api.cursor}`] : [])
    ]
    const plays = () => api.calls.filter((c) => c === 'playPause').length
    const loading = () => play.getAttribute('aria-busy') === 'true'
    return { h, api, beats, play, stop, mark, ready, shown, plays, loading, result }
}

/** The calls of a hand-over of beat `id`: the seek, then the cursor on and the seek again. */
const handOver = (id: number) => [
    `highlight ${id} ${id}`,
    'apply',
    'updateSettings 2',
    `highlight ${id} ${id}`,
    'apply'
]

describe('Play with a start marked while the sounds load (#182 with #183)', () => {
    it('a cancel before the files arrive keeps the mark, never plays, no cursor on beat 1', async () => {
        const { api, beats, play, mark, ready, shown, plays, loading, result } = await drawn()
        mark(5)
        play.click()
        await later()
        expect(loading()).toBe(true)
        play.click()
        expect(loading()).toBe(false)
        expect(play.title).toBe('Play')
        expect(shown()).toEqual(['mark'])
        // The files arrive later.
        ready()
        await tick()
        await longer()
        expect(plays()).toBe(0)
        expect(api.calls).toEqual(['updateSettings 2 no cursor'])
        expect(shown()).toEqual(['mark'])
        // The next Play starts at the mark.
        play.click()
        await tick()
        await tick()
        expect(api.calls).toEqual([
            'updateSettings 2 no cursor',
            ...handOver(beats[5]!.id),
            'playPause'
        ])
        expect(shown()).toEqual([`cursor beat id ${beats[5]!.id}`])
        expect(loading()).toBe(false)
        result.destroy()
    })

    it('a cancel during the hand-over never plays and shows no cursor on beat 1', async () => {
        const { api, beats, play, mark, ready, shown, plays, loading, result } = await drawn()
        mark(5)
        api.hold = true
        play.click()
        ready()
        await tick()
        // The hand-over waits for the player's answer: still loading, nothing plays.
        expect(api.calls).toEqual([
            'updateSettings 2 no cursor',
            `highlight ${beats[5]!.id} ${beats[5]!.id}`,
            'apply'
        ])
        await later()
        expect(loading()).toBe(true)
        expect(plays()).toBe(0)
        play.click()
        expect(loading()).toBe(false)
        expect(play.title).toBe('Play')
        api.answer()
        await tick()
        await longer()
        expect(plays()).toBe(0)
        expect(shown()).not.toContain('cursor beat 1')
        expect(shown()).toHaveLength(1)
        expect(loading()).toBe(false)
        // The next Play starts at the mark, once.
        play.click()
        await tick()
        await tick()
        expect(plays()).toBe(1)
        expect(api.calls.at(-1)).toBe('playPause')
        expect(shown()).toEqual([`cursor beat id ${beats[5]!.id}`])
        result.destroy()
    })

    it('Stop during the wait keeps the mark and never plays when the files arrive', async () => {
        const { api, play, stop, mark, ready, shown, plays, loading, result } = await drawn()
        mark(5)
        play.click()
        await later()
        expect(loading()).toBe(true)
        stop.click()
        expect(loading()).toBe(false)
        expect(play.title).toBe('Play')
        ready()
        await tick()
        await longer()
        expect(plays()).toBe(0)
        expect(api.calls.filter((c) => c !== 'stop')).toEqual(['updateSettings 2 no cursor'])
        expect(shown()).toEqual(['mark'])
        result.destroy()
    })

    it('the block gone during the hand-over never plays', async () => {
        const { api, play, mark, ready, plays, result } = await drawn()
        mark(5)
        api.hold = true
        play.click()
        ready()
        await tick()
        result.destroy()
        api.answer()
        await tick()
        await longer()
        expect(plays()).toBe(0)
    })

    it('a normal start with a mark plays once, after the hand-over, loading until then', async () => {
        const { api, beats, play, mark, ready, shown, plays, loading, result } = await drawn()
        mark(5)
        api.hold = true
        play.click()
        ready()
        await tick()
        await later()
        // Still waiting for the hand-over: loading, no music.
        expect(loading()).toBe(true)
        expect(plays()).toBe(0)
        expect(shown()).toEqual(['mark'])
        api.answer()
        await tick()
        await tick()
        expect(api.calls).toEqual([
            'updateSettings 2 no cursor',
            ...handOver(beats[5]!.id),
            'playPause'
        ])
        expect(loading()).toBe(false)
        expect(shown()).toEqual([`cursor beat id ${beats[5]!.id}`])
        await longer()
        expect(plays()).toBe(1)
        result.destroy()
    })

    it('a start with no mark plays as before: cursor on beat 1, one playPause', async () => {
        const { api, play, ready, shown, plays, loading, result } = await drawn()
        play.click()
        expect(shown()).toEqual(['cursor beat 1'])
        ready()
        await tick()
        await tick()
        expect(api.calls).toEqual(['updateSettings 2', 'playPause'])
        expect(loading()).toBe(false)
        await longer()
        expect(plays()).toBe(1)
        result.destroy()
    })
})
