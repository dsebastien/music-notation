import { describe, expect, it, setDefaultTimeout, spyOn } from 'bun:test'
import { expectLinear, expectWork, HEAVY_TIMEOUT, LINEAR_TIMEOUT } from '../test-setup.js'
import { renderBlock } from '../render/render-block.js'
import { parseChord } from '../theory/chord-symbol.js'
import * as chordName from '../theory/chord-name.js'
import { parseChordName, readChord } from '../theory/chord-name.js'
import { detectChordFromFrets, detectChordFromPitches } from '../theory/detect.js'
import { blockFromProperties, instrumentOf, DEFAULT_PROPERTY_NAMES } from './properties.js'
import { lookupGuitarVoicing } from '../voicings/index.js'
import { chordNoteSet, labelOf, scaleNoteSet } from '../theory/note-set.js'
import { accessibleName } from '../render/dom.js'

// Rows of diagrams, most of them the first ones drawn: no test here waits.
setDefaultTimeout(HEAVY_TIMEOUT)

const host = () => document.createElement('div')
const titles = (h: HTMLElement) => [...h.querySelectorAll('.mn-title')].map((t) => t.textContent)

describe('chord names in words', () => {
    it('round-trips every name the parser writes', () => {
        for (const symbol of [
            'A',
            'Am',
            'F#m7',
            'Bb7',
            'C/G',
            'E5',
            'Dsus4',
            'Csus2',
            'Cmaj7',
            'Cmaj9',
            'Cdim',
            'Cdim7',
            'Cm7b5',
            'Caug',
            'Cadd9',
            'C6/9',
            'CmMaj7',
            'C6',
            'C9',
            'C11',
            'C13',
            'G7sus4',
            'Cm6',
            'Cm9',
            'F##dim',
            'Ebbm7/Bbb'
        ]) {
            expect(parseChordName(parseChord(symbol)!.name)?.symbol).toBe(symbol)
        }
    })

    it('reads words in any case, with symbols or words for accidentals', () => {
        expect(readChord('a minor')?.symbol).toBe('Am')
        expect(readChord('e flat major 7')?.symbol).toBe('Ebmaj7')
        expect(readChord('F# minor')?.symbol).toBe('F#m')
        expect(readChord('E 5')?.symbol).toBe('E5')
        expect(readChord('G Dominant 7')?.symbol).toBe('G7')
        expect(readChord('A Majr')).toBeNull()
    })

    it('draws a chord written in words, titled as written', () => {
        const h = host()
        expect(renderBlock('chord', 'A Major x02220 x01230', h).ok).toBe(true)
        expect(titles(h)).toEqual(['A Major'])
        expect(h.querySelectorAll('.mn-root')).toHaveLength(2)
        expect(renderBlock('chord', 'F Sharp Minor', h, { voicings: lookupGuitarVoicing }).ok).toBe(
            true
        )
        expect(renderBlock('chord', 'name: C Major over G\ninstrument: piano', h).ok).toBe(true)
    })

    it('suggests what to write for a chord it does not recognize', () => {
        expect(
            renderBlock('chord', 'A Majr', host(), { voicings: lookupGuitarVoicing }).error
        ).toBe(`Didn't recognize "A Majr": try A, Am, A7 or A Major`)
    })

    it('still draws an unknown symbol given frets, without root marks', () => {
        const h = host()
        expect(renderBlock('chord', 'Mystery x02220', h).ok).toBe(true)
        expect(titles(h)).toEqual(['Mystery'])
        expect(h.querySelectorAll('.mn-root')).toHaveLength(0)
    })
})

describe('positions inside frets (review of #34)', () => {
    it('says so when a position does not fit in the frets given', () => {
        const result = renderBlock(
            'fretboard',
            'E minor pentatonic\nposition: 1\nfrets: 6-9',
            host()
        )
        expect(result.ok).toBe(false)
        expect(result.error).toContain("doesn't fit in frets 6-9")
    })
})

describe('root: in chord blocks (#56) and hand positions (#57)', () => {
    it('says that root: is for note lists', () => {
        const result = renderBlock('chord', 'C\ninstrument: piano\nroot: E', host())
        expect(result.ok).toBe(false)
        expect(result.error).toContain('root only applies to lists of notes')
        // An empty root: line is no root.
        expect(renderBlock('chord', 'C\ninstrument: piano\nroot:', host()).ok).toBe(true)
    })

    it('does not name a stepwise run of five notes or more as a chord', () => {
        expect(detectChordFromPitches([60, 62, 64, 65, 67])).toBeNull()
        // An octave of the lowest note on top is still a hand position.
        expect(detectChordFromPitches([60, 62, 64, 65, 67, 72])).toBeNull()
        // Four-note jazz clusters (7-1-9-3) keep their names.
        expect(detectChordFromPitches([59, 60, 62, 64])).not.toBeNull()
        expect(detectChordFromPitches([65, 67, 69, 71])).not.toBeNull()
        const h = host()
        renderBlock('chord', 'pitches: C4 D4 E4 F4 G4\nfingering: 1 2 3 4 5', h)
        expect(titles(h)).toEqual([])
        expect(h.querySelectorAll('.mn-root')).toHaveLength(0)
        // Chords with a step in them still read: C D E G is Cadd9, C D G a sus2.
        expect(detectChordFromPitches([60, 62, 64, 67])?.symbol).toBe('Cadd9')
        expect(detectChordFromPitches([60, 62, 67])?.symbol).toBe('Csus2')
    })
})

