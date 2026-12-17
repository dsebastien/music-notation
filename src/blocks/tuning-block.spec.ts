/**
 * Tunings in blocks (#188): a fretboard with only a tuning draws and plays its open strings,
 * titled with the name found from its notes, and refuses the keys that need notes; `caption:
 * tuning`, in the block's naming; near names in the message; and
 * one tuning of each family (and 7 and 8 strings) through voicings, playback, capo, note names and
 * fingering words.
 */
import { afterEach, describe, expect, it } from 'bun:test'
import { renderBlock } from '../render/render-block.js'
import { parseTuning, tuningNames } from '../fretboard/tuning.js'
import type { NoteEvent, NotePlayer } from '../playback/player.js'
import { chromaOf } from '../theory/pitch.js'

const host = () => document.body.appendChild(document.createElement('div'))
const svgOf = (el: Element) => el.querySelector('svg')!
const pitchesOf = (el: Element) =>
    (svgOf(el).getAttribute('data-mn-pitches') ?? '').split(' ').filter(Boolean).map(Number)
const sorted = (list: readonly number[]) => [...new Set(list)].sort((a, b) => a - b)
const error = (el: Element) => el.querySelector('.mn-error-message')?.textContent ?? null

afterEach(() => {
    document.body.innerHTML = ''
})

describe('a fretboard with only a tuning', () => {
    it('is titled with the name found from its notes', () => {
        const { el } = renderBlock('fretboard', 'tuning: C2 G2 D3 A3 E4 G4', host())
        expect(error(el)).toBeNull()
        expect(svgOf(el).querySelector('.mn-title')?.textContent).toBe('New standard')
    })

    it('is titled with the name written, in the language of the block', () => {
        const { el } = renderBlock('fretboard', 'tuning: cross-note D', host())
        expect(svgOf(el).querySelector('.mn-title')?.textContent).toBe('Open D minor')
        const { el: fr } = renderBlock('fretboard', 'tuning: open g', host(), { language: 'fr' })
        expect(svgOf(fr).querySelector('.mn-title')?.textContent).toBe('Open de sol')
    })

    it('is titled with its notes when no name has them, or with the title written', () => {
        const { el } = renderBlock('fretboard', 'tuning: D2 A2 D3 G3 B3 F4', host())
        expect(svgOf(el).querySelector('.mn-title')?.textContent).toBe('D A D G B F')
        const { el: titled } = renderBlock('fretboard', 'tuning: drop d\ntitle: Mine', host())
        expect(svgOf(titled).querySelector('.mn-title')?.textContent).toBe('Mine')
    })

    it('draws a dot on each open string and nothing on the frets', () => {
        const { el } = renderBlock('fretboard', 'tuning: gsus4', host())
        const dots = [...el.querySelectorAll('.mn-dot')]
        expect(dots.map((d) => d.getAttribute('data-mn-fret'))).toEqual(Array<string>(6).fill('0'))
        expect(dots.map((d) => Number(d.getAttribute('data-midi'))).sort()).toEqual(
            [...parseTuning('gsus4')!].sort()
        )
        expect(svgOf(el).getAttribute('data-mn-frets')).toBe('0-4')
        expect(pitchesOf(el)).toEqual(sorted(parseTuning('gsus4')!))
    })

    it('labels each dot with its note as the tuning writes it', () => {
        const { el } = renderBlock('fretboard', 'tuning: drop bb', host())
        expect(
            [...el.querySelectorAll('.mn-dot')].map((d) => d.getAttribute('data-mn-note'))
        ).toEqual(['C', 'G', 'Eb', 'Bb', 'F', 'Bb'])
    })

    it('draws 7 and 8 strings, and four', () => {
        for (const [tuning, count] of [
            ['7 strings', 7],
            ['8 strings', 8],
            ['baritone ukulele', 4],
            ['ukulele', 4]
        ] as const) {
            const { el } = renderBlock('fretboard', `tuning: ${tuning}`, host())
            expect([tuning, error(el)]).toEqual([tuning, null])
            expect(el.querySelectorAll('.mn-dot')).toHaveLength(count)
            expect(pitchesOf(el)).toEqual(sorted(parseTuning(tuning)!))
        }
    })

    it('takes a capo and frets', () => {
        const { el } = renderBlock('fretboard', 'tuning: open d\ncapo: 2', host())
        expect(pitchesOf(el)).toEqual(sorted(parseTuning('open d')!.map((p) => p + 2)))
        const { el: nut } = renderBlock(
            'fretboard',
            'tuning: open d\ncapo: 2\nfrets-from: nut\nfrets: 2-6',
            host()
        )
        expect(
            [...nut.querySelectorAll('.mn-dot')].map((d) => d.getAttribute('data-mn-fret'))
        ).toEqual(Array<string>(6).fill('2'))
        const { el: wide } = renderBlock('fretboard', 'tuning: open d\nfrets: 0-12', host())
        expect(wide.querySelectorAll('.mn-dot')).toHaveLength(6)
    })

    it('plays its open strings, low to high', () => {
        const events: NoteEvent[][] = []
        const player: NotePlayer = {
            play(list) {
                events.push(list)
                return { stop() {} }
            }
        }
        const { el } = renderBlock('fretboard', 'tuning: open d minor', host(), {
            play: { player }
        })
        el.querySelector('.mn-playable')!.dispatchEvent(new Event('click', { bubbles: true }))
        expect(events).toHaveLength(1)
        // One after the other from the lowest string up (and back down), to tune by ear.
        const heard = events[0]!.map((e) => e.midi)
        expect(heard.slice(0, 6)).toEqual([38, 45, 50, 53, 57, 62])
        expect(new Set(heard)).toEqual(new Set(parseTuning('open d minor')))
        const starts = events[0]!.slice(0, 6).map((e) => e.time)
        expect(new Set(starts).size).toBe(6)
    })
})

