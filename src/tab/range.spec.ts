import { describe, expect, it, spyOn } from 'bun:test'
import { HEAVY_TIMEOUT } from '../test-setup.js'
import { readFileSync } from 'node:fs'
import * as alphaTab from '@coderline/alphatab'
import { listeners } from '../playback/listeners.fixture.js'
import { playedBars, type PlayedBar } from './position-bar.js'
import { LONG_PRESS } from './range-handles.js'
import { barRange, barsOf, placeEnd, rangeKey, snaps } from './range.js'
import { atRules, cascade } from '../css-cascade.fixture.js'
import { STYLES } from '../styles.js'
import { renderTab, type AlphaTabModule } from './index.js'

/** alphaTab's own tick lookup of an alphaTex. */
function lookupOf(tex: string) {
    const score = alphaTab.importer.ScoreLoader.loadAlphaTex(tex)
    const midi = new alphaTab.midi.MidiFile()
    const handler = new alphaTab.midi.AlphaSynthMidiFileHandler(midi)
    const generator = new alphaTab.midi.MidiFileGenerator(score, new alphaTab.Settings(), handler)
    generator.generate()
    return generator.tickLookup
}

/** `n` bars of four quarters at 120 BPM: 3840 ticks a bar. */
const bars = (n: number) =>
    '\\tempo 120 .\n' + Array.from({ length: n }, () => ':4 0.6 0.6 0.6 0.6').join(' | ')
const BAR = 3840

/** Four parts of four bars (Intro, Verse 1, Chorus, Solo): 16 bars of four quarters. */
const PARTS =
    '\\tempo 120 .\n' +
    Array.from(
        { length: 16 },
        (_, i) =>
            (i % 4 ? '' : `\\section "${['Intro', 'Verse 1', 'Chorus', 'Solo'][i / 4]}" `) +
            ':4 0.6 0.6 0.6 0.6'
    ).join(' | ')
/** Bars 1 2 1 2 3: a repeat, then 3/4 in bar 3. */
const REPEATS =
    '\\tempo 120 .\n\\ts 4 4\n\\ro :4 0.6 0.6 0.6 0.6 | \\rc 2 0.6 0.6 0.6 0.6 | \\ts 3 4 0.6 0.6 0.6'

describe('the ends a range snaps to (#98)', () => {
    const played: PlayedBar[] = playedBars(lookupOf(REPEATS))

    it('bar lines by default, every beat with Shift, and the end of the song', () => {
        expect(snaps(played, false)).toEqual([0, 3840, 7680, 11520, 15360, 18240])
        const beats = snaps(played, true)
        expect(beats.slice(0, 5)).toEqual([0, 960, 1920, 2880, 3840])
        // 3/4 in the last bar: three beats, then the end.
        expect(beats.slice(-4)).toEqual([15360, 16320, 17280, 18240])
    })

    it('the range of the bar at a tick: Loop with no range in a long piece', () => {
        expect(barRange(played, 0)).toEqual({ start: 0, end: 3840 })
        expect(barRange(played, 9000)).toEqual({ start: 7680, end: 11520 })
        expect(barRange(played, 99999)).toEqual({ start: 15360, end: 18240 })
    })

    it('its bars as printed: the second time through a repeat says its own number; one bar, one number', () => {
        expect(barsOf(played, { start: 3840, end: 15360 })).toEqual([2, 2])
        expect(barsOf(played, { start: 7680, end: 18240 })).toEqual([1, 3])
        expect(barsOf(played, { start: 960, end: 1920 })).toEqual([1])
        expect(barsOf(played, { start: 7680, end: 11520 })).toEqual([1])
    })
})