describe('chord-sheet spellings (#40)', () => {
    it('reads alterations in parentheses like the same symbol without them', () => {
        expect(parseChord('C7(b9)')?.name).toBe('C 7b9')
        expect(parseChord('Cm7(b5)')?.name).toBe('C Minor 7 flat 5')
        expect(parseChord('C(add9)')?.name).toBe('C Add9')
        expect(parseChord('F#7(b9)/A#')?.bass).toBe('A#')
    })

    it('names the other spellings so that their names read back', () => {
        for (const [symbol, back] of [
            ['C-5', 'CMb5'],
            ['C(b5)', 'CMb5'],
            ['Cm6/9', 'Cm6/9'],
            ['Cm6add9', 'Cm6/9'],
            ['Cmaj9(#11)', 'Cmaj9#11'],
            ['Csus2sus4', 'Csus2sus4']
        ] as const) {
            expect(readChord(parseChord(symbol)!.name)?.symbol).toBe(back)
        }
    })

    it('keeps the root when the group starts with an accidental (review of #40)', () => {
        expect(chordNoteSet('C(#5)')?.members.map((m) => m.name)).toEqual(['C', 'E', 'G#'])
        expect(parseChord('C(#5)')?.name).toBe('C Augmented')
        // Not a chord tonal knows on its own: no chord, rather than a C-flat 9.
        expect(parseChord('C(b9)')).toBeNull()
        expect(chordNoteSet('C(b9)')).toBeNull()
    })

    it('reads only whole groups in parentheses (review of #40)', () => {
        for (const symbol of ['C,', 'C()', 'C(b9', 'Cb9)', 'G,'])
            expect(parseChord(symbol)).toBeNull()
        expect(parseChord('C-(maj7)')?.name).toBe('C Minor major 7')
    })

    it('keeps a flat root apart from a flat fifth', () => {
        expect(parseChord('Cb5')?.root).toBe('Cb')
        expect(parseChord('C(b5)')?.root).toBe('C')
    })
})

describe('chords recognized from their notes', () => {
    it('names common shapes', () => {
        expect(detectChordFromFrets([null, 0, 2, 2, 2, 0])?.symbol).toBe('A')
        expect(detectChordFromFrets([null, 0, 2, 0, 1, 0])?.symbol).toBe('Am7')
        expect(detectChordFromFrets([null, null, 0, 2, 1, 2])?.symbol).toBe('D7')
        expect(detectChordFromFrets([null, 3, 5, 5, null, null])?.symbol).toBe('C5')
        expect(detectChordFromFrets([null, 0, 2, 2, 2])).toBeNull()
    })

    it('prefers common chords and usual spellings', () => {
        expect(detectChordFromPitches([64, 67, 72])?.symbol).toBe('C/E')
        expect(detectChordFromPitches([58, 62, 65])?.symbol).toBe('Bb')
        expect(detectChordFromPitches([60])).toBeNull()
    })

    it('names shell voicings with the fifth assumed (#29)', () => {
        const frets = (s: string) => [...s].map((c) => (c === 'x' ? null : Number(c)))
        expect(detectChordFromFrets(frets('3x44xx'))?.symbol).toBe('Gmaj7')
        expect(detectChordFromFrets(frets('x324xx'))?.symbol).toBe('Cmaj7')
        expect(detectChordFromFrets(frets('x313xx'))?.symbol).toBe('Cm7')
        expect(detectChordFromFrets(frets('3x34xx'))?.symbol).toBe('G7')
    })

    it('names 13th voicings without their 5th, 9th and 11th (#30)', () => {
        const frets = (s: string) => [...s].map((c) => (c === 'x' ? null : Number(c)))
        expect(detectChordFromFrets(frets('020120'))?.symbol).toBe('E13')
        expect(detectChordFromFrets(frets('3x3455'))?.symbol).toBe('G13')
    })

    it('spells a slash bass as the chord spells it (#31)', () => {
        expect(detectChordFromFrets([null, 1, 2, 0, 1, 0])?.symbol).toBe('C7/Bb')
        expect(detectChordFromPitches([46, 52, 55, 60])?.readings).not.toContain('C7/A#')
    })

    it('titles and marks a diagram from its frets alone', () => {
        const h = host()
        renderBlock('chord', 'frets: x02220', h)
        expect(titles(h)).toEqual(['A'])
        expect(h.querySelectorAll('.mn-root')).toHaveLength(2)
        renderBlock('chord', 'pitches: E4 G4 C5', h)
        expect(titles(h)[1]).toBe('C/E')
    })

    it('lets a given symbol win', () => {
        const h = host()
        renderBlock('chord', 'symbol: C6/A\nfrets: x00210', h)
        expect(titles(h)).toEqual(['C6/A'])
    })

    it('names a chord from its keys as they are spelled', () => {
        const name = (pitches: string) => {
            const h = host()
            renderBlock('chord', `pitches: ${pitches}`, h)
            return titles(h)[0]
        }
        expect(name('Db3 F4 B4 Eb5')).toBe('Db9')
        expect(name('C#3 F4 B4 D#5')).toBe('C#9')
        expect(name('G3 B3 F4 Ab4 Eb5')).toBe('G7b9b13')
        expect(name('G3 B3 F4 Ab4 D#5')).toBe('G7#5b9')
        expect(name('G3 B3 F4 Eb5')).toBe('G7b13')
        // Without spellings (frets), the usual names.
        expect(detectChordFromPitches([49, 65, 71, 75])?.symbol).toBe('C#9')
    })

    it('spells the keys by the symbol when there is one', () => {
        const labels = (source: string) => {
            const h = host()
            renderBlock('chord', source, h)
            return [...h.querySelectorAll('.mn-key-label')].map((t) => t.textContent)
        }
        expect(labels('symbol: Cdim7\npitches: C4 Eb4 Gb4 A4')).toEqual(
            labels('Cdim7\ninstrument: piano')
        )
        expect(labels('symbol: C7\npitches: C4 E4 G4 A#4')).toContain('Bb')
    })
})

