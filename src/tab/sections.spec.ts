import { describe, expect, it } from 'bun:test'
import { HEAVY_TIMEOUT } from '../test-setup.js'
import { readFileSync } from 'node:fs'
import * as alphaTab from '@coderline/alphatab'
import { translatorFor } from '../i18n/translate.js'
import { volumeChanged } from '../playback/live-volume.js'
import { listeners } from '../playback/listeners.fixture.js'
import { songTimes } from './before-play.js'
import { renderTab, type AlphaTabModule } from './index.js'
import { playedBars, positionBar, type PlayedBar } from './position-bar.js'
import type { LoopRange, Range } from './range.js'
import { partAt, partName, songParts, tabParts, type Part } from './sections.js'

/** alphaTab's own score, MIDI and tick lookup of an alphaTex: what its API makes. */
function midiOf(tex: string) {
    const score = alphaTab.importer.ScoreLoader.loadAlphaTex(tex)
    const midi = new alphaTab.midi.MidiFile()
    const handler = new alphaTab.midi.AlphaSynthMidiFileHandler(midi)
    const generator = new alphaTab.midi.MidiFileGenerator(score, new alphaTab.Settings(), handler)
    generator.generate()
    return { score, midi, lookup: generator.tickLookup }
}

const BAR = ':4 0.6 0.6 0.6 0.6'
/** Bars of four quarters at 120 BPM (3840 ticks, 2 s each), each after its own heads. */
const song = (...heads: string[]) =>
    '\\tempo 120 .\n' + heads.map((head) => `${head} ${BAR}`.trim()).join(' | ')

/** Four parts over 16 bars: Intro 1-4, Verse 1 5-8, Chorus 9-12 (with a marker), Solo 13-16. */
const FOUR = song(
    ...Array.from({ length: 16 }, (_, i) =>
        i === 0
            ? '\\section "Intro"'
            : i === 4
              ? '\\section "Verse 1"'
              : i === 8
                ? '\\section "C" "Chorus"'
                : i === 12
                  ? '\\section "Solo"'
                  : ''
    )
)

const partsOf = (tex: string) => {
    const { score, lookup } = midiOf(tex)
    const bars = playedBars(lookup)
    return { bars, parts: songParts(bars, (i) => score.masterBars[i]?.section ?? null) }
}
const shape = (parts: Part[]) => parts.map((p) => [p.name, p.first, p.end])

describe('the parts of a song (#99)', () => {
    it('names a part by its text, else its marker, and "[A] Verse 1" with both (as alphaTab draws it)', () => {
        expect(partName({ marker: '', text: 'Verse 1' })).toBe('Verse 1')
        expect(partName({ marker: 'A', text: '' })).toBe('A')
        expect(partName({ marker: 'A', text: 'Verse 1' })).toBe('[A] Verse 1')
        expect(partName({ marker: ' ', text: ' ' })).toBe('')
        expect(partName(null)).toBe('')
    })

    it('runs each part from its first bar to the next part, the last to the end of the song', () => {
        const { bars, parts } = partsOf(FOUR)
        expect(shape(parts)).toEqual([
            ['Intro', 0, 4],
            ['Verse 1', 4, 8],
            ['[C] Chorus', 8, 12],
            ['Solo', 12, 16]
        ])
        expect(parts[1]!.start).toBe(4 * 3840)
        expect(parts[1]!.until).toBe(8 * 3840)
        expect(parts.at(-1)!.until).toBe(bars.at(-1)!.end)
    })

    it('makes a part played twice (a repeat) two segments with the same name', () => {
        const { parts } = partsOf(
            song('\\section "Intro"', '\\ro \\section "Verse"', '\\rc 2', '\\section "End"')
        )
        expect(shape(parts)).toEqual([
            ['Intro', 0, 1],
            ['Verse', 1, 3],
            ['Verse', 3, 5],
            ['End', 5, 6]
        ])
        expect(parts[2]!.start).toBe(3 * 3840)
    })

    it('keeps a repeat inside a part in that part', () => {
        const { parts } = partsOf(song('\\section "Verse"', '\\ro', '\\rc 2', '\\section "End"'))
        expect(shape(parts)).toEqual([
            ['Verse', 0, 5],
            ['End', 5, 6]
        ])
    })

    it('follows a jump: the parts in the order they play', () => {
        // Bar 3 sends back to the start (da capo al fine), bar 1 ends there the second time.
        const { bars, parts } = partsOf(
            song('\\section "A" \\jump Fine', '\\section "B"', '\\jump DaCapoAlFine')
        )
        expect(bars.map((b) => b.index)).toEqual([0, 1, 2, 0])
        expect(shape(parts)).toEqual([
            ['A', 0, 1],
            ['B', 1, 3],
            ['A', 3, 4]
        ])
    })

    it('has no parts without sections, or with sections without a name', () => {
        expect(partsOf(song('', '', '')).parts).toEqual([])
        expect(partsOf(song('\\section ""', '')).parts).toEqual([])
    })

    it('keeps the bars before a first part that starts late as one part without a name', () => {
        const { parts } = partsOf(song('', '', '\\section "Verse 1"', ''))
        expect(shape(parts)).toEqual([
            ['', 0, 2],
            ['Verse 1', 2, 4]
        ])
    })

    it('finds the part of a played bar', () => {
        const { parts } = partsOf(FOUR)
        expect(partAt(parts, 0)).toBe(0)
        expect(partAt(parts, 7)).toBe(1)
        expect(partAt(parts, 8)).toBe(2)
        expect(partAt(parts, 15)).toBe(3)
        expect(partAt([], 3)).toBe(-1)
    })
})

/** The position bar of an alphaTex with its parts, in the test page. */
function made(tex = FOUR, language: 'en' | 'fr' = 'en', doc: Document = document) {
    const { score, midi, lookup } = midiOf(tex)
    const bars: PlayedBar[] = playedBars(lookup)
    const tr = translatorFor(language)
    const bar = positionBar(doc, tr, songTimes(midi), bars, score.masterBars.length, () => true)
    const plays: number[] = []
    const parts = tabParts(doc, tr, bar, score, (tick) => plays.push(tick))
    doc.body.appendChild(bar.el)
    const names = () => [
        ...bar.el.querySelectorAll<HTMLButtonElement>('.mn-tab-part-names .mn-tab-part-name')
    ]
    return { bar, parts, plays, names, score }
}