describe('a fretboard with only a tuning and a key it does not use', () => {
    // Before the open-strings view, each of these said to add notes: none may draw instead.
    const keys = [
        'exercise: up-down',
        'highlight: D',
        'strings: 1-3',
        'intervals: 1 3 5',
        'degrees: 1 3 5',
        'mode: dorian',
        'labels: intervals',
        'labels: degrees',
        'position: 1',
        'shape: E',
        'numbering: 1',
        'rhythm: 8ths',
        'tempo: 80',
        'key: G'
    ]

    for (const line of keys) {
        it(`says to add notes: ${line}`, () => {
            const { el, ok } = renderBlock('fretboard', `tuning: drop d\n${line}`, host())
            expect(ok).toBe(false)
            expect(el.querySelector('svg')).toBeNull()
            const key = line.startsWith('labels') ? line : line.split(':')[0]!
            expect(error(el)).toBe(
                `fretboard: ${key} needs notes: add "scale:", "chord:" or "notes:" (a fretboard with only a tuning draws its open strings)`
            )
            const { el: fr } = renderBlock('fretboard', `tuning: drop d\n${line}`, host(), {
                language: 'fr'
            })
            expect(error(fr)).toContain(`${key} demande des notes : ajoutez "scale:"`)
        })
    }

    it('draws with the keys it uses', () => {
        for (const line of [
            'title: Mine',
            'capo: 2',
            'frets: 0-7',
            'capo: 2\nfrets-from: nut',
            'labels: notes',
            'labels: none',
            'orientation: vertical',
            'hand: left',
            'caption: tuning'
        ]) {
            const { el } = renderBlock('fretboard', `tuning: drop d\n${line}`, host())
            expect([line, error(el)]).toEqual([line, null])
            expect(el.querySelectorAll('.mn-dot')).toHaveLength(6)
        }
    })

    it('says where the frets start when they leave out the open strings', () => {
        const { el } = renderBlock('fretboard', 'tuning: drop d\nfrets: 3-7', host())
        expect(el.querySelector('svg')).toBeNull()
        expect(error(el)).toBe(
            'fretboard: frets: a fretboard with only a tuning draws its open strings at fret 0: start the frets there, e.g. frets: 0-7'
        )
        const { el: nut } = renderBlock(
            'fretboard',
            'tuning: drop d\ncapo: 2\nfrets-from: nut\nfrets: 4-7',
            host()
        )
        expect(error(nut)).toContain('at fret 2: start the frets there, e.g. frets: 2-7')
    })

    it('still draws these keys with notes', () => {
        const { el } = renderBlock(
            'fretboard',
            'scale: A minor pentatonic\nposition: 1\nexercise: up-down\nstrings: 1-6\ntuning: drop d',
            host()
        )
        expect(error(el)).toBeNull()
    })
})