describe('scales and modes', () => {
    const count = (h: HTMLElement, selector: string) => h.querySelectorAll(selector).length

    it('reads the usual names', () => {
        for (const name of ['A Natural minor', 'A Blues', 'C Major pentatonic', 'C Whole tone']) {
            expect(renderBlock('keyboard', `scale: ${name}`, host()).ok).toBe(true)
        }
    })

    it('asks for a root', () => {
        expect(renderBlock('fretboard', 'scale: lydian', host()).error).toBe(
            'Add a root note: C lydian'
        )
        expect(renderBlock('keyboard', 'blues', host()).error).toBe('Add a root note: C blues')
    })

    it('marks characteristic notes of modes by default, and on request', () => {
        const h = host()
        renderBlock('keyboard', 'C lydian\nrange: C4-B4', h)
        expect(count(h, '.mn-char')).toBe(1)
        const plain = host()
        renderBlock('keyboard', 'C major\nrange: C4-B4', plain)
        expect(count(plain, '.mn-char')).toBe(0)
        const off = host()
        renderBlock('keyboard', 'C lydian\nrange: C4-B4\nhighlight: none', off)
        expect(count(off, '.mn-char')).toBe(0)
        const asked = host()
        renderBlock('keyboard', 'A minor\nrange: A3-G#4\nhighlight: characteristic', asked)
        expect(count(asked, '.mn-char')).toBe(1)
    })

    it('marks the intervals asked for, and refuses one the scale does not have', () => {
        const h = host()
        renderBlock('fretboard', 'A minor pentatonic\nfrets: 5-8\nhighlight: b3 5', h)
        expect(count(h, '.mn-dot.mn-char')).toBe(5)
        expect(
            renderBlock('fretboard', 'A minor pentatonic\nhighlight: b6', host()).error
        ).toContain(`"b6" isn't in A minor pentatonic`)
    })

    it('compares with a parent scale', () => {
        const h = host()
        renderBlock('keyboard', 'C lydian\nrange: C4-B4\ncompare: major', h)
        // F# differs from C major; F, which C major has, is a ghost.
        expect(count(h, '.mn-diff')).toBe(1)
        expect(count(h, '.mn-ghost')).toBe(1)
        expect(renderBlock('keyboard', 'C lydian\ncompare: nonsense', host()).error).toContain(
            'Unknown scale "nonsense" to compare with'
        )
    })

    it('draws positions, by number and by shape', () => {
        const h = host()
        expect(renderBlock('fretboard', 'A minor pentatonic\nposition: 2', h).ok).toBe(true)
        expect(count(h, '.mn-dot')).toBe(12)
        const shape = host()
        expect(renderBlock('fretboard', 'C major\nshape: E', shape).ok).toBe(true)
        // Both E strings show B, C and D.
        expect(count(shape, '.mn-dot')).toBe(17)
        expect(renderBlock('fretboard', 'C major\nposition: 6', host()).error).toBe(
            'C major has 5 CAGED positions: use position 1 to 5'
        )
        expect(renderBlock('fretboard', 'notes: C E G\nposition: 1', host()).error).toBe(
            'Positions need a scale or a chord: e.g. scale: A minor or arpeggio: Am7'
        )
    })

    it(
        'draws every position of a scale in a row',
        () => {
            const h = host()
            expect(renderBlock('fretboard', 'A minor pentatonic\npositions: all', h).ok).toBe(true)
            expect(titles(h)).toEqual([1, 2, 3, 4, 5].map((n) => `A minor pentatonic, box ${n}`))
            const caged = host()
            renderBlock('fretboard', 'C major\npositions: 1 4', caged)
            expect(titles(caged)).toEqual(['C major, E shape', 'C major, A shape'])
            const nps = host()
            renderBlock('fretboard', 'G major\nshape: 3nps\npositions: all', nps)
            expect(titles(nps)).toHaveLength(7)
            expect(renderBlock('fretboard', 'C major\npositions: 6', host()).error).toBe(
                'positions: use all, or numbers from 1 to 5 for C major'
            )
            expect(renderBlock('fretboard', 'positions: all', host()).error).toContain(
                'positions needs a scale or a chord'
            )
        },
        HEAVY_TIMEOUT
    )

    it('draws arpeggio positions of a chord', () => {
        const h = host()
        expect(renderBlock('fretboard', 'arpeggio: Am7\nposition: 1', h).error).toBeNull()
        // Intervals by default, the root in its color.
        const labels = [...h.querySelectorAll('.mn-dot-text')].map((el) => el.textContent)
        expect(new Set(labels)).toEqual(new Set(['R', 'b3', '5', 'b7']))
        expect(h.querySelector('svg')?.getAttribute('data-mn-frets')).toBe('5-8')
        expect(count(h, '.mn-dot.mn-root')).toBe(3)
        // A chord with a position is an arpeggio too; labels: notes still works.
        const named = host()
        renderBlock('fretboard', 'chord: G7\nshape: A\nlabels: notes', named)
        expect(named.querySelector('.mn-dot-text')?.textContent).toMatch(/^[GBDF]$/)
        // One shape is titled like the shapes of positions: all.
        expect(titles(named)).toEqual(['G7 arpeggio, A shape'])
        expect(titles(h)).toEqual(['Am7 arpeggio, E shape'])
        const two = host()
        renderBlock('fretboard', 'arpeggio: G7\nposition: 2', two)
        expect(titles(two)).toEqual(['G7 arpeggio, D shape'])
        const own = host()
        renderBlock('fretboard', 'arpeggio: G7\nshape: A\ntitle: Dominant', own)
        expect(titles(own)).toEqual(['Dominant'])
        // Scales are titled the same way (#73).
        const scale = host()
        renderBlock('fretboard', 'C major\nshape: E', scale)
        expect(titles(scale)).toEqual(['C major, E shape'])
        const row = host()
        expect(renderBlock('fretboard', 'Am7\npositions: all\ncolumns: 3', row).error).toBeNull()
        expect(titles(row)).toEqual(
            ['E', 'D', 'C', 'A', 'G'].map((shape) => `Am7 arpeggio, ${shape} shape`)
        )
        expect(
            [...row.querySelectorAll('svg.mn-svg')].map((svg) => svg.getAttribute('data-mn-frets'))
        ).toEqual(['5-8', '7-10', '9-13', '12-15', '14-17'])
        const list = host()
        renderBlock('fretboard', 'arpeggio: C\npositions: 2 4', list)
        expect(titles(list)).toEqual(['C arpeggio, D shape', 'C arpeggio, A shape'])
        expect(renderBlock('fretboard', 'arpeggio: Am7\nshape: 3nps', host()).error).toBe(
            'Arpeggios use CAGED shapes: position 1 to 5, or shape: E, D, C, A or G (not 3nps)'
        )
        expect(
            renderBlock('fretboard', 'arpeggio: Am7\npositions: all\nshape: 3nps', host()).error
        ).toBe('Arpeggios use CAGED shapes, not 3nps: leave shape out')
        expect(renderBlock('fretboard', 'arpeggio: Am7\nposition: 6', host()).error).toBe(
            'Am7 has 5 CAGED positions: use position 1 to 5'
        )
        // Without a position, every chord tone on the neck, as chord: does.
        const all = host()
        renderBlock('fretboard', 'arpeggio: Am7', all)
        expect(count(all, '.mn-dot')).toBeGreaterThan(20)
        expect(all.querySelector('.mn-dot-text')?.textContent).toMatch(/^(R|b3|5|b7)$/)
    })

    it('plays an arpeggio on a keyboard one note at a time', () => {
        const h = host()
        renderBlock('keyboard', 'arpeggio: Cmaj7', h)
        expect(h.querySelector('svg')?.getAttribute('data-mn-play')).toBe('scale')
        const chord = host()
        renderBlock('keyboard', 'chord: Cmaj7', chord)
        expect(chord.querySelector('svg')?.getAttribute('data-mn-play')).toBe('chord')
    })

    it('lays positions out in neck order', () => {
        // The lowest pitch of each diagram: box 4 and 5 up the neck, not at the nut.
        const lowest = (h: HTMLElement) =>
            [...h.querySelectorAll('[data-mn-pitches]')].map((svg) =>
                Number(svg.getAttribute('data-mn-pitches')!.split(' ')[0])
            )
        const h = host()
        expect(renderBlock('fretboard', 'A minor pentatonic\npositions: all', h).ok).toBe(true)
        expect(lowest(h)).toEqual([45, 48, 50, 52, 55])
        // A list keeps the frets the whole row gives them.
        const list = host()
        renderBlock('fretboard', 'A minor pentatonic\npositions: 4 5\nfrets: 0-12', list)
        expect(lowest(list)).toEqual([52, 55])
        // A single position stays in its lowest octave, unless frets put it elsewhere.
        const one = host()
        renderBlock('fretboard', 'A minor pentatonic\nposition: 4', one)
        expect(lowest(one)).toEqual([40])
        const moved = host()
        renderBlock('fretboard', 'A minor pentatonic\nposition: 4\nfrets: 10-17', moved)
        expect(lowest(moved)).toEqual([52])
    })

    it('numbers major pentatonic positions from the relative minor', () => {
        const h = host()
        expect(
            renderBlock('fretboard', 'A major pentatonic\npositions: all\nnumbering: minor', h).ok
        ).toBe(true)
        expect(titles(h)).toEqual(
            [1, 2, 3, 4, 5].map((n) => `A major pentatonic, box ${n} (from F#m)`)
        )
        const pitches = (h: HTMLElement) =>
            [...h.querySelectorAll('[data-mn-pitches]')].map((svg) =>
                svg.getAttribute('data-mn-pitches')
            )
        // Position 1 is F# minor's box 1, at the same frets.
        const one = host()
        renderBlock('fretboard', 'A major pentatonic\nposition: 1\nnumbering: minor', one)
        const minor = host()
        renderBlock('fretboard', 'F# minor pentatonic\nposition: 1', minor)
        expect(pitches(one)).toEqual(pitches(minor))
        expect(pitches(h)[0]).toEqual(pitches(minor)[0])
        expect(
            renderBlock('fretboard', 'A minor pentatonic\npositions: all\nnumbering: minor', host())
                .error
        ).toBe(
            'numbering: minor is for major pentatonic positions (e.g. A major pentatonic), not A minor pentatonic'
        )
        expect(
            renderBlock('fretboard', 'C major\nposition: 1\nnumbering: minor', host()).error
        ).toContain('not C major')
        expect(renderBlock('fretboard', 'A major pentatonic\nnumbering: minor', host()).error).toBe(
            'numbering goes with a position: e.g. position: 1 or positions: all'
        )
    })

    it('draws every mode of a key in a row', () => {
        const h = host()
        expect(renderBlock('keyboard', 'modes: C major\nrange: C4-B5', h).ok).toBe(true)
        expect(titles(h)).toEqual([
            'C ionian',
            'D dorian',
            'E phrygian',
            'F lydian',
            'G mixolydian',
            'A aeolian',
            'B locrian'
        ])
        // Every mode but ionian marks its characteristic note.
        expect(h.querySelectorAll('.mn-cell').length).toBe(7)
        expect(renderBlock('fretboard', 'modes: C chromatic', host()).error).toContain(
            'has no modes'
        )
        expect(renderBlock('fretboard', 'modes: C major\ntitle: Modes', host()).error).toContain(
            `"title" can't be used with modes`
        )
    })

    it('shows a scale fingering over two octaves, tonic to tonic', () => {
        const h = host()
        renderBlock('keyboard', 'C major\nfingering: 1 2 3 1 2 3 4 5', h)
        expect([...h.querySelectorAll('.mn-key-label')].map((l) => l.textContent).join(' ')).toBe(
            '1 2 3 1 2 3 4 1 2 3 1 2 3 4 5'
        )
        expect(h.querySelector('svg')?.getAttribute('data-mn-pitches')?.split(' ')).toEqual([
            '60',
            '62',
            '64',
            '65',
            '67',
            '69',
            '71',
            '72',
            '74',
            '76',
            '77',
            '79',
            '81',
            '83',
            '84'
        ])
    })
})

