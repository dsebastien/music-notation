import { describe, expect, it } from 'bun:test'
import { HEAVY_TIMEOUT } from '../test-setup.js'
import * as alphaTab from '@coderline/alphatab'
import { listeners } from '../playback/listeners.fixture.js'
import { translatorFor } from '../i18n/translate.js'
import { songTimes, timeOfTick } from './before-play.js'
import {
    keyTarget,
    playedBars,
    positionBar,
    printed,
    positionShown,
    type PlayedBar
} from './position-bar.js'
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

/** `n` bars of four quarters at 120 BPM: 2 s a bar. */
const bars = (n: number, head = '\\tempo 120 .\n') =>
    head + Array.from({ length: n }, () => ':4 0.6 0.6 0.6 0.6').join(' | ')

/** Bars 1 2 1 2 3: a repeat, a tempo change (60 BPM from bar 2), 3/4 in bar 3. */
const REPEATS =
    '\\tempo 120 .\n\\ts 4 4\n\\ro :4 0.6 0.6 0.6 0.6 | \\rc 2 \\tempo 60 0.6 0.6 0.6 0.6 | \\ts 3 4 0.6 0.6 0.6'

describe('the bars of the position bar (#99)', () => {
    it('lists the bars as they are played, repeats played out, with their ticks and beats', () => {
        const { lookup } = midiOf(REPEATS)
        const played = playedBars(lookup)
        expect(played.map((bar) => bar.index)).toEqual([0, 1, 0, 1, 2])
        expect(played.map((bar) => bar.start)).toEqual([0, 3840, 7680, 11520, 15360])
        expect(played.at(-1)).toEqual({ index: 2, number: 3, start: 15360, end: 18240, beat: 960 })
    })

    it('numbers the bars by their index from an alphaTab without `barNumber`', () => {
        expect(printed({ index: 0 })).toBe(1)
        expect(printed({ index: 4 })).toBe(5)
        // With it: as printed, 0 for a pickup bar (NaN), a custom number as it is.
        expect(printed({ index: 0, barNumber: NaN })).toBe(0)
        expect(printed({ index: 1, barNumber: 10 })).toBe(10)
        // A stand-in of alphaTab's tick lookup whose bars have no `barNumber`.
        const { lookup } = midiOf(REPEATS)
        const older = {
            masterBars: lookup.masterBars.map(({ start, end, masterBar }) => ({
                start,
                end,
                masterBar: {
                    index: masterBar.index,
                    timeSignatureDenominator: masterBar.timeSignatureDenominator
                }
            }))
        }
        expect(playedBars(older).map((bar) => bar.number)).toEqual([1, 2, 1, 2, 3])
    })

    it('shows for 8 played bars and more, for a piece with parts, and always on one line', () => {
        expect(positionShown(7, false, false)).toBe(false)
        expect(positionShown(8, false, false)).toBe(true)
        expect(positionShown(3, true, false)).toBe(true)
        expect(positionShown(1, false, true)).toBe(true)
    })
})

describe('the keys of the position bar (#99)', () => {
    const { lookup } = midiOf(REPEATS)
    const played = playedBars(lookup)
    const key = (tick: number, name: string, shift = false, stops?: number[]) =>
        keyTarget(played, tick, name, shift, stops)

    it('moves by bar: the next bar, back to the start of this bar, or to the one before in its first beat', () => {
        expect(key(0, 'ArrowRight')).toBe(3840)
        expect(key(5000, 'ArrowRight')).toBe(7680)
        expect(key(5000, 'ArrowLeft')).toBe(3840)
        expect(key(3840 + 200, 'ArrowLeft')).toBe(0)
        expect(key(0, 'ArrowLeft')).toBe(0)
        // The last bar stays the last.
        expect(key(16000, 'ArrowRight')).toBe(15360)
    })

    it('Up acts as Right and Down as Left, as on any slider, with Shift a beat', () => {
        for (const tick of [0, 3840 + 200, 5000, 9000, 16000]) {
            expect(key(tick, 'ArrowUp')).toBe(key(tick, 'ArrowRight'))
            expect(key(tick, 'ArrowDown')).toBe(key(tick, 'ArrowLeft'))
            expect(key(tick, 'ArrowUp', true)).toBe(key(tick, 'ArrowRight', true))
            expect(key(tick, 'ArrowDown', true)).toBe(key(tick, 'ArrowLeft', true))
        }
        expect(key(5000, 'ArrowUp')).toBe(7680)
        expect(key(5000, 'ArrowDown')).toBe(3840)
    })

    it('moves by beat with Shift, across bar lines', () => {
        expect(key(0, 'ArrowRight', true)).toBe(960)
        expect(key(3840 - 960, 'ArrowRight', true)).toBe(3840)
        expect(key(3840, 'ArrowLeft', true)).toBe(2880)
        expect(key(3840 + 500, 'ArrowLeft', true)).toBe(3840)
        // The last beat of the song stays.
        expect(key(17280, 'ArrowRight', true)).toBe(17280)
    })

    it('goes to the start and the last bar, and eight bars at a time without parts', () => {
        expect(key(9000, 'Home')).toBe(0)
        expect(key(0, 'End')).toBe(15360)
        expect(key(0, 'PageDown')).toBe(15360)
        expect(key(15360, 'PageUp')).toBe(0)
        const { lookup: long } = midiOf(bars(20))
        const twenty = playedBars(long)
        expect(keyTarget(twenty, 0, 'PageDown', false)).toBe(8 * 3840)
        expect(keyTarget(twenty, 9 * 3840, 'PageUp', false)).toBe(3840)
        // The parts' starts (slice 2) when it has them.
        expect(keyTarget(twenty, 3 * 3840, 'PageDown', false, [0, 5, 12])).toBe(5 * 3840)
        expect(keyTarget(twenty, 3 * 3840, 'PageUp', false, [0, 5, 12])).toBe(0)
        expect(keyTarget(twenty, 0, 'Space', false)).toBeNull()
    })
})

