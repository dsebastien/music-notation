import { describe, expect, it } from 'bun:test'
import * as alphaTab from '@coderline/alphatab'
import { translatorFor, withLanguage } from '../i18n/translate.js'
import { parseTabSource, renderTab, type AlphaTabModule, type TabOptions } from './index.js'
import { lineRange, lineValue, loopLine } from './loop-line.js'
import { playedBars } from './position-bar.js'
import { partNamed, shownParts, songParts } from './sections.js'

/** alphaTab's own score, MIDI and tick lookup of an alphaTex: what its API makes. */
function midiOf(tex: string) {
    const score = alphaTab.importer.ScoreLoader.loadAlphaTex(tex)
    const midi = new alphaTab.midi.MidiFile()
    const handler = new alphaTab.midi.AlphaSynthMidiFileHandler(midi)
    const generator = new alphaTab.midi.MidiFileGenerator(score, new alphaTab.Settings(), handler)
    generator.generate()
    return { score, midi, lookup: generator.tickLookup }
}

const BAR = 3840
const QUARTERS = ':4 0.6 0.6 0.6 0.6'
/** Bars of four quarters at 120 BPM (2 s each), each after its own heads. */
const song = (...heads: string[]) =>
    '\\tempo 120 .\n' + heads.map((head) => `${head} ${QUARTERS}`.trim()).join(' | ')
/** `n` bars with no parts. */
const plain = (n: number) => song(...Array.from({ length: n }, () => ''))
/** Intro 1-4, Verse 1 5-8, Chorus 9-12 (marker C), Solo 13-16. */
const FOUR = song(
    ...Array.from(
        { length: 16 },
        (_, i) =>
            ({ 0: '\\section "Intro"', 4: '\\section "Verse 1"', 8: '\\section "C" "Chorus"' })[
                i
            ] ?? (i === 12 ? '\\section "Solo"' : '')
    )
)
/** Intro 1, Été 2-3 played twice (a repeat), End 4: played bars 1 2 3 2 3 4. */
const TWICE = song(
    '\\section "Intro"',
    '\\ro \\section "Été"',
    '\\rc 2',
    '\\section "End"',
    ...Array.from({ length: 6 }, () => '')
)

const songOf = (tex: string) => {
    const { score, lookup } = midiOf(tex)
    const bars = playedBars(lookup)
    const parts = songParts(bars, (i) => score.masterBars[i]?.section ?? null)
    return { bars, parts, count: score.masterBars.length }
}
const tr = translatorFor('en')

