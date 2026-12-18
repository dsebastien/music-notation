/**
 * Where the track mixer (#96), the named tunings (#188) and the neck that follows the music (#100)
 * meet: what each branch's own specs could not see. The neck follows the mixer's pick with that
 * track's strings in tunings the table names; the fretboard renderer takes both the open-strings
 * view of a tuning-only block and the live layer of the neck; `closePanels()` with the neck's row
 * in Settings; the tab's `hand:` with the naming of the drawing, which `caption: tuning` and
 * `retuneInWords` read.
 */
import { afterEach, describe, expect, it } from 'bun:test'
import * as alphaTab from '@coderline/alphatab'
import { renderTab, type AlphaTabModule } from './index.js'
import { tabNeck, type TabNeck } from './neck.js'
import { translatorFor } from '../i18n/translate.js'
import { renderBlock } from '../render/render-block.js'
import { nameOfTuning, parseTuning, tunings } from '../fretboard/tuning.js'
import { retuneInWords } from '../fretboard/retune.js'
import { currentNaming, withNaming } from '../theory/naming.js'
import type { NoteEvent, NotePlayer } from '../playback/player.js'

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))

/** Four tracks in tunings the table names (7-string standard, Bass, Drop C) and drums. */
const BAND = [
    '\\track "Seven"',
    '\\instrument electricguitarclean',
    '\\tuning (E4 B3 G3 D3 A2 E2 B1)',
    ':4 0.7 2.7 0.1 3.1',
    '\\track "Bass"',
    '\\instrument electricbassfinger',
    '\\staff {tabs}',
    '\\tuning (G2 D2 A1 E1)',
    ':4 0.4 3.4 5.3 0.4',
    '\\track "Drop C"',
    '\\instrument distortionguitar',
    '\\tuning (D4 A3 F3 C3 G2 C2)',
    ':4 0.6 0.6 2.5 0.6',
    '\\track "Drums"',
    '\\instrument percussion',
    '\\articulation defaults',
    ':4 KickHit SnareHit KickHit SnareHit'
].join('\n')

/** The open strings each track has, lowest first, as the table writes them. */
const STRINGS: Record<number, number[]> = {
    0: [35, 40, 45, 50, 55, 59, 64],
    1: [28, 33, 38, 43],
    2: [36, 43, 48, 53, 57, 62]
}

const assets = { scriptFile: null, font: 'data:font/woff2;base64,', soundFont: new Uint8Array() }

/** An alphaTab stand-in with the mixer's calls: draws the score's model, plays nothing. */
function fakeAlphaTab(): AlphaTabModule {
    const emitter = () => {
        const handlers: ((e: unknown) => void)[] = []
        return {
            on: (h: (e: unknown) => void) => {
                handlers.push(h)
                return () => {
                    const i = handlers.indexOf(h)
                    if (i >= 0) handlers.splice(i, 1)
                }
            },
            fire: (e?: unknown) => handlers.slice().forEach((h) => h(e))
        }
    }
    class Api {
        renderFinished = emitter()
        postRenderFinished = emitter()
        error = emitter()
        playerStateChanged = emitter()
        playerPositionChanged = emitter()
        soundFontLoaded = emitter()
        playerReady = emitter()
        scoreLoaded = emitter()
        renderer = { partialRenderFinished: emitter() }
        settings = { player: {} as Record<string, unknown> }
        masterVolume = 1
        player: unknown = null
        score: alphaTab.model.Score | null = null
        tracks: alphaTab.model.Track[] = []
        updateSettings() {}
        playPause() {}
        tex(text: string, tracks?: number[] | 'all') {
            queueMicrotask(() => {
                const score = alphaTab.importer.ScoreLoader.loadAlphaTex(text)
                this.score = score
                this.tracks =
                    tracks === 'all' || tracks === undefined
                        ? score.tracks.slice()
                        : score.tracks.filter((t) => tracks.includes(t.index))
                this.scoreLoaded.fire(score)
                this.renderFinished.fire()
            })
        }
        render() {
            queueMicrotask(() => this.renderFinished.fire())
        }
        renderTracks(list: alphaTab.model.Track[]) {
            this.tracks = list
            queueMicrotask(() => this.renderFinished.fire())
        }
        changeTrackMute() {}
        changeTrackSolo() {}
        changeTrackVolume() {}
        loadSoundFont() {}
        destroy() {}
    }
    return {
        AlphaTabApi: Api,
        FontFileFormat: { Woff2: 3 },
        LogLevel: { Warning: 2 },
        PlayerMode: { Disabled: 0, EnabledSynthesizer: 2 },
        ScrollMode: { Off: 0, Continuous: 1, OffScreen: 2 },
        synth: { PlayerState: { Paused: 0, Playing: 1 } }
    } as unknown as AlphaTabModule
}