describe('blocks from properties', () => {
    const guitar = {
        chord_symbol: 'A',
        frets: 'x02220',
        fingers: 'x01230',
        position: 0,
        tags: ['type/music/guitar/chord']
    }

    it('writes a guitar chord, a piano chord, and scales with their shapes', () => {
        expect(blockFromProperties('chord', guitar)).toBe(
            'symbol: A\nfrets: x02220\nfingers: x01230'
        )
        expect(
            blockFromProperties('chord', {
                chord_symbol: 'C',
                fingering: '1 3 5',
                tags: 'type/music/piano/chord'
            })
        ).toBe('symbol: C\ninstrument: piano\nfingering: 1 3 5')
        expect(
            blockFromProperties('fretboard', {
                scale_root: 'A',
                scale_type: 'Minor pentatonic',
                shape: 'Box 2'
            })
        ).toBe('scale: A Minor pentatonic\nposition: 2')
        expect(
            blockFromProperties('fretboard', {
                scale_root: 'C',
                scale_type: 'Major',
                shape: 'CAGED E'
            })
        ).toBe('scale: C Major\nshape: E')
        expect(
            blockFromProperties('keyboard', {
                scale_root: 'C',
                scale_type: 'Major',
                fingering_rh: '1 2 3 1 2 3 4 5'
            })
        ).toBe('scale: C Major\nfingering: 1 2 3 1 2 3 4 5')
    })

    it('says nothing when the properties describe no block', () => {
        expect(blockFromProperties('chord', { tags: ['type/music/guitar/chord'] })).toBeNull()
        // A guitar chord note's empty fretboard draws its arpeggio, as in Music Practice (#56).
        expect(blockFromProperties('fretboard', guitar)).toBe('arpeggio: A')
        expect(blockFromProperties('keyboard', guitar)).toBeNull()
        expect(blockFromProperties('chords', guitar)).toBeNull()
    })

    it('uses other property names, and never lets a value add a key', () => {
        expect(
            blockFromProperties(
                'chord',
                { sym: 'A', f: 'x02220' },
                { names: { chordSymbol: 'sym', frets: 'f' } }
            )
        ).toBe('symbol: A\nfrets: x02220')
        expect(blockFromProperties('chord', { chord_symbol: 'A\ninstrument: piano' })).toBe(
            'symbol: A instrument: piano'
        )
    })

    it('tells piano notes by their tags', () => {
        expect(instrumentOf({ tags: ['#type/music/piano/chord'] }, DEFAULT_PROPERTY_NAMES)).toBe(
            'piano'
        )
        expect(instrumentOf({ tags: ['type/music/pianist'] }, DEFAULT_PROPERTY_NAMES)).toBe(
            'guitar'
        )
    })

    it('draws an empty block from the properties, and leaves blocks with content alone', () => {
        const h = host()
        const empty = renderBlock('chord', '', h, { properties: guitar })
        expect(empty.el.classList.contains('mn-from-properties')).toBe(true)
        expect(titles(h)).toEqual(['A'])
        renderBlock('chord', 'G 320003', h, { properties: guitar })
        expect(titles(h)).toEqual(['A', 'G'])
    })

    it('reads properties from a function, and draws nothing when it fails', () => {
        const h = host()
        expect(renderBlock('chord', '', h, { properties: () => guitar }).ok).toBe(true)
        const failing = renderBlock('chord', '', host(), {
            properties: () => {
                throw new Error('no page')
            }
        })
        expect(failing.ok).toBe(true)
        expect(failing.el.classList.contains('mn-empty')).toBe(true)
    })
})