describe('the parts on the position bar (#99)', () => {
    it('draws a segment for each part, placed by time, for the eye only', () => {
        const { bar, parts } = made()
        const segments = [...bar.parts.querySelectorAll<HTMLElement>('.mn-tab-part')]
        expect(segments).toHaveLength(4)
        expect(segments.map((s) => [s.style.left, s.style.width])).toEqual([
            ['0%', '25%'],
            ['25%', '25%'],
            ['50%', '25%'],
            ['75%', '25%']
        ])
        expect(bar.parts.getAttribute('aria-hidden')).toBe('true')
        expect(bar.el.classList.contains('mn-tab-with-parts')).toBe(true)
        parts!.destroy()
    })

    it('names the parts in a toolbar with one tab stop, each a button with its bars', () => {
        const { bar, parts, names } = made()
        const strip = bar.el.querySelector<HTMLElement>('.mn-tab-part-names')!
        expect(strip.getAttribute('role')).toBe('toolbar')
        expect(strip.getAttribute('aria-label')).toBe('Parts')
        expect(names().map((b) => b.textContent)).toEqual([
            'Intro',
            'Verse 1',
            '[C] Chorus',
            'Solo'
        ])
        expect(names()[1]!.getAttribute('aria-label')).toBe('Verse 1, bars 5 to 8')
        expect(names()[1]!.title).toBe('Verse 1')
        expect(names().map((b) => b.tabIndex)).toEqual([0, -1, -1, -1])
        // Each name as wide as its segment, in its own item (the loop icon of slice 4 joins it).
        const item = names()[2]!.parentElement!
        expect(item.classList.contains('mn-tab-part-item')).toBe(true)
        expect([item.style.left, item.style.width]).toEqual(['50%', '25%'])
        parts!.destroy()
    })

    it('says the names in French', () => {
        const { bar, parts, names } = made(FOUR, 'fr')
        expect(bar.el.querySelector('.mn-tab-part-names')!.getAttribute('aria-label')).toBe(
            'Parties'
        )
        expect(names()[1]!.getAttribute('aria-label')).toBe('Verse 1, mesures 5 à 8')
        const one = made(song('\\section "Intro"', '\\section "Fin"'), 'fr')
        expect(one.names()[0]!.getAttribute('aria-label')).toBe('Intro, mesure 1')
        parts!.destroy()
        one.parts!.destroy()
    })

    it('tells apart the passes of a part played twice, in its name, its title and its row of the list', () => {
        const twice = song(
            '\\section "Intro"',
            '\\ro \\section "Verse"',
            '\\rc 2',
            '\\section "End"'
        )
        const en = made(twice)
        const rows = (m: ReturnType<typeof made>) =>
            [...m.bar.el.querySelectorAll<HTMLButtonElement>('.mn-tab-parts-list button')].map(
                (b) => [b.textContent, b.getAttribute('aria-label')]
            )
        expect(en.names().map((b) => b.getAttribute('aria-label'))).toEqual([
            'Intro, bar 1',
            'Verse, pass 1 of 2, bars 2 to 3',
            'Verse, pass 2 of 2, bars 2 to 3',
            'End, bar 4'
        ])
        expect(en.names().map((b) => [b.textContent, b.title])).toEqual([
            ['Intro', 'Intro'],
            ['Verse', 'Verse (1)'],
            ['Verse', 'Verse (2)'],
            ['End', 'End']
        ])
        expect(rows(en)).toEqual([
            ['Intro', 'Intro, bar 1'],
            ['Verse (1)', 'Verse, pass 1 of 2, bars 2 to 3'],
            ['Verse (2)', 'Verse, pass 2 of 2, bars 2 to 3'],
            ['End', 'End, bar 4']
        ])
        en.parts!.destroy()
        const fr = made(twice, 'fr')
        expect(fr.names().map((b) => b.getAttribute('aria-label'))).toEqual([
            'Intro, mesure 1',
            'Verse, passage 1 sur 2, mesures 2 à 3',
            'Verse, passage 2 sur 2, mesures 2 à 3',
            'End, mesure 4'
        ])
        fr.parts!.destroy()
    })

    it('names only the bars a pass plays: with alternate endings, from its first bar', () => {
        // Bars 2 and 3 play, then bars 2 and 4: the second pass skips bar 3.
        const endings = song(
            '\\section "Intro"',
            '\\ro \\section "Verse"',
            '\\ae 1 \\rc 2',
            '\\ae 2',
            '\\section "End"'
        )
        const { bars } = partsOf(endings)
        expect(bars.map((b) => b.index)).toEqual([0, 1, 2, 1, 3, 4])
        const en = made(endings)
        expect(en.names().map((b) => b.getAttribute('aria-label'))).toEqual([
            'Intro, bar 1',
            'Verse, pass 1 of 2, bars 2 to 3',
            'Verse, pass 2 of 2, from bar 2',
            'End, bar 5'
        ])
        en.parts!.destroy()
        const fr = made(endings, 'fr')
        expect(fr.names()[2]!.getAttribute('aria-label')).toBe(
            'Verse, passage 2 sur 2, à partir de la mesure 2'
        )
        fr.parts!.destroy()
        // A repeat inside a part plays all its bars: "bars 1 to 4" stays true.
        const inside = made(song('\\section "Verse"', '\\ro', '\\rc 2', '', '\\section "End"'))
        expect(inside.names()[0]!.getAttribute('aria-label')).toBe('Verse, bars 1 to 4')
        inside.parts!.destroy()
    })

    it('says the part at once when the position bar showed a bar before the parts came', () => {
        const { score, midi, lookup } = midiOf(FOUR)
        const tr = translatorFor('en')
        const bar = positionBar(document, tr, songTimes(midi), playedBars(lookup), 16, () => true)
        bar.show(8 * 3840, 16000, 32000)
        const track = bar.el.querySelector<HTMLElement>('[role="slider"]')!
        expect(track.getAttribute('aria-valuetext')).toBe('Bar 9 of 16')
        const parts = tabParts(document, tr, bar, score, () => {})
        expect(track.getAttribute('aria-valuetext')).toBe('Bar 9 of 16, [C] Chorus')
        parts!.destroy()
    })

    it('moves between the names with Left, Right, Home and End', () => {
        const { parts, names } = made()
        const key = (el: HTMLElement, k: string) => {
            const event = new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true })
            el.dispatchEvent(event)
            return event.defaultPrevented
        }
        names()[0]!.focus()
        expect(key(names()[0]!, 'ArrowRight')).toBe(true)
        expect(document.activeElement === names()[1]).toBe(true)
        expect(names().map((b) => b.tabIndex)).toEqual([-1, 0, -1, -1])
        key(names()[1]!, 'End')
        expect(document.activeElement === names()[3]).toBe(true)
        // No wrap at the ends.
        key(names()[3]!, 'ArrowRight')
        expect(document.activeElement === names()[3]).toBe(true)
        key(names()[3]!, 'ArrowLeft')
        expect(document.activeElement === names()[2]).toBe(true)
        key(names()[2]!, 'Home')
        expect(document.activeElement === names()[0]).toBe(true)
        // Other keys are not the toolbar's.
        expect(key(names()[0]!, 'Enter')).toBe(false)
        expect(key(names()[0]!, 'a')).toBe(false)
        parts!.destroy()
    })

    it('plays a part from its start on a click of its name', () => {
        const { parts, plays, names } = made()
        names()[2]!.click()
        expect(plays).toEqual([8 * 3840])
        parts!.destroy()
    })

    it('says the part after the bar, marks the active part, and Page Up and Page Down go by part', () => {
        const { bar, parts, names } = made()
        const track = bar.el.querySelector<HTMLElement>('[role="slider"]')!
        const segments = [...bar.parts.querySelectorAll<HTMLElement>('.mn-tab-part')]
        bar.show(5 * 3840 + 10, 10000, 32000)
        expect(track.getAttribute('aria-valuetext')).toBe('Bar 6 of 16, Verse 1')
        expect(names().map((b) => b.getAttribute('aria-current'))).toEqual([
            null,
            'true',
            null,
            null
        ])
        expect(segments.map((s) => s.classList.contains('mn-on'))).toEqual([
            false,
            true,
            false,
            false
        ])
        bar.show(12 * 3840, 24000, 32000)
        expect(track.getAttribute('aria-valuetext')).toBe('Bar 13 of 16, Solo')
        expect(names()[3]!.getAttribute('aria-current')).toBe('true')
        expect(names()[1]!.hasAttribute('aria-current')).toBe(false)
        expect(bar.stops).toEqual([0, 4, 8, 12])
        parts!.destroy()
    })

    it('has no parts layer for a song without parts', () => {
        const { bar, parts } = made(song('', '', '', '', '', '', '', ''))
        expect(parts).toBeNull()
        expect(bar.el.querySelector('.mn-tab-part-names')).toBeNull()
        expect(bar.el.classList.contains('mn-tab-with-parts')).toBe(false)
        expect(bar.stops).toEqual([])
    })

    it('says when the parts do not cover the song, and keeps the bars before as one segment', () => {
        const { bar, parts, names } = made(song('', '', '', '', '\\section "Verse 1"', '', ''))
        const note = bar.el.querySelector('.mn-tab-parts-note')!
        expect(note.textContent).toBe(
            'The parts do not cover the song: "Verse 1" starts at bar 5. Add a \\section at bar 1.'
        )
        expect(bar.parts.querySelectorAll('.mn-tab-part')).toHaveLength(2)
        expect(names().map((b) => b.textContent)).toEqual(['Verse 1'])
        bar.show(3840, 2000, 14000)
        const track = bar.el.querySelector<HTMLElement>('[role="slider"]')!
        expect(track.getAttribute('aria-valuetext')).toBe('Bar 2 of 7')
        parts!.destroy()
        const fr = made(song('', '\\section "Couplet"'), 'fr')
        expect(fr.bar.el.querySelector('.mn-tab-parts-note')!.textContent).toBe(
            'Les parties ne couvrent pas le morceau : « Couplet » commence à la mesure 2. Ajoutez un \\section à la mesure 1.'
        )
        fr.parts!.destroy()
    })

    it('on a score with a pickup, the message says the bars as printed: the part where it is printed, the first bar after the pickup', () => {
        // A pickup of one beat (printed 0), then bars printed 1 to 6; "Verse" starts on the
        // score's bar 4, printed 4: bars 1 to 3 are a gap, the pickup alone is not.
        const tex = `\\tempo 120 .\n\\ac :4 0.6 | ${song('', '', '', '\\section "Verse"', '', '').split('\n')[1]}`
        const { bar, parts } = made(tex)
        expect(bar.el.querySelector('.mn-tab-parts-note')!.textContent).toBe(
            'The parts do not cover the song: "Verse" starts at bar 4. Add a \\section at bar 1.'
        )
        parts!.destroy()
        const fr = made(tex, 'fr')
        expect(fr.bar.el.querySelector('.mn-tab-parts-note')!.textContent).toBe(
            'Les parties ne couvrent pas le morceau : « Verse » commence à la mesure 4. Ajoutez un \\section à la mesure 1.'
        )
        fr.parts!.destroy()
    })

    it('a pickup bar alone before the first part is no gap (the owner, 2026-12-20): no message; bar 1 before it is one', () => {
        // The pickup leads into the verse: "Verse" on bar 1, the pickup outside it.
        const body = (...heads: string[]) => song(...heads).split('\n')[1]
        const tex = `\\tempo 120 .\n\\ac :4 0.6 | ${body('\\section "Verse"', '', '', '\\section "Chorus"', '', '')}`
        for (const language of ['en', 'fr'] as const) {
            const { bar, parts, names } = made(tex, language)
            expect(bar.el.querySelector('.mn-tab-parts-note')).toBeNull()
            // The pickup keeps its segment, with no name.
            expect(bar.parts.querySelectorAll('.mn-tab-part')).toHaveLength(3)
            expect(names().map((b) => b.textContent)).toEqual(['Verse', 'Chorus'])
            parts!.destroy()
        }
        // Bar 1 (a real bar) before the first part: the message stays.
        const late = made(`\\tempo 120 .\n\\ac :4 0.6 | ${body('', '\\section "Verse"', '', '')}`)
        expect(late.bar.el.querySelector('.mn-tab-parts-note')!.textContent).toBe(
            'The parts do not cover the song: "Verse" starts at bar 2. Add a \\section at bar 1.'
        )
        late.parts!.destroy()
    })

    it('a full first bar numbered 0 is no pickup: it is a gap; an alphaTab without `isAnacrusis` takes a first bar printed 0 for one', () => {
        // `\barNumber 0` on a full bar: alphaTab prints it 0, and it is no pickup.
        const body = (...heads: string[]) => song(...heads).split('\n')[1]
        const tex = `\\tempo 120 .\n\\barNumber 0 ${body('', '\\section "Verse"', '', '')}`
        const { bar, parts, score } = made(tex)
        expect(score.masterBars[0]!.isAnacrusis).toBe(false)
        expect(bar.el.querySelector('.mn-tab-parts-note')!.textContent).toBe(
            'The parts do not cover the song: "Verse" starts at bar 1. Add a \\section at bar 0.'
        )
        parts!.destroy()
        // Without `isAnacrusis` (an older alphaTab): the first bar printed 0 is taken as a pickup.
        const older = (tex: string) => {
            const { score, midi, lookup } = midiOf(tex)
            const tr = translatorFor('en')
            const position = positionBar(
                document,
                tr,
                songTimes(midi),
                playedBars(lookup),
                score.masterBars.length,
                () => true
            )
            const sections = { masterBars: score.masterBars.map((m) => ({ section: m.section })) }
            const parts = tabParts(document, tr, position, sections, () => {})
            const note = position.el.querySelector('.mn-tab-parts-note')?.textContent ?? null
            parts!.destroy()
            return note
        }
        expect(older(tex)).toBeNull()
        expect(
            older(`\\tempo 120 .\n\\ac :4 0.6 | ${body('\\section "Verse"', '', '')}`)
        ).toBeNull()
        expect(older(`\\tempo 120 .\n\\ac :4 0.6 | ${body('', '\\section "Verse"', '')}`)).toBe(
            'The parts do not cover the song: "Verse" starts at bar 2. Add a \\section at bar 1.'
        )
    })

    it('has no message when the parts cover the song', () => {
        const { bar, parts } = made()
        expect(bar.el.querySelector('.mn-tab-parts-note')).toBeNull()
        parts!.destroy()
    })
})