const drawn: (() => void)[] = []
afterEach(() => {
    for (const done of drawn.splice(0)) done()
    document.body.replaceChildren()
})

async function draw(source: string, options: Partial<Parameters<typeof renderTab>[3]> = {}) {
    const h = document.body.appendChild(document.createElement('div'))
    const result = renderTab('tab', source, h, { alphaTab: fakeAlphaTab(), assets, ...options })
    await result.ready
    drawn.push(() => result.destroy())
    const q = <E extends Element>(selector: string) => h.querySelector<E>(selector)
    const pick = (i: number) =>
        [...h.querySelectorAll<HTMLButtonElement>('.mn-mixer-name')][i]!.click()
    /** The open strings the neck draws, lowest first (its cells at fret 0). */
    const openStrings = () =>
        [...h.querySelectorAll('.mn-neck .mn-live-cell[data-mn-fret="0"]')]
            .sort(
                (a, b) =>
                    Number(b.getAttribute('data-mn-string')) -
                    Number(a.getAttribute('data-mn-string'))
            )
            .map((c) => Number(c.getAttribute('data-mn-pitch')))
    return { h, result, q, pick, openStrings }
}

describe("the neck follows the mixer's pick in tunings the table names (#96, #100, #188)", () => {
    it('draws the strings of a 7-string, a bass and a drop C track as each is picked', async () => {
        const block = await draw(BAND)
        block.q<HTMLButtonElement>('.mn-tab-neck')!.click()
        expect(block.result.neck()).toMatchObject({ shown: true, track: 0, kind: 'fretboard' })
        expect(block.openStrings()).toEqual(STRINGS[0]!)
        for (const track of [1, 2, 0]) {
            block.pick(track)
            expect(block.result.mixer()!.picked).toBe(track)
            expect(block.result.neck()).toMatchObject({ track, kind: 'fretboard' })
            expect(block.h.querySelectorAll('.mn-neck .mn-live-dead')).toHaveLength(
                STRINGS[track]!.length
            )
            expect(block.openStrings()).toEqual(STRINGS[track]!)
        }
    })

    it("reads each picked track's strings as a tuning the table names", () => {
        // The neck's strings (lowest first, MIDI) are what nameOfTuning reads: a host can name them.
        expect(nameOfTuning(STRINGS[0]!)).toBe('7-string standard')
        expect(nameOfTuning(STRINGS[1]!)).toBe('Bass')
        expect(nameOfTuning(STRINGS[2]!)).toBe('Drop C')
        expect(parseTuning('7 strings')).toEqual(STRINGS[0]!)
        expect(parseTuning('drop c')).toEqual(STRINGS[2]!)
    })

    it('follows the bass picked while muted and solo elsewhere, and back to drums: the first with strings', async () => {
        const block = await draw(`mute: 2\nsolo: 1\n${BAND}`)
        block.q<HTMLButtonElement>('.mn-tab-neck')!.click()
        block.pick(1)
        expect(block.result.neck()).toMatchObject({ track: 1 })
        expect(block.openStrings()).toEqual(STRINGS[1]!)
        block.pick(3)
        await wait(0)
        expect(block.result.neck()).toMatchObject({ track: 0, kind: 'fretboard' })
        expect(block.openStrings()).toEqual(STRINGS[0]!)
    })
})