describe('after review', () => {
    it('reads common open shapes by their usual names', () => {
        for (const [frets, symbol] of [
            [[null, null, 0, 2, 3, 0], 'Dsus2'],
            [[null, 0, 2, 2, 0, 0], 'Asus2'],
            [[null, 0, 2, 2, 1, 2], 'Am6'],
            [[3, 2, 0, 0, 0, 0], 'G6'],
            [[null, 0, 2, 1, 1, 0], 'AmMaj7'],
            [[null, 3, 2, 0, 3, 0], 'Cadd9'],
            [[null, 3, 2, 3, 1, 0], 'C7']
        ] as const) {
            expect(detectChordFromFrets([...frets])?.symbol).toBe(symbol)
        }
        expect(detectChordFromFrets([null, 0, 2, 2, 2, 0])?.readings).not.toContain('Dsus24/A')
    })

    it('draws a numbered position of a 7-note scale as a CAGED shape, with all its notes', () => {
        const h = host()
        renderBlock('fretboard', 'D dorian\nposition: 2', h)
        expect(h.querySelectorAll('.mn-dot').length).toBeGreaterThanOrEqual(15)
    })

    it('spells the altered scale without double accidentals (#32)', () => {
        const names = (scale: string) => scaleNoteSet(scale)!.members.map((m) => m.name)
        const intervals = (scale: string) =>
            scaleNoteSet(scale)!.members.map((m) => labelOf(m, 'intervals'))
        expect(names('G# altered')).toEqual(['G#', 'A', 'B', 'C', 'D', 'E', 'F#'])
        expect(intervals('G# altered')).toEqual(['R', 'b2', 'b3', 'b4', 'b5', 'b6', 'b7'])
        expect(names('B altered')).toEqual(['B', 'C', 'D', 'Eb', 'F', 'G', 'A'])
        // Without a double accidental, tonal's jazz spelling stays.
        expect(names('C altered')).toEqual(['C', 'Db', 'D#', 'E', 'F#', 'Ab', 'Bb'])
        // Other scales keep one letter per degree: G# harmonic minor's 7th is F##.
        expect(names('G# harmonic minor')).toContain('F##')
        const h = host()
        expect(renderBlock('keyboard', 'modes: A melodic minor\nlabels: notes', h).ok).toBe(true)
        expect(h.textContent).toContain('G# altered')
        expect(h.textContent).not.toContain('##')
    })

    it('draws the modes of harmonic and melodic minor', () => {
        for (const scale of ['C harmonic minor', 'C melodic minor']) {
            expect(renderBlock('keyboard', `modes: ${scale}`, host()).ok).toBe(true)
        }
    })

    it('puts columns and shared keys of positions in a shared part', () => {
        const h = host()
        const result = renderBlock(
            'fretboard',
            'scale: A minor pentatonic\npositions: all\ncolumns: 2\nlabels: intervals',
            h
        )
        expect(result.ok).toBe(true)
        expect(h.querySelector('.mn-grid.mn-cols-2')).not.toBeNull()
        expect(h.querySelectorAll('.mn-cell')).toHaveLength(5)
    })

    it('refuses positions and modes inside a row', () => {
        expect(
            renderBlock('fretboard', 'tuning: DADGAD\n---\nscale: A minor\npositions: all', host())
                .error
        ).toContain('"positions" draws its own row')
    })

    it('puts the leading zeros back on frets stored as numbers', () => {
        expect(
            blockFromProperties('chord', { chord_symbol: 'E', frets: 22100, fingers: 2310 })
        ).toBe('symbol: E\nfrets: 022100\nfingers: 002310')
    })

    it('reads more ways of writing a scale shape', () => {
        const scale = { scale_root: 'C', scale_type: 'Major' }
        expect(blockFromProperties('fretboard', { ...scale, shape: 'E' })).toBe(
            'scale: C Major\nshape: E'
        )
        expect(blockFromProperties('fretboard', { ...scale, shape: '3NPS 4' })).toBe(
            'scale: C Major\nshape: 3nps\nposition: 4'
        )
    })

    it('draws nothing when a property throws when read', () => {
        const hostile = {
            get chord_symbol(): string {
                throw new Error('nope')
            }
        }
        const result = renderBlock('chord', '', host(), { properties: hostile })
        expect(result.ok).toBe(true)
        expect(result.el.classList.contains('mn-empty')).toBe(true)
    })

    it(
        'stays quick on a very long shorthand line',
        () => {
            const draw = (words: number) =>
                renderBlock('chord', Array(words).fill('x02220').join(' '), host())
            // The starts of the line that are tried as a chord: the short ones, not all 3000.
            const tries = spyOn(chordName, 'readChord')
            try {
                expect(draw(3000).ok).toBe(true)
                expectWork(tries.mock.calls.length, 8)
            } finally {
                tries.mockRestore()
            }
            expectLinear((k) => draw(3000 * k))
        },
        LINEAR_TIMEOUT
    )

    it('reads more ways of writing chords in words', () => {
        expect(readChord('C over G')?.symbol).toBe('C/G')
        expect(readChord('B-flat major')?.symbol).toBe('Bb')
        expect(readChord('C Major/G')?.symbol).toBe('C/G')
        expect(readChord('A minor over g sharp')?.symbol).toBe('Am/G#')
    })

    it('offers the major chord when nothing is close', () => {
        expect(renderBlock('chord', 'Zm', host(), { voicings: lookupGuitarVoicing }).error).toBe(
            `Didn't recognize "Zm": try A, Am, A7 or A Major`
        )
    })

    it('reads flats and sharps in highlights, and explains lists of notes', () => {
        const h = host()
        renderBlock('keyboard', 'A minor\nrange: A3-G#4\nhighlight: ♭3', h)
        expect(h.querySelectorAll('.mn-char')).toHaveLength(1)
        expect(renderBlock('keyboard', 'notes: C E G\nhighlight: 3', host()).error).toContain(
            'a list of notes has no intervals'
        )
    })

    it('names the marked notes for screen readers', () => {
        const h = host()
        renderBlock('keyboard', 'C lydian\nrange: C4-B4', h)
        expect(accessibleName(h.querySelector('svg')!)).toContain('characteristic notes: F#')
    })
})