/** A loop range stand-in (`LoopRange`): one range, Loop pressed or not, what was set, who listens. */
function standInRange() {
    let range: Range | null = null
    let on = false
    const heard: (() => void)[] = []
    const sets: [Range | null, boolean | undefined][] = []
    const loop: LoopRange = {
        range: () => range,
        looping: () => on && range !== null,
        set(next, pressed) {
            sets.push([next, pressed])
            range = next
            on = next ? (pressed ?? on) : false
            for (const fn of heard) fn()
        },
        listen: (fn) => void heard.push(fn),
        destroy() {}
    }
    return { loop, sets }
}

describe("a part's loop (#99, #98, slice 4)", () => {
    const icons = (m: ReturnType<typeof made>, where = '.mn-tab-part-names') => [
        ...m.bar.el.querySelectorAll<HTMLButtonElement>(`${where} .mn-tab-part-loop`)
    ]
    const pressed = (list: HTMLButtonElement[]) => list.map((b) => b.getAttribute('aria-pressed'))

    it('puts a loop icon after each name, in the strip and in the list, named for its part; the strip keeps one tab stop', () => {
        const page = made()
        page.parts!.loops(standInRange().loop)
        const strip = icons(page)
        expect(strip.map((b) => b.getAttribute('aria-label'))).toEqual([
            'Loop Intro',
            'Loop Verse 1',
            'Loop [C] Chorus',
            'Loop Solo'
        ])
        expect(strip.map((b): string | null => b.title)).toEqual(
            strip.map((b) => b.getAttribute('aria-label'))
        )
        // After its name, in the name's item: as wide as the part's segment.
        for (const [i, b] of strip.entries()) {
            expect(b.previousElementSibling === page.names()[i]).toBe(true)
            expect(b.parentElement!.classList.contains('mn-tab-part-item')).toBe(true)
            expect(b.tabIndex).toBe(-1)
        }
        expect(pressed(strip)).toEqual(['false', 'false', 'false', 'false'])
        // An icon, drawn as Loop's.
        expect(strip[0]!.querySelector('svg.mn-play-icon-loop')).not.toBeNull()
        const list = icons(page, '.mn-tab-parts-list')
        expect(list.map((b) => b.getAttribute('aria-label'))).toEqual(
            strip.map((b) => b.getAttribute('aria-label'))
        )
        for (const b of list) {
            expect(b.parentElement!.classList.contains('mn-tab-parts-row')).toBe(true)
            expect(b.previousElementSibling!.classList.contains('mn-tab-part-name')).toBe(true)
        }
        page.parts!.destroy()
        const fr = made(FOUR, 'fr')
        fr.parts!.loops(standInRange().loop)
        expect(icons(fr)[1]!.getAttribute('aria-label')).toBe('Boucler Verse 1')
        fr.parts!.destroy()
    })

    it('loops its part in one click; the same again turns the loop off (a selection stays); another part moves the loop: one at a time', () => {
        const page = made()
        const { loop, sets } = standInRange()
        page.parts!.loops(loop)
        const strip = icons(page)
        const list = icons(page, '.mn-tab-parts-list')
        const verse = { start: 4 * 3840, end: 8 * 3840 }
        strip[1]!.click()
        expect(sets).toEqual([[verse, true]])
        expect(pressed(strip)).toEqual(['false', 'true', 'false', 'false'])
        expect(pressed(list)).toEqual(['false', 'true', 'false', 'false'])
        expect(strip[1]!.classList.contains('mn-on')).toBe(true)
        // The same part again: Loop released, the range kept (decision 10).
        strip[1]!.click()
        expect(sets.at(-1)).toEqual([verse, false])
        expect(loop.range()).toEqual(verse)
        expect(pressed(strip)).toEqual(['false', 'false', 'false', 'false'])
        // Again: it loops; from the list too.
        list[1]!.click()
        expect(sets.at(-1)).toEqual([verse, true])
        expect(pressed(list)).toEqual(['false', 'true', 'false', 'false'])
        // Another part: its loop replaces this one.
        strip[3]!.click()
        expect(sets.at(-1)).toEqual([{ start: 12 * 3840, end: 16 * 3840 }, true])
        expect(pressed(strip)).toEqual(['false', 'false', 'false', 'true'])
        // A loop that is no part (a handle moved, the clear button): no icon pressed.
        loop.set({ start: 12 * 3840, end: 15 * 3840 })
        expect(pressed(strip)).toEqual(['false', 'false', 'false', 'false'])
        loop.set({ start: 12 * 3840, end: 16 * 3840 })
        expect(pressed(strip)).toEqual(['false', 'false', 'false', 'true'])
        loop.set(null)
        expect(pressed(list)).toEqual(['false', 'false', 'false', 'false'])
        // The icon never plays: a name is the only Play.
        expect(page.plays).toEqual([])
        page.parts!.destroy()
    })

    it('a part played twice: each pass has its own icon and loops its own pass', () => {
        const page = made(
            song('\\section "Intro"', '\\ro \\section "Verse"', '\\rc 2', '\\section "End"')
        )
        const { loop, sets } = standInRange()
        page.parts!.loops(loop)
        const strip = icons(page)
        expect(strip.map((b) => b.getAttribute('aria-label'))).toEqual([
            'Loop Intro',
            'Loop Verse (1)',
            'Loop Verse (2)',
            'Loop End'
        ])
        strip[1]!.click()
        expect(sets.at(-1)).toEqual([{ start: 3840, end: 3 * 3840 }, true])
        strip[2]!.click()
        expect(sets.at(-1)).toEqual([{ start: 3 * 3840, end: 5 * 3840 }, true])
        expect(pressed(strip)).toEqual(['false', 'false', 'true', 'false'])
        expect(pressed(icons(page, '.mn-tab-parts-list'))).toEqual([
            'false',
            'false',
            'true',
            'false'
        ])
        page.parts!.destroy()
    })

    it("the toolbar's arrows go over the icons too: one tab stop for names and icons", () => {
        const page = made()
        page.parts!.loops(standInRange().loop)
        const strip = icons(page)
        page.names()[0]!.focus()
        page.names()[0]!.dispatchEvent(
            new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true })
        )
        expect(document.activeElement === strip[0]).toBe(true)
        expect(strip[0]!.tabIndex).toBe(0)
        expect(page.names()[0]!.tabIndex).toBe(-1)
        page.parts!.destroy()
    })

    it("the toolbar's arrows skip a hidden icon (a part too narrow for it), and its tab stop is never left on an icon once the focus leaves", () => {
        const page = made()
        page.parts!.loops(standInRange().loop)
        const strip = icons(page)
        const names = page.names()
        // An icon hidden by its item's container query has no box.
        const hide = (b: HTMLButtonElement) => (b.getClientRects = () => [] as never)
        hide(strip[1]!)
        hide(strip[3]!)
        const key = (name: string) =>
            (document.activeElement as HTMLElement).dispatchEvent(
                new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true })
            )
        const at = () => [...names, ...strip].indexOf(document.activeElement as HTMLButtonElement)
        // By name: a failed match of DOM nodes prints them whole.
        const stops = () =>
            [...names, ...strip]
                .filter((b) => b.tabIndex === 0)
                .map((b) => b.getAttribute('aria-label'))
        names[1]!.focus()
        key('ArrowRight')
        // From the Verse's name to the Chorus's: its own icon is hidden.
        expect(at()).toBe(2)
        expect(stops()).toEqual(['[C] Chorus, bars 9 to 12'])
        key('ArrowLeft')
        expect(at()).toBe(1)
        // End: the last button shown, the Solo's name (its icon hidden too).
        key('End')
        expect(at()).toBe(3)
        key('ArrowRight')
        expect(at()).toBe(3)
        // On a shown icon, then the focus leaves the toolbar: the tab stop goes to its name, which
        // never hides (an icon may hide while the focus is away: a narrower block).
        key('Home')
        key('ArrowRight')
        expect(document.activeElement === strip[0]).toBe(true)
        expect(stops()).toEqual(['Loop Intro'])
        const outside = document.createElement('button')
        document.body.appendChild(outside)
        outside.focus()
        expect(stops()).toEqual(['Intro, bars 1 to 4'])
        outside.remove()
        page.parts!.destroy()
    })

    it('a name: the jump rule first (the position bar hears the point, a loop it is outside of goes off), then Play', () => {
        const page = made()
        const order: string[] = []
        page.bar.seeking = (tick, name) => void order.push(`seeking ${tick} ${name}`)
        const plays = page.plays
        plays.push = (...ticks: number[]) => {
            for (const tick of ticks) order.push(`play ${tick}`)
            return Array.prototype.push.apply(plays, ticks)
        }
        page.names()[2]!.click()
        // The part's name as shown, for the sentence of a loop it switches off.
        expect(order).toEqual([`seeking ${8 * 3840} [C] Chorus`, `play ${8 * 3840}`])
        order.length = 0
        page.bar.el.querySelectorAll<HTMLButtonElement>('.mn-tab-parts-list button')[1]!.click()
        expect(order).toEqual([`seeking ${4 * 3840} Verse 1`, `play ${4 * 3840}`])
        page.parts!.destroy()
    })
})