describe('moving one end of a range (#98)', () => {
    const played = playedBars(lookupOf(bars(16)))
    const list = snaps(played, false)
    const beats = snaps(played, true)
    const r = { start: 4 * BAR, end: 8 * BAR }

    it('the end never passes the start: it stops one bar, or one beat, after it', () => {
        expect(placeEnd(r, true, 10 * BAR, list)).toEqual({ start: 4 * BAR, end: 10 * BAR })
        expect(placeEnd(r, true, 2 * BAR, list)).toEqual({ start: 4 * BAR, end: 5 * BAR })
        expect(placeEnd(r, true, 4 * BAR, beats)).toEqual({ start: 4 * BAR, end: 4 * BAR + 960 })
        expect(placeEnd(r, false, 9 * BAR, list)).toEqual({ start: 7 * BAR, end: 8 * BAR })
        expect(placeEnd(r, false, 9 * BAR, beats)).toEqual({
            start: 8 * BAR - 960,
            end: 8 * BAR
        })
    })

    it('the keys of a handle: a bar, a beat with Shift, Home and End; Up as Right', () => {
        const key = (end: boolean, name: string, shift = false) =>
            rangeKey(played, r, end, name, shift)
        expect(key(false, 'ArrowRight')).toEqual({ start: 5 * BAR, end: 8 * BAR })
        expect(key(false, 'ArrowUp')).toEqual(key(false, 'ArrowRight'))
        expect(key(false, 'ArrowLeft')).toEqual({ start: 3 * BAR, end: 8 * BAR })
        expect(key(false, 'ArrowDown')).toEqual(key(false, 'ArrowLeft'))
        expect(key(false, 'ArrowLeft', true)).toEqual({ start: 4 * BAR - 960, end: 8 * BAR })
        expect(key(true, 'ArrowRight', true)).toEqual({ start: 4 * BAR, end: 8 * BAR + 960 })
        expect(key(true, 'ArrowLeft')).toEqual({ start: 4 * BAR, end: 7 * BAR })
        expect(key(false, 'Home')).toEqual({ start: 0, end: 8 * BAR })
        expect(key(true, 'End')).toEqual({ start: 4 * BAR, end: 16 * BAR })
        // The start's End and the end's Home stop one bar from the other end.
        expect(key(false, 'End')).toEqual({ start: 7 * BAR, end: 8 * BAR })
        expect(key(true, 'Home')).toEqual({ start: 4 * BAR, end: 5 * BAR })
        // At the song's ends they stay.
        expect(rangeKey(played, { start: 0, end: BAR }, false, 'ArrowLeft', false)).toEqual({
            start: 0,
            end: BAR
        })
        expect(
            rangeKey(played, { start: 15 * BAR, end: 16 * BAR }, true, 'ArrowRight', false)
        ).toEqual({ start: 15 * BAR, end: 16 * BAR })
        // Any other key is not the handle's.
        for (const name of [' ', 'Enter', 'Tab', 'Escape', 'a', 'PageUp'])
            expect(rangeKey(played, r, true, name, false)).toBeNull()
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
 * player keeps a range as alphaTab's does: set, it seeks to its start; `stop()` goes there.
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
    playbackSpeed = 1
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
    set isLooping(on: boolean) {
        this.calls.push(`isLooping ${on}`)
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
    highlightPlaybackRange() {
        this.calls.push('highlight')
    }
    applyPlaybackRangeFromHighlight() {
        this.calls.push('apply')
    }
    playPause() {
        this.calls.push('playPause')
    }
    stop() {
        this.calls.push(`stop to ${this.held ? this.held.startTick : 0}`)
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

describe('the loop range of a tab (#98)', () => {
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
        const result = renderTab('tab', source, h, {
            alphaTab: fakeModule(),
            assets,
            language
        })
        await result.ready
        const api = FakeApi.made[0]!
        // The lane and its range layer: 640 px wide, 10 px a bar of 64 (2 s each).
        for (const el of h.querySelectorAll<HTMLElement>('.mn-tab-lane, .mn-tab-range'))
            el.getBoundingClientRect = () =>
                ({ left: 0, width: 640, top: 0, height: 24 }) as DOMRect
        const q = <E extends Element = HTMLElement>(cls: string) => h.querySelector<E>(cls)
        const loop = q<HTMLButtonElement>('.mn-tab-bar .mn-tab-loop')!
        const chip = q('.mn-tab-chip')
        const handles = [...h.querySelectorAll<HTMLElement>('.mn-tab-handle')]
        const key = (el: HTMLElement, name: string, shiftKey = false) => {
            const event = new KeyboardEvent('keydown', {
                key: name,
                shiftKey,
                bubbles: true,
                cancelable: true
            })
            el.dispatchEvent(event)
            return event.defaultPrevented
        }
        const beat = (bar: number, i = 0) =>
            api.score!.tracks[0]!.staves[0]!.bars[bar - 1]!.voices[0]!.beats[i]!
        const click = (bar: number, i = 0) => {
            api.beatMouseDown.fire(beat(bar, i))
            api.beatMouseUp.fire(beat(bar, i))
        }
        const play = async () => {
            q<HTMLButtonElement>('.mn-tab-bar .mn-play-toggle')!.click()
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
        return { h, api, result, q, loop, chip, handles, key, beat, click, play, said }
    }

    it('Loop with no range loops the bar under the start mark in a long piece, drawn on the position bar and the score; nothing loads', async () => {
        const { h, api, result, loop, chip, handles, click, q } = await drawn()
        expect(chip!.hidden).toBe(true)
        expect(q('.mn-tab-range')!.hidden).toBe(true)
        // The library draws the range: alphaTab's own selection is hidden.
        expect(q('.mn-tab-surface')!.classList.contains('mn-tab-ranged')).toBe(true)
        expect(h.querySelector('.mn-tab-spans')).toBeNull()
        click(10)
        loop.click()
        expect(loop.getAttribute('aria-pressed')).toBe('true')
        expect(chip!.hidden).toBe(false)
        expect(chip!.textContent).toBe('Bar 10×')
        expect(chip!.getAttribute('aria-label')).toBe('Loop: bar 10')
        expect(chip!.classList.contains('mn-tab-selection')).toBe(false)
        // The chip sits on the position row, not on the bar (decision 13).
        expect(chip!.parentElement!.classList.contains('mn-tab-position')).toBe(true)
        expect(q('.mn-tab-range')!.hidden).toBe(false)
        expect(handles.map((el) => el.getAttribute('aria-valuetext'))).toEqual([
            'Bar 10, beat 1',
            'Bar 10, beat 4'
        ])
        expect(handles.map((el) => el.getAttribute('aria-label'))).toEqual([
            'Loop start',
            'Loop end'
        ])
        expect(parseFloat(q('.mn-tab-span')!.style.left)).toBeCloseTo((9 / 64) * 100, 9)
        expect(h.querySelectorAll('.mn-tab-spans > div')).toHaveLength(1)
        // Hard rule 1: the player stays off, no settings sent to it, no soundfont.
        expect(api.settings.player['playerMode']).toBe(0)
        expect(api.calls).toEqual([])
        result.destroy()
    })

    it('hard rule 1: every control of the range before the first Play loads nothing', async () => {
        const { api, result, loop, chip, handles, key, beat, click } = await drawn()
        loop.click()
        for (const name of ['ArrowRight', 'ArrowLeft', 'Home', 'End'])
            for (const h of handles) key(h, name, name === 'ArrowLeft')
        const at = (type: string, x: number) =>
            handles[0]!.dispatchEvent(
                new PointerEvent(type, { bubbles: true, clientX: x, pointerId: 5 })
            )
        at('pointerdown', 0)
        at('pointermove', 100)
        at('pointerup', 100)
        click(60)
        loop.click()
        chip!.querySelector<HTMLButtonElement>('.mn-tab-clear')!.click()
        api.beatMouseDown.fire(beat(3))
        api.beatMouseMove.fire(beat(5))
        api.beatMouseUp.fire(beat(5))
        expect(api.settings.player['playerMode']).toBe(0)
        expect(api.calls).toEqual([])
        result.destroy()
    })

    // The at-rules that hold, as the sheet writes them. None is no mouse: a mouse matches
    // `(pointer: fine)`, which the sheet does not use yet.
    const cases = [
        [],
        ['@media (pointer: coarse)'],
        ['@media (pointer: coarse)', '@container mn-tab (max-width: 520px)'],
        ['@container mn-tab (max-width: 520px)'],
        ['@container (max-width: 39px)'],
        ['@container (max-width: 47px)'],
        ['@media (forced-colors: active)'],
        [
            '@media (forced-colors: active)',
            '@media (pointer: coarse)',
            '@container mn-tab (max-width: 520px)'
        ],
        [
            '@media (pointer: coarse)',
            '@media (forced-colors: active)',
            '@media (prefers-reduced-motion: reduce)',
            '@media (max-width: 520px)',
            '@container mn-tab (max-width: 520px)',
            '@container (max-width: 39px)',
            '@container (max-width: 47px)'
        ]
    ]

    // The classes the sheet names that are not the library's (a host's, alphaTab's): each on
    // the page above the block in turn, as a host's `.theme-dark` would be.
    const selectors = [
        ...STYLES.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/(?:^|[{}])\s*([^@{}]+)\{/g)
    ]
    const hosts = [
        '',
        ...new Set(
            selectors.flatMap(([, head]) =>
                [...head!.matchAll(/\.(-?[a-z_][\w-]*)/gi)].map(([, name]) => name!)
            )
        )
    ].filter((name) => !name.startsWith('mn-'))

    it("knows every condition of the sheet, for the cases of the clear button's focus ring", () => {
        // Every condition of the sheet is in a case: a rule under a new one (`(pointer: fine)`,
        // `and`, `not`, another spacing, an unnamed container) fails here until a case has it.
        const known = new Set(cases.flat())
        expect(atRules(STYLES).filter((head) => !known.has(head))).toEqual([])
    })

    it.each(hosts)(
        "keeps the clear button's focus ring inside it in every case: the cascade it gets, every rule that reaches it (host class %j)",
        async (host) => {
            // Outside, the ring covered the trainer's pass or the bars just before it ("· 1"); at
            // the button's edge it touched them: 1 px inside, it leaves a pixel to the text before.
            // A rule in one case only (touch, forced colors, a narrow block, full screen, a host's
            // class, a hover) or a later rule (`outline: none !important`) must not move it, take it
            // away or give it the background's color.
            const { h, result } = await drawn()
            const clear = h.querySelector('.mn-tab-clear')!
            const tab = h.querySelector('.mn-tab')!
            const above = [document.documentElement, document.body, h]
            const ring = ['outline-style', 'outline-width', 'outline-offset', 'outline-color']
            const states = [[], ['hover'], ['active'], ['hover', 'active']] as const
            for (const el of above) if (host) el.classList.add(host)
            for (const full of [false, true]) {
                tab.classList.toggle('mn-fullscreen', full)
                for (const when of cases)
                    for (const more of states) {
                        const got = cascade(STYLES, clear, ring, when, [
                            'focus-visible',
                            'focus',
                            ...more
                        ])
                        const [style, width, offset, color] = ring.map((p) => got[p]?.value)
                        // The case in the result, to say which one fails.
                        expect({ host, full, when, more, style, width, offset, color }).toEqual({
                            host,
                            full,
                            when,
                            more,
                            style: 'solid',
                            width: '2px',
                            offset: '-3px',
                            color: 'var(--mn-fg)'
                        })
                        // Without the focus: no ring.
                        const rest = cascade(STYLES, clear, ['outline-style'], when, more)
                        expect(rest['outline-style']?.value ?? 'none').toMatch(/^(none|unset)$/)
                    }
            }
            for (const el of above) if (host) el.classList.remove(host)
            result.destroy()
        },
        HEAVY_TIMEOUT
    )

    it('says its names in French', async () => {
        const { result, loop, chip, handles, key } = await drawn(bars(64), () => {}, 'fr')
        loop.click()
        key(handles[1]!, 'ArrowRight')
        expect(chip!.textContent).toBe('Mes. 1-2×')
        expect(chip!.getAttribute('aria-label')).toBe('Boucle : mesures 1 à 2')
        expect(handles[0]!.getAttribute('aria-label')).toBe('Début de la boucle')
        expect(handles[1]!.getAttribute('aria-valuetext')).toBe('Mesure 2, temps 4')
        loop.click()
        expect(chip!.getAttribute('aria-label')).toBe('Sélection : mesures 1 à 2')
        expect(chip!.querySelector('button')!.getAttribute('aria-label')).toBe('Effacer la boucle')
        result.destroy()
    })

    it('keeps the range set before the first Play, gives it to alphaTab once its player is ready, and Play starts in it', async () => {
        const { api, result, loop, handles, key, play, q } = await drawn()
        loop.click()
        // The keys of the handles: a bar, a beat with Shift; each taken from the page.
        expect(key(handles[1]!, 'ArrowRight')).toBe(true)
        key(handles[1]!, 'ArrowRight')
        key(handles[1]!, 'ArrowRight', true)
        expect(key(handles[0]!, 'ArrowRight')).toBe(true)
        expect(key(handles[0]!, ' ')).toBe(false)
        expect(q('.mn-tab-chip')!.getAttribute('aria-label')).toBe('Loop: bars 2 to 4')
        // The start mark went into the loop: bar 2, 0:02.
        expect(q('.mn-tab-elapsed')!.textContent).toBe('0:02')
        expect(api.calls).toEqual([])
        await play()
        const given = api.calls.indexOf(`range ${BAR}-${3 * BAR + 960}`)
        expect(given).toBeGreaterThan(-1)
        expect(api.calls).toContain('isLooping true')
        expect(api.calls.at(-1)).toBe('playPause')
        expect(given).toBeLessThan(api.calls.length - 1)
        result.destroy()
    })

    it("the first Play's hand-over never sends alphaTab a tick past its loop's end (`inRange`): a handle moved after its player is ready, while the sounds still load", async () => {
        const { h, api, result, loop, handles, key } = await drawn()
        // The start mark at 19 s (bar 10, beat 3) by the position bar: a tick, inside a loop on
        // bars 9 to 12.
        const lane = h.querySelector<HTMLElement>('.mn-tab-lane')!
        for (const type of ['pointerdown', 'pointerup'])
            lane.dispatchEvent(new PointerEvent(type, { bubbles: true, clientX: 95, pointerId: 1 }))
        loop.click()
        key(handles[0]!, 'ArrowLeft')
        key(handles[1]!, 'ArrowRight')
        key(handles[1]!, 'ArrowRight')
        expect(h.querySelector('.mn-tab-chip')!.getAttribute('aria-label')).toBe(
            'Loop: bars 9 to 12'
        )
        h.querySelector<HTMLButtonElement>('.mn-tab-bar .mn-play-toggle')!.click()
        api.player = {}
        // alphaTab's player is ready (the loop goes to it); the Play still waits (an app's sound
        // files load after it): the end moved back to bar 9, before the mark.
        api.playerReady.fire()
        for (let i = 0; i < 3; i++) key(handles[1]!, 'ArrowLeft')
        expect(api.held).toEqual({ startTick: 8 * BAR, endTick: 9 * BAR })
        await tick()
        await tick()
        // The loop's start, not the mark's tick (9.5 bars); the seek answered, Play plays at once.
        const seeks = api.calls.filter((c) => c.startsWith('tickPosition'))
        expect(seeks).not.toContain(`tickPosition ${9.5 * BAR}`)
        expect(seeks.at(-1)).toBe(`tickPosition ${8 * BAR}`)
        expect(api.calls.at(-1)).toBe('playPause')
        result.destroy()
    })

    it('a one-beat range: alphaTab gets its ticks, and the library draws it', async () => {
        const { h, api, result, loop, handles, key, play, chip } = await drawn()
        loop.click()
        key(handles[1]!, 'Home', true)
        expect(chip!.getAttribute('aria-label')).toBe('Loop: bar 1')
        expect(handles[1]!.getAttribute('aria-valuetext')).toBe('Bar 1, beat 1')
        expect(h.querySelectorAll('.mn-tab-spans > div')).toHaveLength(1)
        await play()
        expect(api.calls).toContain('range 0-960')
        result.destroy()
    })

    it('Loop off keeps a selection, drawn lighter, and alphaTab gets no range; Loop again loops it', async () => {
        const { h, api, result, loop, chip, handles, key, play, q } = await drawn()
        loop.click()
        key(handles[1]!, 'ArrowRight')
        await play()
        api.calls.length = 0
        loop.click()
        expect(api.calls).toEqual(['isLooping false', 'range null'])
        expect(chip!.hidden).toBe(false)
        expect(chip!.getAttribute('aria-label')).toBe('Selection: bars 1 to 2')
        expect(chip!.classList.contains('mn-tab-selection')).toBe(true)
        expect(q('.mn-tab-range')!.classList.contains('mn-tab-selection')).toBe(true)
        expect(h.querySelector('.mn-tab-spans')!.classList.contains('mn-tab-selection')).toBe(true)
        // Stop without a loop: alphaTab has no range, back to the start of the song.
        q<HTMLButtonElement>('.mn-tab-bar .mn-tab-stop')!.click()
        expect(api.calls.at(-1)).toBe('stop to 0')
        api.calls.length = 0
        loop.click()
        expect(api.calls).toEqual(['isLooping true', `range 0-${2 * BAR}`, 'tickPosition 0'])
        // Stop with a loop: back to the start of the range.
        key(handles[0]!, 'ArrowRight')
        q<HTMLButtonElement>('.mn-tab-bar .mn-tab-stop')!.click()
        expect(api.calls.at(-1)).toBe(`stop to ${BAR}`)
        result.destroy()
    })

    it('Loop with no range while playing: the bar that plays, and the music goes on where it is', async () => {
        const { api, result, loop, chip, play } = await drawn()
        await play()
        api.tickPosition = 5 * BAR + 960
        api.calls.length = 0
        loop.click()
        expect(chip!.getAttribute('aria-label')).toBe('Loop: bar 6')
        // alphaTab's setter seeks to the range's start; the library sends it back at once.
        expect(api.calls).toEqual([
            'isLooping true',
            `range ${5 * BAR}-${6 * BAR}`,
            `tickPosition ${5 * BAR}`,
            `tickPosition ${5 * BAR + 960}`
        ])
        result.destroy()
    })

    it('a loop changed around the music goes on where it is; with the music outside it, from its start', async () => {
        const { api, result, loop, handles, key, play, click } = await drawn()
        click(5)
        loop.click()
        key(handles[1]!, 'ArrowRight')
        await play()
        const inside = 5 * BAR + 1000
        const ranges = () => api.calls.filter((call) => !call.startsWith('isLooping'))
        // A key on a handle: bars 5-7, the music in bar 6.
        api.at = inside
        api.calls.length = 0
        key(handles[1]!, 'ArrowRight')
        expect(ranges()).toEqual([
            `range ${4 * BAR}-${7 * BAR}`,
            `tickPosition ${4 * BAR}`,
            `tickPosition ${inside}`
        ])
        // A handle dragged one bar (10 px), released: the same.
        api.calls.length = 0
        const at = (type: string, x: number) =>
            handles[1]!.dispatchEvent(
                new PointerEvent(type, { bubbles: true, clientX: x, pointerId: 7 })
            )
        at('pointerdown', 70)
        at('pointermove', 80)
        at('pointerup', 80)
        expect(ranges()).toEqual([
            `range ${4 * BAR}-${8 * BAR}`,
            `tickPosition ${4 * BAR}`,
            `tickPosition ${inside}`
        ])
        // Loop off (a selection), then Loop again while the music is inside it.
        loop.click()
        api.calls.length = 0
        loop.click()
        expect(ranges()).toEqual([
            `range ${4 * BAR}-${8 * BAR}`,
            `tickPosition ${4 * BAR}`,
            `tickPosition ${inside}`
        ])
        // The end moved back before the music (bar 8): it plays from the start.
        api.at = 7 * BAR + 100
        api.calls.length = 0
        key(handles[1]!, 'ArrowLeft')
        expect(ranges()).toEqual([`range ${4 * BAR}-${7 * BAR}`, `tickPosition ${4 * BAR}`])
        // The start moved past the music: it plays from the new start.
        api.at = inside
        api.calls.length = 0
        key(handles[0]!, 'End')
        expect(ranges()).toEqual([`range ${6 * BAR}-${7 * BAR}`, `tickPosition ${6 * BAR}`])
        result.destroy()
    })

    it('a short riff on one line: Loop loops it whole, with no range', async () => {
        const { api, result, loop, chip, play } = await drawn('layout: line\n' + bars(4))
        expect(chip).not.toBeNull()
        loop.click()
        expect(chip!.hidden).toBe(true)
        await play()
        expect(api.calls).toContain('isLooping true')
        // alphaTab has no range already: none is sent.
        expect(api.calls.filter((call) => call.startsWith('range'))).toEqual([])
        result.destroy()
    })

    it('a short riff whose only section has no name is a short riff too: Loop loops it whole (decision 5)', async () => {
        // `\section ""` starts no part (`partName`), as on the position bar.
        const tex = 'layout: line\n\\tempo 120 .\n\\section "" ' + bars(4).split('\n')[1]
        const { result, loop, chip } = await drawn(tex)
        loop.click()
        expect(loop.getAttribute('aria-pressed')).toBe('true')
        expect(chip!.hidden).toBe(true)
        result.destroy()
    })

    it('a click in the score outside a loop switches it off and says so; inside, the loop stays', async () => {
        const { api, result, loop, chip, handles, key, click, play, said } = await drawn()
        click(5)
        loop.click()
        for (let i = 0; i < 3; i++) key(handles[1]!, 'ArrowRight')
        await play()
        click(6, 2)
        expect(loop.getAttribute('aria-pressed')).toBe('true')
        expect(said()).toEqual([])
        api.calls.length = 0
        // Outside: the loop holds while the press lasts (a slow press, a drag), so the music
        // stays in it; at the release the loop goes, then the music goes to the beat clicked
        // (alphaTab clamped its own seek into the range).
        api.beatMouseDown.fire(api.score!.tracks[0]!.staves[0]!.bars[19]!.voices[0]!.beats[0]!)
        expect(api.calls).toEqual([])
        api.beatMouseUp.fire(null)
        expect(loop.getAttribute('aria-pressed')).toBe('false')
        expect(api.calls).toEqual(['isLooping false', 'range null', `tickPosition ${19 * BAR}`])
        expect(said()).toEqual(['Loop off: bar 20 is outside bars 5 to 8'])
        expect(chip!.getAttribute('aria-label')).toBe('Selection: bars 5 to 8')
        result.destroy()
    })

    it('before the first Play, a click outside a loop switches it off and says so too', async () => {
        const { api, result, loop, click, said } = await drawn()
        loop.click()
        click(3)
        expect(loop.getAttribute('aria-pressed')).toBe('false')
        expect(said()).toEqual(['Loop off: bar 3 is outside bar 1'])
        expect(api.calls).toEqual([])
        result.destroy()
    })

    it('on a score with a pickup, a click outside a loop says the bar as printed, not its place in the score', async () => {
        // A pickup of one beat (printed 0), then 40 bars printed 1 to 40: the score's bar k is
        // printed k.
        const { result, loop, click, said } = await drawn(
            `\\tempo 120 .\n\\ac :4 0.6 | ${Array(40).fill(':4 0.6 0.6 0.6 0.6').join(' | ')}`
        )
        click(6)
        loop.click()
        click(21)
        expect(loop.getAttribute('aria-pressed')).toBe('false')
        expect(said()).toEqual(['Loop off: bar 20 is outside bar 5'])
        result.destroy()
    })

    it('a point of the position bar outside a loop switches it off and says so, before the seek', async () => {
        const { h, api, result, loop, play, said } = await drawn()
        loop.click()
        await play()
        api.calls.length = 0
        const lane = h.querySelector<HTMLElement>('.mn-tab-lane')!
        const at = (type: string) =>
            lane.dispatchEvent(
                new PointerEvent(type, { bubbles: true, clientX: 320, pointerId: 1 })
            )
        at('pointerdown')
        at('pointermove')
        // Not while the drag runs: at the release.
        expect(loop.getAttribute('aria-pressed')).toBe('true')
        at('pointerup')
        expect(api.calls).toEqual(['isLooping false', 'range null', `tickPosition ${32 * BAR}`])
        expect(said()).toEqual(['Loop off: bar 33 is outside bar 1'])
        result.destroy()
    })

    it('a drag over beats in the score makes the range: before Play a selection, Play from its start; after it, a loop while Loop is pressed', async () => {
        const { api, result, loop, chip, beat, play, q } = await drawn()
        api.beatMouseDown.fire(beat(10, 2))
        api.beatMouseMove.fire(beat(8))
        expect(chip!.textContent).toBe('Bars 8-10×')
        // The range is this one: no range of the start mark (0.28.0's) is drawn.
        expect(q('.mn-tab-start:not(.mn-tab-spans) .mn-tab-start-range')).toBeNull()
        expect(q('.mn-tab-spans .mn-tab-start-range')).not.toBeNull()
        // Back on the beat pressed: the range stays, as alphaTab's does.
        api.beatMouseMove.fire(beat(10, 2))
        expect(chip!.textContent).toBe('Bars 8-10×')
        api.beatMouseUp.fire(beat(8))
        expect(chip!.getAttribute('aria-label')).toBe('Selection: bars 8 to 10')
        expect(q('.mn-tab-elapsed')!.textContent).toBe('0:14')
        expect(api.calls).toEqual([])
        loop.click()
        await play()
        expect(api.calls).toContain(`range ${7 * BAR}-${9 * BAR + 3 * 960}`)
        // Playing in bar 21: a drag over bars 20 and 21 plays from its start, not from there.
        api.playerPositionChanged.fire({
            currentTime: 41000,
            endTime: 128000,
            currentTick: 20 * BAR + 960
        })
        api.calls.length = 0
        api.beatMouseDown.fire(beat(20))
        api.beatMouseMove.fire(beat(21, 1))
        api.beatMouseUp.fire(beat(21, 1))
        expect(api.calls).toContain(`range ${19 * BAR}-${20 * BAR + 2 * 960}`)
        expect(api.calls).not.toContain(`tickPosition ${20 * BAR + 960}`)
        expect(loop.getAttribute('aria-pressed')).toBe('true')
        result.destroy()
    })

    it('a click in a bar played twice, in a range of its second time, goes to the second time', async () => {
        // Bars 1 2 3 1 2 3 4 to 9: twelve played bars; the second time of bar 1 is played bar 4.
        const tex =
            '\\tempo 120 .\n\\ro :4 0.6 0.6 0.6 0.6 | 0.6 0.6 0.6 0.6 | \\rc 2 0.6 0.6 0.6 0.6 | ' +
            Array.from({ length: 6 }, () => '0.6 0.6 0.6 0.6').join(' | ')
        const { h, api, result, loop, play, click, handles, key, q } = await drawn(tex)
        // A point on the position bar at the second time of bar 1 (12 played bars, 640 px).
        const lane = h.querySelector<HTMLElement>('.mn-tab-lane')!
        const x = (3.5 / 12) * 640
        for (const type of ['pointerdown', 'pointerup'])
            lane.dispatchEvent(new PointerEvent(type, { bubbles: true, clientX: x, pointerId: 1 }))
        loop.click()
        expect(h.querySelector('.mn-tab-chip')!.getAttribute('aria-label')).toBe('Loop: bar 1')
        // Before the first Play too: the start goes to the second time (6.5 s), not the first.
        click(1, 1)
        expect(q('.mn-tab-elapsed')!.textContent).toBe('0:07')
        // Bars 3 then 1 (its second time): drawn in the order of the score, bar 1 first.
        const drawnBars: number[] = []
        const bounds = api.renderer.boundsLookup
        const find = bounds.findBeat
        bounds.findBeat = ((beat: alphaTab.model.Beat) => {
            drawnBars.push(beat.voice.bar.index)
            return find()
        }) as typeof find
        key(handles[0]!, 'ArrowLeft')
        expect(h.querySelector('.mn-tab-chip')!.getAttribute('aria-label')).toBe(
            'Loop: bars 3 to 1'
        )
        // Each bar where it plays: bar 3, then bar 1 (its first and last beats).
        expect(drawnBars).toEqual([2, 2, 0, 0])
        key(handles[0]!, 'ArrowRight')
        await play()
        expect(api.calls).toContain(`range ${3 * BAR}-${4 * BAR}`)
        api.calls.length = 0
        click(1, 1)
        expect(api.calls).toEqual([`tickPosition ${3 * BAR + 960}`])
        expect(loop.getAttribute('aria-pressed')).toBe('true')
        result.destroy()
    })

    it('the handles by pointer: bars, beats with Shift, set at the release; the time on the left while they move; nothing left listening', async () => {
        const watch = listeners(document)
        const { api, result, loop, chip, handles, q } = await drawn()
        loop.click()
        const end = handles[1]!
        const at = (type: string, x: number, shiftKey = false, el = end) =>
            el.dispatchEvent(
                new PointerEvent(type, { bubbles: true, clientX: x, pointerId: 3, shiftKey })
            )
        at('pointerdown', 10)
        // A second finger on the other handle doesn't take the drag.
        handles[0]!.dispatchEvent(
            new PointerEvent('pointerdown', { bubbles: true, clientX: 0, pointerId: 4 })
        )
        at('pointermove', 198)
        // The nearest bar line: bar 20's end, at 40 s.
        expect(chip!.textContent).toBe('Bars 1-20×')
        expect(q('.mn-tab-elapsed')!.textContent).toBe('0:40')
        at('pointermove', 203, true)
        expect(handles[1]!.getAttribute('aria-valuetext')).toBe('Bar 21, beat 1')
        at('pointerup', 203, true)
        expect(chip!.getAttribute('aria-label')).toBe('Loop: bars 1 to 21')
        expect(q('.mn-tab-elapsed')!.textContent).toBe('0:00')
        // The start never passes the end: one bar before it.
        at('pointerdown', 10, false, handles[0])
        at('pointermove', 600, false, handles[0])
        at('pointerup', 600, false, handles[0])
        expect(chip!.getAttribute('aria-label')).toBe('Loop: bar 21')
        expect(handles[0]!.getAttribute('aria-valuetext')).toBe('Bar 21, beat 1')
        // A cancel puts it back.
        at('pointerdown', 10, false, handles[0])
        at('pointermove', 0, false, handles[0])
        expect(chip!.textContent).toBe('Bars 20-21×')
        handles[0]!.dispatchEvent(
            new PointerEvent('pointercancel', { bubbles: true, pointerId: 3 })
        )
        expect(chip!.getAttribute('aria-label')).toBe('Loop: bar 21')
        at('pointerdown', 10)
        result.destroy()
        expect(api.calls).toEqual([])
        expect(watch.now()).toEqual([])
        watch.stop()
    })

    it('the clear button removes the range and releases Loop', async () => {
        const { h, api, result, loop, chip, play } = await drawn()
        loop.click()
        await play()
        api.calls.length = 0
        chip!.querySelector<HTMLButtonElement>('.mn-tab-clear')!.click()
        expect(chip!.hidden).toBe(true)
        expect(h.querySelector('.mn-tab-spans')).toBeNull()
        expect(loop.getAttribute('aria-pressed')).toBe('false')
        expect(api.calls).toEqual(['isLooping false', 'range null'])
        result.destroy()
    })

    it('draws a range over a repeat only where it plays: a first ending it skips is not drawn', async () => {
        // Bars 1 2 1 3 4 to 8: bar 2 is the first ending, bar 3 the second.
        const g = '0.6 0.6 0.6 0.6'
        const tex = `\\tempo 120 .\n\\ro :4 ${g} | \\ae 1 \\rc 2 ${g} | \\ae 2 ${g} | ${Array.from({ length: 5 }, () => g).join(' | ')}`
        const { h, api, result, loop, handles, key } = await drawn(tex)
        // The second time of bar 1: played bar 3 of 9 (640 px).
        const lane = h.querySelector<HTMLElement>('.mn-tab-lane')!
        for (const type of ['pointerdown', 'pointerup'])
            lane.dispatchEvent(
                new PointerEvent(type, { bubbles: true, clientX: (2.5 / 9) * 640, pointerId: 1 })
            )
        loop.click()
        const drawnBars: number[] = []
        const bounds = api.renderer.boundsLookup
        const find = bounds.findBeat
        bounds.findBeat = ((beat: alphaTab.model.Beat) => {
            drawnBars.push(beat.voice.bar.index)
            return find()
        }) as typeof find
        key(handles[1]!, 'ArrowRight')
        expect(h.querySelector('.mn-tab-chip')!.getAttribute('aria-label')).toBe(
            'Loop: bars 1 to 3'
        )
        // Bar 1, then bar 3: bar 2 (it does not play then) is left out.
        expect(drawnBars).toEqual([0, 0, 2, 2])
        expect(h.querySelectorAll('.mn-tab-spans > div')).toHaveLength(2)
        result.destroy()
    })

    it('a handle pressed and released in place is a click on the lane there: no dead point near a range', async () => {
        const { api, result, loop, handles, click, play, said, q } = await drawn()
        // Bar 5: 40 to 50 px of the lane (10 px a bar, 2 s each).
        click(5)
        loop.click()
        const press = (
            el: HTMLElement,
            x: number,
            to = x,
            pointerType = 'mouse',
            pointerId = 9
        ) => {
            for (const [type, at] of [
                ['pointerdown', x],
                ['pointermove', to],
                ['pointerup', to]
            ] as const)
                el.dispatchEvent(
                    new PointerEvent(type, { bubbles: true, clientX: at, pointerId, pointerType })
                )
        }
        // A selection (Loop off): on the start handle, left of the range (bar 4), 2 px of
        // wobble: a click there, and the start goes there (7.4 s).
        loop.click()
        press(handles[0]!, 36, 37)
        expect(loop.getAttribute('aria-pressed')).toBe('false')
        expect(said()).toEqual([])
        expect(q('.mn-tab-elapsed')!.textContent).toBe('0:07')
        expect(q('.mn-tab-chip')!.getAttribute('aria-label')).toBe('Selection: bar 5')
        // A finger wobbles more: 6 px is still a tap. Loop again, then a tap on the end handle
        // inside the range (9.6 s): the start goes there, the loop stays.
        loop.click()
        expect(q('.mn-tab-elapsed')!.textContent).toBe('0:08')
        press(handles[1]!, 42, 48, 'touch')
        expect(loop.getAttribute('aria-pressed')).toBe('true')
        expect(q('.mn-tab-elapsed')!.textContent).toBe('0:10')
        expect(q('.mn-tab-chip')!.getAttribute('aria-label')).toBe('Loop: bar 5')
        expect(api.calls).toEqual([])
        // With a mouse, 6 px is a drag: the end goes to the nearest bar line (60 px, bar 6).
        press(handles[1]!, 50, 56)
        expect(q('.mn-tab-chip')!.getAttribute('aria-label')).toBe('Loop: bars 5 to 6')
        // After the first Play: a click on a handle inside the range seeks there.
        await play()
        api.calls.length = 0
        press(handles[0]!, 42)
        expect(api.calls).toEqual([`tickPosition ${(42 / 640) * 64 * BAR}`])
        expect(loop.getAttribute('aria-pressed')).toBe('true')
        result.destroy()
    })

    it('a handle dragged away and back to where it was pressed is still a drag, not a tap', async () => {
        const { h, result, loop, handles, q } = await drawn()
        // The start on bar 5 by the position bar (8.2 s), Loop on it.
        const lane = h.querySelector<HTMLElement>('.mn-tab-lane')!
        for (const type of ['pointerdown', 'pointerup'])
            lane.dispatchEvent(new PointerEvent(type, { bubbles: true, clientX: 41, pointerId: 1 }))
        loop.click()
        expect(q('.mn-tab-elapsed')!.textContent).toBe('0:08')
        // The end handle pressed past the loop (52 px), dragged to 80 px, back to 52, released.
        for (const [type, x] of [
            ['pointerdown', 52],
            ['pointermove', 80],
            ['pointermove', 52],
            ['pointerup', 52]
        ] as const)
            handles[1]!.dispatchEvent(
                new PointerEvent(type, { bubbles: true, clientX: x, pointerId: 2 })
            )
        // A drag back to the bar line: the loop as it was, and no tap (it would move the start).
        expect(q('.mn-tab-chip')!.getAttribute('aria-label')).toBe('Loop: bar 5')
        expect(q('.mn-tab-elapsed')!.textContent).toBe('0:08')
        result.destroy()
    })

    it('a tap on a handle while Loop is on goes to the nearest point inside the loop and keeps it; beyond the handles, the click rule', async () => {
        const { api, result, loop, handles, click, play, said, q } = await drawn()
        // Bar 5: 40 to 50 px of the lane (10 px a bar, 2 s each).
        click(5)
        loop.click()
        const press = (el: HTMLElement, x: number, to = x, pointerType = 'mouse') => {
            for (const [type, at] of [
                ['pointerdown', x],
                ['pointermove', to],
                ['pointerup', to]
            ] as const)
                el.dispatchEvent(
                    new PointerEvent(type, {
                        bubbles: true,
                        clientX: at,
                        pointerId: 7,
                        pointerType
                    })
                )
        }
        const chip = () => q('.mn-tab-chip')!.getAttribute('aria-label')
        // Before the first Play. The outer part of the start handle (bar 4, 36 px), 1 px of
        // wobble: the start of the loop (8 s), the loop stays, nothing said, nothing loads.
        press(handles[0]!, 36, 37)
        expect(loop.getAttribute('aria-pressed')).toBe('true')
        expect(said()).toEqual([])
        expect(q('.mn-tab-elapsed')!.textContent).toBe('0:08')
        expect(chip()).toBe('Loop: bar 5')
        // A finger's tap on the outer part of the end handle (bar 6, 54 px, 5 px of wobble): the
        // start of the loop's last beat (9.5 s, shown rounded): the bar says a point inside it.
        press(handles[1]!, 52, 57, 'touch')
        expect(loop.getAttribute('aria-pressed')).toBe('true')
        expect(said()).toEqual([])
        expect(q('.mn-tab-elapsed')!.textContent).toBe('0:10')
        expect(q('.mn-tab-track')!.getAttribute('aria-valuetext')).toBe('Bar 5 of 64')
        expect(api.calls).toEqual([])
        // After the first Play: the same taps seek inside the loop; alphaTab keeps its range.
        await play()
        api.calls.length = 0
        press(handles[0]!, 33, 34, 'touch')
        press(handles[1]!, 55)
        expect(api.calls).toEqual([`tickPosition ${4 * BAR}`, `tickPosition ${4 * BAR + 3 * 960}`])
        await tick()
        expect(q('.mn-tab-track')!.getAttribute('aria-valuetext')).toBe('Bar 5 of 64')
        expect(loop.getAttribute('aria-pressed')).toBe('true')
        expect(said()).toEqual([])
        // A tap exactly on the loop's end (50 px, the end of bar 5): never the end tick itself, where
        // alphaTab's Play hangs (it keeps a seek past a range's end), but its last beat.
        api.calls.length = 0
        press(handles[1]!, 50)
        expect(api.calls).toEqual([`tickPosition ${4 * BAR + 3 * 960}`])
        expect(loop.getAttribute('aria-pressed')).toBe('true')
        // A tap inside the range on a handle's inner part: there.
        api.calls.length = 0
        press(handles[1]!, 48)
        expect(api.calls).toEqual([`tickPosition ${(48 / 640) * 64 * BAR}`])
        // Beyond the handles, the lane's click rule: outside, the loop goes off and it is said.
        api.calls.length = 0
        press(q('.mn-tab-lane')!, 65)
        expect(loop.getAttribute('aria-pressed')).toBe('false')
        expect(said()).toEqual(['Loop off: bar 7 is outside bar 5'])
        expect(chip()).toBe('Selection: bar 5')
        // With a selection, a tap on a handle is a plain click at that point.
        api.calls.length = 0
        press(handles[0]!, 36)
        expect(api.calls).toEqual([`tickPosition ${(36 / 640) * 64 * BAR}`])
        expect(loop.getAttribute('aria-pressed')).toBe('false')
        result.destroy()
    })

    /** The four parts of PARTS, their names and their loop icons; alphaTab's states. */
    async function parted() {
        const page = await drawn(PARTS)
        const { api } = page
        const all = (cls: string) => [
            ...page.h.querySelectorAll<HTMLButtonElement>(`.mn-tab-part-names ${cls}`)
        ]
        const names = () => all('.mn-tab-part-name')
        const icons = () => all('.mn-tab-part-loop')
        const state = (playing: boolean) => api.playerStateChanged.fire({ state: playing ? 1 : 0 })
        /** What reached alphaTab's range and position, in order. */
        const moves = () =>
            api.calls.filter((c) => c.startsWith('range') || c.startsWith('tickPosition'))
        return { ...page, names, icons, state, moves }
    }

    it("a part's loop icon loops it in one click, the same again turns it off (a selection stays), another part moves it; before the first Play nothing loads", async () => {
        const { api, h, result, loop, chip, icons, play } = await parted()
        const pressed = () => icons().map((b) => b.getAttribute('aria-pressed'))
        icons()[2]!.click()
        expect(loop.getAttribute('aria-pressed')).toBe('true')
        expect(chip!.textContent).toBe('Bars 9-12×')
        expect(chip!.getAttribute('aria-label')).toBe('Loop: bars 9 to 12')
        expect(pressed()).toEqual(['false', 'false', 'true', 'false'])
        expect(h.querySelectorAll('.mn-tab-spans > div')).toHaveLength(1)
        // The same part again: Loop off, the range kept as a selection (decision 10).
        icons()[2]!.click()
        expect(loop.getAttribute('aria-pressed')).toBe('false')
        expect(chip!.getAttribute('aria-label')).toBe('Selection: bars 9 to 12')
        expect(pressed()).toEqual(['false', 'false', 'false', 'false'])
        // Again, then another part: one loop at a time.
        icons()[2]!.click()
        icons()[1]!.click()
        expect(chip!.getAttribute('aria-label')).toBe('Loop: bars 5 to 8')
        expect(pressed()).toEqual(['false', 'true', 'false', 'false'])
        // The list's icons say the same.
        expect(
            [...h.querySelectorAll('.mn-tab-parts-list .mn-tab-part-loop')].map((b) =>
                b.getAttribute('aria-pressed')
            )
        ).toEqual(['false', 'true', 'false', 'false'])
        // The loop's end handle moved a bar: no part loops now.
        key(handles()[1]!, 'ArrowRight')
        expect(pressed()).toEqual(['false', 'false', 'false', 'false'])
        key(handles()[1]!, 'ArrowLeft')
        expect(pressed()).toEqual(['false', 'true', 'false', 'false'])
        // Hard rule 1: an icon is no Play; the player stays off, nothing sent, no soundfont.
        expect(api.settings.player['playerMode']).toBe(0)
        expect(api.calls).toEqual([])
        // Play: alphaTab gets the part's loop once its player runs, and starts in it.
        await play()
        expect(api.calls).toContain(`range ${4 * BAR}-${8 * BAR}`)
        expect(api.calls).toContain(`tickPosition ${4 * BAR}`)
        result.destroy()

        function handles() {
            return [...h.querySelectorAll<HTMLElement>('.mn-tab-handle')]
        }
        function key(el: HTMLElement, name: string) {
            el.dispatchEvent(new KeyboardEvent('keydown', { key: name, bubbles: true }))
        }
    })

    it("a part's loop icon after the first Play: the music inside the part goes on, outside it goes to the part's start", async () => {
        const { api, result, icons, play, state, moves } = await parted()
        await play()
        state(true)
        api.at = 5 * BAR + 100
        api.calls.length = 0
        icons()[1]!.click()
        // alphaTab's setter seeks to the range's start; the library sends the music back.
        expect(moves()).toEqual([
            `range ${4 * BAR}-${8 * BAR}`,
            `tickPosition ${4 * BAR}`,
            `tickPosition ${5 * BAR + 100}`
        ])
        api.calls.length = 0
        icons()[3]!.click()
        expect(moves()).toEqual([`range ${12 * BAR}-${16 * BAR}`, `tickPosition ${12 * BAR}`])
        // The same part again: alphaTab's range goes, the music plays on past it.
        api.calls.length = 0
        icons()[3]!.click()
        expect(moves()).toEqual(['range null'])
        result.destroy()
    })

    it('the jump rule: with a loop on, a name inside it keeps it; a name outside switches it off, says so and plays that part (the first Play, from a stop, while playing)', async () => {
        const { api, h, result, loop, names, icons, state, said, moves } = await parted()
        // As the first Play: a loop on the Verse, then the Solo's name.
        icons()[1]!.click()
        names()[3]!.click()
        expect(said()).toEqual(['Loop off: Solo is outside bars 5 to 8'])
        expect(loop.getAttribute('aria-pressed')).toBe('false')
        expect(h.querySelector('.mn-tab-chip')!.getAttribute('aria-label')).toBe(
            'Selection: bars 5 to 8'
        )
        api.player = {}
        api.playerReady.fire()
        await tick()
        await tick()
        // alphaTab never gets the loop; the hand-over starts at the Solo.
        expect(api.calls.some((c) => c.startsWith(`range ${4 * BAR}`))).toBe(false)
        expect(moves().at(-1)).toBe(`tickPosition ${12 * BAR}`)
        expect(api.calls.at(-1)).toBe('playPause')
        state(true)
        state(true)
        state(false)
        // From a stop: the loop off first, then the part, with its count-in.
        icons()[1]!.click()
        api.calls.length = 0
        h.querySelector('.mn-tab-position [role="status"]')!.textContent = ''
        names()[0]!.click()
        await tick()
        expect(said()).toEqual(['Loop off: Intro is outside bars 5 to 8'])
        expect(moves()).toEqual(['range null', 'tickPosition 0'])
        expect(api.calls.at(-1)).toBe('playPause')
        // While it plays: a name inside the loop keeps it, and nothing is said.
        state(true)
        state(true)
        icons()[1]!.click()
        api.calls.length = 0
        h.querySelector('.mn-tab-position [role="status"]')!.textContent = ''
        names()[1]!.click()
        await tick()
        expect(moves()).toEqual([`tickPosition ${4 * BAR}`])
        expect(loop.getAttribute('aria-pressed')).toBe('true')
        expect(said()).toEqual([])
        // While it plays, a name after the loop: off, said, and there at once.
        api.calls.length = 0
        names()[2]!.click()
        await tick()
        expect(said()).toEqual(['Loop off: Chorus is outside bars 5 to 8'])
        expect(moves()).toEqual(['range null', `tickPosition ${8 * BAR}`])
        expect(api.calls).not.toContain('playPause')
        // Control: with a selection (Loop off) nothing is said, the name goes there.
        api.calls.length = 0
        h.querySelector('.mn-tab-position [role="status"]')!.textContent = ''
        names()[3]!.click()
        await tick()
        expect(moves()).toEqual([`tickPosition ${12 * BAR}`])
        expect(said()).toEqual([])
        result.destroy()
    })

    it(
        'the jump rule names the part it plays, with its pass as the list names it, in English and in French; a point of the bar still names its bar',
        async () => {
            // Intro (bar 1), Verse twice (bars 2 and 3, a repeat), End (bar 4).
            const TWICE =
                '\\tempo 120 .\n\\section "Intro" :4 0.6 0.6 0.6 0.6 | \\ro \\section "Verse" :4 0.6 0.6 0.6 0.6 | \\rc 2 :4 0.6 0.6 0.6 0.6 | \\section "End" :4 0.6 0.6 0.6 0.6'
            for (const [language, first, second, point] of [
                [
                    'en',
                    'Loop off: Verse (2) is outside bars 2 to 3',
                    'Loop off: Verse (1) is outside bars 2 to 3',
                    'Loop off: bar 4 is outside bars 2 to 3'
                ],
                [
                    'fr',
                    'Boucle coupée : Verse (2) est hors de la boucle, mesures 2 à 3',
                    'Boucle coupée : Verse (1) est hors de la boucle, mesures 2 à 3',
                    'Boucle coupée : la mesure 4 est hors de la boucle, mesures 2 à 3'
                ]
            ] as const) {
                const { h, result, loop, said } = await drawn(TWICE, () => {}, language)
                const all = (cls: string) => [
                    ...h.querySelectorAll<HTMLButtonElement>(`.mn-tab-part-names ${cls}`)
                ]
                const hush = () =>
                    (h.querySelector('.mn-tab-position [role="status"]')!.textContent = '')
                // Both passes of the Verse start on printed bar 2: the bar alone can't tell them apart.
                all('.mn-tab-part-loop')[1]!.click()
                all('.mn-tab-part-name')[2]!.click()
                expect(said()).toEqual([first])
                all('.mn-tab-part-loop')[2]!.click()
                hush()
                all('.mn-tab-part-name')[1]!.click()
                expect(said()).toEqual([second])
                // From the list too.
                all('.mn-tab-part-loop')[1]!.click()
                hush()
                h.querySelectorAll<HTMLButtonElement>(
                    '.mn-tab-parts-list .mn-tab-part-name'
                )[2]!.click()
                expect(said()).toEqual([first])
                // A point of the position bar (End, the last bar): the click rule's sentence.
                all('.mn-tab-part-loop')[1]!.click()
                hush()
                h.querySelector<HTMLElement>('.mn-tab-track')!.dispatchEvent(
                    new KeyboardEvent('keydown', { key: 'End', bubbles: true, cancelable: true })
                )
                expect(said()).toEqual([point])
                expect(loop.getAttribute('aria-pressed')).toBe('false')
                result.destroy()
            }
        },
        HEAVY_TIMEOUT
    )

    it("the jump rule during a count-in (a name's, and the Count-in switch's): said at once, the loop off at its end, before the music goes to the part", async () => {
        const { api, h, result, loop, names, icons, play, state, said, moves } = await parted()
        // Passes and presses seconds apart: each message alone in the live region.
        let now = 0
        const time = spyOn(Date, 'now').mockImplementation(() => (now += 2000))
        await play()
        state(true)
        state(false)
        // A name's count-in, inside a loop on the Verse: the loop stays.
        icons()[1]!.click()
        names()[1]!.click()
        await tick()
        state(true)
        expect(loop.getAttribute('aria-pressed')).toBe('true')
        api.calls.length = 0
        // The Solo's name in it: said now; nothing reaches alphaTab until its end.
        names()[3]!.click()
        expect(said()).toEqual(['Loop off: Solo is outside bars 5 to 8'])
        expect(loop.getAttribute('aria-pressed')).toBe('false')
        expect(moves()).toEqual([])
        state(true)
        expect(moves()).toEqual(['range null', `tickPosition ${12 * BAR}`])
        // The Count-in switch on, Play inside the loop, then the Chorus's name in its count-in.
        state(false)
        h.querySelector<HTMLButtonElement>('.mn-tab-count [data-value="start"]')!.click()
        icons()[1]!.click()
        api.at = 4 * BAR
        h.querySelector<HTMLButtonElement>('.mn-tab-bar .mn-play-toggle')!.click()
        await tick()
        state(true)
        api.calls.length = 0
        names()[2]!.click()
        expect(said()).toEqual(['Loop off: Chorus is outside bars 5 to 8'])
        expect(moves()).toEqual([])
        state(true)
        expect(moves()).toEqual(['range null', `tickPosition ${8 * BAR}`])
        time.mockRestore()
        result.destroy()
    })

    it("a part's loop icon during a count-in: drawn at once, given to alphaTab at its end", async () => {
        const { api, h, result, loop, names, icons, play, state, moves } = await parted()
        await play()
        state(true)
        state(false)
        names()[0]!.click()
        await tick()
        state(true)
        api.calls.length = 0
        icons()[2]!.click()
        expect(loop.getAttribute('aria-pressed')).toBe('true')
        expect(h.querySelector('.mn-tab-chip')!.getAttribute('aria-label')).toBe(
            'Loop: bars 9 to 12'
        )
        expect(moves()).toEqual([])
        state(true)
        // The count-in started at the Intro, outside the new loop: the music starts at the loop.
        expect(moves()).toEqual([`range ${8 * BAR}-${12 * BAR}`, `tickPosition ${8 * BAR}`])
        result.destroy()
    })

    it("a name inside a loop that waits in a count-in, then the loop's end moved before it: alphaTab never gets a tick past the end (`inRange`)", async () => {
        const { api, h, result, loop, names, icons, play, state, moves } = await parted()
        await play()
        state(true)
        state(false)
        // A loop on bars 9 to 16 (the Chorus, its end four bars on).
        icons()[2]!.click()
        const end = h.querySelectorAll<HTMLElement>('.mn-tab-handle')[1]!
        const key = (name: string) =>
            end.dispatchEvent(new KeyboardEvent('keydown', { key: name, bubbles: true }))
        for (let i = 0; i < 4; i++) key('ArrowRight')
        // The Count-in switch on, Play in the loop; the Solo's name, inside it, waits for the end.
        h.querySelector<HTMLButtonElement>('.mn-tab-count [data-value="start"]')!.click()
        api.at = 8 * BAR
        h.querySelector<HTMLButtonElement>('.mn-tab-bar .mn-play-toggle')!.click()
        await tick()
        state(true)
        names()[3]!.click()
        expect(loop.getAttribute('aria-pressed')).toBe('true')
        // In it, the end back to bar 12: the Solo is past it.
        for (let i = 0; i < 4; i++) key('ArrowLeft')
        api.calls.length = 0
        state(true)
        expect(moves()).toEqual([
            `range ${8 * BAR}-${12 * BAR}`,
            `tickPosition ${8 * BAR}`,
            `tickPosition ${8 * BAR}`
        ])
        result.destroy()
    })

    it('during a count-in, a change of the range waits for its end, with the Count-in switch on (#228)', async () => {
        // alphaTab's range setter seeks, and a seek during a count-in plays every note it skips
        // at once when the music starts.
        const { h, api, result, loop, chip, handles, key, play } = await drawn()
        // The start on bar 5 by the position bar (a tick: the first Play's seek is answered).
        const lane = h.querySelector<HTMLElement>('.mn-tab-lane')!
        for (const type of ['pointerdown', 'pointerup'])
            lane.dispatchEvent(new PointerEvent(type, { bubbles: true, clientX: 41, pointerId: 1 }))
        loop.click()
        await play()
        const state = (playing: boolean) => api.playerStateChanged.fire({ state: playing ? 1 : 0 })
        state(true)
        state(false)
        h.querySelector<HTMLButtonElement>('.mn-tab-count [data-value="start"]')!.click()
        const playButton = h.querySelector<HTMLButtonElement>('.mn-tab-bar .mn-play-toggle')!
        /** Play from inside the loop; its count-in starts. */
        const countIn = async () => {
            api.at = 4 * BAR + 100
            playButton.click()
            await tick()
            state(true)
            api.calls.length = 0
        }
        const seeks = () => api.calls.filter((c) => !c.startsWith('isLooping'))
        await countIn()
        // A handle's key: nothing reaches alphaTab, and a click in the score is the library's.
        key(handles[1]!, 'ArrowRight')
        expect(chip!.getAttribute('aria-label')).toBe('Loop: bars 5 to 6')
        expect(seeks()).toEqual([])
        expect(api.settings.player['enableSeekToClick']).toBe(false)
        expect(api.settings.player['enablePlaybackRangeSelection']).toBe(false)
        state(true) // The count-in ends: the range, the music where it was.
        expect(seeks()).toEqual([
            `range ${4 * BAR}-${6 * BAR}`,
            `tickPosition ${4 * BAR}`,
            `tickPosition ${4 * BAR + 100}`
        ])
        expect(api.settings.player['enableSeekToClick']).toBe(true)
        expect(api.settings.player['enablePlaybackRangeSelection']).toBe(true)
        // Loop off, then the clear button, in one count-in: one change at its end.
        state(false)
        await countIn()
        loop.click()
        chip!.querySelector<HTMLButtonElement>('.mn-tab-clear')!.click()
        expect(seeks()).toEqual([])
        state(true)
        expect(seeks()).toEqual(['range null'])
        // Loop pressed with no range in a count-in: the bar, given at its end.
        state(false)
        await countIn()
        loop.click()
        expect(chip!.getAttribute('aria-label')).toBe('Loop: bar 5')
        expect(seeks()).toEqual([])
        state(true)
        expect(seeks()).toEqual([
            `range ${4 * BAR}-${5 * BAR}`,
            `tickPosition ${4 * BAR}`,
            `tickPosition ${4 * BAR + 100}`
        ])
        result.destroy()
    })

    it("during a count-in, a click in the score waits for its end, with the Count-in switch off (a part's name) (#228)", async () => {
        const page = await drawn(PARTS)
        const { api, loop, click, beat, said } = page
        const names = () => [
            ...page.h.querySelectorAll<HTMLButtonElement>('.mn-tab-part-names .mn-tab-part-name')
        ]
        const state = (playing: boolean) => api.playerStateChanged.fire({ state: playing ? 1 : 0 })
        await page.play()
        state(true)
        state(false)
        /** A name from a stop: its count-in starts. */
        const countIn = async (i = 1) => {
            names()[i]!.click()
            await tick()
            state(true)
            api.calls.length = 0
        }
        // No range: a click on bar 10 goes there at the end of the count-in, the beat clicked.
        await countIn()
        expect(api.settings.player['enableSeekToClick']).toBe(false)
        click(10, 2)
        expect(api.calls).toEqual([])
        state(true)
        expect(api.calls).toEqual([`tickPosition ${9 * BAR + 2 * 960}`])
        expect(api.settings.player['enableSeekToClick']).toBe(true)
        // A drag over beats: a range, no seek to the beat it ends on.
        state(false)
        await countIn()
        api.beatMouseDown.fire(beat(10))
        api.beatMouseMove.fire(beat(11, 3))
        api.beatMouseUp.fire(beat(11, 3))
        expect(api.calls).toEqual([])
        state(true)
        // A selection (Loop off): alphaTab keeps no range (it has none: nothing is sent), and the
        // music goes to its start, as after a drag with no count-in (alphaTab seeks there itself).
        expect(api.calls).toEqual([`tickPosition ${9 * BAR}`])
        // A loop, and the count-in started inside the new range: its start too, not back where the
        // count-in started.
        state(false)
        page.h
            .querySelectorAll<HTMLButtonElement>('.mn-tab-part-names .mn-tab-part-loop')[2]!
            .click()
        await countIn(2)
        api.at = 10 * BAR
        api.beatMouseDown.fire(beat(10, 1))
        api.beatMouseMove.fire(beat(11, 2))
        api.beatMouseUp.fire(beat(11, 2))
        expect(api.calls).toEqual([])
        state(true)
        expect(api.calls.at(-1)).toBe(`tickPosition ${9 * BAR + 960}`)
        expect(api.held).toEqual({ startTick: 9 * BAR + 960, endTick: 10 * BAR + 3 * 960 })
        loop.click()
        api.at = 4 * BAR
        // A loop on bar 5; a click outside it during a count-in: said at once, the loop off and the
        // seek at its end.
        page.h.querySelector<HTMLButtonElement>('.mn-tab-chip .mn-tab-clear')!.click()
        state(false)
        click(5)
        loop.click()
        await countIn()
        click(14)
        expect(said()).toEqual(['Loop off: bar 14 is outside bar 5'])
        expect(api.calls.filter((c) => !c.startsWith('isLooping'))).toEqual([])
        state(true)
        expect(api.calls.filter((c) => !c.startsWith('isLooping'))).toEqual([
            'range null',
            `tickPosition ${13 * BAR}`
        ])
        page.result.destroy()
    })

    it(
        "a press on the score in a count-in, released after its end: alphaTab's two settings stay off until the release, then come back as they were; the range it holds is the chip's",
        async () => {
            const page = await drawn(PARTS)
            const { api, loop, beat, q } = page
            const player = api.settings.player
            const state = (playing: boolean) =>
                api.playerStateChanged.fire({ state: playing ? 1 : 0 })
            const settings = () => [
                player['enableSeekToClick'],
                player['enablePlaybackRangeSelection']
            ]
            const chip = q('.mn-tab-chip')!
            await page.play()
            state(true)
            state(false)
            // A host's own value (`onApi`): a count-in gives it back, not `true`.
            player['enableSeekToClick'] = false
            const countIn = async () => {
                page.h.querySelector<HTMLButtonElement>('.mn-tab-bar .mn-play-toggle')!.click()
                await tick()
                state(true)
                api.calls.length = 0
            }
            page.h.querySelector<HTMLButtonElement>('.mn-tab-count [data-value="start"]')!.click()
            api.at = 0
            await countIn()
            expect(settings()).toEqual([false, false])
            // Pressed in the count-in; it ends while the press lasts: alphaTab still must not take this
            // press (it set no start of a selection, and would throw at the release).
            api.beatMouseDown.fire(beat(10))
            state(true)
            expect(settings()).toEqual([false, false])
            api.beatMouseMove.fire(beat(11, 3))
            expect(settings()).toEqual([false, false])
            api.beatMouseUp.fire(beat(11, 3))
            expect(settings()).toEqual([false, true])
            // A selection: alphaTab holds no range, the music at its start (alphaTab took no part).
            expect(chip.getAttribute('aria-label')).toBe('Selection: bars 10 to 11')
            expect(api.held).toBeNull()
            expect(api.calls.at(-1)).toBe(`tickPosition ${9 * BAR}`)
            // Loop on: the same with a loop; alphaTab holds the chip's range.
            loop.click()
            state(false)
            api.at = 0
            await countIn()
            api.beatMouseDown.fire(beat(13))
            state(true)
            expect(settings()).toEqual([false, false])
            api.beatMouseMove.fire(beat(14, 3))
            api.beatMouseUp.fire(beat(14, 3))
            expect(settings()).toEqual([false, true])
            expect(chip.getAttribute('aria-label')).toBe('Loop: bars 13 to 14')
            expect(api.held).toEqual({ startTick: 12 * BAR, endTick: 14 * BAR })
            expect(api.calls.at(-1)).toBe(`tickPosition ${12 * BAR}`)
            // A click (no drag) pressed in a count-in, released after: there, as alphaTab's click (a
            // host that keeps alphaTab's seek on a click: see the next case for one that turned it off).
            player['enableSeekToClick'] = true
            state(false)
            api.at = 12 * BAR
            await countIn()
            api.beatMouseDown.fire(beat(14, 2))
            state(true)
            api.beatMouseUp.fire(beat(14, 2))
            expect(api.calls.at(-1)).toBe(`tickPosition ${13 * BAR + 2 * 960}`)
            // The same outside the loop: the click rule, and alphaTab never gets a tick past the end
            // of the range it still holds (its next Play would hang there).
            state(false)
            api.at = 12 * BAR
            await countIn()
            api.beatMouseDown.fire(beat(16))
            state(true)
            api.beatMouseUp.fire(beat(16))
            const off = api.calls.indexOf('range null')
            expect(off).toBeGreaterThan(-1)
            for (const call of api.calls.slice(0, off).filter((c) => c.startsWith('tickPosition')))
                expect(Number(call.split(' ')[1])).toBeLessThan(14 * BAR)
            expect(api.calls.at(-1)).toBe(`tickPosition ${15 * BAR}`)
            loop.click()
            player['enableSeekToClick'] = false
            // A press held from one count-in into the next (Pause, then Play with its count-in): the
            // values given back are still the host's.
            state(false)
            await countIn()
            api.beatMouseDown.fire(beat(14))
            state(true)
            state(false)
            await countIn()
            state(true)
            api.beatMouseUp.fire(beat(14))
            expect(settings()).toEqual([false, true])
            // The clear button clears it, alphaTab's range too.
            chip.querySelector<HTMLButtonElement>('.mn-tab-clear')!.click()
            expect(api.held).toBeNull()
            expect(chip.hidden).toBe(true)
            expect(loop.getAttribute('aria-pressed')).toBe('false')
            // No press: the count-in's end gives the settings back at once.
            state(false)
            await countIn()
            state(true)
            expect(settings()).toEqual([false, true])
            page.result.destroy()
        },
        HEAVY_TIMEOUT
    )

    /** The four-part song played once, the Count-in switch on: `countIn()` starts one with Play. */
    async function counted(shape?: (api: FakeApi) => void) {
        const page = await drawn(PARTS, shape)
        const { api } = page
        const player = api.settings.player
        const state = (playing: boolean) => api.playerStateChanged.fire({ state: playing ? 1 : 0 })
        const playButton = page.h.querySelector<HTMLButtonElement>('.mn-tab-bar .mn-play-toggle')!
        await page.play()
        state(true)
        state(false)
        page.h.querySelector<HTMLButtonElement>('.mn-tab-count [data-value="start"]')!.click()
        const countIn = async () => {
            playButton.click()
            await tick()
            state(true)
            api.calls.length = 0
        }
        const settings = () => [player['enableSeekToClick'], player['enablePlaybackRangeSelection']]
        const seeks = () => api.calls.filter((c) => c.startsWith('tickPosition'))
        return { ...page, player, state, playButton, countIn, settings, seeks }
    }

    it('a host that turned seek-to-click off: a click in a count-in gets no seek from the library, released in it or after its end', async () => {
        const page = await counted()
        const { api, player, state, countIn, settings, seeks, beat, click } = page
        player['enableSeekToClick'] = false
        api.at = 0
        // Pressed in the count-in, released after its end: alphaTab would not have moved.
        await countIn()
        api.beatMouseDown.fire(beat(14, 2))
        state(true)
        api.beatMouseUp.fire(beat(14, 2))
        expect(seeks()).toEqual([])
        expect(settings()).toEqual([false, true])
        // Pressed and released in the count-in: nothing at its end either.
        state(false)
        await countIn()
        click(10, 2)
        state(true)
        expect(seeks()).toEqual([])
        expect(settings()).toEqual([false, true])
        page.result.destroy()
    })

    it("a click released while a count-in's Pause settles: it pauses on the beat clicked, not where the count-in began", async () => {
        const page = await counted((fake) => {
            // alphaTab's pause: its Paused state comes later (`state(false)`).
            Object.assign(fake, { pause: () => fake.calls.push('pause') })
        })
        const { api, state, playButton, countIn, settings, seeks, beat } = page
        api.at = 0
        await countIn()
        api.beatMouseDown.fire(beat(10, 2))
        playButton.click() // Pause, in the count-in.
        state(true) // Its end: alphaTab is asked to pause.
        expect(api.calls).toContain('pause')
        api.calls.length = 0
        api.beatMouseUp.fire(beat(10, 2))
        expect(seeks()).toEqual([])
        state(false) // Paused: there.
        expect(seeks()).toEqual([`tickPosition ${9 * BAR + 2 * 960}`])
        expect(settings()).toEqual([true, true])
        page.result.destroy()
    })

    it('an alphaTab with no beatMouseUp: a press in a count-in never keeps the settings off', async () => {
        const page = await counted((fake) => {
            Object.assign(fake, { beatMouseUp: undefined })
        })
        const { api, state, countIn, settings, beat } = page
        await countIn()
        expect(settings()).toEqual([false, false])
        api.beatMouseDown.fire(beat(10))
        state(true) // Its end: no release will come to give them back.
        expect(settings()).toEqual([true, true])
        page.result.destroy()
    })

    it('after a count-in, a click or a drag with no count-in sends no seek from the library: alphaTab seeks itself', async () => {
        const page = await counted()
        const { api, state, countIn, settings, seeks, beat, click, loop } = page
        // A press held across a count-in's end: the library seeks once, then lets go.
        await countIn()
        api.beatMouseDown.fire(beat(10))
        state(true)
        api.beatMouseUp.fire(beat(10))
        expect(seeks()).toEqual([`tickPosition ${9 * BAR}`])
        expect(settings()).toEqual([true, true])
        // Playing, no count-in: a click, then a drag, Loop off, then on (in the loop: a click
        // outside it is the click rule's, which seeks).
        for (const looped of [false, true]) {
            if (looped) loop.click()
            api.calls.length = 0
            click(13, 1)
            api.beatMouseDown.fire(beat(13))
            // With a loop, the bars of a new range (Loop took the selection's as they were).
            api.beatMouseMove.fire(beat(looped ? 15 : 14, 3))
            api.beatMouseUp.fire(beat(looped ? 15 : 14, 3))
            // With a loop, alphaTab's range setter seeks to its start (as the fake's does): only that.
            expect(seeks()).toEqual(looped ? [`tickPosition ${12 * BAR}`] : [])
        }
        page.result.destroy()
    })

    it('a Play that throws after a count-in began leaves nothing held: the settings come back, and Play plays again', async () => {
        const page = await drawn(PARTS)
        const { api } = page
        const player = api.settings.player
        const state = (playing: boolean) => api.playerStateChanged.fire({ state: playing ? 1 : 0 })
        const playButton = page.h.querySelector<HTMLButtonElement>('.mn-tab-bar .mn-play-toggle')!
        await page.play()
        state(true)
        state(false)
        page.h.querySelector<HTMLButtonElement>('.mn-tab-count [data-value="start"]')!.click()
        const real = api.playPause.bind(api)
        api.playPause = () => {
            throw new Error('another alphaTab')
        }
        api.calls.length = 0
        playButton.click()
        await tick()
        expect(player['enableSeekToClick']).toBe(true)
        expect(player['enablePlaybackRangeSelection']).toBe(true)
        // A name's count-in that throws: its count-in volume back to the switch's value.
        page.h.querySelector<HTMLButtonElement>('.mn-tab-count [data-value="off"]')!.click()
        page.h
            .querySelectorAll<HTMLButtonElement>('.mn-tab-part-names .mn-tab-part-name')[1]!
            .click()
        await tick()
        expect(api.countInVolume).toBe(0)
        expect(player['enableSeekToClick']).toBe(true)
        api.playPause = real
        playButton.click()
        await tick()
        expect(api.calls.at(-1)).toBe('playPause')
        page.result.destroy()
    })

    /**
     * A score of 16 bars a line (64 bars: four lines), 40 px a bar and 10 px a beat, each line 100
     * px below the last: where alphaTab draws a beat, and the beat at a point (`getBeatAtPos`).
     */
    const lines = (api: FakeApi) => {
        const model = (bar: number, i: number) =>
            api.score!.tracks[0]!.staves[0]!.bars[bar]!.voices[0]!.beats[i]!
        const system = (line: number) => ({
            index: line,
            visualBounds: { x: 0, y: line * 100, w: 640, h: 80 },
            realBounds: { x: 0, y: line * 100, w: 640, h: 80 }
        })
        const staffSystems = [0, 1, 2, 3].map(system)
        const bounds = {
            staffSystems,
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
        api.renderer = { ...api.renderer, boundsLookup: bounds as never }
    }

    describe('the ends of the range in the score (slice 5)', () => {
        /** A drawn 64-bar tab on four lines, a loop on bar 10, and its two grips in the score. */
        async function gripped(shape: (api: FakeApi) => void = lines) {
            const d = await drawn(bars(64), shape)
            // The start on bar 10 by the position bar (a tick: the first Play's seek is answered).
            const lane = d.h.querySelector<HTMLElement>('.mn-tab-lane')!
            for (const type of ['pointerdown', 'pointerup'])
                lane.dispatchEvent(
                    new PointerEvent(type, { bubbles: true, clientX: 95, pointerId: 1 })
                )
            d.loop.click()
            const grips = [...d.h.querySelectorAll<HTMLElement>('.mn-tab-surface .mn-tab-grip')]
            const at = (grip: number, type: string, x: number, y: number, more = {}) =>
                grips[grip]!.dispatchEvent(
                    new PointerEvent(type, {
                        bubbles: true,
                        cancelable: true,
                        clientX: x,
                        clientY: y,
                        pointerId: 7,
                        pointerType: 'mouse',
                        ...more
                    })
                )
            /** A drag of a grip from where it is to each point, then the release at the last. */
            const drag = (grip: number, ...points: [number, number, object?][]) => {
                const [x, y] = [grips[grip]!.style.left, grips[grip]!.style.top].map(parseFloat)
                at(grip, 'pointerdown', x!, y! + 20)
                for (const [px, py, more] of points) at(grip, 'pointermove', px, py, more)
                const [lx, ly] = points.at(-1)!
                at(grip, 'pointerup', lx, ly)
            }
            const label = () => d.chip!.getAttribute('aria-label')
            return { ...d, grips, at, drag, label }
        }

        it('stand at the first and the last beat of the range, across lines; not without a range; pointer only', async () => {
            const { h, result, grips, handles, key, chip } = await gripped()
            expect(grips).toHaveLength(2)
            const place = (g: HTMLElement) => [g.style.left, g.style.top, g.style.height]
            // Bar 10: the 10th bar of the first line (360 to 400 px).
            expect(place(grips[0]!)).toEqual(['360px', '4px', '70px'])
            expect(place(grips[1]!)).toEqual(['400px', '4px', '70px'])
            for (let i = 0; i < 8; i++) key(handles[1]!, 'ArrowRight')
            // Bars 10 to 18: the end on the second line, after its second bar.
            expect(place(grips[1]!)).toEqual(['80px', '104px', '70px'])
            for (const g of grips) {
                expect(g.getAttribute('aria-hidden')).toBe('true')
                expect(g.tabIndex).toBe(-1)
            }
            chip!.querySelector<HTMLButtonElement>('.mn-tab-clear')!.click()
            expect(grips.every((g) => g.hidden)).toBe(true)
            result.destroy()
            expect(h.querySelectorAll('.mn-tab-grip')).toHaveLength(0)
        })

        it('dragged, they grow and shrink the range by bars, by beats with Shift, across a line break; set at the release; nothing loads before Play', async () => {
            const { api, result, drag, at, label, chip, q } = await gripped()
            // The end to bar 19 (the second line's third bar): the bar under the pointer is in.
            at(1, 'pointerdown', 400, 30)
            at(1, 'pointermove', 85, 130)
            expect(chip!.textContent).toBe('Bars 10-19×')
            // The time of the end on the left while it moves: bar 19's end, 0:38.
            expect(q('.mn-tab-elapsed')!.textContent).toBe('0:38')
            expect(label()).toBe('Loop: bars 10 to 19')
            at(1, 'pointerup', 85, 130)
            expect(label()).toBe('Loop: bars 10 to 19')
            // Shrunk to bar 12 with Shift: its second beat is the last.
            drag(1, [455, 30, { shiftKey: true }])
            expect(label()).toBe('Loop: bars 10 to 12')
            expect(q('.mn-tab-handle:last-child')!.getAttribute('aria-valuetext')).toBe(
                'Bar 12, beat 2'
            )
            // The start back to bar 3, then past the end: it stops one bar before it.
            drag(0, [85, 40])
            expect(label()).toBe('Loop: bars 3 to 12')
            drag(0, [600, 340])
            expect(label()).toBe('Loop: bar 12')
            // The end before the start: one bar after it.
            drag(1, [5, 5])
            expect(label()).toBe('Loop: bar 12')
            expect(api.settings.player['playerMode']).toBe(0)
            expect(api.calls).toEqual([])
            result.destroy()
        })

        it('while a grip is pressed alphaTab scrolls nothing (full screen, one line): the music stays under the pointer', async () => {
            const { api, result, at } = await gripped()
            const scrolls = api as unknown as { customScrollHandler?: alphaTab.IScrollHandler }
            expect(scrolls.customScrollHandler).toBeUndefined()
            for (const up of ['pointerup', 'pointercancel']) {
                at(1, 'pointerdown', 400, 30)
                const still = scrolls.customScrollHandler!
                expect(Object.keys(still).sort()).toEqual(['forceScrollTo', 'onBeatCursorUpdating'])
                expect(still.forceScrollTo({} as never)).toBeUndefined()
                at(1, 'pointermove', 85, 130)
                at(1, up, 85, 130)
                // Its own scroll again, as the reader set it (Follow goes on).
                expect(scrolls.customScrollHandler).toBeUndefined()
            }
            // A handler of the host's comes back after the press.
            const own = { forceScrollTo() {}, onBeatCursorUpdating() {}, [Symbol.dispose]() {} }
            scrolls.customScrollHandler = own
            at(0, 'pointerdown', 360, 30)
            expect(scrolls.customScrollHandler).not.toBe(own)
            at(0, 'pointerup', 360, 30)
            expect(scrolls.customScrollHandler).toBe(own)
            at(1, 'pointerdown', 400, 30)
            result.destroy()
            expect(scrolls.customScrollHandler).toBe(own)
        })

        it('after a drag, set or cancelled, the time on the left is the music’s again, not the dragged end’s', async () => {
            const { result, at, q } = await gripped()
            const elapsed = () => q('.mn-tab-elapsed')!.textContent
            const before = elapsed()
            for (const up of ['pointerup', 'pointercancel']) {
                at(1, 'pointerdown', 400, 30)
                at(1, 'pointermove', 85, 130)
                expect(elapsed()).toBe('0:38')
                at(1, up, 85, 130)
                expect(elapsed()).toBe(before)
            }
            result.destroy()
        })

        it('near the bar at the bottom of the screen a drag scrolls the page: the band lies above the bar, not under it', async () => {
            const { h, result, at } = await gripped()
            const win = window as unknown as Record<string, unknown>
            const saved = ['requestAnimationFrame', 'cancelAnimationFrame', 'scrollBy'].map(
                (name) => [name, win[name]] as const
            )
            const height = window.innerHeight
            const frames: ((t: number) => void)[] = []
            const moved: number[] = []
            win['requestAnimationFrame'] = (fn: (t: number) => void) => frames.push(fn)
            win['cancelAnimationFrame'] = () => {}
            win['scrollBy'] = (_x: number, y: number) => void moved.push(y)
            try {
                const rect = (top: number, bottom: number) => () =>
                    ({
                        top,
                        bottom,
                        left: 0,
                        right: 640,
                        width: 640,
                        height: bottom - top
                    }) as DOMRect
                // The score runs past the bottom of an 800 px view; the bar's area covers it from 500.
                h.querySelector<HTMLElement>('.mn-tab-surface')!.getBoundingClientRect = rect(
                    0,
                    2000
                )
                h.querySelector<HTMLElement>('.mn-tab-bar-area')!.getBoundingClientRect = rect(
                    500,
                    600
                )
                window.innerHeight = 800
                at(1, 'pointerdown', 400, 30)
                // Just above the bar: in the band at the bottom of what shows the music.
                at(1, 'pointermove', 400, 480)
                expect(frames).toHaveLength(1)
                frames.shift()!(1000)
                expect(moved.length).toBe(1)
                expect(moved[0]).toBeGreaterThan(0)
                at(1, 'pointerup', 400, 480)
            } finally {
                for (const [name, fn] of saved) win[name] = fn
                window.innerHeight = height
            }
            result.destroy()
        })

        it('a cancel changes nothing; a press on one grip while the other drags is no drag', async () => {
            const { result, at, label } = await gripped()
            at(1, 'pointerdown', 400, 30)
            at(1, 'pointermove', 600, 30)
            at(0, 'pointerdown', 360, 30, { pointerId: 8 })
            at(0, 'pointermove', 40, 30, { pointerId: 8 })
            at(1, 'pointercancel', 600, 30)
            expect(label()).toBe('Loop: bar 10')
            result.destroy()
        })

        it('a tap on a grip while Loop is on goes to the nearest point inside the loop and keeps it; on a selection, to the beat there', async () => {
            const { api, result, at, loop, label, said, play, q } = await gripped()
            // Before the first Play: the start mark, inside the loop (bar 10, 0:18).
            at(0, 'pointerdown', 352, 30)
            at(0, 'pointerup', 352, 30)
            expect(q('.mn-tab-elapsed')!.textContent).toBe('0:18')
            expect(api.calls).toEqual([])
            await play()
            api.calls.length = 0
            // The start grip's hit area lies in bar 9: the loop's start, the loop stays on.
            at(0, 'pointerdown', 352, 30, { pointerType: 'touch' })
            at(0, 'pointerup', 352, 30, { pointerType: 'touch' })
            expect(api.calls).toEqual([`tickPosition ${9 * BAR}`])
            expect(loop.getAttribute('aria-pressed')).toBe('true')
            expect(said()).toEqual([])
            // Past its end: the start of its last beat.
            api.calls.length = 0
            at(1, 'pointerdown', 405, 30)
            at(1, 'pointerup', 405, 30)
            expect(api.calls).toEqual([`tickPosition ${10 * BAR - 960}`])
            expect(label()).toBe('Loop: bar 10')
            // A selection: the beat itself (bar 11, beat 1).
            loop.click()
            api.calls.length = 0
            at(1, 'pointerdown', 405, 30)
            at(1, 'pointerup', 405, 30)
            expect(api.calls).toEqual([`tickPosition ${10 * BAR}`])
            result.destroy()
        })

        it('a tap on the end grip of a loop in the second time through a repeat goes to its last beat, not to its start', async () => {
            // Bars 1 2 3 1 2 3 4 to 9 (twelve played): a loop on the second time of bars 1 and 2
            // (played bars 4 and 5).
            const tex =
                '\\tempo 120 .\n\\ro :4 0.6 0.6 0.6 0.6 | 0.6 0.6 0.6 0.6 | \\rc 2 0.6 0.6 0.6 0.6 | ' +
                Array.from({ length: 6 }, () => '0.6 0.6 0.6 0.6').join(' | ')
            const { api, result, loop, handles, key, chip, play, h } = await drawn(tex, lines)
            loop.click()
            const [start, end] = handles
            for (let i = 0; i < 4; i++) key(end!, 'ArrowRight')
            for (let i = 0; i < 3; i++) key(start!, 'ArrowRight')
            expect(chip!.getAttribute('aria-label')).toBe('Loop: bars 1 to 2')
            await play()
            const grips = h.querySelectorAll<HTMLElement>('.mn-tab-surface .mn-tab-grip')
            // The end grip, at the end of bar 2 (80 px): its hit area over bar 3, played both
            // times; the time nearest the loop's end is the second.
            for (const [grip, x, to] of [
                [1, 82, 5 * BAR - 960],
                // The start grip, on bar 1 (0 px): its start.
                [0, 2, 3 * BAR]
            ] as const) {
                api.calls.length = 0
                for (const type of ['pointerdown', 'pointerup'])
                    grips[grip]!.dispatchEvent(
                        new PointerEvent(type, {
                            bubbles: true,
                            clientX: x,
                            clientY: 30,
                            pointerId: 3
                        })
                    )
                expect(api.calls).toEqual([`tickPosition ${to}`])
            }
            expect(loop.getAttribute('aria-pressed')).toBe('true')
            result.destroy()
        })

        it('a tap on the start grip of a loop whose first bar plays twice inside it goes to the loop’s start, not to the second time', async () => {
            // Bars 1 |: 2 3 :| 4 to 9, played 1 2 3 2 3 4 5…; `loop: 3-5` plays 3 2 3 4 5.
            const tex =
                'loop: 3-5\n\\tempo 120 .\n:4 0.6 0.6 0.6 0.6 | \\ro 0.6 0.6 0.6 0.6 | \\rc 2 0.6 0.6 0.6 0.6 | ' +
                Array.from({ length: 6 }, () => '0.6 0.6 0.6 0.6').join(' | ')
            const { api, result, loop, chip, play, h } = await drawn(tex, lines)
            expect(loop.getAttribute('aria-pressed')).toBe('true')
            expect(chip!.getAttribute('aria-label')).toBe('Loop: bars 3 to 5')
            await play()
            // The start grip, on bar 3 (80 px): the loop's start, the first time bar 3 plays.
            const grip = h.querySelectorAll<HTMLElement>('.mn-tab-surface .mn-tab-grip')[0]!
            api.calls.length = 0
            for (const type of ['pointerdown', 'pointerup'])
                grip.dispatchEvent(
                    new PointerEvent(type, {
                        bubbles: true,
                        clientX: 82,
                        clientY: 30,
                        pointerId: 3
                    })
                )
            expect(api.calls).toEqual([`tickPosition ${2 * BAR}`])
            expect(loop.getAttribute('aria-pressed')).toBe('true')
            result.destroy()
        })

        it('dragged while it plays: the music inside the new loop goes on where it is, with no seek to its start after it', async () => {
            const { api, result, drag, play } = await gripped()
            await play()
            api.at = 9 * BAR + 100
            api.calls.length = 0
            drag(1, [100, 130])
            expect(api.calls).toEqual([
                `range ${9 * BAR}-${19 * BAR}`,
                `tickPosition ${9 * BAR}`,
                `tickPosition ${9 * BAR + 100}`
            ])
            result.destroy()
        })

        it('released on the same range while it plays: alphaTab gets nothing, the note that rings goes on; the handles of the position bar too', async () => {
            const { api, result, drag, play, label, handles } = await gripped()
            await play()
            api.at = 9 * BAR + 100
            api.calls.length = 0
            // The end grip away to bar 19, then back into bar 10, released there.
            drag(1, [100, 130], [395, 30])
            expect(label()).toBe('Loop: bar 10')
            // The end handle of the position bar away and back, released where it was pressed.
            for (const [type, x] of [
                ['pointerdown', 101],
                ['pointermove', 160],
                ['pointermove', 101],
                ['pointerup', 101]
            ] as const)
                handles[1]!.dispatchEvent(
                    new PointerEvent(type, { bubbles: true, clientX: x, pointerId: 2 })
                )
            expect(label()).toBe('Loop: bar 10')
            // The setter would seek to the start and back: the note that rings would be cut.
            expect(api.calls).toEqual([])
            // A new range still goes to alphaTab.
            drag(1, [100, 130])
            expect(api.calls[0]).toBe(`range ${9 * BAR}-${19 * BAR}`)
            result.destroy()
        })

        it('during a count-in the new range waits for its end, as every change does (#228)', async () => {
            const { h, api, result, drag, play, label } = await gripped()
            await play()
            const state = (playing: boolean) =>
                api.playerStateChanged.fire({ state: playing ? 1 : 0 })
            state(true)
            state(false)
            h.querySelector<HTMLButtonElement>('.mn-tab-count [data-value="start"]')!.click()
            api.at = 9 * BAR + 100
            h.querySelector<HTMLButtonElement>('.mn-tab-bar .mn-play-toggle')!.click()
            await tick()
            state(true)
            api.calls.length = 0
            drag(1, [100, 130])
            expect(label()).toBe('Loop: bars 10 to 19')
            expect(api.calls.filter((c) => !c.startsWith('isLooping'))).toEqual([])
            state(true)
            expect(api.calls).toContain(`range ${9 * BAR}-${19 * BAR}`)
            expect(api.calls.at(-1)).toBe(`tickPosition ${9 * BAR + 100}`)
            result.destroy()
        })

        it('a point between two lines is on the nearer one; a bar played twice is the pass nearest the end that moves', async () => {
            const { result, drag, label } = await gripped()
            // Between the second line (100 to 180 px) and the third (200 to 280): 5 px under
            // the second, at its fourth bar (bar 20).
            drag(1, [130, 185])
            expect(label()).toBe('Loop: bars 10 to 20')
            result.destroy()
            // Bars 1 2 3 1 2 3 4 to 9 (twelve played): a loop from the second time of bar 1 to
            // bar 4; its end onto bar 2 is its second time, the one nearest the end.
            const tex =
                '\\tempo 120 .\n\\ro :4 0.6 0.6 0.6 0.6 | 0.6 0.6 0.6 0.6 | \\rc 2 0.6 0.6 0.6 0.6 | ' +
                Array.from({ length: 6 }, () => '0.6 0.6 0.6 0.6').join(' | ')
            const twice = await drawn(tex, lines)
            twice.loop.click()
            const [start, end] = twice.handles
            for (let i = 0; i < 6; i++) twice.key(end!, 'ArrowRight')
            for (let i = 0; i < 3; i++) twice.key(start!, 'ArrowRight')
            expect(start!.getAttribute('aria-valuenow')).toBe('25')
            expect(twice.chip!.getAttribute('aria-label')).toBe('Loop: bars 1 to 4')
            const grip = twice.h.querySelectorAll<HTMLElement>('.mn-tab-grip')[1]!
            for (const [type, x] of [
                ['pointerdown', 160],
                ['pointermove', 60],
                ['pointerup', 60]
            ] as const)
                grip.dispatchEvent(
                    new PointerEvent(type, { bubbles: true, clientX: x, clientY: 30, pointerId: 2 })
                )
            expect(twice.chip!.getAttribute('aria-label')).toBe('Loop: bars 1 to 2')
            twice.result.destroy()
        })

        it('a block destroyed while a finger holds a grip leaves no timer or frame', async () => {
            const { h, result, at } = await gripped()
            const live = new Set<unknown>()
            const win = window as unknown as Record<string, (...a: unknown[]) => unknown>
            const saved = [
                'setTimeout',
                'clearTimeout',
                'requestAnimationFrame',
                'cancelAnimationFrame'
            ].map((name) => [name, win[name]!] as const)
            win['setTimeout'] = (fn: unknown, ms: unknown) => {
                const id = saved[0]![1](fn, ms)
                if (ms === LONG_PRESS) live.add(id)
                return id
            }
            win['clearTimeout'] = (id: unknown) => (live.delete(id), saved[1]![1](id))
            win['requestAnimationFrame'] = (fn: unknown) => {
                const id = saved[2]![1](fn)
                live.add(id)
                return id
            }
            win['cancelAnimationFrame'] = (id: unknown) => (live.delete(id), saved[3]![1](id))
            const height = window.innerHeight
            try {
                // The score runs past the bottom of a 200 px view; the bar's area lies lower.
                const tall = (top: number, bottom: number) => () =>
                    ({
                        top,
                        bottom,
                        left: 0,
                        right: 640,
                        width: 640,
                        height: bottom - top
                    }) as DOMRect
                h.querySelector<HTMLElement>('.mn-tab-surface')!.getBoundingClientRect = tall(
                    0,
                    2000
                )
                h.querySelector<HTMLElement>('.mn-tab-bar-area')!.getBoundingClientRect = tall(
                    1000,
                    1100
                )
                window.innerHeight = 200
                at(1, 'pointerdown', 400, 30, { pointerType: 'touch' })
                at(1, 'pointermove', 400, 190, { pointerType: 'touch' })
                expect(live.size).toBe(2)
                result.destroy()
                expect(live.size).toBe(0)
                expect(h.querySelectorAll('.mn-tab-grip')).toHaveLength(0)
            } finally {
                for (const [name, fn] of saved) win[name] = fn
                window.innerHeight = height
            }
        })

        it('fail soft: no beat at a point (another alphaTab) moves nothing; bounds that throw show no grip', async () => {
            const { result, drag, label, grips } = await gripped((api) => {
                lines(api)
                const bounds = api.renderer.boundsLookup as unknown as Record<string, unknown>
                delete bounds['getBeatAtPos']
            })
            drag(1, [100, 130])
            expect(label()).toBe('Loop: bar 10')
            expect(grips[1]!.hidden).toBe(false)
            result.destroy()
            const thrown = await gripped((api) => {
                api.renderer = {
                    ...api.renderer,
                    boundsLookup: {
                        ...api.renderer.boundsLookup,
                        findBeat: () => {
                            throw new TypeError('no bounds')
                        }
                    }
                }
            })
            expect(thrown.grips.every((g) => g.hidden)).toBe(true)
            expect(thrown.label()).toBe('Loop: bar 10')
            thrown.result.destroy()
        })
    })

    it('if wiring the range throws, nothing of it is left: no chip, no handles, alphaTab draws its own selection', async () => {
        let made = 0
        const { h, api, result, loop, beat, q } = await drawn(bars(64), (fake) => {
            const real = fake.beatMouseUp.on
            // The third listener (the range's; the start mark's and the bar's first) can't be
            // added.
            fake.beatMouseUp.on = (fn) => {
                if (++made === 3) throw new TypeError('not a function')
                return real(fn)
            }
        })
        expect(made).toBe(3)
        expect(q('.mn-tab-position')).not.toBeNull()
        expect(q('.mn-tab-chip')).toBeNull()
        expect(h.querySelectorAll('.mn-tab-handle')).toHaveLength(0)
        expect(q('.mn-tab-surface')!.classList.contains('mn-tab-ranged')).toBe(false)
        expect(api.settings.player['resetPlaybackRangeOnClick']).toBeUndefined()
        // A drag over beats before Play is the start's range again (0.28.0), drawn by it alone.
        api.beatMouseDown.fire(beat(3))
        api.beatMouseMove.fire(beat(5))
        api.beatMouseUp.fire(beat(5))
        expect(q('.mn-tab-spans')).toBeNull()
        expect(q('.mn-tab-start-range')).not.toBeNull()
        // Loop loops the whole song.
        loop.click()
        expect(loop.getAttribute('aria-pressed')).toBe('true')
        expect(api.calls).toEqual([])
        result.destroy()
    })

    it('with no loop range (its wiring throws), the parts have no loop icon and a name plays as before (slice 4)', async () => {
        let made = 0
        const { h, api, result, loop } = await drawn(PARTS, (fake) => {
            const real = fake.beatMouseUp.on
            fake.beatMouseUp.on = (fn) => {
                if (++made === 3) throw new TypeError('not a function')
                return real(fn)
            }
        })
        const names = [...h.querySelectorAll<HTMLButtonElement>('.mn-tab-part-name')]
        expect(names.length).toBeGreaterThan(0)
        expect(h.querySelectorAll('.mn-tab-part-loop')).toHaveLength(0)
        loop.click()
        names[3]!.click()
        // A Play: the player starts at the Solo, Loop stays as it was, nothing said.
        expect(api.settings.player['playerMode']).toBe(2)
        expect(loop.getAttribute('aria-pressed')).toBe('true')
        expect(h.querySelector('.mn-tab-position [role="status"]')!.textContent).toBe('')
        result.destroy()
    })

    it('draws again with the score, keeps the time of the position after a handle drag, and leaves nothing at destroy', async () => {
        const { api, result, loop, handles, click, q } = await drawn()
        click(10)
        loop.click()
        const surface = q('.mn-tab-surface')!
        const left = () => surface.querySelector<HTMLElement>('.mn-tab-spans > div')?.style.left
        expect(left()).toBe('98px')
        // The score drawn again (a view, a width): the range follows its beats.
        const bounds = api.renderer.boundsLookup
        const find = bounds.findBeat
        bounds.findBeat = () => {
            const b = find()
            return {
                ...b,
                barBounds: {
                    masterBarBounds: {
                        ...b.barBounds.masterBarBounds,
                        realBounds: { x: 298, y: 0, w: 204, h: 80 }
                    }
                }
            }
        }
        api.postRenderFinished.fire()
        expect(left()).toBe('298px')
        // A handle dragged shows its time; released, the time of the start again (bar 10, 0:18).
        const at = (type: string, x: number) =>
            handles[1]!.dispatchEvent(
                new PointerEvent(type, { bubbles: true, clientX: x, pointerId: 2 })
            )
        at('pointerdown', 100)
        at('pointermove', 150)
        expect(q('.mn-tab-elapsed')!.textContent).toBe('0:30')
        at('pointerup', 150)
        expect(q('.mn-tab-elapsed')!.textContent).toBe('0:18')
        // Gone with the block: its drawing too, and it no longer listens.
        result.destroy()
        expect(surface.querySelector('.mn-tab-spans')).toBeNull()
        api.postRenderFinished.fire()
        expect(surface.querySelector('.mn-tab-spans')).toBeNull()
    })

    it('a short riff keeps its Loop: the whole riff, alphaTab clears its own range on a click', async () => {
        const { api, result, loop, chip, play } = await drawn(bars(4))
        expect(chip).toBeNull()
        expect(api.settings.player['resetPlaybackRangeOnClick']).toBeUndefined()
        loop.click()
        await play()
        expect(api.calls).toContain('isLooping true')
        expect(api.calls.some((call) => call.startsWith('range'))).toBe(false)
        result.destroy()
        // A long one: the library decides what a click does.
        const long = await drawn()
        expect(long.api.settings.player['resetPlaybackRangeOnClick']).toBe(false)
        long.result.destroy()
    })

    it("fails soft when alphaTab's shape differs: a range setter that throws, a lookup that throws", async () => {
        const thrower = await drawn(bars(64), (api) => {
            Object.defineProperty(api, 'playbackRange', {
                get: () => null,
                set: () => {
                    throw new TypeError('not a function')
                }
            })
        })
        thrower.loop.click()
        await thrower.play()
        // Loop loops the whole song, as before; the music plays.
        expect(thrower.api.calls).toContain('isLooping true')
        expect(thrower.api.calls.at(-1)).toBe('playPause')
        expect(() => thrower.click(30)).not.toThrow()
        thrower.result.destroy()
        const broken = await drawn()
        broken.api.tickCache!.findBeat = () => {
            throw new TypeError('not a function')
        }
        broken.loop.click()
        // On the position bar only: no drawing on the score.
        expect(broken.chip!.hidden).toBe(false)
        expect(broken.h.querySelector('.mn-tab-spans')).toBeNull()
        expect(() => broken.click(3)).not.toThrow()
        broken.result.destroy()
    })
})

describe('the alphaTab the loop range relies on (#98)', () => {
    it('still loops, keeps a click in a range and forgets a range set before its player, as the library expects', () => {
        // When this fails after an alphaTab update, read its player again (facts 1, 2, 3 and 8
        // of the plan "v0.29 Sections and loop range"): the loop range may need a change.
        const source = readFileSync(
            new URL(
                '../../node_modules/@coderline/alphatab/dist/alphaTab.core.mjs',
                import.meta.url
            ),
            'utf8'
        )
        // Each pass of a loop fires `finished`, then goes back to the range's start.
        expect(source).toMatch(
            /else if \(this\.isLooping\) \{[^}]*this\.finished\.trigger\(\);\s*this\.tickPosition = startTick;/
        )
        // A range limits playback whether or not it loops; `stop()` goes to its start.
        expect(source).toContain('if (this.playbackRange && this.sequencer.isPlayingMain) {')
        expect(source).toContain(
            'this.tickPosition = this.sequencer.mainPlaybackRange ? this.sequencer.mainPlaybackRange.startTick : 0;'
        )
        // The setting that keeps a range on a click, still read where a click ends.
        expect(source).toContain('resetPlaybackRangeOnClick = true;')
        expect(source).toContain(
            'else if (!this.settings.player.resetPlaybackRangeOnClick) return false;'
        )
        // A click seeks inside a range (it clamps): a click outside must drop the range first.
        expect(source).toMatch(
            /if \(beatTick < playbackRange\.startTick\) beatTick = playbackRange\.startTick;/
        )
        // The player's wrapper drops a range set before the player exists (the hand-over gives
        // it at `playerReady`); when it keeps it, the hand-over can be simpler.
        expect(source).toContain(
            'if (this._instance) this._instance.playbackRange = this._shiftPlaybackRangeToPlayer(value);'
        )
        expect(source).toContain('value.isLooping = this._isLooping;')
        expect(source).not.toContain('value.playbackRange = this._playbackRange')
    })

    it('still clamps a seek past a range to its end but keeps the tick, and plays nothing from there (the hang `inRange` avoids)', () => {
        // When this fails after an alphaTab update, measure again (the page in the notes of the
        // fix): a seek past a loop's end while paused, then Play. If alphaTab loops back now,
        // `inRange` can go.
        const source = readFileSync(
            new URL(
                '../../node_modules/@coderline/alphatab/dist/alphaTab.core.mjs',
                import.meta.url
            ),
            'utf8'
        )
        // The sequencer clamps the time to the range's end...
        expect(source).toContain(
            'else if (timePosition > this._mainState.playbackRangeEndTime) timePosition = this._mainState.playbackRangeEndTime;'
        )
        // ...while the player reports the time (and the tick) it was sent.
        expect(source).toContain(
            'this.sequencer.mainSeek(value);\n\t\tthis.updateTimePosition(value, true);'
        )
        // At the range's end with no voice sounding, Play sends empty buffers; no sample played,
        // no check of the end, the only place where a loop goes back to its start.
        expect(source).toContain(
            'if (this.state === 1 && (!this.sequencer.isFinished || this.synthesizer.activeVoiceCount > 0)) {'
        )
        expect(source).toContain(
            '_onSamplesPlayed(sampleCount) {\n\t\tif (sampleCount === 0) return;'
        )
        expect(source).toMatch(
            /this\.updateTimePosition\(this\._timePosition \+ playedMillis, false\);\s*this\.checkForFinish\(\);/
        )
    })
})