/** alphaTab's score of an alphaTex and its tick lookup, as its API makes them. */
function standIn(tex: string) {
    const score = alphaTab.importer.ScoreLoader.loadAlphaTex(tex)
    const midi = new alphaTab.midi.MidiFile()
    const handler = new alphaTab.midi.AlphaSynthMidiFileHandler(midi)
    const generator = new alphaTab.midi.MidiFileGenerator(score, new alphaTab.Settings(), handler)
    generator.generate()
    const emitter = () => {
        const handlers: ((e: never) => void)[] = []
        return {
            on: (h: (e: never) => void) => {
                handlers.push(h)
                return () => handlers.splice(handlers.indexOf(h), 1)
            },
            fire: (e: unknown) => handlers.slice().forEach((h) => h(e as never))
        }
    }
    const api = {
        score,
        tracks: score.tracks,
        tickCache: generator.tickLookup,
        player: null as unknown,
        playerState: 0,
        tickPosition: 0,
        playerPositionChanged: emitter(),
        playerStateChanged: emitter()
    }
    return api
}

describe('the fretboard renderer with the open-strings view and the live layer (#100, #188)', () => {
    it('draws and plays the open strings of a fretboard with only tuning:, with no live layer', () => {
        const events: NoteEvent[][] = []
        const player: NotePlayer = {
            play(list) {
                events.push(list)
                return { stop() {} }
            }
        }
        const host = document.body.appendChild(document.createElement('div'))
        const { el } = renderBlock('fretboard', 'tuning: open f', host, { play: { player } })
        const svg = el.querySelector('svg')!
        expect(svg.querySelector('.mn-title')?.textContent).toBe('Open F')
        const dots = [...el.querySelectorAll('.mn-dot')]
        expect(dots.map((d) => d.getAttribute('data-mn-fret'))).toEqual(Array<string>(6).fill('0'))
        expect(svg.querySelector('.mn-live')).toBeNull()
        expect(svg.hasAttribute('data-mn-live')).toBe(false)
        el.querySelector('.mn-playable')!.dispatchEvent(new Event('click', { bubbles: true }))
        expect(new Set(events[0]!.map((e) => e.midi))).toEqual(new Set(parseTuning('open f')))
    })

    it('lights the neck of a 7-string by classes only: no dot of its own, nothing that plays', async () => {
        const api = standIn(`\\tempo 120\n.\n${BAND.split('\\track "Bass"')[0]}`)
        let neck: TabNeck | null = null
        try {
            neck = tabNeck(document, api as unknown as alphaTab.AlphaTabApi, alphaTab, {
                tr: translatorFor('en'),
                language: 'en',
                naming: 'letters',
                hand: 'right',
                first: null,
                mixer: () => null
            })
            document.body.append(neck.el)
            neck.show(true)
            const svg = neck.el.querySelector('svg')!
            expect(svg.querySelectorAll('.mn-dot, [data-midi], .mn-pick')).toHaveLength(0)
            expect(svg.querySelectorAll('.mn-live-dead')).toHaveLength(7)
            const bare = () =>
                svg.outerHTML.replace(/ class="[^"]*"/g, '').replace(/ style="[^"]*"/g, '')
            const before = bare()
            api.player = { output: { context: { outputLatency: 0, currentTime: 0 } } }
            api.playerState = 1
            api.playerStateChanged.fire({ state: 1, stopped: false })
            api.tickPosition = 5
            api.playerPositionChanged.fire({ currentTick: 5, isSeek: false })
            await wait(20)
            // The first beat: the low B string (7) open.
            const lit = [...svg.querySelectorAll('.mn-live-now')].map(
                (c) => `${c.getAttribute('data-mn-string')}:${c.getAttribute('data-mn-fret')}`
            )
            expect(lit).toEqual(['7:0'])
            expect(bare()).toBe(before)
        } finally {
            neck?.destroy()
        }
    })
})