describe('the list of parts on a phone (#99)', () => {
    it('opens from the Parts button, the focus on its first row, and closes with Escape back to the button', () => {
        const { bar, parts } = made()
        const button = bar.el.querySelector<HTMLButtonElement>('.mn-tab-parts-button')!
        const list = bar.el.querySelector<HTMLElement>('.mn-tab-parts-list')!
        expect(button.textContent).toBe('Parts')
        expect(button.getAttribute('aria-expanded')).toBe('false')
        expect(list.hidden).toBe(true)
        expect(list.getAttribute('role')).toBe('dialog')
        expect(list.getAttribute('aria-label')).toBe('Parts')
        button.click()
        expect(list.hidden).toBe(false)
        expect(button.getAttribute('aria-expanded')).toBe('true')
        const rows = [...list.querySelectorAll<HTMLButtonElement>('button')]
        expect(rows.map((b) => b.textContent)).toEqual(['Intro', 'Verse 1', '[C] Chorus', 'Solo'])
        expect(rows.map((b) => b.closest('.mn-tab-parts-row') !== null)).toEqual([
            true,
            true,
            true,
            true
        ])
        expect(document.activeElement === rows[0]).toBe(true)
        rows[0]!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
        expect(list.hidden).toBe(true)
        expect(document.activeElement === button).toBe(true)
        parts!.destroy()
    })

    it('plays a part chosen in the list and closes it; marks the active part there too', () => {
        const { bar, parts, plays } = made()
        const button = bar.el.querySelector<HTMLButtonElement>('.mn-tab-parts-button')!
        const list = bar.el.querySelector<HTMLElement>('.mn-tab-parts-list')!
        bar.show(9 * 3840, 18000, 32000)
        button.click()
        const rows = [...list.querySelectorAll<HTMLButtonElement>('button')]
        expect(rows[2]!.getAttribute('aria-current')).toBe('true')
        rows[3]!.click()
        expect(plays).toEqual([12 * 3840])
        expect(list.hidden).toBe(true)
        parts!.destroy()
    })

    it('closes on a press outside, and listens to its own document only while open', () => {
        const other = document.implementation.createHTMLDocument('popout')
        const { bar, parts } = made(FOUR, 'en', other)
        const added: string[] = []
        const removed: string[] = []
        const add = other.addEventListener.bind(other)
        const remove = other.removeEventListener.bind(other)
        other.addEventListener = ((type: string, ...rest: unknown[]) => {
            added.push(type)
            return (add as (...a: unknown[]) => void)(type, ...rest)
        }) as typeof other.addEventListener
        other.removeEventListener = ((type: string, ...rest: unknown[]) => {
            removed.push(type)
            return (remove as (...a: unknown[]) => void)(type, ...rest)
        }) as typeof other.removeEventListener
        const button = bar.el.querySelector<HTMLButtonElement>('.mn-tab-parts-button')!
        const list = bar.el.querySelector<HTMLElement>('.mn-tab-parts-list')!
        expect(added).toEqual([])
        button.click()
        expect(added).toEqual(['pointerdown'])
        other.body.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))
        expect(list.hidden).toBe(true)
        expect(removed).toEqual(['pointerdown'])
        expect([...bar.el.querySelectorAll('*')].every((e) => e.ownerDocument === other)).toBe(true)
        // Destroyed while open: it stops listening.
        button.click()
        parts!.destroy()
        expect(removed).toEqual(['pointerdown', 'pointerdown'])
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
    renderer = { partialRenderFinished: emitter(), boundsLookup: null }
    settings: { player: Record<string, unknown>; core: Record<string, unknown> }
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
    set countInVolume(v: number) {
        if (this.player) this.calls.push(`countIn ${v}`)
    }
    /** The volume while the player runs (a count-in silenced and back). */
    level = 1
    get masterVolume() {
        return this.level
    }
    set masterVolume(v: number) {
        this.level = v
        if (this.player) this.calls.push(`volume ${v}`)
    }
    tick = 0
    get tickPosition() {
        return this.tick
    }
    set tickPosition(tick: number) {
        this.tick = tick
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
    pause() {
        this.calls.push('pause')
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
        LayoutMode: { Page: 0, Horizontal: 1 },
        synth: { PlayerState: { Paused: 0, Playing: 1 } }
    }) as unknown as AlphaTabModule

describe('the parts of a tab (#99)', () => {
    const assets = { scriptFile: null, font: 'data:font/woff2;base64,', soundFont: 'sonivox.sf3' }
    async function drawn(
        source = FOUR,
        shape: (api: FakeApi) => void = () => {},
        volume?: () => number
    ) {
        FakeApi.made = []
        FakeApi.shape = shape
        const h = document.createElement('div')
        document.body.appendChild(h)
        const result = renderTab('tab', source, h, {
            alphaTab: fakeModule(),
            assets,
            ...(volume ? { volume } : {})
        })
        const ready = await result.ready
        const api = FakeApi.made[0]!
        const names = () => [
            ...h.querySelectorAll<HTMLButtonElement>('.mn-tab-part-names .mn-tab-part-name')
        ]
        const track = h.querySelector<HTMLElement>('.mn-tab-position [role="slider"]')
        const key = (el: HTMLElement, k: string) =>
            el.dispatchEvent(
                new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true })
            )
        const text = (cls: string) => h.querySelector(cls)?.textContent ?? null
        return { h, api, ready, result, names, track, key, text }
    }
    /** The first Play's player is ready. */
    const ready = async (api: FakeApi) => {
        api.player = {}
        api.playerReady.fire()
        await new Promise((r) => setTimeout(r, 0))
    }

    it('draws the names on the position bar, above the bar', async () => {
        const { h, ready: done, names, result } = await drawn()
        expect(done.ok).toBe(true)
        expect(names().map((b) => b.textContent)).toEqual([
            'Intro',
            'Verse 1',
            '[C] Chorus',
            'Solo'
        ])
        expect(
            h.querySelector('.mn-tab-bar-area .mn-tab-position .mn-tab-part-names')
        ).not.toBeNull()
        result.destroy()
    })

    it('before the first Play: Page Up and Page Down go by part, the list opens and closes, and nothing loads', async () => {
        const { h, api, names, track, key, text, result } = await drawn()
        key(track!, 'PageDown')
        expect(text('.mn-tab-elapsed')).toBe('0:08')
        key(track!, 'PageDown')
        expect(text('.mn-tab-elapsed')).toBe('0:16')
        expect(track!.getAttribute('aria-valuetext')).toBe('Bar 9 of 16, [C] Chorus')
        expect(names()[2]!.getAttribute('aria-current')).toBe('true')
        key(track!, 'ArrowRight')
        key(track!, 'PageUp')
        expect(text('.mn-tab-elapsed')).toBe('0:16')
        key(track!, 'PageUp')
        expect(text('.mn-tab-elapsed')).toBe('0:08')
        const button = h.querySelector<HTMLButtonElement>('.mn-tab-parts-button')!
        button.click()
        button.click()
        key(names()[0]!, 'ArrowRight')
        // Hard rule 1: the player stays off, no settings sent to it, no soundfont.
        expect(api.settings.player['playerMode']).toBe(0)
        expect(api.calls).toEqual([])
        result.destroy()
    })

    it("a part's name before the first Play starts the player at the part's start, with a count-in", async () => {
        const { api, names, text, result } = await drawn()
        names()[2]!.click()
        // A name is a Play: the only one that starts the player.
        expect(api.settings.player['playerMode']).toBe(2)
        expect(text('.mn-tab-elapsed')).toBe('0:16')
        await ready(api)
        // The hand-over of the start (#182) seeks there, then this Play alone counts in.
        expect(api.calls).toContain(`tickPosition ${8 * 3840}`)
        expect(api.calls.filter((c) => c.startsWith('tickPosition'))).not.toContain(
            'tickPosition 0'
        )
        expect(api.calls.slice(-3)).toEqual(['countIn 1', 'playPause', 'countIn 0'])
        result.destroy()
    })

    it("after the first Play: a part's name from a stop counts in; while playing it jumps there, no pause, no count-in", async () => {
        const { h, api, names, result } = await drawn()
        h.querySelector<HTMLButtonElement>('.mn-tab-bar .mn-play-toggle')!.click()
        await ready(api)
        api.calls.length = 0
        names()[1]!.click()
        await new Promise((r) => setTimeout(r, 0))
        expect(api.calls).toEqual([
            `tickPosition ${4 * 3840}`,
            'countIn 1',
            'playPause',
            'countIn 0'
        ])
        // The count-in starts, then ends (alphaTab's second Playing state): the music plays.
        api.playerStateChanged.fire({ state: 1 })
        api.playerStateChanged.fire({ state: 1 })
        api.calls.length = 0
        names()[3]!.click()
        await new Promise((r) => setTimeout(r, 0))
        expect(api.calls).toEqual([`tickPosition ${12 * 3840}`])
        // Paused again: the Count-in switch on, it stays on after.
        api.playerStateChanged.fire({ state: 0 })
        h.querySelector<HTMLButtonElement>('.mn-tab-count [data-value="start"]')!.click()
        api.calls.length = 0
        names()[0]!.click()
        await new Promise((r) => setTimeout(r, 0))
        expect(api.calls).toEqual(['tickPosition 0', 'countIn 1', 'playPause', 'countIn 1'])
        result.destroy()
    })

    it('a Play that is cancelled forgets the count-in of a name: the next Play has none', async () => {
        const { h, api, names, result } = await drawn()
        names()[1]!.click()
        // Stop while the sounds load: the start is cancelled.
        h.querySelector<HTMLButtonElement>('.mn-tab-bar .mn-tab-stop')!.click()
        await ready(api)
        expect(api.calls).not.toContain('playPause')
        api.calls.length = 0
        h.querySelector<HTMLButtonElement>('.mn-tab-bar .mn-play-toggle')!.click()
        await new Promise((r) => setTimeout(r, 0))
        expect(api.calls).not.toContain('countIn 1')
        expect(api.calls).toContain('playPause')
        result.destroy()
    })

    it(
        'a plain Play, then a name while the sounds load: no count-in (not a stop); two names while they load: one start',
        async () => {
            // Decision 3: a count-in only from a stop. A Play that waits for its sounds is not one.
            const plain = await drawn()
            plain.h.querySelector<HTMLButtonElement>('.mn-tab-bar .mn-play-toggle')!.click()
            plain.names()[2]!.click()
            await ready(plain.api)
            expect(plain.api.calls).toContain(`tickPosition ${8 * 3840}`)
            expect(plain.api.calls).toContain('playPause')
            expect(plain.api.calls).not.toContain('countIn 1')
            plain.result.destroy()
            // A second name while the first one's sounds load moves the start, never cancels it.
            const twice = await drawn()
            twice.names()[1]!.click()
            twice.names()[2]!.click()
            await ready(twice.api)
            expect(new Set(twice.api.calls.filter((c) => c.startsWith('tickPosition')))).toEqual(
                new Set([`tickPosition ${8 * 3840}`])
            )
            expect(twice.api.calls.slice(-3)).toEqual(['countIn 1', 'playPause', 'countIn 0'])
            twice.result.destroy()
        },
        HEAVY_TIMEOUT
    )

    /** The first Play done and paused: alphaTab's player runs, nothing plays. */
    async function paused(volume?: () => number) {
        const page = await drawn(FOUR, () => {}, volume)
        const playButton = page.h.querySelector<HTMLButtonElement>('.mn-tab-bar .mn-play-toggle')!
        const stopButton = page.h.querySelector<HTMLButtonElement>('.mn-tab-bar .mn-tab-stop')!
        playButton.click()
        await ready(page.api)
        page.api.playerStateChanged.fire({ state: 1 })
        page.api.playerStateChanged.fire({ state: 0 })
        page.api.calls.length = 0
        const state = (playing: boolean, stopped = false) =>
            page.api.playerStateChanged.fire({ state: playing ? 1 : 0, stopped })
        const label = () => playButton.getAttribute('aria-label')
        const press = async (button: HTMLButtonElement) => {
            button.click()
            await new Promise((r) => setTimeout(r, 0))
        }
        return { ...page, playButton, stopButton, state, label, press }
    }

    it(
        "a Pause in a part's count-in: its rest is silent, then the player pauses at the part, and the next Play counts in from there",
        async () => {
            const { api, names, playButton, state, label, press, result } = await paused()
            await press(names()[1]!)
            expect(api.calls).toEqual([
                `tickPosition ${4 * 3840}`,
                'countIn 1',
                'playPause',
                'countIn 0'
            ])
            state(true) // The count-in starts.
            api.calls.length = 0
            await press(playButton) // Pause in it.
            // alphaTab 1.9.0 doesn't end a count-in on a pause: nothing is sent to it but silence.
            expect(api.calls).toEqual(['volume 0'])
            expect(label()).toBe('Play')
            state(true) // The count-in ends: alphaTab plays the part, silenced.
            expect(api.calls).toEqual(['volume 0', 'pause'])
            expect(label()).toBe('Play')
            state(false) // Paused: back to the part's start, the sound back.
            expect(api.calls).toEqual([
                'volume 0',
                'pause',
                `tickPosition ${4 * 3840}`,
                'volume 0.8'
            ])
            expect(label()).toBe('Play')
            api.calls.length = 0
            await press(playButton)
            expect(api.calls).toEqual(['countIn 1', 'playPause', 'countIn 0'])
            result.destroy()
        },
        HEAVY_TIMEOUT
    )

    it('a Pause in the count-in of the Count-in switch does the same', async () => {
        const { h, api, playButton, state, press, result } = await paused()
        h.querySelector<HTMLButtonElement>('.mn-tab-count [data-value="start"]')!.click()
        api.tick = 5 * 3840
        api.calls.length = 0
        await press(playButton)
        expect(api.calls).toEqual(['playPause'])
        state(true)
        await press(playButton)
        state(true)
        state(false)
        expect(api.calls).toEqual([
            'playPause',
            'volume 0',
            'pause',
            `tickPosition ${5 * 3840}`,
            'volume 0.8'
        ])
        result.destroy()
    })

    it("a Stop in a part's count-in: its rest is silent, then the player stops; the next Play follows the switch, with no silent bar", async () => {
        const { api, names, playButton, stopButton, state, label, press, result } = await paused()
        await press(names()[1]!)
        state(true)
        api.calls.length = 0
        await press(stopButton)
        expect(api.calls).toEqual(['volume 0'])
        expect(label()).toBe('Play')
        state(true)
        expect(api.calls).toEqual(['volume 0', 'stop'])
        state(false, true)
        expect(api.calls).toEqual(['volume 0', 'stop', 'volume 0.8'])
        api.calls.length = 0
        await press(playButton)
        // A clean stop: the switch is off, no count-in.
        expect(api.calls).toEqual(['playPause'])
        result.destroy()
    })

    it('Play during the silent rest gives the count-in its sound back; a name there plays its part after it, with no seek during it', async () => {
        const { api, names, playButton, state, label, press, result } = await paused()
        await press(names()[1]!)
        state(true)
        api.calls.length = 0
        await press(playButton)
        await press(playButton)
        expect(api.calls).toEqual(['volume 0', 'volume 0.8'])
        expect(label()).toBe('Pause')
        // A name during a count-in: alphaTab would play every note it skips at once.
        await press(names()[3]!)
        expect(api.calls.filter((c) => c.startsWith('tickPosition'))).toEqual([])
        state(true) // The count-in ends: then the jump.
        expect(api.calls.at(-1)).toBe(`tickPosition ${12 * 3840}`)
        expect(api.calls).not.toContain('pause')
        expect(label()).toBe('Pause')
        // A name after a Pause in the count-in: the part plays after it too.
        state(false)
        await press(names()[0]!)
        state(true)
        api.calls.length = 0
        await press(playButton)
        await press(names()[2]!)
        expect(label()).toBe('Pause')
        state(true)
        expect(api.calls).toEqual(['volume 0', 'volume 0.8', `tickPosition ${8 * 3840}`])
        result.destroy()
    })

    it('a point of the position bar and a speed change during a count-in wait for its end, as a name does', async () => {
        const { h, api, names, track, key, playButton, stopButton, state, press, result } =
            await paused()
        let speed = 1
        Object.defineProperty(api, 'playbackSpeed', {
            get: () => speed,
            set: (v: number) => {
                speed = v
                api.calls.push(`speed ${v}`)
            }
        })
        const faster = h.querySelector<HTMLButtonElement>('.mn-tab-bar .mn-tempo-up')!
        await press(names()[1]!)
        state(true) // The count-in starts.
        api.calls.length = 0
        // A key on the track (the next part, the Chorus) and +1 BPM (of 120): nothing reaches
        // alphaTab, which would play every note it skips at once, or lose the part (a speed
        // change seeks).
        key(track!, 'PageDown')
        faster.click()
        expect(api.calls).toEqual([])
        state(true) // The count-in ends: the speed, then the point.
        expect(api.calls).toEqual([`speed ${121 / 120}`, `tickPosition ${8 * 3840}`])
        // Paused in a count-in, then a point: the player pauses there, and the next Play counts
        // in from there.
        state(false)
        await press(names()[1]!)
        state(true)
        await press(playButton)
        api.calls.length = 0
        key(track!, 'PageDown')
        expect(api.calls.filter((c) => c.startsWith('tickPosition'))).toEqual([])
        state(true)
        expect(api.calls).toEqual(['pause'])
        state(false)
        expect(api.calls).toEqual(['pause', `tickPosition ${8 * 3840}`, 'volume 0.8'])
        api.calls.length = 0
        await press(playButton)
        expect(api.calls).toEqual(['countIn 1', 'playPause', 'countIn 0'])
        // Stopped in a count-in, then a point: it stops, then goes there; the next Play has no
        // count-in (a clean stop).
        state(true)
        state(true)
        state(false)
        await press(names()[1]!)
        state(true)
        await press(stopButton)
        key(track!, 'End')
        api.calls.length = 0
        state(true)
        expect(api.calls).toEqual(['stop'])
        state(false, true)
        expect(api.calls).toEqual(['stop', `tickPosition ${15 * 3840}`, 'volume 0.8'])
        api.calls.length = 0
        await press(playButton)
        expect(api.calls).toEqual(['playPause'])
        result.destroy()
    })

    it("Loop or Metronome during a count-in leave its clicks heard: the metronome's volume waits for its end", async () => {
        // The count-in plays on the metronome's channel: alphaTab's `metronomeVolume` sets that
        // channel's volume at once, so 0 (the metronome off) silenced the rest of the count-in.
        const { h, api, names, state, press, result } = await paused()
        const set: number[] = []
        Object.defineProperty(api, 'metronomeVolume', {
            get: () => set.at(-1) ?? 0,
            set: (v: number) => set.push(v)
        })
        const button = (cls: string) => h.querySelector<HTMLButtonElement>(`.mn-tab-bar ${cls}`)!
        await press(names()[1]!)
        state(true) // The count-in starts.
        button('.mn-tab-loop').click()
        button('.mn-tab-click').click()
        button('.mn-tab-click').click()
        button('.mn-tab-loop').click()
        expect(set).toEqual([])
        state(true) // Its end: the metronome as set (off).
        expect(set).toEqual([0])
        // While the music plays, at once.
        button('.mn-tab-click').click()
        expect(set).toEqual([0, 1])
        result.destroy()
    })

    it('a Stop in a count-in forgets a point chosen before it; a point after it, then Play, plays from the point', async () => {
        const { api, names, track, key, playButton, stopButton, state, press, result } =
            await paused()
        await press(names()[1]!)
        state(true)
        // A point (the Chorus), then Stop: the stop goes where stops go, not to the point.
        key(track!, 'PageDown')
        await press(stopButton)
        api.calls.length = 0
        state(true)
        state(false, true)
        expect(api.calls).toEqual(['stop', 'volume 0.8'])
        // Stop, then a point, then Play, all in one count-in: the music starts at the point.
        await press(names()[1]!)
        state(true)
        await press(stopButton)
        key(track!, 'PageDown')
        await press(playButton)
        api.calls.length = 0
        state(true)
        // From the Chorus shown, the next part: the Solo.
        expect(api.calls).toEqual([`tickPosition ${12 * 3840}`])
        result.destroy()
    })

    it(
        'while a Pause of a count-in settles: Play twice or Play then Stop stays paused; a name there counts in from it',
        async () => {
            const { api, names, playButton, stopButton, state, press, result } = await paused()
            /** A name's count-in, paused in it, and its end: the pause settles. */
            const settling = async (i = 1) => {
                await press(names()[i]!)
                state(true)
                await press(playButton)
                state(true)
                api.calls.length = 0
            }
            const tick = () => new Promise((r) => setTimeout(r, 0))
            await settling()
            await press(playButton)
            await press(playButton)
            state(false)
            await tick()
            expect(api.calls).toEqual([`tickPosition ${4 * 3840}`, 'volume 0.8'])
            await settling()
            await press(playButton)
            await press(stopButton)
            state(false)
            await tick()
            expect(api.calls).toEqual([`tickPosition ${4 * 3840}`, 'volume 0.8'])
            // A name while it settles: it pauses there, then plays it with a count-in (that
            // count-in never ended).
            await settling()
            names()[3]!.click()
            state(false)
            await new Promise((r) => setTimeout(r, 0))
            expect(api.calls).toEqual([
                `tickPosition ${12 * 3840}`,
                'volume 0.8',
                'countIn 1',
                'playPause',
                'countIn 0'
            ])
            result.destroy()
        },
        HEAVY_TIMEOUT
    )

    it("a point while a count-in's Pause settles: it pauses there, not where that count-in began", async () => {
        const { api, names, track, key, playButton, state, press, result } = await paused()
        await press(names()[1]!)
        state(true)
        await press(playButton)
        state(true)
        api.calls.length = 0
        // alphaTab pauses on its cursor's beat, then the music goes back: to the point now.
        key(track!, 'PageDown')
        expect(api.calls).toEqual([])
        state(false)
        expect(api.calls).toEqual([`tickPosition ${8 * 3840}`, 'volume 0.8'])
        result.destroy()
    })

    it("a point while a count-in's Stop settles goes there at once: nothing waits after a stop", async () => {
        const { api, names, track, key, stopButton, state, press, result } = await paused()
        await press(names()[1]!)
        state(true)
        await press(stopButton)
        state(true)
        api.calls.length = 0
        key(track!, 'PageDown')
        expect(api.calls).toEqual([`tickPosition ${8 * 3840}`])
        state(false, true)
        expect(api.calls).toEqual([`tickPosition ${8 * 3840}`, 'volume 0.8'])
        result.destroy()
    })

    it('an alphaTab with no second Playing state: the count-in ends when the music moves', async () => {
        const { api, names, track, key, state, press, result } = await paused()
        await press(names()[1]!)
        state(true)
        key(track!, 'PageDown')
        api.calls.length = 0
        api.playerPositionChanged.fire({
            currentTime: 8010,
            endTime: 32000,
            currentTick: 4 * 3840 + 18,
            isSeek: false
        })
        expect(api.calls).toEqual([`tickPosition ${8 * 3840}`])
        result.destroy()
    })

    it('Play while it plays with the Count-in switch on pauses: no count-in is waited for, a point then goes there at once', async () => {
        const { h, api, track, key, playButton, state, press, result } = await paused()
        h.querySelector<HTMLButtonElement>('.mn-tab-count [data-value="start"]')!.click()
        await press(playButton)
        state(true)
        state(true) // Its count-in ended: the music plays.
        await press(playButton)
        state(false)
        api.calls.length = 0
        key(track!, 'PageDown')
        expect(api.calls).toEqual([`tickPosition ${4 * 3840}`])
        expect(playButton.getAttribute('aria-label')).toBe('Play')
        result.destroy()
    })

    it("the app's volume changed during a count-in's silent rest waits for its end", async () => {
        let level = 0.5
        const { api, names, playButton, state, press, result } = await paused(() => level)
        await press(names()[1]!)
        state(true)
        api.calls.length = 0
        await press(playButton)
        level = 0.3
        volumeChanged()
        expect(api.calls).toEqual(['volume 0'])
        state(true)
        state(false)
        expect(api.calls).toEqual(['volume 0', 'pause', `tickPosition ${4 * 3840}`, 'volume 0.3'])
        result.destroy()
    })

    it('draws a score whose parts do not cover the song, with its message under the position bar', async () => {
        const {
            h,
            ready: done,
            result
        } = await drawn(song('', '', '\\section "Verse 1"', '', '', '', '', ''))
        expect(done.ok).toBe(true)
        expect(h.querySelector('.mn-tab-position .mn-tab-parts-note')!.textContent).toBe(
            'The parts do not cover the song: "Verse 1" starts at bar 3. Add a \\section at bar 1.'
        )
        expect(h.querySelector('.mn-tab-surface')).not.toBeNull()
        result.destroy()
    })

    it("fails soft when alphaTab's shape differs: no section, a section that throws", async () => {
        const noSection = await drawn(FOUR, (api) => {
            api.scoreLoaded.on((score) => {
                for (const bar of (score as alphaTab.model.Score).masterBars)
                    delete (bar as { section?: unknown }).section
            })
        })
        expect(noSection.ready.ok).toBe(true)
        expect(noSection.h.querySelector('.mn-tab-part-names') === null).toBe(true)
        // The position bar alone (16 bars).
        expect(noSection.h.querySelector('.mn-tab-position') === null).toBe(false)
        noSection.result.destroy()
        const throwing = await drawn(FOUR, (api) => {
            api.scoreLoaded.on((score) => {
                for (const bar of (score as alphaTab.model.Score).masterBars)
                    Object.defineProperty(bar, 'section', {
                        get() {
                            throw new Error('another alphaTab')
                        }
                    })
            })
        })
        expect(throwing.ready.ok).toBe(true)
        // As in 0.28.0: no position bar, the time on the bar.
        expect(throwing.h.querySelector('.mn-tab-position') === null).toBe(true)
        expect(throwing.text('.mn-tab-bar .mn-tab-time')).toBe('0:00 / 0:32')
        throwing.result.destroy()
        // Only a later bar's section throws: the position bar has found a part already, the parts
        // throw: the position bar alone.
        const later = await drawn(FOUR, (api) => {
            api.scoreLoaded.on((score) => {
                Object.defineProperty((score as alphaTab.model.Score).masterBars[5]!, 'section', {
                    get() {
                        throw new Error('another alphaTab')
                    }
                })
            })
        })
        expect(later.ready.ok).toBe(true)
        expect(later.h.querySelector('.mn-tab-position') === null).toBe(false)
        expect(later.h.querySelector('.mn-tab-part-names') === null).toBe(true)
        later.result.destroy()
    })

    it('in full screen, Space on the Parts button or in its list is theirs, not Play', async () => {
        const { h, result } = await drawn()
        h.querySelector<HTMLButtonElement>('.mn-tab-bar .mn-tab-full')!.click()
        expect(result.el.classList.contains('mn-fullscreen')).toBe(true)
        const button = h.querySelector<HTMLButtonElement>('.mn-tab-parts-button')!
        const space = (el: HTMLElement) => {
            const event = new KeyboardEvent('keydown', {
                key: ' ',
                bubbles: true,
                cancelable: true
            })
            el.dispatchEvent(event)
            return event.defaultPrevented
        }
        // Elsewhere Space is Play's.
        expect(space(h.querySelector<HTMLElement>('.mn-tab-surface')!)).toBe(true)
        expect(space(button)).toBe(false)
        button.click()
        expect(space(h.querySelector<HTMLElement>('.mn-tab-parts-list button')!)).toBe(false)
        result.destroy()
    })

    it('closePanels() closes the list; a destroy with the list open leaves nothing listening', async () => {
        const watch = listeners(document)
        const { h, result } = await drawn()
        const button = h.querySelector<HTMLButtonElement>('.mn-tab-parts-button')!
        const list = h.querySelector<HTMLElement>('.mn-tab-parts-list')!
        button.click()
        expect(list.hidden).toBe(false)
        result.closePanels()
        expect(list.hidden).toBe(true)
        button.click()
        result.destroy()
        expect(watch.now()).toEqual([])
        watch.stop()
    })

    it(
        'a note full of tabs with parts costs nothing until one plays: no timer, frame or observer',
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
            expect(document.querySelectorAll('.mn-tab-part-names').length).toBeGreaterThanOrEqual(
                12
            )
            expect(made).toEqual([])
            for (const result of results) result.destroy()
        },
        HEAVY_TIMEOUT
    )
})