describe('the `loop:` line of a tab block (#98, slice 7)', () => {
    it('reads bars as printed, one bar, or a part name; the last line wins', () => {
        const loop = (line: string) => parseTabSource('tab', `${line}\n:4 3.3`).loop
        expect(loop('loop: 5-8')).toEqual({ value: '5-8', bars: [5, 8] })
        expect(loop('LOOP:  5 - 8 ')).toEqual({ value: '5 - 8', bars: [5, 8] })
        expect(loop('loop: 5–8')).toEqual({ value: '5–8', bars: [5, 8] })
        expect(loop('loop: 5')).toEqual({ value: '5', bars: [5, 5] })
        expect(loop('loop: 7-7')).toEqual({ value: '7-7', bars: [7, 7] })
        expect(loop('loop: Chorus')).toEqual({ value: 'Chorus', bars: null })
        expect(loop('loop: Verse 1')).toEqual({ value: 'Verse 1', bars: null })
        expect(loop('loop: Chorus (2)')).toEqual({ value: 'Chorus (2)', bars: null })
        expect(loop('loop: 2nd chorus')).toEqual({ value: '2nd chorus', bars: null })
        // Any letter makes a name: capitals, accents, a marker alone.
        expect(loop('loop: ÉTÉ')).toEqual({ value: 'ÉTÉ', bars: null })
        expect(loop('loop: B')).toEqual({ value: 'B', bars: null })
        expect(loop('loop: 1-2\nloop: Solo')).toEqual({ value: 'Solo', bars: null })
        expect(parseTabSource('tab', ':4 3.3').loop).toBeNull()
        // With the other lines, a comment between them; the music is read after them.
        expect(
            parseTabSource('score', 'staves: both\n// the hard part\nloop: 3-4\n\n:4 3.3')
        ).toMatchObject({ staves: 'both', loop: { bars: [3, 4] }, tex: ':4 3.3', texLine: 4 })
    })

    it('a wrong value: a message that says what to write, the music still read (the score is kept)', () => {
        for (const value of ['', '0', '0-4', '8-5', '5-', '-5', '5-8-9', '3.5', '5,8', '1 2']) {
            const parsed = parseTabSource('tab', `loop: ${value}\n:4 3.3`)
            expect(parsed.loop).toBeNull()
            expect(parsed.tex).toBe(':4 3.3')
            expect(parsed.notes).toEqual([
                `loop: write bars such as 5-8, or a part name, got "${value}"`
            ])
        }
        // A wrong line after a good one: the last wins, so no loop.
        expect(parseTabSource('tab', 'loop: 1-2\nloop: 0\n:4 3.3').loop).toBeNull()
        expect(loopLine('9-3')).toBeNull()
    })

    it('says it in French; the values stay as written', () => {
        const fr = withLanguage('fr', () => parseTabSource('tab', 'loop: 8-5\n:4 3.3').notes)
        expect(fr).toEqual([
            'loop: écrivez des mesures comme 5-8, ou un nom de partie, reçu « 8-5 »'
        ])
    })

    it('bars as printed: from the first time bar `from` plays to the first time bar `to` plays after it', () => {
        const four = songOf(FOUR)
        const range = (value: string) => {
            const line = loopLine(value)!
            return lineRange(line, four.bars, four.parts, four.count, tr)
        }
        expect(range('5-8')).toEqual({ start: 4 * BAR, end: 8 * BAR })
        expect(range('5')).toEqual({ start: 4 * BAR, end: 5 * BAR })
        expect(range('1-16')).toEqual({ start: 0, end: 16 * BAR })
        expect(range('16-17')).toBe('loop: this song has bars 1 to 16, got "16-17"')
        expect(range('17')).toBe('loop: this song has bars 1 to 16, got "17"')
        // Over a repeat (bars 1 2 3 2 3 4): bar 3 to 2 is not "3-2"; 2-3 is the first time.
        const twice = songOf(TWICE)
        const r = (value: string) =>
            lineRange(loopLine(value)!, twice.bars, twice.parts, twice.count, tr)
        expect(r('2-3')).toEqual({ start: BAR, end: 3 * BAR })
        expect(r('3-4')).toEqual({ start: 2 * BAR, end: 6 * BAR })
    })

    it('the end is the first time bar `to` plays after the start, never before it (a jump)', () => {
        // Played 1 3 2 3: bar 3 plays before bar 2 and after it.
        const played = [0, 2, 1, 2].map((index, k) => ({
            index,
            start: k * BAR,
            end: (k + 1) * BAR,
            beat: 960
        }))
        expect(lineRange(loopLine('2-3')!, played, [], 3, tr)).toEqual({
            start: 2 * BAR,
            end: 4 * BAR
        })
    })

    it("a part's name: any case, its marker optional, its pass for a part played twice; else what to write", () => {
        const four = songOf(FOUR)
        const range = (value: string) =>
            lineRange(loopLine(value)!, four.bars, four.parts, four.count, tr)
        expect(range('Chorus')).toEqual({ start: 8 * BAR, end: 12 * BAR })
        expect(range('[C] Chorus')).toEqual(range('Chorus'))
        expect(range('  chorus ')).toEqual(range('Chorus'))
        expect(range('verse 1')).toEqual({ start: 4 * BAR, end: 8 * BAR })
        expect(range('Verse   1')).toEqual({ start: 4 * BAR, end: 8 * BAR })
        expect(range('Bridge')).toBe(
            'loop: no part is named "Bridge" (the parts: Intro, Verse 1, [C] Chorus, Solo); write one of them, or bars such as 5-8'
        )
        const twice = songOf(TWICE)
        const r = (value: string) =>
            lineRange(loopLine(value)!, twice.bars, twice.parts, twice.count, tr)
        // Été plays twice: its first pass by default, "(2)" for the second; any accent form.
        expect(r('Été')).toEqual({ start: BAR, end: 3 * BAR })
        expect(r('été (1)')).toEqual({ start: BAR, end: 3 * BAR })
        expect(r('Été (2)')).toEqual({ start: 3 * BAR, end: 5 * BAR })
        expect(r('E\u0301te\u0301 (2)')).toEqual({ start: 3 * BAR, end: 5 * BAR })
        expect(r('Été (3)')).toBe(
            'loop: no part is named "Été (3)" (the parts: Intro, Été (1), Été (2), End); write one of them, or bars such as 5-8'
        )
        const none = songOf(plain(16))
        expect(lineRange(loopLine('Chorus')!, none.bars, none.parts, none.count, tr)).toBe(
            'loop: this song has no parts, write bars such as 5-8, got "Chorus"'
        )
        expect(partNamed(four.parts, 'Solo')).toBe(four.parts[3]!)
        expect(partNamed(four.parts, 'C')).toBeNull()
    })

    it('the line Keep writes: a part as the list names it, else its bars', () => {
        const four = songOf(FOUR)
        expect(lineValue({ start: 8 * BAR, end: 12 * BAR }, four.bars, four.parts)).toBe(
            '[C] Chorus'
        )
        expect(lineValue({ start: 4 * BAR, end: 9 * BAR }, four.bars, four.parts)).toBe('5-9')
        expect(lineValue({ start: 4 * BAR, end: 5 * BAR }, four.bars, four.parts)).toBe('5')
        // Beats: the bars that hold them.
        expect(lineValue({ start: 4 * BAR + 960, end: 6 * BAR - 960 }, four.bars, four.parts)).toBe(
            '5-6'
        )
        const twice = songOf(TWICE)
        expect(lineValue({ start: 3 * BAR, end: 5 * BAR }, twice.bars, twice.parts)).toBe('Été (2)')
        // A range that goes back over a repeat (bar 3, then bar 2) has no line.
        expect(lineValue({ start: 2 * BAR, end: 4 * BAR }, twice.bars, twice.parts)).toBeNull()
        // Each line it writes gives the same range back.
        for (const r of [
            { start: 8 * BAR, end: 12 * BAR },
            { start: 4 * BAR, end: 9 * BAR }
        ])
            expect(
                lineRange(
                    loopLine(lineValue(r, four.bars, four.parts)!)!,
                    four.bars,
                    four.parts,
                    16,
                    tr
                )
            ).toEqual(r)
    })

    it("names the passes as the parts' list does", () => {
        const twice = songOf(TWICE)
        expect(shownParts(twice.parts).map((p) => p.shown)).toEqual([
            'Intro',
            'Été (1)',
            'Été (2)',
            'End'
        ])
    })
})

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
/** An alphaTab API stand-in with alphaTab's real score, MIDI and tick lookup; draws nothing. */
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
    highlightPlaybackRange(from: { index: number }, to: { index: number }) {
        this.calls.push(`highlight ${from.index}-${to.index}`)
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

describe('a tab block with a `loop:` line (#98, slice 7)', () => {
    const assets = { scriptFile: null, font: 'data:font/woff2;base64,', soundFont: 'sonivox.sf3' }
    const tick = () => new Promise((r) => setTimeout(r, 0))

    async function drawn(
        source: string,
        options: Partial<TabOptions> = {},
        shape = (_: FakeApi) => {}
    ) {
        FakeApi.made = []
        FakeApi.shape = shape
        const h = document.createElement('div')
        document.body.appendChild(h)
        const result = renderTab('tab', source, h, {
            alphaTab: fakeModule(),
            assets,
            ...options
        })
        const done = await result.ready
        const api = FakeApi.made[0]!
        const q = <E extends Element = HTMLElement>(cls: string) => h.querySelector<E>(cls)
        const loop = q<HTMLButtonElement>('.mn-tab-bar .mn-tab-loop')!
        const chip = q('.mn-tab-chip')
        const keep = q<HTMLButtonElement>('.mn-tab-keep-loop')
        const handles = [...h.querySelectorAll<HTMLElement>('.mn-tab-handle')]
        const key = (el: HTMLElement, name: string) =>
            el.dispatchEvent(new KeyboardEvent('keydown', { key: name, bubbles: true }))
        const play = async () => {
            q<HTMLButtonElement>('.mn-tab-bar .mn-play-toggle')!.click()
            api.player = {}
            api.playerReady.fire()
            await tick()
            await tick()
        }
        const messages = () =>
            [...h.querySelectorAll('.mn-tab-message')].map((el) => el.textContent)
        return { h, api, result, done, q, loop, chip, keep, handles, key, play, messages }
    }

    it('`loop: 5-8`: drawn with the range set and Loop on, the start in it; nothing loads; Play loops it', async () => {
        const { api, result, done, q, loop, chip, play, messages } = await drawn(
            `loop: 5-8\n${plain(64)}`
        )
        expect(done.ok).toBe(true)
        expect(messages()).toEqual([])
        expect(loop.getAttribute('aria-pressed')).toBe('true')
        expect(chip!.hidden).toBe(false)
        expect(chip!.getAttribute('aria-label')).toBe('Loop: bars 5 to 8')
        // The start mark went into the loop: bar 5, 0:08.
        expect(q('.mn-tab-elapsed')!.textContent).toBe('0:08')
        // Hard rule 1: the player stays off, no settings sent to it, no soundfont.
        expect(api.settings.player['playerMode']).toBe(0)
        expect(api.calls).toEqual([])
        await play()
        expect(api.calls).toContain('isLooping true')
        expect(api.calls).toContain(`range ${4 * BAR}-${8 * BAR}`)
        expect(api.calls.at(-1)).toBe('playPause')
        result.destroy()
    })

    it("`loop: Chorus`: the part's range; a part played twice, its pass; the part's loop icon pressed", async () => {
        const four = await drawn(`loop: chorus\n${FOUR}`)
        expect(four.chip!.getAttribute('aria-label')).toBe('Loop: bars 9 to 12')
        const icons = [...four.h.querySelectorAll('.mn-tab-part-names .mn-tab-part-loop')]
        expect(icons.map((b) => b.getAttribute('aria-pressed'))).toEqual([
            'false',
            'false',
            'true',
            'false'
        ])
        expect(four.api.calls).toEqual([])
        four.result.destroy()
        const twice = await drawn(`loop: Été (2)\n${TWICE}`)
        expect(twice.chip!.getAttribute('aria-label')).toBe('Loop: bars 2 to 3')
        await twice.play()
        expect(twice.api.calls).toContain(`range ${3 * BAR}-${5 * BAR}`)
        twice.result.destroy()
    })

    it('a bar past the end or an unknown part: a message above the music, which is drawn and plays; no loop', async () => {
        for (const [line, message] of [
            ['loop: 60-70', 'loop: this song has bars 1 to 16, got "60-70"'],
            [
                'loop: Bridge',
                'loop: no part is named "Bridge" (the parts: Intro, Verse 1, [C] Chorus, Solo); write one of them, or bars such as 5-8'
            ]
        ] as const) {
            const { api, result, done, loop, chip, messages, play } = await drawn(
                `${line}\n${FOUR}`
            )
            expect(done).toEqual({ ok: true, error: null })
            expect(messages()).toEqual([message])
            expect(loop.getAttribute('aria-pressed')).toBe('false')
            expect(chip!.hidden).toBe(true)
            expect(api.calls).toEqual([])
            await play()
            expect(api.calls.at(-1)).toBe('playPause')
            result.destroy()
        }
    })

    it('hard rule 2: every wrong line settles `ready` with the score kept and its message; nothing thrown', async () => {
        for (const value of ['', '0', '8-5', '5-', '1.5']) {
            const { done, messages, result, q } = await drawn(`loop: ${value}\n${plain(16)}`)
            expect(done).toEqual({ ok: true, error: null })
            expect(messages()).toEqual([
                `loop: write bars such as 5-8, or a part name, got "${value}"`
            ])
            expect(q('.mn-tab-bar')).not.toBeNull()
            result.destroy()
        }
    })

    it('says the messages in French', async () => {
        const { messages, result } = await drawn(`loop: Pont\n${plain(16)}`, { language: 'fr' })
        expect(messages()).toEqual([
            "loop: ce morceau n'a pas de parties, écrivez des mesures comme 5-8, reçu « Pont »"
        ])
        result.destroy()
    })

    it('a short riff (no position bar): Loop on, and the bars go to alphaTab at the first Play; nothing loads before', async () => {
        const { api, result, loop, chip, play, messages } = await drawn(`loop: 2-3\n${plain(4)}`)
        expect(chip).toBeNull()
        expect(messages()).toEqual([])
        expect(loop.getAttribute('aria-pressed')).toBe('true')
        expect(api.calls).toEqual([])
        await play()
        // From the first beat of bar 2 to the last beat of bar 3, as a drag over them.
        expect(api.calls).toContain('highlight 0-3')
        expect(api.calls).toContain('apply')
        expect(api.calls).toContain('isLooping true')
        result.destroy()
        const past = await drawn(`loop: 5\n${plain(4)}`)
        expect(past.messages()).toEqual(['loop: this song has bars 1 to 4, got "5"'])
        expect(past.loop.getAttribute('aria-pressed')).toBe('false')
        past.result.destroy()
    })

    it('a long piece whose bar comes before its MIDI: the line waits for the position bar, not taken as a short riff', async () => {
        const { chip, loop, api, result } = await drawn(`loop: 5-8\n${plain(64)}`, {}, (api) => {
            // The drawing first, the MIDI after it.
            api.tex = (text: string) =>
                queueMicrotask(() => {
                    const { score, midi, lookup } = midiOf(text)
                    api.score = score
                    api.scoreLoaded.fire(score)
                    api.tickCache = lookup
                    api.renderFinished.fire()
                    api.postRenderFinished.fire()
                    api.midiLoad.fire(midi)
                })
        })
        expect(loop.getAttribute('aria-pressed')).toBe('true')
        expect(chip!.getAttribute('aria-label')).toBe('Loop: bars 5 to 8')
        expect(api.calls).toEqual([])
        result.destroy()
    })

    it('fail soft: an alphaTab with no tick lookup draws the block and its bar, with no loop and nothing thrown', async () => {
        const { done, loop, result } = await drawn(`loop: 5-8\n${plain(16)}`, {}, (api) => {
            Object.defineProperty(api, 'tickCache', { get: () => null, set: () => {} })
        })
        expect(done.ok).toBe(true)
        expect(loop.getAttribute('aria-pressed')).toBe('false')
        result.destroy()
    })

    it('Keep (`onKeepLoop`): shown while a loop differs from the line, writes the line, then hides', async () => {
        const kept: string[] = []
        const { keep, handles, key, loop, result, api } = await drawn(`loop: 5-8\n${plain(64)}`, {
            onKeepLoop: (value) => kept.push(value)
        })
        expect(keep!.hidden).toBe(true)
        expect(keep!.textContent).toBe('Keep')
        expect(keep!.getAttribute('aria-label')).toBe('Keep this loop')
        // The chip: the bars, Keep, then the clear button.
        expect(keep!.nextElementSibling!.classList.contains('mn-tab-clear')).toBe(true)
        key(handles[1]!, 'ArrowRight')
        expect(keep!.hidden).toBe(false)
        expect(keep!.title).toBe('Write loop: 5-9 at the top of the block')
        keep!.click()
        expect(kept).toEqual(['5-9'])
        expect(keep!.hidden).toBe(true)
        // A selection (Loop off) is not a loop: no Keep.
        key(handles[1]!, 'ArrowRight')
        expect(keep!.hidden).toBe(false)
        loop.click()
        expect(keep!.hidden).toBe(true)
        expect(api.calls).toEqual([])
        result.destroy()
    })

    it('Keep with no line: any loop; a part looped by its icon is kept by its name; French', async () => {
        const kept: string[] = []
        const { h, keep, result } = await drawn(FOUR, {
            onKeepLoop: (value) => kept.push(value),
            language: 'fr'
        })
        expect(keep!.hidden).toBe(true)
        h.querySelectorAll<HTMLButtonElement>('.mn-tab-part-names .mn-tab-part-loop')[2]!.click()
        expect(keep!.hidden).toBe(false)
        expect(keep!.textContent).toBe('Garder')
        expect(keep!.getAttribute('aria-label')).toBe('Garder cette boucle')
        expect(keep!.title).toBe('Écrire loop: [C] Chorus en haut du bloc')
        keep!.click()
        expect(kept).toEqual(['[C] Chorus'])
        result.destroy()
    })

    it('no Keep without `onKeepLoop`', async () => {
        const { keep, result } = await drawn(`loop: 5-8\n${plain(64)}`)
        expect(keep).toBeNull()
        result.destroy()
    })
})
