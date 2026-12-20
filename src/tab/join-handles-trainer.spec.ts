/**
 * Where the ends of the loop range in the score (#98, slice 5) and the speed trainer with its
 * count-in before each pass (#98, slice 6) meet: what each branch's own specs could not see. A
 * grip dragged during a pass's count-in and across its end; a range changed by a grip while the
 * trainer runs (one restart, none for the same bars); a grip held across a pass's end where the
 * trainer steps the speed (alphaTab's scroll waits, and comes back at the release). Then where
 * the `loop:` line and Keep (slice 7) meet them: the trainer hears the line's range, the chip
 * holds the pass and Keep, and Keep and the trainer share the position bar's live region.
 */
import { describe, expect, it } from 'bun:test'
import * as alphaTab from '@coderline/alphatab'
import { renderTab, type AlphaTabModule } from './index.js'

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
 * An alphaTab API stand-in with alphaTab's real score, MIDI and tick lookup. Its player keeps a
 * range as alphaTab's does (set, it seeks to its start; `stop()` goes there) and says when a pass
 * ends. It draws 16 bars a line (four lines), 40 px a bar and 10 px a beat, each line 100 px below
 * the last: where alphaTab draws a beat, and the beat at a point (`getBeatAtPos`).
 */
class FakeApi {
    static made: FakeApi[] = []
    calls: string[] = []
    renderFinished = emitter()
    postRenderFinished = emitter()
    error = emitter()
    playerStateChanged = emitter()
    playerPositionChanged = emitter({ currentTime: 0, endTime: 0, currentTick: 0 })
    playerFinished = emitter()
    soundFontLoaded = emitter()
    playerReady = emitter()
    scoreLoaded = emitter()
    midiLoad = emitter()
    beatMouseDown = emitter()
    beatMouseMove = emitter()
    beatMouseUp = emitter()
    renderer: Record<string, unknown> = { partialRenderFinished: emitter() }
    settings: { player: Record<string, unknown>; core: Record<string, unknown> }
    customScrollHandler: alphaTab.IScrollHandler | undefined = undefined
    masterVolume = 1
    metronomeVolume = 0
    countInVolume = 0
    speed = 1
    player: unknown = null
    score: alphaTab.model.Score | null = null
    tickCache: alphaTab.midi.MidiTickLookup | null = null
    held: Range = null
    constructor(_el: HTMLElement, settings: { player: Record<string, unknown> }) {
        this.settings = { player: { ...settings.player }, core: {} }
        FakeApi.made.push(this)
        const model = (bar: number, i: number) =>
            this.score!.tracks[0]!.staves[0]!.bars[bar]!.voices[0]!.beats[i]!
        const system = (line: number) => ({
            index: line,
            visualBounds: { x: 0, y: line * 100, w: 640, h: 80 },
            realBounds: { x: 0, y: line * 100, w: 640, h: 80 }
        })
        this.renderer['boundsLookup'] = {
            staffSystems: [0, 1, 2, 3].map(system),
            findBeat(beat: alphaTab.model.Beat) {
                const bar = beat.voice.bar.index
                const line = Math.floor(bar / 16)
                const x = (bar % 16) * 40
                return {
                    onNotesX: x + beat.index * 10 + 5,
                    realBounds: { x: x + beat.index * 10, y: line * 100, w: 10, h: 80 },
                    beat,
                    barBounds: {
                        masterBarBounds: {
                            visualBounds: { x, y: line * 100 + 4, w: 40, h: 70 },
                            realBounds: { x, y: line * 100, w: 40, h: 80 },
                            staffSystemBounds: system(line)
                        }
                    }
                }
            },
            getBeatAtPos(x: number, y: number) {
                const line = Math.floor(y / 100)
                if (line < 0 || line > 3 || y - line * 100 > 80) return null
                const at = Math.max(0, Math.min(639, x))
                return model(line * 16 + Math.floor(at / 40), Math.floor((at % 40) / 10))
            }
        }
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
    set isLooping(on: boolean) {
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
        // As alphaTab: its lookup finds no beat past the end of the range it plays.
        if (this.tickCache) this.tickCache.playbackRange = range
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

describe('the ends of the range in the score with the speed trainer and the loop: line (#98, slices 5 to 7)', () => {
    const assets = { scriptFile: null, font: 'data:font/woff2;base64,', soundFont: 'sonivox.sf3' }
    const tick = () => new Promise((r) => setTimeout(r, 0))

    /**
     * A 64-bar tab at 50 %, the trainer on (Loop on bar 10, from the position bar), one pass per
     * step, playing; its grips and the count-in row.
     */
    async function trained(line = '', onKeepLoop?: (value: string) => void) {
        FakeApi.made = []
        const h = document.createElement('div')
        document.body.appendChild(h)
        const result = renderTab('tab', line + bars(64), h, {
            alphaTab: fakeModule(),
            assets,
            onKeepLoop
        })
        await result.ready
        const api = FakeApi.made[0]!
        // The lane: 640 px wide, 10 px a bar of 64.
        for (const el of h.querySelectorAll<HTMLElement>('.mn-tab-lane, .mn-tab-range'))
            el.getBoundingClientRect = () =>
                ({ left: 0, width: 640, top: 0, height: 24 }) as DOMRect
        const q = <E extends Element = HTMLElement>(cls: string) => h.querySelector<E>(cls)
        const lane = q('.mn-tab-lane')!
        // Loop on bar 10 from the position bar, unless a `loop:` line gave the range.
        if (!line)
            for (const type of ['pointerdown', 'pointerup'])
                lane.dispatchEvent(
                    new PointerEvent(type, { bubbles: true, clientX: 95, pointerId: 1 })
                )
        const row = (label: string) => {
            const el = [...h.querySelectorAll<HTMLElement>('.mn-settings-row')].find(
                (r) => r.querySelector('.mn-settings-label')?.textContent === label
            )!
            const [less, more] = [...el.querySelectorAll<HTMLButtonElement>('button')]
            return {
                value: () => el.querySelector('.mn-trainer-value')!.textContent,
                less: less!,
                more: more!
            }
        }
        q<HTMLButtonElement>('.mn-tab-bar .mn-tempo-unit')!.click()
        for (let i = 0; i < 10; i++) q<HTMLButtonElement>('.mn-tab-bar .mn-tempo-down')!.click()
        q<HTMLButtonElement>('.mn-tab-trainer')!.click()
        row('Passes per step').less.click()
        const count = (value: string) =>
            q<HTMLButtonElement>(`.mn-tab-count [data-value="${value}"]`)!.click()
        const play = async () => {
            q<HTMLButtonElement>('.mn-tab-bar .mn-play-toggle')!.click()
            api.player = {}
            api.playerReady.fire()
            await tick()
            await tick()
        }
        const state = (playing: boolean, stopped = false) =>
            api.playerStateChanged.fire({ state: playing ? 1 : 0, stopped })
        const grips = [...h.querySelectorAll<HTMLElement>('.mn-tab-surface .mn-tab-grip')]
        const at = (grip: number, type: string, x: number, y: number) =>
            grips[grip]!.dispatchEvent(
                new PointerEvent(type, {
                    bubbles: true,
                    cancelable: true,
                    clientX: x,
                    clientY: y,
                    pointerId: 7,
                    pointerType: 'mouse'
                })
            )
        /** A grip pressed where it stands. */
        const press = (grip: number) => {
            const [x, y] = [grips[grip]!.style.left, grips[grip]!.style.top].map(parseFloat)
            at(grip, 'pointerdown', x!, y! + 20)
        }
        const label = () => q('.mn-tab-chip')!.getAttribute('aria-label')
        const pass = () => q('.mn-tab-chip .mn-tab-pass')!.textContent
        const player = api.settings.player
        const settings = () => [player['enableSeekToClick'], player['enablePlaybackRangeSelection']]
        return {
            h,
            api,
            result,
            q,
            row,
            count,
            play,
            state,
            grips,
            at,
            press,
            label,
            pass,
            settings
        }
    }

    it('a range changed by a grip while the trainer runs restarts the run once, at the release, from the speed now; the same bars again keep the run', async () => {
        const { api, result, row, play, at, press, label, pass } = await trained()
        expect(label()).toBe('Loop: bar 10')
        await play()
        api.playerFinished.fire()
        api.playerFinished.fire()
        expect(api.speed).toBe(0.6)
        expect(pass()).toBe(' · 3')
        // The end dragged over many bars and two lines: each move shows the range, none of them
        // restarts the run.
        press(1)
        for (const [x, y] of [
            [100, 130],
            [300, 230],
            [600, 30],
            [85, 130]
        ] as const) {
            at(1, 'pointermove', x, y)
            expect(pass()).toBe(' · 3')
            expect(row('Start').value()).toBe('50 %')
        }
        at(1, 'pointerup', 85, 130)
        expect(label()).toBe('Loop: bars 10 to 19')
        // One restart: pass 1 at the speed now, which stays.
        expect(pass()).toBe(' · 1')
        expect(row('Start').value()).toBe('60 %')
        expect(api.speed).toBe(0.6)
        api.playerFinished.fire()
        expect(api.speed).toBe(0.65)
        expect(pass()).toBe(' · 2')
        // Dragged away and back to the same bars: the same range, the run goes on.
        press(1)
        at(1, 'pointermove', 500, 230)
        at(1, 'pointermove', 85, 130)
        at(1, 'pointerup', 85, 130)
        expect(label()).toBe('Loop: bars 10 to 19')
        expect(pass()).toBe(' · 2')
        expect(row('Start').value()).toBe('60 %')
        api.playerFinished.fire()
        expect(api.speed).toBe(0.7)
        result.destroy()
    })

    it("Every pass: a grip dragged in a pass's count-in reaches alphaTab at its end, the music kept; the click settings come back; the run restarts once", async () => {
        const { api, result, count, play, state, at, press, label, pass, settings } =
            await trained()
        count('pass')
        await play()
        state(true)
        state(true)
        // A pass ends: the next speed, then its count-in from the range's start.
        api.playerFinished.fire()
        expect(api.speed).toBe(0.55)
        expect(pass()).toBe(' · 2')
        api.at = 9 * BAR
        state(false, true)
        expect(api.calls.at(-1)).toBe('play 1')
        state(true)
        expect(settings()).toEqual([false, false])
        api.calls.length = 0
        press(1)
        at(1, 'pointermove', 100, 130)
        at(1, 'pointerup', 100, 130)
        expect(label()).toBe('Loop: bars 10 to 19')
        expect(pass()).toBe(' · 1')
        // Nothing reaches alphaTab while it counts in: a seek then plays every note it skips.
        expect(api.calls).toEqual([])
        expect(settings()).toEqual([false, false])
        // Its end: the range, and the music where it was (the range's start).
        state(true)
        expect(api.calls).toEqual([`range ${9 * BAR}-${19 * BAR}`, `tickPosition ${9 * BAR}`])
        expect(settings()).toEqual([true, true])
        expect(api.speed).toBe(0.55)
        api.playerFinished.fire()
        expect(api.speed).toBe(0.6)
        expect(pass()).toBe(' · 2')
        result.destroy()
    })

    it("Every pass: a grip pressed in a pass's count-in and let go after its end gives the range at the release; the click settings come back at the count-in's end", async () => {
        const { api, result, count, play, state, at, press, label, pass, settings } =
            await trained()
        count('pass')
        await play()
        state(true)
        state(true)
        api.playerFinished.fire()
        api.at = 9 * BAR
        state(false, true)
        state(true)
        api.calls.length = 0
        press(1)
        at(1, 'pointermove', 100, 130)
        // The count-in ends while the grip is held: the settings back (the grip is no press on
        // the score), nothing given yet.
        state(true)
        expect(settings()).toEqual([true, true])
        expect(api.calls).toEqual([])
        expect(pass()).toBe(' · 2')
        // The music moves on in bar 10; the release gives the range at once and keeps it there.
        api.at = 9 * BAR + 500
        at(1, 'pointerup', 100, 130)
        expect(label()).toBe('Loop: bars 10 to 19')
        expect(api.calls).toEqual([
            `range ${9 * BAR}-${19 * BAR}`,
            `tickPosition ${9 * BAR}`,
            `tickPosition ${9 * BAR + 500}`
        ])
        expect(pass()).toBe(' · 1')
        expect(api.speed).toBe(0.55)
        result.destroy()
    })

    it("a grip held across a pass's end where the trainer steps: alphaTab's scroll waits for the press, the speed steps, and its scroll comes back at the release", async () => {
        for (const each of [false, true]) {
            const { api, result, count, play, state, press, at, grips, pass } = await trained()
            if (each) count('pass')
            await play()
            state(true)
            if (each) state(true)
            const host = { forceScrollTo() {}, onBeatCursorUpdating() {}, [Symbol.dispose]() {} }
            api.customScrollHandler = host
            press(0)
            at(0, 'pointermove', 360, 32)
            const still = api.customScrollHandler
            expect(still).not.toBe(host)
            api.playerFinished.fire()
            if (each) {
                state(false, true)
                state(true)
                state(true)
            }
            expect(api.speed).toBe(0.55)
            expect(pass()).toBe(' · 2')
            // Still pressed: Follow scrolls nothing (`.mn-pressed`), nor alphaTab.
            expect(api.customScrollHandler).toBe(still)
            expect(grips[0]!.classList.contains('mn-pressed')).toBe(true)
            at(0, 'pointerup', 360, 32)
            expect(api.customScrollHandler).toBe(host)
            expect(grips[0]!.classList.contains('mn-pressed')).toBe(false)
            result.destroy()
        }
    })

    it("a range grown in a pass's count-in stays drawn on the score with its grips while it waits for alphaTab, and after", async () => {
        const { h, api, result, q, count, play, state, grips, at, press, label } = await trained()
        count('pass')
        await play()
        state(true)
        state(true)
        expect(api.held).toEqual({ startTick: 9 * BAR, endTick: 10 * BAR })
        const drawn = () => [
            h.querySelectorAll('.mn-tab-spans > div').length,
            ...grips.map((g) => g.hidden)
        ]
        api.playerFinished.fire()
        state(false, true)
        state(true)
        // A grip dragged past the end alphaTab plays to: the score shows the new range.
        press(1)
        at(1, 'pointermove', 100, 130)
        expect(drawn()).toEqual([2, false, false])
        at(1, 'pointerup', 100, 130)
        expect(label()).toBe('Loop: bars 10 to 19')
        expect(drawn()).toEqual([2, false, false])
        expect(grips[1]!.style.top).toBe('104px')
        // alphaTab's lookup keeps the range alphaTab plays, until the count-in's end.
        expect(api.tickCache!.playbackRange).toEqual({ startTick: 9 * BAR, endTick: 10 * BAR })
        state(true)
        expect(api.held).toEqual({ startTick: 9 * BAR, endTick: 19 * BAR })
        expect(api.tickCache!.playbackRange).toEqual({ startTick: 9 * BAR, endTick: 19 * BAR })
        expect(drawn()).toEqual([2, false, false])
        // The end handle of the position bar, in the next pass's count-in: the same.
        api.playerFinished.fire()
        state(false, true)
        state(true)
        const end = q('.mn-tab-position .mn-tab-handle:last-of-type')!
        for (let i = 0; i < 8; i++)
            end.dispatchEvent(
                new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true })
            )
        expect(label()).toBe('Loop: bars 10 to 27')
        expect(drawn()).toEqual([2, false, false])
        expect(grips[1]!.style.top).toBe('104px')
        expect(grips[1]!.style.left).toBe('440px')
        state(true)
        expect(drawn()).toEqual([2, false, false])
        result.destroy()
    })

    it('a `loop:` line with the trainer: the trainer hears its range, the pass shows from the first pass, and the first drag of a grip restarts the run once, at its release', async () => {
        const kept: string[] = []
        const { h, api, result, row, play, at, press, label, pass, q } = await trained(
            'loop: 5-8\n',
            (value) => kept.push(value)
        )
        expect(label()).toBe('Loop: bars 5 to 8')
        expect(q('.mn-tab-chip .mn-tab-pass')!.hidden).toBe(false)
        expect(pass()).toBe(' · 1')
        // The chip: the bars, the pass, Keep (hidden: the loop is the line's), the clear button.
        expect(
            [...q('.mn-tab-chip')!.children].map((el) => el.className || el.textContent)
        ).toEqual(['Bars 5-8', 'mn-tab-pass', 'mn-tab-keep-loop', 'mn-tab-clear'])
        expect(q('.mn-tab-keep-loop')!.hidden).toBe(true)
        await play()
        expect(api.held).toEqual({ startTick: 4 * BAR, endTick: 8 * BAR })
        api.playerFinished.fire()
        api.playerFinished.fire()
        expect(api.speed).toBe(0.6)
        expect(pass()).toBe(' · 3')
        // The end grip dragged: no move restarts the run (the trainer had the range already).
        press(1)
        for (const [x, y] of [
            [400, 30],
            [300, 130],
            [505, 30]
        ] as const) {
            at(1, 'pointermove', x, y)
            expect(pass()).toBe(' · 3')
            expect(row('Start').value()).toBe('50 %')
        }
        at(1, 'pointerup', 505, 30)
        expect(label()).toBe('Loop: bars 5 to 13')
        expect(pass()).toBe(' · 1')
        expect(row('Start').value()).toBe('60 %')
        // Keep after the drag: the line of the new loop.
        const keep = q<HTMLButtonElement>('.mn-tab-keep-loop')!
        expect(keep.hidden).toBe(false)
        keep.click()
        expect(kept).toEqual(['5-13'])
        expect(pass()).toBe(' · 1')
        expect(h.querySelector('.mn-tab-chip')!.textContent).toBe('Bars 5-13 · 1Keep×')
        result.destroy()
    })

    it('Keep and the trainer share the live region: "Loop kept" and a step said right after it are two nodes, both read, and so the other way round', async () => {
        const { h, api, result, play, q } = await trained('loop: 5-8\n', () => {})
        await play()
        const live = q('.mn-tab-position [role="status"]')!
        const texts = () => [...live.children].map((node) => node.textContent)
        const end = q('.mn-tab-position .mn-tab-handle:last-of-type')!
        const key = () =>
            end.dispatchEvent(
                new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true })
            )
        key()
        q<HTMLButtonElement>('.mn-tab-keep-loop')!.click()
        api.playerFinished.fire()
        expect(api.speed).toBe(0.55)
        expect(texts()).toEqual(['Loop kept', 'Speed 55 %'])
        api.playerFinished.fire()
        expect(texts()).toEqual(['Speed 55 %', 'Speed 60 %'])
        key()
        q<HTMLButtonElement>('.mn-tab-keep-loop')!.click()
        expect(texts()).toEqual(['Speed 60 %', 'Loop kept'])
        expect(live.getAttribute('aria-atomic')).toBe('false')
        expect(h.querySelectorAll('[role="status"]')).toHaveLength(1)
        result.destroy()
    })

    it("a `loop:` line's range reaches alphaTab once, at the first Play; a grip dragged away and back to it sends nothing (the same range)", async () => {
        const { api, result, play, at, press, label } = await trained('loop: 5-8\n')
        expect(api.calls.filter((c) => c.startsWith('range'))).toEqual([])
        await play()
        expect(api.calls.filter((c) => c.startsWith('range'))).toEqual([
            `range ${4 * BAR}-${8 * BAR}`
        ])
        api.calls.length = 0
        press(1)
        at(1, 'pointermove', 505, 30)
        at(1, 'pointermove', 315, 30)
        at(1, 'pointerup', 315, 30)
        expect(label()).toBe('Loop: bars 5 to 8')
        expect(api.calls.filter((c) => /^(range|tickPosition)/.test(c))).toEqual([])
        result.destroy()
    })
})