describe('a root for lists of notes (#33)', () => {
    const texts = (h: HTMLElement, selector: string) =>
        [...h.querySelectorAll(selector)].map((t) => t.textContent)

    it('labels a fretboard list with intervals or degrees from the root', () => {
        const h = host()
        const source = 'notes: C E G\nroot: C\nfrets: 0-3\nstrings: 5'
        expect(renderBlock('fretboard', `${source}\nlabels: intervals`, h).ok).toBe(true)
        // A string: A (open), C (3).
        expect(texts(h, '.mn-dot-text')).toEqual(['R'])
        const wide = host()
        renderBlock('fretboard', 'notes: C E G\nroot: C\nlabels: intervals\nfrets: 0-5', wide)
        expect(new Set(texts(wide, '.mn-dot-text'))).toEqual(new Set(['R', '3', '5']))
        expect(wide.querySelectorAll('.mn-root').length).toBeGreaterThan(0)
        const degrees = host()
        renderBlock('fretboard', 'notes: C Eb G Bb\nroot: C\nlabels: degrees', degrees)
        expect(new Set(texts(degrees, '.mn-dot-text'))).toEqual(new Set(['1', '3', '5', '7']))
    })

    it('maps intervals around a root that is not in the list', () => {
        const h = host()
        expect(renderBlock('keyboard', 'Eb A\nroot: C\nlabels: intervals', h).ok).toBe(true)
        expect(new Set(texts(h, '.mn-key-label'))).toEqual(new Set(['b3', '6']))
        expect(h.querySelectorAll('.mn-root')).toHaveLength(0)
    })

    it('reads exact pitches with a root, and still plays a list one note at a time', () => {
        const h = host()
        expect(renderBlock('keyboard', 'notes: A3 C4 E4\nroot: A\nlabels: intervals', h).ok).toBe(
            true
        )
        expect(texts(h, '.mn-key-label')).toEqual(['R', 'b3', '5'])
        expect(h.querySelectorAll('.mn-root')).toHaveLength(1)
        expect(h.querySelector('svg')?.getAttribute('data-mn-play')).toBe('scale')
    })

    it('reads a one-note shorthand line as a list when a root is given', () => {
        const h = host()
        expect(renderBlock('keyboard', 'E\nroot: C\nlabels: intervals', h).ok).toBe(true)
        expect(new Set(texts(h, '.mn-key-label'))).toEqual(new Set(['3']))
    })

    it('marks intervals of a list with a root', () => {
        const h = host()
        renderBlock('keyboard', 'notes: C E G\nroot: C\nrange: C4-B4\nhighlight: 5', h)
        expect(h.querySelectorAll('.mn-char')).toHaveLength(1)
        // compare: with a type counts from the root, not the first note.
        const compared = host()
        renderBlock('keyboard', 'notes: E G\nroot: C\nrange: C4-B4\ncompare: major', compared)
        expect(compared.querySelectorAll('.mn-ghost')).toHaveLength(5)
        expect(compared.querySelectorAll('.mn-diff')).toHaveLength(0)
    })

    it('keeps lists without a root as they were', () => {
        const h = host()
        renderBlock('keyboard', 'notes: C4 E4 G4\nlabels: intervals', h)
        expect(texts(h, '.mn-key-label')).toEqual(['C', 'E', 'G'])
        expect(h.querySelectorAll('.mn-root')).toHaveLength(0)
    })

    it('says what to write for a root it cannot use', () => {
        const error = (language: 'keyboard' | 'fretboard', source: string) =>
            renderBlock(language, source, host()).error
        expect(error('fretboard', 'scale: A minor\nroot: C')).toBe(
            'root only applies to lists of notes (notes: C E G): a scale has its own root'
        )
        expect(error('keyboard', 'chord: Cmaj7\nroot: E')).toBe(
            'root only applies to lists of notes (notes: C E G): a chord has its own root'
        )
        expect(error('keyboard', 'A minor\nroot: C')).toContain('a scale has its own root')
        expect(error('keyboard', 'Cmaj7\nroot: C')).toContain('a chord has its own root')
        expect(error('fretboard', 'notes: C E G\nroot: J')).toBe(
            'Invalid root "J": use a note name, e.g. root: C'
        )
        expect(error('fretboard', 'root: C')).toBe('Add the notes for the root: e.g. notes: C Eb G')
        expect(error('fretboard', 'notes: C E G\nroot: C\nposition: 1')).toBe(
            'Positions need a scale or a chord: e.g. scale: A minor or arpeggio: Am7'
        )
    })
})