/** Where the thumb is, 0 to 1, from its transform. */
const posOf = (row: HTMLElement) =>
    Number(
        /translateX\(([\d.e-]+)%\)/.exec(
            row.querySelector<HTMLElement>('.mn-tab-thumb')!.style.transform
        )?.[1]
    ) / 100

describe('the position bar (#99)', () => {
    function made(tex = bars(64), language: 'en' | 'fr' = 'en') {
        const { score, midi, lookup } = midiOf(tex)
        const song = songTimes(midi)
        const played = playedBars(lookup)
        const seeks: [number, boolean][] = []
        const bar = positionBar(
            document,
            translatorFor(language),
            song,
            played,
            score.masterBars.length,
            (tick, done) => seeks.push([tick, done]) > 0
        )
        document.body.appendChild(bar.el)
        const lane = bar.el.querySelector<HTMLElement>('.mn-tab-lane')!
        lane.getBoundingClientRect = () =>
            ({ left: 100, width: 400, top: 0, height: 24 }) as DOMRect
        const track = bar.el.querySelector<HTMLElement>('[role="slider"]')!
        return { bar, song, played, seeks, lane, track }
    }
    const pointer = (el: HTMLElement, type: string, x: number, type2 = 'mouse') =>
        el.dispatchEvent(
            new PointerEvent(type, { bubbles: true, clientX: x, pointerId: 1, pointerType: type2 })
        )

    it('is a slider in time order, named, with the time at both ends and the layers of the next slices', () => {
        const { bar, track } = made()
        expect(bar.el.classList.contains('mn-tab-position')).toBe(true)
        expect(track.getAttribute('aria-label')).toBe('Position in the song')
        expect(track.tabIndex).toBe(0)
        bar.show(0, 0, 128000)
        expect(track.getAttribute('aria-valuemin')).toBe('0')
        expect(track.getAttribute('aria-valuemax')).toBe('128')
        expect(track.getAttribute('aria-valuetext')).toBe('Bar 1 of 64')
        expect(bar.el.querySelector('.mn-tab-elapsed')!.textContent).toBe('0:00')
        expect(bar.el.querySelector('.mn-tab-total')!.textContent).toBe('2:08')
        // Bar 12 starts at 22 s; the played part and the thumb move by transforms.
        bar.show(11 * 3840 + 10, 22000, 128000)
        expect(track.getAttribute('aria-valuetext')).toBe('Bar 12 of 64')
        expect(track.getAttribute('aria-valuenow')).toBe('22')
        expect(posOf(bar.el)).toBe(22000 / 128000)
        expect(bar.el.querySelector<HTMLElement>('.mn-tab-played')!.style.transform).toBe(
            `scaleX(${22000 / 128000})`
        )
        expect(bar.el.querySelector('.mn-tab-elapsed')!.textContent).toBe('0:22')
        // The layers slices 2 and 3 draw in: in the lane, apart, the parts hidden from readers.
        expect(bar.parts.parentElement === lane(bar)).toBe(true)
        expect(bar.range.parentElement === lane(bar)).toBe(true)
        expect(bar.parts.getAttribute('aria-hidden')).toBe('true')
        expect(bar.at(11 * 3840)).toBeCloseTo(22 / 128, 9)
        bar.destroy()
        function lane(b: typeof bar) {
            return b.el.querySelector('.mn-tab-lane')
        }
    })

    it("is made in the block's own document (a popout window), never the page's", () => {
        const other = document.implementation.createHTMLDocument('popout')
        const { score, midi, lookup } = midiOf(bars(8))
        const bar = positionBar(
            other,
            translatorFor('en'),
            songTimes(midi),
            playedBars(lookup),
            score.masterBars.length,
            () => true
        )
        expect(bar.el.ownerDocument === other).toBe(true)
        expect([...bar.el.querySelectorAll('*')].every((e) => e.ownerDocument === other)).toBe(true)
        bar.destroy()
    })

    it('says the bar in French', () => {
        const { bar, track } = made(bars(64), 'fr')
        bar.show(11 * 3840, 22000, 128000)
        expect(track.getAttribute('aria-label')).toBe('Position dans le morceau')
        expect(track.getAttribute('aria-valuetext')).toBe('Mesure 12 sur 64')
        bar.destroy()
    })

    it('says the bar as printed, the second time through a repeat too, and its part when slice 2 names it', () => {
        const { bar, track } = made(REPEATS)
        bar.show(7680 + 10, 6000, 15000)
        expect(track.getAttribute('aria-valuetext')).toBe('Bar 1 of 3')
        bar.nameOf = (at: PlayedBar) => (at.index === 1 ? 'Chorus' : null)
        bar.show(11520 + 10, 8000, 15000)
        expect(track.getAttribute('aria-valuetext')).toBe('Bar 2 of 3, Chorus')
        bar.destroy()
    })

    it("leaves presses on the range layer to slice 3's handles: no seek, no drag", () => {
        const { bar, seeks, lane } = made()
        bar.show(0, 0, 128000)
        const handle = bar.range.appendChild(document.createElement('div'))
        pointer(handle, 'pointerdown', 300)
        pointer(lane, 'pointermove', 350)
        pointer(lane, 'pointerup', 350)
        expect(seeks).toEqual([])
        expect(bar.el.classList.contains('mn-tab-dragging')).toBe(false)
        expect(posOf(bar.el)).toBe(0)
        bar.destroy()
    })

    it('refresh() says the bar again at once, with a part name set later (slice 2)', () => {
        const { bar, track } = made()
        bar.show(11 * 3840 + 10, 22000, 128000)
        expect(track.getAttribute('aria-valuetext')).toBe('Bar 12 of 64')
        bar.nameOf = () => 'Verse 1'
        bar.refresh()
        expect(track.getAttribute('aria-valuetext')).toBe('Bar 12 of 64, Verse 1')
        bar.destroy()
    })

    it('has its polite live region from the start (a region made at first use is often not read)', () => {
        const { bar } = made()
        const live = bar.el.querySelector('[role="status"]')
        expect(live).not.toBeNull()
        expect(live!.getAttribute('aria-live')).toBe('polite')
        expect(live!.getAttribute('aria-atomic')).toBe('false')
        expect(live!.textContent).toBe('')
        bar.say('Loop off')
        expect(bar.el.querySelectorAll('[role="status"]')).toHaveLength(1)
        expect(live!.getAttribute('role')).toBe('status')
        expect(live!.textContent).toBe('Loop off')
        bar.destroy()
    })

    it('one node per message: a message right after another is its own node, and no text joins another', () => {
        const { bar } = made()
        const live = bar.el.querySelector('[role="status"]')!
        const texts = () => [...live.children].map((node) => node.textContent)
        bar.say('Loop kept')
        bar.say('Speed 60 %')
        expect(texts()).toEqual(['Loop kept', 'Speed 60 %'])
        expect(live.childNodes).toHaveLength(2)
        bar.destroy()
    })

    it('keeps only the last two nodes, never grows a text, and the same words said again are a new node', () => {
        const { bar } = made()
        const live = bar.el.querySelector('[role="status"]')!
        const nodes: Element[] = []
        for (let i = 0; i < 5; i++) {
            bar.say('Loop kept')
            const node = live.lastElementChild!
            expect(nodes).not.toContain(node)
            nodes.push(node)
            expect(live.children.length).toBeLessThanOrEqual(2)
            expect([...live.children].map((child) => child.textContent)).toEqual(
                i ? ['Loop kept', 'Loop kept'] : ['Loop kept']
            )
        }
        // A node's text never changes once added.
        expect(nodes.map((node) => node.textContent)).toEqual(Array<string>(5).fill('Loop kept'))
        bar.say('Speed 80 %')
        expect([...live.children].map((child) => child.textContent)).toEqual([
            'Loop kept',
            'Speed 80 %'
        ])
        expect(bar.el.querySelectorAll('[role="status"]')).toHaveLength(1)
        bar.destroy()
    })

    it('a click seeks at once to the time under the pointer', () => {
        const { bar, song, seeks, lane } = made()
        bar.show(0, 0, 128000)
        // A quarter of the way: 32 s, bar 17.
        pointer(lane, 'pointerdown', 200)
        pointer(lane, 'pointerup', 200)
        expect(seeks.at(-1)).toEqual([16 * 3840, true])
        expect(timeOfTick(song, seeks.at(-1)![0])).toBeCloseTo(32000, 6)
        bar.destroy()
    })

    it('a drag moves the thumb and the time, seeks at the release, and crosses 64 bars in one drag', () => {
        const { bar, seeks, lane, track } = made()
        bar.show(0, 0, 128000)
        pointer(lane, 'pointerdown', 100)
        pointer(lane, 'pointermove', 300)
        expect(seeks.at(-1)).toEqual([32 * 3840, false])
        expect(bar.el.querySelector('.mn-tab-elapsed')!.textContent).toBe('1:04')
        expect(track.getAttribute('aria-valuetext')).toBe('Bar 33 of 64')
        // The music's own positions don't move the thumb back while the drag runs.
        bar.show(3840, 2000, 128000)
        expect(posOf(bar.el)).toBe(0.5)
        // Past the end: the start of the last bar, as End (the very end stops the music).
        pointer(lane, 'pointermove', 900)
        expect(seeks.at(-1)).toEqual([63 * 3840, false])
        pointer(lane, 'pointerup', 900)
        expect(seeks.at(-1)).toEqual([63 * 3840, true])
        expect(seeks.filter(([, done]) => done)).toHaveLength(1)
        bar.destroy()
    })

    it('a click on the last pixel goes to the start of the last bar, as End does', () => {
        const { bar, seeks, lane } = made()
        bar.show(0, 0, 128000)
        pointer(lane, 'pointerdown', 499.9)
        pointer(lane, 'pointerup', 500)
        expect(seeks.at(-1)).toEqual([63 * 3840, true])
        // Inside the last bar: its start too; before it, the point itself.
        pointer(lane, 'pointerdown', 100 + 400 * (63.5 / 64))
        pointer(lane, 'pointerup', 100 + 400 * (63.5 / 64))
        expect(seeks.at(-1)).toEqual([63 * 3840, true])
        pointer(lane, 'pointerdown', 100 + 400 * (62.5 / 64))
        pointer(lane, 'pointerup', 100 + 400 * (62.5 / 64))
        expect(seeks.at(-1)).toEqual([62 * 3840 + 1920, true])
        bar.destroy()
    })

    it('keeps the seek shown until the music says it is there, not for ever', () => {
        const { bar, lane } = made()
        bar.show(0, 0, 128000)
        pointer(lane, 'pointerdown', 300)
        pointer(lane, 'pointerup', 300)
        // Positions from before the seek: held.
        bar.show(100, 50, 128000)
        expect(posOf(bar.el)).toBe(0.5)
        // The music there: shown.
        bar.show(32 * 3840 + 40, 64020, 128000)
        expect(posOf(bar.el)).toBeCloseTo(64020 / 128000, 9)
        // A seek the player never answers: its positions show again after a while.
        pointer(lane, 'pointerdown', 150)
        pointer(lane, 'pointerup', 150)
        for (let i = 0; i < 40; i++) bar.show(32 * 3840 + 40, 64020, 128000)
        expect(posOf(bar.el)).toBeCloseTo(64020 / 128000, 9)
        bar.destroy()
    })

    it('the keys move by bar and beat, Home and End, and seek at once', () => {
        const { bar, seeks, track } = made()
        bar.show(0, 0, 128000)
        const press = (key: string, shiftKey = false) =>
            track.dispatchEvent(new KeyboardEvent('keydown', { key, shiftKey, bubbles: true }))
        press('ArrowRight')
        expect(seeks.at(-1)).toEqual([3840, true])
        // A second press before the music answers goes on from there.
        press('ArrowRight')
        expect(seeks.at(-1)).toEqual([7680, true])
        press('ArrowRight', true)
        expect(seeks.at(-1)).toEqual([7680 + 960, true])
        press('End')
        expect(seeks.at(-1)).toEqual([63 * 3840, true])
        press('Home')
        expect(seeks.at(-1)).toEqual([0, true])
        // Space is not the slider's (it plays in full screen).
        const space = new KeyboardEvent('keydown', { key: ' ', bubbles: true, cancelable: true })
        track.dispatchEvent(space)
        expect(space.defaultPrevented).toBe(false)
        bar.destroy()
    })

    it('takes the keys it handles from the page (no scroll), and leaves the others', () => {
        const { bar, seeks, track } = made()
        bar.show(20 * 3840, 40000, 128000)
        const handled = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'PageUp', 'PageDown']
        for (const key of [...handled, 'Home', 'End']) {
            for (const shiftKey of [false, true]) {
                const event = new KeyboardEvent('keydown', {
                    key,
                    shiftKey,
                    bubbles: true,
                    cancelable: true
                })
                const before = seeks.length
                track.dispatchEvent(event)
                expect([key, shiftKey, event.defaultPrevented]).toEqual([key, shiftKey, true])
                expect(seeks.length).toBe(before + 1)
            }
        }
        for (const key of [' ', 'Enter', 'Tab', 'a', 'Escape']) {
            const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true })
            track.dispatchEvent(event)
            expect([key, event.defaultPrevented]).toEqual([key, false])
        }
        bar.destroy()
    })

    it('a drag the browser takes (pointercancel, lost capture) seeks nothing and goes back to where the music is', () => {
        for (const type of ['pointercancel', 'lostpointercapture']) {
            const { bar, seeks, lane, track } = made()
            bar.show(3840, 2000, 128000)
            pointer(lane, 'pointerdown', 100)
            pointer(lane, 'pointermove', 300)
            expect(posOf(bar.el)).toBe(0.5)
            expect(bar.el.classList.contains('mn-tab-dragging')).toBe(true)
            pointer(lane, type, 300)
            expect([type, bar.el.classList.contains('mn-tab-dragging')]).toEqual([type, false])
            expect([type, posOf(bar.el)]).toEqual([type, 2000 / 128000])
            expect(track.getAttribute('aria-valuetext')).toBe('Bar 2 of 64')
            expect(seeks.filter(([, done]) => done)).toEqual([])
            // The drag is over: the music's positions show again, a release seeks nothing.
            bar.show(2 * 3840, 4000, 128000)
            expect(posOf(bar.el)).toBe(4000 / 128000)
            pointer(lane, 'pointerup', 300)
            expect(seeks.filter(([, done]) => done)).toEqual([])
            bar.destroy()
        }
    })

    it('destroy() during a drag ends it: no drag left, nothing seeks after', () => {
        const { bar, seeks, lane } = made()
        bar.show(0, 0, 128000)
        pointer(lane, 'pointerdown', 100)
        pointer(lane, 'pointermove', 300)
        const sent = seeks.length
        bar.destroy()
        expect(bar.el.classList.contains('mn-tab-dragging')).toBe(false)
        pointer(lane, 'pointermove', 400)
        pointer(lane, 'pointerup', 400)
        expect(seeks).toHaveLength(sent)
        expect(seeks.filter(([, done]) => done)).toEqual([])
    })

    it('stops the press from reaching an editor, and leaves nothing listening on the document after a drag or a destroy', () => {
        const watch = listeners(document)
        const { bar, lane } = made()
        let reached = false
        document.body.addEventListener('mousedown', () => (reached = true), { once: true })
        bar.el.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }))
        expect(reached).toBe(false)
        pointer(lane, 'pointerdown', 150, 'touch')
        pointer(lane, 'pointermove', 250, 'touch')
        pointer(lane, 'pointerup', 250, 'touch')
        pointer(lane, 'pointerdown', 150)
        bar.el.remove()
        bar.destroy()
        expect(watch.now()).toEqual([])
        watch.stop()
    })
})