describe('caption: tuning', () => {
    it('says what to change from standard under the diagram', () => {
        const { el } = renderBlock('fretboard', 'tuning: new standard\ncaption: tuning', host())
        expect(el.querySelector('figcaption.mn-tuning')?.textContent).toBe(
            'Start from Standard. The low E string down 4 half steps to C, the A string down 2 half steps to G, the G string up 2 half steps to A, the B string up 5 half steps to E, the high E string up 3 half steps to G; the D string stays.'
        )
    })

    it('works on a fretboard with notes, with the formula too', () => {
        const { el } = renderBlock(
            'fretboard',
            'scale: D major\ntuning: drop d\ncaption: formula, tuning',
            host()
        )
        const parts = [...el.querySelectorAll('figcaption.mn-captions > span')]
        expect(parts.map((p) => p.className)).toEqual(['mn-formula', 'mn-tuning'])
        expect(parts[1]!.textContent).toContain('The low E string down 2 half steps to D')
    })

    it('is in the language of the block', () => {
        const { el } = renderBlock('fretboard', 'tuning: drop d\ncaption: tuning', host(), {
            language: 'fr'
        })
        expect(el.querySelector('figcaption.mn-tuning')?.textContent).toContain(
            'La corde E grave descend de 2 demi-tons, en D'
        )
    })

    it('follows the naming of the block, as the dots do', () => {
        const { el } = renderBlock(
            'fretboard',
            'tuning: open g\ncaption: tuning\nnaming: solfege',
            host(),
            { language: 'fr' }
        )
        expect(el.querySelector('figcaption.mn-tuning')?.textContent).toBe(
            'Accordage de départ : Standard. La corde Mi grave descend de 2 demi-tons, en Ré, la corde La descend de 2 demi-tons, en Sol, la corde Mi aiguë descend de 2 demi-tons, en Ré ; la corde Ré, la corde Sol et la corde Si ne changent pas.'
        )
        const { el: en } = renderBlock(
            'fretboard',
            'scale: G major\ntuning: drop d\ncaption: tuning\nnaming: solfege',
            host()
        )
        expect(en.querySelector('figcaption.mn-tuning')?.textContent).toContain(
            'The low Mi string down 2 half steps to Ré;'
        )
        const { el: german } = renderBlock(
            'fretboard',
            'tuning: half step down\ncaption: tuning',
            host(),
            { naming: 'german' }
        )
        expect(german.querySelector('figcaption.mn-tuning')?.textContent).toContain(
            'the H string down a half step to B'
        )
    })

    it('is the only caption of a fretboard with only a tuning', () => {
        const { el } = renderBlock('fretboard', 'tuning: drop d\ncaption: formula', host())
        expect(el.querySelector('svg')).toBeNull()
        expect(error(el)).toBe(
            'fretboard: caption: formula needs notes: add "scale:", "chord:" or "notes:", or use caption: tuning (a fretboard with only a tuning has no chord or scale)'
        )
        const { el: both } = renderBlock(
            'fretboard',
            'tuning: drop d\ncaption: formula, tuning',
            host()
        )
        expect(error(both)).toContain('caption: formula needs notes')
        const { el: fingering } = renderBlock(
            'fretboard',
            'tuning: drop d\ncaption: fingering',
            host()
        )
        expect(error(fingering)).toBe(
            'fretboard: caption: fingering is for chord blocks: use tuning or none here'
        )
        const { el: odd } = renderBlock('fretboard', 'tuning: drop d\ncaption: words', host())
        expect(error(odd)).toBe(
            'fretboard: caption: a fretboard with only a tuning takes tuning (what to change from standard) or none, got "words"'
        )
        const { el: fr } = renderBlock('fretboard', 'tuning: drop d\ncaption: fingering', host(), {
            language: 'fr'
        })
        expect(error(fr)).toContain('utilisez tuning ou none ici')
    })

    it('lists tuning among the choices where a block takes it', () => {
        const { el } = renderBlock('fretboard', 'scale: C major\ncaption: fingering', host())
        expect(error(el)).toBe(
            'fretboard: caption: fingering is for chord blocks: use formula, tuning or none here'
        )
        const { el: fr } = renderBlock('fretboard', 'scale: C major\ncaption: fingering', host(), {
            language: 'fr'
        })
        expect(error(fr)).toContain('utilisez formula, tuning ou none ici')
        const { el: keyboard } = renderBlock('keyboard', 'C major\ncaption: fingering', host())
        expect(error(keyboard)).toBe(
            'keyboard: caption: fingering is for chord blocks: use formula or none here'
        )
    })

    it('is for fretboards only', () => {
        const { el } = renderBlock('keyboard', 'C major\ncaption: tuning', host())
        expect(error(el)).toContain('caption: use formula (notes and intervals) or none')
        const { el: chord } = renderBlock('chord', 'C x32010\ncaption: tuning', host())
        expect(error(chord)).toContain('caption: use fingering')
        const { el: bad } = renderBlock('fretboard', 'tuning: drop d\ncaption: tunings', host())
        expect(error(bad)).toContain('tuning (what to change from standard)')
    })
})