describe('closePanels() with the Settings and Tracks panels and the neck (#96, #100, #185)', () => {
    it("closes Settings with the neck's row in it, and keeps the neck, its mode and its track", async () => {
        const block = await draw(BAND)
        const { q, result } = block
        q<HTMLButtonElement>('.mn-tab-neck')!.click()
        const settings = q<HTMLButtonElement>('.mn-tab-bar .mn-settings-button')!
        const settingsPanel = q<HTMLElement>('.mn-settings-panel:not(.mn-mixer-panel)')!
        const mixerPanel = q<HTMLElement>('.mn-mixer-panel')!
        settings.click()
        settingsPanel
            .querySelector<HTMLButtonElement>('.mn-tab-neck-mode [data-value="bar"]')!
            .click()
        expect(result.neck()).toMatchObject({ shown: true, mode: 'bar' })
        result.closePanels()
        expect(settingsPanel.hidden).toBe(true)
        expect(result.neck()).toMatchObject({ shown: true, mode: 'bar', track: 0 })
        q<HTMLButtonElement>('.mn-tab-tracks')!.click()
        expect(mixerPanel.hidden).toBe(false)
        block.pick(1)
        result.closePanels()
        expect(mixerPanel.hidden).toBe(true)
        expect(result.neck()).toMatchObject({ shown: true, mode: 'bar', track: 1 })
        expect(block.openStrings()).toEqual(STRINGS[1]!)
        // closeSettings() keeps to Settings: the Tracks panel stays open.
        q<HTMLButtonElement>('.mn-tab-tracks')!.click()
        result.closeSettings()
        expect(mixerPanel.hidden).toBe(false)
        result.closePanels()
        expect(mixerPanel.hidden).toBe(true)
    })

    it("resets the neck's mode with Settings' Reset, and leaves the mixer's pick to its own panel", async () => {
        const block = await draw(BAND)
        const { q, result } = block
        q<HTMLButtonElement>('.mn-tab-neck')!.click()
        q<HTMLButtonElement>('.mn-tab-tracks')!.click()
        block.pick(2)
        result.closePanels()
        q<HTMLButtonElement>('.mn-tab-bar .mn-settings-button')!.click()
        const panel = q<HTMLElement>('.mn-settings-panel:not(.mn-mixer-panel)')!
        panel.querySelector<HTMLButtonElement>('.mn-tab-neck-mode [data-value="bar"]')!.click()
        panel.querySelector<HTMLButtonElement>('.mn-settings-reset')!.click()
        expect(result.neck()).toMatchObject({ mode: 'beat', track: 2 })
        expect(result.mixer()!.picked).toBe(2)
        result.closePanels()
    })
})

describe("the tab's hand: and the naming of the drawing, with the tunings (#100, #188)", () => {
    it('mirrors the neck of each track picked with hand: left, its notes in the naming', async () => {
        const block = await draw(`hand: left\n${BAND}`, { naming: 'solfege' })
        block.q<HTMLButtonElement>('.mn-tab-neck')!.click()
        for (const track of [0, 1, 2]) {
            block.pick(track)
            const svg = block.q('.mn-neck svg')!
            expect(svg.getAttribute('data-mn-hand')).toBe('left')
            expect(block.openStrings()).toEqual(STRINGS[track]!)
        }
        // Drop C's low string, open: Do in solfège.
        const low = block.q('.mn-neck .mn-live-cell[data-mn-string="6"][data-mn-fret="0"]')!
        expect(low.textContent).toContain('Do')
        // The neck's lighter naming leaves the library's naming as it was.
        expect(currentNaming()).toBe('letters')
    })

    it("gives caption: tuning the drawing's naming under withNaming, letters after it and in the neck", () => {
        expect(withNaming('solfege', () => retuneInWords('drop c'))).toContain('to Do')
        expect(retuneInWords('drop c')).toContain('to C')
        expect(currentNaming()).toBe('letters')
        const host = document.body.appendChild(document.createElement('div'))
        const { el } = renderBlock(
            'fretboard',
            'tuning: drop c\nhand: left\nnaming: solfege\ncaption: tuning',
            host
        )
        const svg = el.querySelector('svg')!
        expect(svg.getAttribute('data-mn-hand')).toBe('left')
        expect(el.querySelector('figcaption.mn-tuning')?.textContent).toContain('to Do')
        expect([...el.querySelectorAll('.mn-dot-text')].map((d) => d.textContent)).toEqual([
            'Ré',
            'La',
            'Fa',
            'Do',
            'Sol',
            'Do'
        ])
        expect(currentNaming()).toBe('letters')
    })

    it('lists the restring of the tunings a 7-string, bass or tab neck may show, apart from the hand', () => {
        // restring is data for an app's list (#188): no tab line reads it. B standard needs
        // heavier strings; the 7-string standard needs none.
        const all = tunings()
        expect(all.find((t) => t.name === 'B standard')?.restring).toBe('heavier')
        expect(all.find((t) => t.name === '7-string standard')?.restring ?? null).toBeNull()
    })
})