describe('the alphaTab the library is built with (#99)', () => {
    it('still reads the count-in as it starts, and names a part with a marker as "[A] text"', () => {
        // A name counts in by setting the count-in just around its Play: alphaTab reads it when
        // the player starts (from a stop only), never later. A part with both values is named as
        // alphaTab draws it. When this fails after an alphaTab update, read `AlphaSynth.play` and
        // the section glyph again.
        const core = readFileSync(
            new URL(
                '../../node_modules/@coderline/alphatab/dist/alphaTab.core.mjs',
                import.meta.url
            ),
            'utf8'
        )
        expect(core).toMatch(
            /play\(\) \{\n\t\tif \(this\.state !== 0 \|\| !this\._isMidiLoaded\) return false;[^}]*if \(this\._countInVolume > 0\) \{[^}]*this\.sequencer\.startCountIn\(\);/
        )
        expect(core).toContain(
            '!beat.voice.bar.masterBar.section.marker ? beat.voice.bar.masterBar.section.text : `[${beat.voice.bar.masterBar.section.marker}] ${beat.voice.bar.masterBar.section.text}`'
        )
    })

    it('still keeps a count-in through a pause or a stop, and skips notes on a seek during one', () => {
        // Why a Pause, a Stop or a name during a count-in waits for its end (`playerBar`). When
        // this fails after an alphaTab update, measure again: Pause, Stop and a name during a
        // count-in, then Play; if alphaTab ends the count-in itself now, the wait can go.
        const core = readFileSync(
            new URL(
                '../../node_modules/@coderline/alphatab/dist/alphaTab.core.mjs',
                import.meta.url
            ),
            'utf8'
        )
        /** The body of the method that starts with `head`. */
        const body = (head: string) => {
            const at = core.indexOf(head)
            expect(at).toBeGreaterThan(-1)
            return core.slice(at, core.indexOf('\n\t}\n', at))
        }
        // A pause leaves the count-in and the samples it waits for (the next Play hangs).
        const pause = body(
            'pause() {\n\t\tif (this.state === 0 || !this._isMidiLoaded) return;\n\t\tLogger.debug("AlphaSynth", "Pausing playback");'
        )
        expect(pause).not.toContain('resetCountIn')
        expect(pause).not.toContain('_notPlayedSamples')
        // A stop leaves the count-in (the next Play without one plays a silent bar).
        const stop = body(
            'stop() {\n\t\tif (!this._isMidiLoaded) return;\n\t\tLogger.debug("AlphaSynth", "Stopping playback");'
        )
        expect(stop).not.toContain('resetCountIn')
        // Only its end leaves it, with a second Playing state: the bar waits for that one.
        expect(core).toContain(
            'if (this.sequencer.isPlayingCountIn) {\n\t\t\t\t\tLogger.debug("AlphaSynth", "Finished playback (count-in)");\n\t\t\t\t\tthis.sequencer.resetCountIn();\n\t\t\t\t\tthis.timePosition = this.sequencer.currentTime;\n\t\t\t\t\tthis._playInternal();'
        )
        // A seek during a count-in moves the time but plays none of the notes it passes: they
        // all sound at once when the music starts.
        expect(body('_mainSilentProcess(milliseconds) {')).toContain(
            'if (this.isPlayingMain) {\n\t\t\twhile (this._mainState.currentTime < finalTime)'
        )
        // A pause seeks to the start of the cursor's beat: the bar's own seek comes after it.
        expect(body('_onPlayerStateChanged(e) {')).toContain('if (!e.stopped && e.state === 0) {')
    })
})
