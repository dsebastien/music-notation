import { describe, expect, it, setSystemTime } from 'bun:test'
import * as alphaTab from '@coderline/alphatab'
import { expectLinear, HEAVY_TIMEOUT, LINEAR_TIMEOUT } from '../test-setup.js'
import { translatorFor, withLanguage } from '../i18n/translate.js'
import { parseTabSource, renderTab, type AlphaTabModule, type TabOptions } from './index.js'
import { textTabToAlphaTex } from '../convert/text-tab.js'
import { barsTyped, lineRange, lineValue, loopLine } from './loop-line.js'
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
    return { bars, parts }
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
        // The chip's own text, in both languages; a comment at the end is no part of the value.
        expect(loop('loop: Bars 5-8')).toEqual({ value: '5-8', bars: [5, 8] })
        expect(loop('loop: bar 5')).toEqual({ value: '5', bars: [5, 5] })
        expect(loop('loop: Mes. 5-8')).toEqual({ value: '5-8', bars: [5, 8] })
        expect(loop('loop: mes. 5')).toEqual({ value: '5', bars: [5, 5] })
        expect(loop('loop: 5-8 // the hard bit')).toEqual({ value: '5-8', bars: [5, 8] })
        expect(loop('loop: Chorus (2)  // twice')).toEqual({ value: 'Chorus (2)', bars: null })
        expect(loop('loop: Barre')).toEqual({ value: 'Barre', bars: null })
        // Bar 0: a pickup bar's number (it has none printed).
        expect(loop('loop: 0-4')).toEqual({ value: '0-4', bars: [0, 4] })
        expect(parseTabSource('tab', ':4 3.3').loop).toBeNull()
        // With the other lines, a comment between them; the music is read after them.
        expect(
            parseTabSource('score', 'staves: both\n// the hard part\nloop: 3-4\n\n:4 3.3')
        ).toMatchObject({ staves: 'both', loop: { bars: [3, 4] }, tex: ':4 3.3', texLine: 4 })
    })

    it('a wrong value: a message that says what to write, the music still read (the score is kept)', () => {
        for (const value of ['', '8-5', '5-', '-5', '5-8-9', '3.5', '5,8', '1 2', '// 5-8']) {
            const parsed = parseTabSource('tab', `loop: ${value}\n:4 3.3`)
            expect(parsed.loop).toBeNull()
            expect(parsed.tex).toBe(':4 3.3')
            expect(parsed.notes).toEqual([
                `loop: write bars such as 5-8, or a part name, got "${value}"`
            ])
        }
        // A wrong line after a good one: the last wins, so no loop.
        expect(parseTabSource('tab', 'loop: 1-2\nloop: 0.5\n:4 3.3').loop).toBeNull()
        expect(loopLine('9-3')).toBeNull()
    })

    it('keeps a Loop: label of a pasted text tab as part of the tab, with no message, as a Solo: label (#238)', () => {
        const tab = ['e|---5---7---|', 'B|-----------|', 'G|-----------|']
        const rest = ['D|-----------|', 'A|-----------|', 'E|-----------|']
        for (const label of [
            'Loop: x4',
            'Loop x2',
            'LOOP: (x2)',
            'loop: Chorus',
            // Empty: a label (the owner's decision of 2026-12-20).
            'Loop:',
            // Not bars: a sign other than a letter, a comment only.
            'Loop: ×4',
            'Loop: // note',
            'Loop: *2'
        ]) {
            const text = [label, ...tab, ...rest].join('\n')
            const parsed = parseTabSource('tab', text)
            // A text tab has no parts to name: the whole text is the tab, label included.
            expect(parsed).toMatchObject({ loop: null, notes: [], fromText: true, texLine: 0 })
            expect(parsed.tex).toBe(textTabToAlphaTex(text)!)
        }
        // After settings; a line read before it stays.
        const after = parseTabSource('tab', ['loop: 1-2', 'Loop: x4', ...tab, ...rest].join('\n'))
        expect(after).toMatchObject({
            loop: { bars: [1, 2] },
            notes: [],
            fromText: true,
            texLine: 1
        })
        // Bars stay a setting on a text tab (what Keep writes there).
        const bars = parseTabSource('tab', ['loop: 5-8', ...tab, ...rest].join('\n'))
        expect(bars).toMatchObject({
            loop: { value: '5-8' },
            notes: [],
            fromText: true,
            texLine: 1
        })
        // Bars typed wrong stay a setting on a text tab, with their message (decision 8): any
        // dash (em dash, minus sign, non-breaking hyphen), other digits and signs included.
        for (const value of [
            '8-5',
            '5-',
            '1.5',
            '5,8',
            'Bars 8-5',
            '8-5 // the hard bit',
            '5—8',
            '5‑8',
            '5−8',
            '５-８',
            '5/8',
            '(5-8)',
            '5-8!'
        ]) {
            const wrong = parseTabSource('tab', [`loop: ${value}`, ...tab, ...rest].join('\n'))
            expect(wrong).toMatchObject({ loop: null, fromText: true, texLine: 1 })
            expect(wrong.notes).toEqual([
                `loop: write bars such as 5-8, or a part name, got "${value}"`
            ])
        }
        // What reads as bars there, right or typed wrong; any other value is a label.
        for (const value of [
            '5-8',
            '8-5',
            '5 – 8',
            '5-',
            '-5',
            '1.5',
            '5,8',
            'Bars 8-5',
            'mes. 3 // x',
            '5—8',
            '5 — 8',
            '5−8',
            '5‐8',
            '5‑8',
            '５-８',
            '５',
            '5/8',
            '5:8',
            '(5-8)',
            '[5-8]',
            '#5-8',
            '5-8!',
            '5~8',
            '5_8'
        ])
            expect([value, barsTyped(value)]).toEqual([value, true])
        for (const value of [
            '',
            'x4',
            '×4',
            '*2',
            '(2)',
            '(x2)',
            '// 5-8',
            '// note',
            'Bars',
            'Bars: 5-8',
            'Verse 2',
            '2x'
        ])
            expect([value, barsTyped(value)]).toEqual([value, false])
        // In alphaTex, and with a file, a name stays a setting and a wrong value keeps its message.
        expect(parseTabSource('tab', 'loop: x4\n:4 3.3').loop).toEqual({ value: 'x4', bars: null })
        expect(parseTabSource('tab', 'loop: 8-5\n:4 3.3').notes).toHaveLength(1)
        const file = parseTabSource('tab', ['file: [[Song.gp]]', 'loop: Chorus', ...tab].join('\n'))
        expect(file).toMatchObject({ loop: { value: 'Chorus' }, fromText: false })
    })

    it(
        'reads a long value that is not bars in linear time (no backtracking)',
        () => {
            // 50,000 too: a copy or a search at each character is cheap, and at 10,000 it stays under
            // the noise of the timer. The short size first: a backtracking reader fails there in seconds.
            for (const digits of [10_000, 50_000])
                expectLinear((k) => expect(barsTyped('1'.repeat(digits * k) + 'x')).toBe(false))
        },
        LINEAR_TIMEOUT
    )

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
            return lineRange(line, four.bars, four.parts, tr)
        }
        expect(range('5-8')).toEqual({ start: 4 * BAR, end: 8 * BAR })
        expect(range('5')).toEqual({ start: 4 * BAR, end: 5 * BAR })
        expect(range('1-16')).toEqual({ start: 0, end: 16 * BAR })
        expect(range('16-17')).toBe('loop: this song has bars 1 to 16, got "16-17"')
        expect(range('17')).toBe('loop: this song has bars 1 to 16, got "17"')
        // Over a repeat (bars 1 2 3 2 3 4): bar 3 to 2 is not "3-2"; 2-3 is the first time.
        const twice = songOf(TWICE)
        const r = (value: string) => lineRange(loopLine(value)!, twice.bars, twice.parts, tr)
        expect(r('2-3')).toEqual({ start: BAR, end: 3 * BAR })
        expect(r('3-4')).toEqual({ start: 2 * BAR, end: 6 * BAR })
    })

    it('the end is the first time bar `to` plays after the start, never before it (a jump)', () => {
        // Played 1 3 2 3: bar 3 plays before bar 2 and after it.
        const played = [0, 2, 1, 2].map((index, k) => ({
            index,
            number: index + 1,
            start: k * BAR,
            end: (k + 1) * BAR,
            beat: 960
        }))
        expect(lineRange(loopLine('2-3')!, played, [], tr)).toEqual({
            start: 2 * BAR,
            end: 4 * BAR
        })
    })

    it("a part's name: any case, its marker optional, its pass for a part played twice; else what to write", () => {
        const four = songOf(FOUR)
        const range = (value: string) => lineRange(loopLine(value)!, four.bars, four.parts, tr)
        expect(range('Chorus')).toEqual({ start: 8 * BAR, end: 12 * BAR })
        expect(range('[C] Chorus')).toEqual(range('Chorus'))
        expect(range('  chorus ')).toEqual(range('Chorus'))
        expect(range('verse 1')).toEqual({ start: 4 * BAR, end: 8 * BAR })
        expect(range('Verse   1')).toEqual({ start: 4 * BAR, end: 8 * BAR })
        expect(range('Bridge')).toBe(
            'loop: no part is named "Bridge" (parts: Intro, Verse 1, [C] Chorus, Solo); write bars such as 5-8, or a part name'
        )
        const twice = songOf(TWICE)
        const r = (value: string) => lineRange(loopLine(value)!, twice.bars, twice.parts, tr)
        // Été plays twice: its first pass by default, "(2)" for the second; any accent form.
        expect(r('Été')).toEqual({ start: BAR, end: 3 * BAR })
        expect(r('été (1)')).toEqual({ start: BAR, end: 3 * BAR })
        expect(r('Été (2)')).toEqual({ start: 3 * BAR, end: 5 * BAR })
        expect(r('E\u0301te\u0301 (2)')).toEqual({ start: 3 * BAR, end: 5 * BAR })
        expect(r('Été (3)')).toBe(
            'loop: no part is named "Été (3)" (parts: Intro, Été (1), Été (2), End); write bars such as 5-8, or a part name'
        )
        const none = songOf(plain(16))
        expect(lineRange(loopLine('Chorus')!, none.bars, none.parts, tr)).toBe(
            'loop: no part is named "Chorus" (parts: –); write bars such as 5-8, or a part name'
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
        // Beats: no line gives them (bars 5-6 would load a longer loop).
        expect(
            lineValue({ start: 4 * BAR + 960, end: 6 * BAR - 960 }, four.bars, four.parts)
        ).toBeNull()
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
                    tr
                )
            ).toEqual(r)
    })

    it('Keep writes only a line that loads the same loop: none for a later pass of a repeat', () => {
        // Played bars 1 2 3 2 3 4 5...: k is the played bar from 0.
        const twice = songOf(TWICE)
        const value = (k: number, l: number) =>
            lineValue({ start: k * BAR, end: l * BAR }, twice.bars, twice.parts)
        // Bar 2 to bar 3 of the second pass: "2-3" loads the first pass.
        expect(value(1, 5)).toBeNull()
        // From bar 2 of the second pass to bar 4: "2-4" loads from the first bar 2.
        expect(value(3, 6)).toBeNull()
        // Bar 2 to its own bar again: "2-2" loads bar 2 alone.
        expect(value(1, 4)).toBeNull()
        // The end on bar 2 of the second pass, the line "2": the same value, not its loop.
        expect(value(3, 4)).toBeNull()
        expect(value(1, 3)).toBe('Été (1)')
        expect(value(5, 6)).toBe('4')
        expect(value(5, 7)).toBe('4-5')
        // Every value it gives loads the same range.
        for (let k = 0; k < twice.bars.length; k++)
            for (let l = k + 1; l <= twice.bars.length; l++) {
                const v = value(k, l)
                if (v === null) continue
                expect(lineRange(loopLine(v)!, twice.bars, twice.parts, tr)).toEqual({
                    start: k * BAR,
                    end: l * BAR
                })
            }
    })

    it('parts a line cannot name are kept as bars; a name as written before one without its marker', () => {
        // 1 (bars 1-2), 2 (3-4), *** (5-6), [V] Chorus (7-8), Chorus (9-10).
        const names = songOf(
            song(
                '\\section "1"',
                '',
                '\\section "2"',
                '',
                '\\section "***"',
                '',
                '\\section "V" "Chorus"',
                '',
                '\\section "Chorus"',
                ''
            )
        )
        const value = (k: number, l: number) =>
            lineValue({ start: k * BAR, end: l * BAR }, names.bars, names.parts)
        expect(value(0, 2)).toBe('1-2')
        expect(value(2, 4)).toBe('3-4')
        expect(value(4, 6)).toBe('5-6')
        expect(value(6, 8)).toBe('[V] Chorus')
        expect(value(8, 10)).toBe('Chorus')
        expect(partNamed(names.parts, 'chorus')).toBe(names.parts[4]!)
        expect(partNamed(names.parts, '[v] chorus')).toBe(names.parts[3]!)
        // Without the part named as written, the name without its marker still finds it.
        const one = songOf(song('\\section "V" "Chorus"', '', '\\section "Solo"', ''))
        expect(partNamed(one.parts, 'Chorus')).toBe(one.parts[0]!)
        // The message lists only the names a line can use.
        expect(lineRange(loopLine('Bridge')!, names.bars, names.parts, tr)).toBe(
            'loop: no part is named "Bridge" (parts: [V] Chorus, Chorus); write bars such as 5-8, or a part name'
        )
    })

    it('bars as printed: a pickup bar is bar 0, a custom number counts on; the message says them', () => {
        // A pickup of one beat (\\ac), then 12 bars printed 1 to 12.
        const pickup = midiOf(
            `\\tempo 120 .\n\\ac :4 0.6 | ${Array(12).fill(QUARTERS).join(' | ')}`
        )
        const p = playedBars(pickup.lookup)
        expect(p.map((bar) => bar.number)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12])
        const at = (value: string) => lineRange(loopLine(value)!, p, [], tr)
        expect(at('5')).toEqual({ start: 960 + 4 * BAR, end: 960 + 5 * BAR })
        expect(at('0')).toEqual({ start: 0, end: 960 })
        expect(at('13')).toBe('loop: this song has bars 0 to 12, got "13"')
        expect(lineValue({ start: 960 + 4 * BAR, end: 960 + 8 * BAR }, p, [])).toBe('5-8')
        // A custom number (\\barNumber 10 on the second bar): 1, 10, 11, 12.
        const custom = midiOf(
            `\\tempo 120 .\n${QUARTERS} | \\barNumber 10 ${QUARTERS} | ${QUARTERS} | ${QUARTERS}`
        )
        const c = playedBars(custom.lookup)
        expect(c.map((bar) => bar.number)).toEqual([1, 10, 11, 12])
        expect(lineRange(loopLine('10-11')!, c, [], tr)).toEqual({ start: BAR, end: 3 * BAR })
        expect(lineRange(loopLine('2')!, c, [], tr)).toBe(
            'loop: this song has bars 1 to 12, got "2"'
        )
        expect(lineValue({ start: BAR, end: 3 * BAR }, c, [])).toBe('10-11')
        // The count is the song's, not its played bars (B32): 10 bars, 12 played.
        const twice = songOf(TWICE)
        expect(twice.bars).toHaveLength(12)
        expect(lineRange(loopLine('11')!, twice.bars, twice.parts, tr)).toBe(
            'loop: this song has bars 1 to 10, got "11"'
        )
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
    constructor(
        readonly el: HTMLElement,
        settings: { player: Record<string, unknown> }
    ) {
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
    const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))
    /** sayLoopKept() once the live region is 500 ms old (the clock moved on), then a timer's turn. */
    const sayAged = async (result: { sayLoopKept(): boolean }) => {
        setSystemTime(new Date(Date.now() + 500))
        try {
            return result.sayLoopKept()
        } finally {
            setSystemTime()
            await tick()
        }
    }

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

    it('a bar past the end or an unknown part: a message above the music, said with the MIDI before the drawing ends; the score is drawn and plays; no loop', async () => {
        for (const [line, message] of [
            ['loop: 60-70', 'loop: this song has bars 1 to 16, got "60-70"'],
            [
                'loop: Bridge',
                'loop: no part is named "Bridge" (parts: Intro, Verse 1, [C] Chorus, Solo); write bars such as 5-8, or a part name'
            ]
        ] as const) {
            /** The messages above the music when alphaTab says the drawing is done. */
            const seen: number[] = []
            const { api, result, done, loop, chip, messages, play } = await drawn(
                `${line}\n${FOUR}`,
                {},
                (api) =>
                    api.renderFinished.on(() =>
                        seen.push(api.el.parentElement!.querySelectorAll('.mn-tab-message').length)
                    )
            )
            expect(done).toEqual({ ok: true, error: null })
            expect(seen).toEqual([1])
            expect(messages()).toEqual([message])
            expect(loop.getAttribute('aria-pressed')).toBe('false')
            expect(chip!.hidden).toBe(true)
            expect(api.calls).toEqual([])
            await play()
            expect(api.calls.at(-1)).toBe('playPause')
            result.destroy()
        }
    })

    it('bars as printed on a score with a pickup: the line, the chip, the handles, the slider, the parts, Keep', async () => {
        const kept: string[] = []
        // A pickup (Intro, one beat), then Verse 1-4 and Chorus 5-12, printed 1 to 12.
        const tex =
            `\\tempo 120 .\n\\ac \\section "Intro" :4 0.6 | \\section "Verse" ${QUARTERS} | ` +
            Array.from(
                { length: 11 },
                (_, i) => (i === 3 ? '\\section "Chorus" ' : '') + QUARTERS
            ).join(' | ')
        const { h, chip, handles, key, keep, q, play, api, result } = await drawn(
            `loop: 5-8\n${tex}`,
            { onKeepLoop: (value) => kept.push(value) }
        )
        expect(chip!.getAttribute('aria-label')).toBe('Loop: bars 5 to 8')
        expect(chip!.textContent).toContain('Bars 5-8')
        expect(handles.map((el) => el.getAttribute('aria-valuetext'))).toEqual([
            'Bar 5, beat 1',
            'Bar 8, beat 4'
        ])
        expect(q('.mn-tab-track')!.getAttribute('aria-valuetext')).toBe('Bar 5 of 12, Chorus')
        const names = [...h.querySelectorAll('.mn-tab-part-names .mn-tab-part-name')]
        expect(names.map((el) => el.getAttribute('aria-label'))).toEqual([
            'Intro, bar 0',
            'Verse, bars 1 to 4',
            'Chorus, bars 5 to 12'
        ])
        key(handles[1]!, 'ArrowRight')
        keep!.click()
        expect(kept).toEqual(['5-9'])
        await play()
        expect(api.calls).toContain(`range ${960 + 4 * BAR}-${960 + 9 * BAR}`)
        result.destroy()
        // A bar past the end: the printed count (12), not the bars of the score (13).
        const past = await drawn(`loop: 13\n${tex}`)
        expect(past.messages()).toEqual(['loop: this song has bars 0 to 12, got "13"'])
        past.result.destroy()
    })

    it('hard rule 2: every wrong line settles `ready` with the score kept and its message; nothing thrown', async () => {
        for (const value of ['', '-3', '8-5', '5-', '1.5']) {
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
            "loop: aucune partie ne s'appelle « Pont » (parties : –) ; écrivez des mesures comme 5-8, ou un nom de partie"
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
        const { keep, handles, key, loop, result, api, q } = await drawn(
            `loop: 5-8\n${plain(64)}`,
            {
                onKeepLoop: (value) => kept.push(value)
            }
        )
        expect(keep!.hidden).toBe(true)
        expect(keep!.textContent).toBe('Keep')
        // The chip: the bars, Keep, then the clear button.
        expect(keep!.nextElementSibling!.classList.contains('mn-tab-clear')).toBe(true)
        key(handles[1]!, 'ArrowRight')
        expect(keep!.hidden).toBe(false)
        // Its name says the line it writes; no title.
        expect(keep!.getAttribute('aria-label')).toBe('Keep loop: 5-9')
        expect(keep!.title).toBe('')
        // Pressed from the keyboard: it hides, the focus goes to the clear button, and it is said.
        keep!.focus()
        keep!.click()
        expect(kept).toEqual(['5-9'])
        expect(keep!.hidden).toBe(true)
        expect(document.activeElement).toBe(q('.mn-tab-clear'))
        expect(q('.mn-tab-position [role="status"]')!.textContent).toBe('Loop kept')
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
        expect(keep!.getAttribute('aria-label')).toBe('Garder la boucle : [C] Chorus')
        keep!.click()
        expect(kept).toEqual(['[C] Chorus'])
        expect(h.querySelector('.mn-tab-position [role="status"]')!.textContent).toBe(
            'Boucle gardée'
        )
        result.destroy()
    })

    it('no Keep without `onKeepLoop`', async () => {
        const { keep, result } = await drawn(`loop: 5-8\n${plain(64)}`)
        expect(keep).toBeNull()
        result.destroy()
    })

    it('the Keep flow of an app (#238): the block drawn again with its line, the focus on its clear button, "Loop kept" said once; nothing loads', async () => {
        let line = 'loop: 5-8'
        const old = await drawn(`${line}\n${plain(64)}`, {
            onKeepLoop: (value) => (line = `loop: ${value}`)
        })
        old.key(old.handles[1]!, 'ArrowRight')
        old.keep!.click()
        expect(line).toBe('loop: 5-9')
        // The app writes the line; its editor draws the block again.
        old.result.destroy()
        const early = renderTab('tab', `${line}\n${plain(64)}`, document.createElement('div'), {
            alphaTab: fakeModule(),
            assets
        })
        // Before the bar is drawn: nothing to focus, nowhere to say it.
        expect(early.focusLoopClear()).toBe(false)
        expect(early.sayLoopKept()).toBe(false)
        early.destroy()
        const { result, q, chip, api } = await drawn(`${line}\n${plain(64)}`, {
            onKeepLoop: () => {}
        })
        const live = q('.mn-tab-position [role="status"]')!
        expect(live.textContent).toBe('')
        expect(result.focusLoopClear()).toBe(true)
        expect(document.activeElement).toBe(chip!.querySelector('.mn-tab-clear'))
        expect(await sayAged(result)).toBe(true)
        expect([...live.children].map((el) => el.textContent)).toEqual(['Loop kept'])
        expect(q('.mn-tab-keep-loop')!.hidden).toBe(true)
        // Hard rule 1: before the first Play nothing loads.
        expect(api.settings.player['playerMode']).toBe(0)
        expect(api.calls).toEqual([])
        result.destroy()
        expect(result.focusLoopClear()).toBe(false)
        expect(result.sayLoopKept()).toBe(false)
    })

    it('focusLoopClear() does nothing without a range, nor on a short riff; a selection has its clear button; French', async () => {
        const none = await drawn(plain(64))
        const before = document.activeElement
        expect(none.result.focusLoopClear()).toBe(false)
        expect(document.activeElement).toBe(before)
        none.result.destroy()
        // A short riff has no position bar: no chip, no live region.
        const riff = await drawn(`loop: 2-3\n${plain(4)}`)
        expect(riff.result.focusLoopClear()).toBe(false)
        expect(riff.result.sayLoopKept()).toBe(false)
        riff.result.destroy()
        // A range with Loop off (a selection) still has its chip and its clear button.
        const fr = await drawn(`loop: 5-8\n${plain(64)}`, { language: 'fr' })
        fr.loop.click()
        expect(fr.loop.getAttribute('aria-pressed')).toBe('false')
        expect(fr.result.focusLoopClear()).toBe(true)
        expect(await sayAged(fr.result)).toBe(true)
        expect(fr.q('.mn-tab-position [role="status"]')!.textContent).toBe('Boucle gardée')
        // Cleared: nothing to focus.
        fr.q<HTMLButtonElement>('.mn-tab-clear')!.click()
        expect(fr.result.focusLoopClear()).toBe(false)
        fr.result.destroy()
    })

    it(
        'sayLoopKept() says nothing with no range set (none, cleared, a wrong `loop:` line) nor on a hidden block (#238)',
        async () => {
            const kept = (h: HTMLElement) =>
                [...h.querySelectorAll('.mn-tab-position [role="status"] > *')].filter(
                    (el) => el.textContent === 'Loop kept'
                )
            for (const line of ['', 'loop: 99\n', 'loop: 8-5\n', 'loop: Bridge\n']) {
                const { h, result, messages } = await drawn(`${line}${plain(64)}`)
                expect(messages()).toHaveLength(line ? 1 : 0)
                expect(await sayAged(result)).toBe(false)
                expect(kept(h)).toHaveLength(0)
                result.destroy()
            }
            const cleared = await drawn(`loop: 5-8\n${plain(64)}`)
            cleared.q<HTMLButtonElement>('.mn-tab-clear')!.click()
            expect(await sayAged(cleared.result)).toBe(false)
            expect(kept(cleared.h)).toHaveLength(0)
            cleared.result.destroy()
            // Hidden (a parent with `display: none`): a screen reader would hear nothing.
            const hidden = await drawn(`loop: 5-8\n${plain(64)}`)
            hidden.h.style.display = 'none'
            expect(await sayAged(hidden.result)).toBe(false)
            expect(kept(hidden.h)).toHaveLength(0)
            hidden.h.style.display = ''
            // A parent with `visibility: hidden`: a screen reader does not read it either.
            hidden.h.style.visibility = 'hidden'
            expect(await sayAged(hidden.result)).toBe(false)
            expect(kept(hidden.h)).toHaveLength(0)
            hidden.h.style.visibility = ''
            expect(await sayAged(hidden.result)).toBe(true)
            expect(kept(hidden.h)).toHaveLength(1)
            hidden.result.destroy()
        },
        HEAVY_TIMEOUT
    )

    it('sayLoopKept() in a browser without `checkVisibility` (Safari before 17.4): the block counts as shown (#238)', async () => {
        const { h, result, chip } = await drawn(`loop: 5-8\n${plain(64)}`)
        let proto: object | null = chip ?? null
        while (proto && !Object.hasOwn(proto, 'checkVisibility'))
            proto = Object.getPrototypeOf(proto) as object | null
        const own = Object.getOwnPropertyDescriptor(proto!, 'checkVisibility')!
        delete (proto as { checkVisibility?: unknown }).checkVisibility
        try {
            expect('checkVisibility' in chip!).toBe(false)
            h.style.display = 'none'
            expect(await sayAged(result)).toBe(true)
        } finally {
            Object.defineProperty(proto!, 'checkVisibility', own)
            h.style.display = ''
        }
        expect(h.querySelector('.mn-tab-position [role="status"]')!.textContent).toBe('Loop kept')
        result.destroy()
        expect(result.sayLoopKept()).toBe(false)
    })

    it('sayLoopKept() twice in a row says it once; a clock that goes back cannot hold it past 500 ms (#238)', async () => {
        const { result, q } = await drawn(`loop: 5-8\n${plain(64)}`)
        const live = q('.mn-tab-position [role="status"]')!
        const texts = () => [...live.children].map((el) => el.textContent)
        // Two calls while the first waits: one message.
        expect(result.sayLoopKept()).toBe(true)
        expect(result.sayLoopKept()).toBe(true)
        await sleep(650)
        expect(texts()).toEqual(['Loop kept'])
        // Two calls in the same task once the region is old enough: one message.
        setSystemTime(new Date(Date.now() + 500))
        try {
            expect(result.sayLoopKept()).toBe(true)
            expect(result.sayLoopKept()).toBe(true)
        } finally {
            setSystemTime()
        }
        await tick()
        expect(texts()).toEqual(['Loop kept', 'Loop kept'])
        result.destroy()
        // The clock set back a minute between the bar's placing and the call: said within 500 ms.
        const back = await drawn(`loop: 5-8\n${plain(64)}`)
        setSystemTime(new Date(Date.now() - 60_000))
        try {
            expect(back.result.sayLoopKept()).toBe(true)
        } finally {
            setSystemTime()
        }
        await sleep(650)
        expect(back.q('.mn-tab-position [role="status"]')!.textContent).toBe('Loop kept')
        back.result.destroy()
    })

    it('sayLoopKept() waits until the live region is 500 ms old, and is true at once; nothing once destroyed (#238)', async () => {
        const start = performance.now()
        const { result, q } = await drawn(`loop: 5-8\n${plain(64)}`)
        const live = q('.mn-tab-position [role="status"]')!
        const texts = () => [...live.children].map((el) => el.textContent)
        // Just drawn: a screen reader may miss the first change of a region just added.
        expect(result.sayLoopKept()).toBe(true)
        await sleep(200)
        // A busy machine runs the timer late: past 500 ms, the region may have said it already.
        if (performance.now() - start < 450) expect(texts()).toEqual([])
        await sleep(450)
        expect(texts()).toEqual(['Loop kept'])
        // Old enough: at once (a timer's turn).
        expect(result.sayLoopKept()).toBe(true)
        await tick()
        expect(texts()).toEqual(['Loop kept', 'Loop kept'])
        result.destroy()
        // Destroyed before the timer: nothing said.
        const gone = await drawn(`loop: 5-8\n${plain(64)}`)
        const region = gone.q('.mn-tab-position [role="status"]')!
        setSystemTime(new Date(Date.now() + 500))
        try {
            expect(gone.result.sayLoopKept()).toBe(true)
        } finally {
            setSystemTime()
        }
        gone.result.destroy()
        await tick()
        expect(region.children).toHaveLength(0)
    })

    it('Keep: when `onKeepLoop` returns true (the app draws the block again), the old block says nothing; the new one says it (#238)', async () => {
        const kept: string[] = []
        const { keep, handles, key, q, result } = await drawn(`loop: 5-8\n${plain(64)}`, {
            onKeepLoop: (value) => {
                kept.push(value)
                return true
            }
        })
        const live = q('.mn-tab-position [role="status"]')!
        key(handles[1]!, 'ArrowRight')
        keep!.focus()
        keep!.click()
        expect(kept).toEqual(['5-9'])
        expect(keep!.hidden).toBe(true)
        expect(document.activeElement).toBe(q('.mn-tab-clear'))
        await tick()
        expect([...live.children].map((el) => el.textContent)).not.toContain('Loop kept')
        result.destroy()
        // Another value than true (a promise of an async app, a number): said, as before.
        for (const back of [Promise.resolve(true), 1]) {
            const old = await drawn(`loop: 5-8\n${plain(64)}`, { onKeepLoop: () => back })
            old.key(old.handles[1]!, 'ArrowRight')
            old.keep!.click()
            expect(old.q('.mn-tab-position [role="status"]')!.textContent).toBe('Loop kept')
            old.result.destroy()
        }
    })

    it('the focus helper: true only when the button has the focus (a block that cannot take it), with no scroll (#238)', async () => {
        const { h, result, q } = await drawn(`loop: 5-8\n${plain(64)}`)
        const clear = q<HTMLButtonElement>('.mn-tab-clear')!
        const settings = q<HTMLButtonElement>('.mn-tab-bar .mn-settings-button')
        const asked: unknown[] = []
        for (const button of [clear, settings]) {
            const focus = button?.focus.bind(button)
            if (button && focus)
                button.focus = (options?: FocusOptions) => {
                    asked.push(options)
                    focus(options)
                }
        }
        expect(result.focusLoopClear()).toBe(true)
        expect(asked).toEqual([{ preventScroll: true }])
        if (settings) {
            expect(result.focusSettings()).toBe(true)
            expect(asked).toEqual([{ preventScroll: true }, { preventScroll: true }])
        }
        // An inert block takes no focus (as a hidden one in a browser): false, not true.
        clear.blur()
        settings?.blur()
        h.setAttribute('inert', '')
        expect(result.focusLoopClear()).toBe(false)
        expect(document.activeElement).not.toBe(clear)
        if (settings) expect(result.focusSettings()).toBe(false)
        result.destroy()
    })
})