describe('a tuning that does not read', () => {
    it('names the nearest ones in every block that takes a tuning, and never throws', () => {
        const blocks: [string, string][] = [
            ['fretboard', 'tuning: opne d'],
            ['fretboard', 'scale: C major\ntuning: opne d'],
            ['chord', 'C x32010\ntuning: opne d'],
            ['chord', 'C\nvoicings: 3\ntuning: opne d'],
            ['strum', 'tuning: opne d\nD D U U D U'],
            ['picking', "tuning: opne d\np i m a p' i m a"],
            ['progression', 'C G Am F\ntuning: opne d']
        ]
        for (const [language, source] of blocks) {
            let message: string | null = null
            expect(() => {
                message = error(renderBlock(language as 'chord', source, host()).el)
            }).not.toThrow()
            expect(`${language}: ${String(message)}`).toContain('Did you mean Open D?')
        }
    })
})

/** One tuning of each family, and 7 and 8 strings. */
const FAMILIES: [string, string][] = [
    ['drop', 'drop c#'],
    ['open', 'open d minor'],
    ['modal', 'gsus4'],
    ['lowered', 'c standard'],
    ['regular', 'all fourths'],
    ['other', 'nashville'],
    ['7 strings', '7 strings'],
    ['8 strings', '8 strings']
]

describe('one tuning of each family, and 7 and 8 strings', () => {
    for (const [family, name] of FAMILIES) {
        const tuning = parseTuning(name)!
        const count = tuning.length
        const open = '0'.repeat(count)

        it(`${family}: plays its open strings, a capo higher with a capo`, () => {
            const { el } = renderBlock('chord', `frets: ${open}\ntuning: ${name}`, host())
            expect(error(el)).toBeNull()
            // The sounding strings, low string first.
            expect(pitchesOf(el)).toEqual(tuning)
            const { el: capo } = renderBlock(
                'chord',
                `frets: ${open}\ntuning: ${name}\ncapo: 3`,
                host()
            )
            expect(pitchesOf(capo)).toEqual(tuning.map((p) => p + 3))
        })

        it(`${family}: finds playable voicings of a chord`, () => {
            const { el } = renderBlock('chord', `G\nvoicings: 2\ntuning: ${name}`, host())
            expect([name, error(el)]).toEqual([name, null])
            const diagrams = [...el.querySelectorAll('svg[data-mn-pitches]')]
            expect(diagrams.length).toBeGreaterThan(0)
            for (const svg of diagrams) {
                const chromas = (svg.getAttribute('data-mn-pitches') ?? '')
                    .split(' ')
                    .map((p) => Number(p) % 12)
                // G B D only.
                expect(chromas.every((c) => [7, 11, 2].includes(c))).toBe(true)
                expect(new Set(chromas)).toEqual(new Set([7, 11, 2]))
            }
        })

        it(`${family}: names the strings by their notes`, () => {
            const { el } = renderBlock('fretboard', `scale: G major\ntuning: ${name}`, host())
            const names = [...el.querySelectorAll('.mn-string-name')].map((n) =>
                chromaOf(n.textContent ?? '')
            )
            // Drawn from the highest string.
            expect(names).toEqual(tuning.map((p) => p % 12).reverse())
        })

        it(`${family}: says the fingering with the strings as the tuning writes them`, () => {
            const frets = `2${'0'.repeat(count - 1)}`
            const { el } = renderBlock(
                'chord',
                `frets: ${frets}\ntuning: ${name}\ncaption: fingering`,
                host()
            )
            const words = el.querySelector('.mn-fingering')?.textContent ?? ''
            const low = tuningNames(name)![0]!
            expect(words).toContain(low)
            expect(words).toContain('2nd fret')
        })
    }
})