/** An alphaTab API stand-in with alphaTab's real score, MIDI and tick lookup; draws nothing. */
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
class FakeApi {
    static made: FakeApi[] = []
    static shape: (api: FakeApi) => void = () => {}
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
    player: unknown = null
    score: alphaTab.model.Score | null = null
    tickCache: alphaTab.midi.MidiTickLookup | null = null
    playbackSpeed = 1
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
    highlightPlaybackRange() {
        this.calls.push('highlight')
    }
    applyPlaybackRangeFromHighlight() {
        this.calls.push('apply')
    }
    /** Its player seeks and says so a moment later. */
    set tickPosition(tick: number) {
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
        LayoutMode: { Page: 0, Horizontal: 1 },
        synth: { PlayerState: { Paused: 0, Playing: 1 } }
    }) as unknown as AlphaTabModule

describe('the position bar of a tab (#99)', () => {
    const assets = { scriptFile: null, font: 'data:font/woff2;base64,', soundFont: 'sonivox.sf3' }

    async function drawn(source = bars(64), shape: (api: FakeApi) => void = () => {}) {
        FakeApi.made = []
        FakeApi.shape = shape
        const h = document.createElement('div')
        document.body.appendChild(h)
        const result = renderTab('tab', source, h, { alphaTab: fakeModule(), assets })
        await result.ready
        const api = FakeApi.made[0]!
        const row = h.querySelector<HTMLElement>('.mn-tab-position')
        const lane = row?.querySelector<HTMLElement>('.mn-tab-lane') ?? null
        if (lane)
            lane.getBoundingClientRect = () =>
                ({ left: 0, width: 640, top: 0, height: 24 }) as DOMRect
        const text = (cls: string) => h.querySelector(cls)?.textContent ?? null
        return { h, api, row, lane, text, result }
    }
    const pointer = (el: HTMLElement, type: string, x: number) =>
        el.dispatchEvent(new PointerEvent(type, { bubbles: true, clientX: x, pointerId: 1 }))

    it('sits above the bar and takes its time: elapsed on the left, the length on the right', async () => {
        const { h, row, text, result } = await drawn()
        const area = h.querySelector('.mn-tab-bar-area')!
        const bar = h.querySelector('.mn-tab-bar')!
        expect(row!.parentElement === area).toBe(true)
        expect(row!.nextElementSibling === bar).toBe(true)
        expect(bar.querySelector('.mn-tab-time')).toBeNull()
        expect(text('.mn-tab-elapsed')).toBe('0:00')
        expect(text('.mn-tab-total')).toBe('2:08')
        // Focus order: the position bar, then the bar.
        const order = [...area.querySelectorAll<HTMLElement>('[tabindex="0"], button')]
        expect(order[0]!.getAttribute('role')).toBe('slider')
        result.destroy()
    })

    it('a short riff (under 8 played bars, no parts) has none: the time stays on the bar', async () => {
        const { row, text, result } = await drawn(bars(7))
        expect(row).toBeNull()
        expect(text('.mn-tab-bar .mn-tab-time')).toBe('0:00 / 0:14')
        result.destroy()
        // With a part, it has one.
        const parted = await drawn(
            '\\tempo 120 .\n\\section "Intro" :4 0.6 0.6 0.6 0.6 | 0.6 0.6 0.6 0.6'
        )
        expect(parted.row).not.toBeNull()
        parted.result.destroy()
        // A section without a name starts no part (#99): none.
        const unnamed = await drawn(
            '\\tempo 120 .\n\\section "" :4 0.6 0.6 0.6 0.6 | 0.6 0.6 0.6 0.6'
        )
        expect(unnamed.row).toBeNull()
        expect(unnamed.text('.mn-tab-bar .mn-tab-time')).toBe('0:00 / 0:04')
        unnamed.result.destroy()
        // On one line, always.
        const line = await drawn('layout: line\n' + bars(2))
        expect(line.row).not.toBeNull()
        line.result.destroy()
    })

    it('before the first Play: a click, a drag and the keys move the start mark, and nothing loads', async () => {
        const { h, api, lane, text, result } = await drawn()
        // Half way: bar 33, 1:04.
        pointer(lane!, 'pointerdown', 320)
        pointer(lane!, 'pointerup', 320)
        expect(text('.mn-tab-elapsed')).toBe('1:04')
        expect(h.querySelectorAll('.mn-tab-start .mn-tab-start-beat')).toHaveLength(1)
        // A drag: the mark follows, the release keeps it.
        pointer(lane!, 'pointerdown', 10)
        pointer(lane!, 'pointermove', 160)
        pointer(lane!, 'pointerup', 160)
        expect(text('.mn-tab-elapsed')).toBe('0:32')
        const track = h.querySelector<HTMLElement>('.mn-tab-position [role="slider"]')!
        track.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }))
        expect(text('.mn-tab-elapsed')).toBe('0:34')
        expect(track.getAttribute('aria-valuetext')).toBe('Bar 18 of 64')
        // At 50 %: the times are twice as long.
        const unit = h.querySelector<HTMLButtonElement>('.mn-tab-bar .mn-tempo-unit')!
        if (unit.textContent === 'BPM') unit.click()
        const speed = h.querySelector<HTMLInputElement>('.mn-tab-bar .mn-tempo-value')!
        speed.value = '50'
        speed.dispatchEvent(new Event('change'))
        expect(text('.mn-tab-elapsed')).toBe('1:08')
        expect(text('.mn-tab-total')).toBe('4:16')
        // Hard rule 1: the player stays off, no settings sent to it, no soundfont.
        expect(api.settings.player['playerMode']).toBe(0)
        expect(api.calls).toEqual([])
        // The first Play starts at the mark: alphaTab's player seeks to its tick.
        h.querySelector<HTMLButtonElement>('.mn-tab-bar .mn-play-toggle')!.click()
        expect(api.settings.player['playerMode']).toBe(2)
        api.player = {}
        api.playerReady.fire()
        await new Promise((r) => setTimeout(r, 0))
        expect(api.calls).toContain(`tickPosition ${17 * 3840}`)
        expect(api.calls.at(-1)).toBe('playPause')
        result.destroy()
    })

    it('before the first Play follows the mark: a beat clicked after a point, a speed change, and the first events of Play', async () => {
        const { h, api, lane, text, result } = await drawn()
        const track = h.querySelector<HTMLElement>('.mn-tab-position [role="slider"]')!
        // A quarter of the way: 0:32, bar 17.
        pointer(lane!, 'pointerdown', 160)
        pointer(lane!, 'pointerup', 160)
        expect(text('.mn-tab-elapsed')).toBe('0:32')
        // Then a beat clicked in the score, bar 47 (1:32): the latest mark wins, the bar says it.
        const beat = api.score!.tracks[0]!.staves[0]!.bars[46]!.voices[0]!.beats[0]!
        api.beatMouseDown.fire(beat)
        api.beatMouseUp.fire(beat)
        expect(text('.mn-tab-elapsed')).toBe('1:32')
        expect(track.getAttribute('aria-valuetext')).toBe('Bar 47 of 64')
        // A speed change shows at once.
        const unit = h.querySelector<HTMLButtonElement>('.mn-tab-bar .mn-tempo-unit')!
        if (unit.textContent === 'BPM') unit.click()
        const speed = h.querySelector<HTMLInputElement>('.mn-tab-bar .mn-tempo-value')!
        speed.value = '50'
        speed.dispatchEvent(new Event('change'))
        expect(text('.mn-tab-elapsed')).toBe('3:04')
        expect(text('.mn-tab-total')).toBe('4:16')
        speed.value = '100'
        speed.dispatchEvent(new Event('change'))
        expect(text('.mn-tab-elapsed')).toBe('1:32')
        // The first Play: the player's first positions show at once (no hold from before Play).
        h.querySelector<HTMLButtonElement>('.mn-tab-bar .mn-play-toggle')!.click()
        api.player = {}
        api.playerReady.fire()
        await new Promise((r) => setTimeout(r, 0))
        const at = (tick: number, time: number, isSeek = false) =>
            api.playerPositionChanged.fire({
                currentTime: time,
                endTime: 128000,
                currentTick: tick,
                isSeek
            })
        at(46 * 3840, 92000, true)
        at(46 * 3840 + 960, 93500)
        expect(text('.mn-tab-elapsed')).toBe('1:34')
        expect(track.getAttribute('aria-valuetext')).toBe('Bar 47 of 64')
        result.destroy()
    })

    it("after the first Play: follows alphaTab's position, and a click seeks its player", async () => {
        const { h, api, lane, text, result } = await drawn()
        h.querySelector<HTMLButtonElement>('.mn-tab-bar .mn-play-toggle')!.click()
        api.player = {}
        api.playerReady.fire()
        await new Promise((r) => setTimeout(r, 0))
        api.playerPositionChanged.fire({
            currentTime: 30000,
            endTime: 128000,
            currentTick: 15 * 3840,
            isSeek: false
        })
        expect(text('.mn-tab-elapsed')).toBe('0:30')
        expect(
            h.querySelector('.mn-tab-position [role="slider"]')!.getAttribute('aria-valuetext')
        ).toBe('Bar 16 of 64')
        api.calls.length = 0
        pointer(lane!, 'pointerdown', 480)
        pointer(lane!, 'pointermove', 500)
        expect(api.calls).toEqual([])
        pointer(lane!, 'pointerup', 480)
        expect(api.calls).toEqual([`tickPosition ${48 * 3840}`])
        result.destroy()
    })

    it("fails soft when alphaTab's shape differs: no tick lookup, a lookup that throws, a seek that throws", async () => {
        const none = await drawn(bars(64), (api) => {
            Object.defineProperty(api, 'tickCache', { get: () => null, set: () => {} })
        })
        expect(none.row).toBeNull()
        expect(none.text('.mn-tab-bar .mn-tab-time')).toBe('0:00 / 2:08')
        none.result.destroy()
        // A lookup whose findBeat throws: the click marks nothing and throws nothing.
        const broken = await drawn()
        broken.api.tickCache!.findBeat = () => {
            throw new TypeError('not a function')
        }
        expect(() => {
            pointer(broken.lane!, 'pointerdown', 320)
            pointer(broken.lane!, 'pointerup', 320)
        }).not.toThrow()
        expect(broken.text('.mn-tab-elapsed')).toBe('0:00')
        expect(broken.h.querySelector('.mn-tab-start')).toBeNull()
        broken.result.destroy()
        const seek = await drawn(bars(64), (api) => {
            Object.defineProperty(api, 'tickPosition', {
                set: () => {
                    throw new TypeError('not a function')
                }
            })
        })
        seek.h.querySelector<HTMLButtonElement>('.mn-tab-bar .mn-play-toggle')!.click()
        seek.api.player = {}
        seek.api.playerReady.fire()
        await new Promise((r) => setTimeout(r, 0))
        expect(() => {
            pointer(seek.lane!, 'pointerdown', 100)
            pointer(seek.lane!, 'pointerup', 100)
        }).not.toThrow()
        seek.result.destroy()
    })

    it("a tap on the row doesn't open or close the bar on a touch screen; a tap on the score does", async () => {
        const { h, lane, result } = await drawn()
        const open = () => h.querySelector('.mn-play-open') !== null
        const tap = (target: Element) =>
            target.dispatchEvent(
                new PointerEvent('pointerdown', {
                    bubbles: true,
                    pointerId: 2,
                    pointerType: 'touch'
                })
            )
        tap(lane!)
        tap(h.querySelector('.mn-tab-position [role="slider"]')!)
        tap(h.querySelector('.mn-tab-elapsed')!)
        expect(open()).toBe(false)
        tap(h.querySelector('.at-surface') ?? h.querySelector('.mn-tab-bar-area')!.parentElement!)
        expect(open()).toBe(true)
        result.destroy()
    })

    it('is placed when the MIDI comes after the drawing, and takes the time off the bar then', async () => {
        const { h, text, result } = await drawn(bars(64), (api) => {
            api.tex = function (this: FakeApi, source: string) {
                queueMicrotask(() => {
                    const { score, midi, lookup } = midiOf(source)
                    this.score = score
                    this.scoreLoaded.fire(score)
                    this.renderFinished.fire()
                    this.postRenderFinished.fire()
                    setTimeout(() => {
                        this.tickCache = lookup
                        this.midiLoad.fire(midi)
                    }, 0)
                })
            }
        })
        expect(h.querySelector('.mn-tab-position')).toBeNull()
        await new Promise((r) => setTimeout(r, 5))
        const row = h.querySelector('.mn-tab-position')
        expect(row).not.toBeNull()
        expect(row!.nextElementSibling === h.querySelector('.mn-tab-bar')).toBe(true)
        expect(h.querySelector('.mn-tab-bar .mn-tab-time')).toBeNull()
        expect(text('.mn-tab-total')).toBe('2:08')
        // Once only: another change of the start places no second row.
        const beat = FakeApi.made[0]!.score!.tracks[0]!.staves[0]!.bars[3]!.voices[0]!.beats[0]!
        FakeApi.made[0]!.beatMouseDown.fire(beat)
        expect(h.querySelectorAll('.mn-tab-position')).toHaveLength(1)
        result.destroy()
    })

    it('another shape of alphaTab that throws while the row is made: no row, the time on the bar, and the tab plays', async () => {
        const { h, api, row, text, result } = await drawn(bars(64), (made) => {
            let held: alphaTab.model.Score | null = null
            Object.defineProperty(made, 'score', {
                get: () => held,
                set: (score: alphaTab.model.Score | null) => {
                    held = score
                    if (score)
                        Object.defineProperty(score.masterBars[0]!, 'section', {
                            get: () => {
                                throw new TypeError('not a property')
                            }
                        })
                }
            })
        })
        expect(row).toBeNull()
        expect(text('.mn-tab-bar .mn-tab-time')).toBe('0:00 / 2:08')
        h.querySelector<HTMLButtonElement>('.mn-tab-bar .mn-play-toggle')!.click()
        expect(api.settings.player['playerMode']).toBe(2)
        api.player = {}
        api.playerReady.fire()
        await new Promise((r) => setTimeout(r, 0))
        expect(api.calls.at(-1)).toBe('playPause')
        result.destroy()
    })

    it(
        'a note full of tabs costs nothing until one plays: no timer, frame or observer',
        async () => {
            const made: string[] = []
            const win = globalThis as unknown as Record<string, unknown>
            const saved = ['setTimeout', 'setInterval', 'requestAnimationFrame'].map(
                (name) => [name, win[name]] as const
            )
            const Observers = ['ResizeObserver', 'IntersectionObserver', 'MutationObserver'].map(
                (name) => [name, win[name]] as const
            )
            const results: { destroy(): void }[] = []
            try {
                for (const [name, fn] of saved)
                    win[name] = (...args: unknown[]) => {
                        made.push(name)
                        return (fn as (...a: unknown[]) => unknown)(...args)
                    }
                for (const [name] of Observers)
                    win[name] = class {
                        constructor() {
                            made.push(name)
                        }
                        observe() {}
                        disconnect() {}
                    }
                for (let i = 0; i < 12; i++) {
                    const { result } = await drawn()
                    results.push(result)
                }
            } finally {
                for (const [name, fn] of [...saved, ...Observers]) win[name] = fn
            }
            expect(document.querySelectorAll('.mn-tab-position').length).toBeGreaterThanOrEqual(12)
            expect(made).toEqual([])
            for (const result of results) result.destroy()
        },
        HEAVY_TIMEOUT
    )
})
