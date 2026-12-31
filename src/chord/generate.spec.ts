import { describe, expect, it, setDefaultTimeout, spyOn } from 'bun:test'
import * as noteSet from '../theory/note-set.js'
import { countReads, expectCoarse, expectWork, HEAVY_TIMEOUT } from '../test-setup.js'
import { STANDARD_TUNING } from './guitar.js'
import { fingerVoicing, generateVoicings, voicingShape, isJazzGrip } from './generate.js'
import { parseTuning } from '../fretboard/tuning.js'

// Every voicing of 108 chords in one test.
setDefaultTimeout(HEAVY_TIMEOUT)

const frets = (text: string) =>
    (/-/.test(text) ? text.split('-') : [...text]).map((t) => (t === 'x' ? null : Number(t)))
const fingers = (text: string) => [...text].map((t) => (t === '0' || t === 'x' ? null : t))
const show = (f: (number | null)[]) => {
    const dashed = f.some((n) => n !== null && n > 9)
    return f.map((n) => (n === null ? 'x' : n)).join(dashed ? '-' : '')
}
/** Where a voicing ranks (from 1), or 0 when missing. */
const rank = (symbol: string, wanted: string) =>
    generateVoicings(symbol).findIndex((v) => show(v.frets) === wanted) + 1

describe('fingerVoicing', () => {
    it('fingers open chords one finger per note', () => {
        expect(fingerVoicing(frets('x32010'))).toEqual(fingers('x32010'))
        expect(fingerVoicing(frets('x02220'))).toEqual(fingers('x01230'))
        expect(fingerVoicing(frets('320003'))).toEqual(fingers('210003'))
        expect(fingerVoicing(frets('xx0232'))).toEqual(fingers('xx0132'))
        expect(fingerVoicing(frets('022100'))).toEqual(fingers('023100'))
    })

    it('barres the lowest fret when four fingers are not enough', () => {
        expect(fingerVoicing(frets('133211'))).toEqual(fingers('134211'))
        expect(fingerVoicing(frets('x13331'))).toEqual(fingers('x12341'))
        expect(fingerVoicing(frets('x-5-7-7-7-5'))).toEqual(fingers('x12341'))
    })

    it('puts a second barre on the highest fret when needed', () => {
        // Index across fret 5, one note at 6, three at 7: the ring finger barres fret 7.
        expect(fingerVoicing([5, 6, 7, 7, 7, 5])).toEqual(['1', '2', '3', '3', '3', '1'])
    })

    it('barres with the index or the ring finger, the pinky only on the two highest strings', () => {
        // Am x02555 would need a pinky across three strings: the ring finger barres them.
        expect(fingerVoicing(frets('x02555'))).toEqual(fingers('x01333'))
        // Standard 6/9 grips: the pinky on the two highest strings.
        expect(fingerVoicing(frets('022122'))).toEqual(fingers('023144'))
        expect(fingerVoicing(frets('x31233'))).toEqual(fingers('x31244'))
        expect(fingerVoicing(frets('133133'))).toEqual(fingers('123144'))
        // Only when nothing else works: G7 320033 keeps the ring and the pinky apart.
        expect(fingerVoicing(frets('320033'))).toEqual(fingers('210034'))
        // G7 323033: the pinky on the B and E strings (the generator doesn't offer it).
        expect(fingerVoicing(frets('323033'))).toEqual(fingers('213044'))
        // The pinky over the G and B strings is no barre.
        expect(fingerVoicing([3, 1, 2, 4, 4, null])).toBeNull()
        // Two notes at 6 apart and three at 7 would need a pinky barre.
        expect(fingerVoicing([5, 6, 7, 7, 7, 5, 6])).toBeNull()
        expect(fingerVoicing(frets('xx0211'))).toEqual(fingers('xx0211'))
    })

    it("refuses what a hand can't play", () => {
        // Five frets, five fingers.
        expect(fingerVoicing(frets('12345x'))).toBeNull()
        expect(fingerVoicing(frets('123432'))).toBeNull()
    })

    it('leaves open and muted strings without a finger', () => {
        expect(fingerVoicing(frets('xx000x'))).toEqual(fingers('xx000x'))
    })
})

describe('generateVoicings', () => {
    it('ranks the open chords first', () => {
        expect(rank('C', 'x32010')).toBe(1)
        expect(rank('A', 'x02220')).toBe(1)
        expect(rank('G', '320003')).toBe(1)
        expect(rank('E', '022100')).toBe(1)
        expect(rank('D', 'xx0232')).toBe(1)
        expect(rank('Am', 'x02210')).toBe(1)
        expect(rank('Em', '022000')).toBe(1)
        expect(rank('Dm', 'xx0231')).toBe(1)
        expect(rank('Cmaj7', 'x32000')).toBe(1)
        expect(rank('B7', 'x21202')).toBe(1)
    })

    it('finds the barre chords and ranks them high', () => {
        expect(rank('F', '133211')).toBe(1)
        const bb = rank('Bb', 'x13331')
        expect(bb).toBeGreaterThan(0)
        expect(bb).toBeLessThanOrEqual(8)
        expect(rank('A', '577655')).toBeLessThanOrEqual(10)
        expect(rank('C', 'x-3-5-5-5-3')).toBeLessThanOrEqual(12)
    })

    it('fingers, names and describes each voicing', () => {
        const f = generateVoicings('F').find((v) => show(v.frets) === '133211')!
        expect(f.fingers).toEqual(fingers('134211'))
        expect(f.shape).toBe('E shape')
        expect(f.bassString).toBe(6)
        expect(f.inversion).toBe(0)
        expect(f.baseFret).toBe(1)
        expect(f.reasons).toContain('barre')
        const c = generateVoicings('C')[0]!
        expect(c.shape).toBe('Open')
        expect(c.bassString).toBe(5)
    })

    it('plays every required tone and only chord tones, with the root in the bass', () => {
        for (const symbol of ['C', 'Am7', 'G7', 'Dmaj7', 'F#m7b5', 'Bbdim7', 'E9', 'Csus4']) {
            const list = generateVoicings(symbol)
            expect(list.length).toBeGreaterThan(0)
            for (const v of list) expect(v.inversion).toBe(0)
        }
        // Every C voicing sounds C and E (the fifth may be left out) and nothing else.
        const std = [40, 45, 50, 55, 59, 64]
        for (const v of generateVoicings('C')) {
            const chromas = new Set(
                v.frets.flatMap((f, s) => (f === null ? [] : [(std[s]! + f) % 12]))
            )
            expect(chromas.has(0) && chromas.has(4)).toBe(true)
            expect([...chromas].every((c) => [0, 4, 7].includes(c))).toBe(true)
        }
    })

    it('keeps a slash chord bass lowest', () => {
        const list = generateVoicings('C/G')
        expect(list.length).toBeGreaterThan(0)
        expect(list.map((v) => show(v.frets))).toContain('332010')
        expect(list.every((v) => v.inversion === 2)).toBe(true)
    })

    it('filters by area, bass string, strings and inversion', () => {
        for (const v of generateVoicings('A', { area: [5, 9] })) {
            expect(v.frets.every((f) => f === null || f === 0 || (f >= 5 && f <= 9))).toBe(true)
        }
        expect(generateVoicings('A', { area: 'open' })[0]!.frets).toEqual(frets('x02220'))
        const fifth = generateVoicings('C', { bassString: 5 })
        expect(fifth.every((v) => v.bassString === 5)).toBe(true)
        const top = generateVoicings('C', { strings: [1, 2, 3], minStrings: 3 })
        expect(top.length).toBeGreaterThan(0)
        expect(top.every((v) => v.frets.slice(0, 3).every((f) => f === null))).toBe(true)
        const first = generateVoicings('C', { inversion: 1 })
        expect(first.length).toBeGreaterThan(0)
        expect(first.every((v) => v.inversion === 1)).toBe(true)
        const any = generateVoicings('C', { inversion: 'any' })
        expect(new Set(any.map((v) => v.inversion)).size).toBe(3)
        expect(generateVoicings('C', { allowOpen: false }).every((v) => !v.frets.includes(0))).toBe(
            true
        )
    })

    it('keeps the hand within its span, wider with a stretch', () => {
        const span = (f: (number | null)[]) => {
            const fretted = f.filter((n): n is number => n !== null && n > 0)
            return fretted.length ? Math.max(...fretted) - Math.min(...fretted) + 1 : 0
        }
        expect(
            Math.max(...generateVoicings('Cmaj9').map((v) => span(v.frets)))
        ).toBeLessThanOrEqual(4)
        expect(
            Math.max(...generateVoicings('Cmaj9', { maxSpan: 5 }).map((v) => span(v.frets)))
        ).toBe(5)
    })

    it('mutes no inner string unless asked', () => {
        const inner = (f: (number | null)[]) => {
            const s = f.flatMap((n, i) => (n === null ? [] : [i]))
            return s[s.length - 1]! - s[0]! + 1 > s.length
        }
        expect(generateVoicings('G7').some((v) => inner(v.frets))).toBe(false)
        expect(generateVoicings('G7', { gaps: true }).some((v) => inner(v.frets))).toBe(true)
    })

    it('works on other tunings and string counts', () => {
        const ukulele = generateVoicings('C', { tuning: parseTuning('ukulele')! })
        expect(ukulele.map((v) => show(v.frets))).toContain('0003')
        const dropD = generateVoicings('D', { tuning: parseTuning('drop d')! })
        expect(show(dropD[0]!.frets)).toMatch(/^0/)
        const bass = generateVoicings('A5', { tuning: parseTuning('bass')! })
        expect(bass.length).toBeGreaterThan(0)
        expect(generateVoicings('C', { tuning: new Array<number>(9).fill(40) })).toEqual([])
    })

    it('finds power chords on two or three strings', () => {
        expect(rank('A5', 'x02xxx')).toBe(1)
        expect(generateVoicings('A5').map((v) => show(v.frets))).toContain('577xxx')
        expect(generateVoicings('A5')[0]!.shape).toBe('Power chord')
    })

    it('returns nothing for unknown chords', () => {
        expect(generateVoicings('Hm')).toEqual([])
        expect(generateVoicings('C', { inversion: 3 })).toEqual([])
    })

    it('stays quick', () => {
        // Counted, not timed: most of the time of these five chords is code that runs the first time.
        const tuning = countReads(STANDARD_TUNING)
        const lookups = spyOn(noteSet, 'chordNoteSet')
        const sorts = spyOn(Array.prototype, 'sort')
        const symbols = ['C', 'G13', 'Cmaj9', 'F#m7b5', 'E7#9']
        try {
            for (const symbol of symbols) generateVoicings(symbol, { tuning: tuning.array })
            // The search and its candidates read the strings' pitches.
            expectWork(tuning.reads(), 38_384)
            // The chord, and the CAGED letters' chords of its quality.
            expectWork(lookups.mock.calls.length, 91)
            // Each fingering tried for a candidate sorts its fingers.
            expectWork(sorts.mock.calls.length, 1378)
        } finally {
            lookups.mockRestore()
            sorts.mockRestore()
        }
        // What no count sees, three times over: once is short next to the clock's steps.
        expectCoarse(() => {
            for (let i = 0; i < 3; i++) for (const symbol of symbols) generateVoicings(symbol)
        }, 25)
    })
})

describe('voicingShape', () => {
    it('names the usual shapes', () => {
        expect(voicingShape(frets('x32010'), 'C')).toBe('Open')
        expect(voicingShape(frets('577655'), 'A')).toBe('E shape')
        expect(voicingShape(frets('x-3-5-5-5-3'), 'C')).toBe('A shape')
        expect(voicingShape(frets('x-5-4-2-3-x'), 'D')).toBe('C shape')
        expect(voicingShape(frets('x-x-3-5-6-5'), 'F')).toBe('D shape')
        expect(voicingShape(frets('x02xxx'), 'A5')).toBe('Power chord')
        expect(voicingShape(frets('xxx553'), 'C')).toBe('Triad')
        expect(voicingShape(frets('3x34xx'), 'G7')).toBe('Shell')
        expect(voicingShape(frets('x-x-10-9-8-x'), 'C')).toBe('Triad')
    })

    it('says nothing of shapes it does not know', () => {
        expect(voicingShape(frets('x32010'), 'Hm')).toBeNull()
        // A barre that is no CAGED shape has no barre name ("other barre" told a student nothing);
        // since #72 every voicing gets a name: the E shape's top four strings.
        expect(voicingShape(frets('xx3211'), 'F')).toBe('E shape (strings 1-4)')
        expect(voicingShape(frets('x-3-5-0-5-0'), 'C')).toBe('Open strings')
    })

    it('gives a CAGED shape one name, with a barre or not', () => {
        expect(voicingShape(frets('x-12-14-14-14-x'), 'A')).toBe('A shape')
        expect(voicingShape(frets('x-12-14-14-14-12'), 'A')).toBe('A shape')
    })
})

describe('after the review', () => {
    it('fingers barres held by any finger', () => {
        expect(fingerVoicing(frets('x32333'))).toEqual(fingers('x21333'))
        expect(fingerVoicing(frets('xx3211'))).toEqual(fingers('xx3211'))
        expect(fingerVoicing(frets('xx0211'))).toEqual(fingers('xx0211'))
        expect(fingerVoicing(frets('x24432'))).toEqual(fingers('x13421'))
        for (const shape of ['x54555', 'x53555', 'x32335', 'x35555', 'x21222', 'x31333']) {
            expect(fingerVoicing(frets(shape))).not.toBeNull()
        }
    })

    it('never gives one finger two frets', () => {
        for (const symbol of ['Cm7', 'Cm11', 'C7alt', 'Dm7', 'C9', 'G13', 'Fmaj7']) {
            for (const v of generateVoicings(symbol)) {
                const at = new Map<string, number>()
                v.frets.forEach((f, s) => {
                    const finger = v.fingers[s]
                    if (!finger || !f) return
                    expect(at.get(finger) ?? f).toBe(f)
                    at.set(finger, f)
                })
            }
        }
    })

    it('finds the standard ninth, sixth and thirteenth shapes', () => {
        for (const [symbol, shape] of [
            ['C9', 'x32333'],
            ['D9', 'x54555'],
            ['C6', 'x35555'],
            ['C13', 'x32335']
        ] as const) {
            expect(generateVoicings(symbol).map((v) => show(v.frets))).toContain(shape)
        }
    })

    it('plays the usual ukulele chords on its re-entrant tuning', () => {
        const ukulele = parseTuning('ukulele')!
        const first = (symbol: string) =>
            show(generateVoicings(symbol, { tuning: ukulele })[0]!.frets)
        expect(first('F')).toBe('2010')
        expect(first('G')).toBe('0232')
        expect(first('Am')).toBe('2000')
        expect(first('A7')).toBe('0100')
    })

    it('ranks the barre chords guitarists learn above odd open-string voicings', () => {
        for (const [symbol, barre] of [
            ['Bm', 'x24432'],
            ['Cm', 'x35543'],
            ['B', 'x24442'],
            ['Bb', 'x13331']
        ] as const) {
            expect(rank(symbol, barre)).toBeLessThanOrEqual(2)
        }
        expect(rank('Dm7', 'xx0211')).toBe(1)
        expect(rank('Fmaj7', 'xx3210')).toBe(1)
        expect(rank('C7', 'x32310')).toBe(1)
    })

    it('names shapes up the neck, from fret 12', () => {
        expect(voicingShape(frets('12-14-14-13-12-12'), 'E')).toBe('E shape')
        expect(voicingShape(frets('x-12-14-14-14-12'), 'A')).toBe('A shape')
        expect(voicingShape(frets('13-15-15-14-13-13'), 'F')).toBe('E shape')
    })

    it('calls three-string R 3 7 voicings shells', () => {
        expect(voicingShape(frets('x323xx'), 'C7')).toBe('Shell')
    })

    it('reads frets past the last fret asked for, and caps the span', () => {
        expect(generateVoicings('A', { area: [16, 20] }).length).toBeGreaterThan(0)
        const search = (maxSpan: number) => {
            const tuning = countReads(STANDARD_TUNING)
            const voicings = generateVoicings('Em7', { maxSpan, tuning: tuning.array })
            return { voicings, reads: tuning.reads() }
        }
        const widest = search(6)
        expectWork(widest.reads, 27_848)
        expect(search(50)).toEqual(widest)
        expectCoarse(() => {
            for (let i = 0; i < 4; i++) generateVoicings('Em7', { maxSpan: 50 })
        }, 20)
    })

    it('knows altered chords', () => {
        expect(generateVoicings('Calt').length).toBeGreaterThan(0)
    })
})

describe('after the guitar review (#67)', () => {
    const pitches = (f: (number | null)[]) =>
        f.flatMap((n, s) => (n === null ? [] : [[40, 45, 50, 55, 59, 64][s]! + n]))

    it('never plays the same pitch on two strings', () => {
        expect(rank('Cmaj7', 'x3240x')).toBe(0)
        expect(rank('C', 'x35050')).toBe(0)
        for (const symbol of ['C', 'Cmaj7', 'G7', 'Am', 'E7#9', 'D/F#']) {
            for (const v of generateVoicings(symbol)) {
                const p = pitches(v.frets)
                expect(new Set(p).size).toBe(p.length)
            }
        }
    })

    it('ranks lower positions first among the barre shapes', () => {
        const before = (symbol: string, a: string, b: string) => {
            expect(rank(symbol, a)).toBeGreaterThan(0)
            expect(rank(symbol, a)).toBeLessThan(rank(symbol, b))
        }
        before('Bb', 'x13331', '688766')
        before('B', 'x24442', '799877')
        before('C', 'x35553', '8-10-10-9-8-8')
        before('D', 'x57775', '10-12-12-11-10-10')
        before('Eb', 'x68886', '11-13-13-12-11-11')
        before('Am', '577555', 'x-12-14-14-13-12')
    })

    it('generates no voicing that needs a pinky barre (G7 323033)', () => {
        expect(generateVoicings('G7').some((v) => show(v.frets) === '323033')).toBe(false)
    })

    it('gives no voicing a middle or pinky barre', () => {
        for (const symbol of ['Am', 'G7', 'C', 'Bb', 'Cm9', 'E7#9', 'A13']) {
            for (const v of generateVoicings(symbol)) {
                for (const finger of ['2', '4']) {
                    expect(v.fingers.filter((f) => f === finger).length).toBeLessThanOrEqual(1)
                }
            }
        }
    })

    it('puts power chords on the low strings', () => {
        expect(generateVoicings('G5')[0]!.bassString).toBe(6)
        expect(generateVoicings('C5')[0]!.bassString).toBe(5)
        expect(rank('G5', '355xxx')).toBeLessThanOrEqual(3)
    })
})

describe('jazz grips (#72)', () => {
    const top = (symbol: string, n: number) =>
        generateVoicings(symbol)
            .slice(0, n)
            .map((v) => v.frets.map((f) => (f === null ? 'x' : f > 9 ? `(${f})` : f)).join(''))
    it('puts the Hendrix grip among the first voicings of a 7#9', () => {
        expect(top('C7#9', 4)).toContain('x3234x')
        expect(top('E7#9', 8)).toContain('x7678x')
    })

    it('gives the m7b5 and dim7 grips with a muted inner string', () => {
        expect(top('F#m7b5', 6)).toContain('2x221x')
        expect(top('Gdim7', 6)).toContain('3x232x')
        expect(top('G13', 8)).toContain('3x345x')
        expect(isJazzGrip([2, null, 2, 2, 1, null])).toBe(true)
        expect(isJazzGrip([3, 2, 0, 0, 0, 3])).toBe(false)
    })

    it('leaves the plain chords as they were', () => {
        expect(top('G7', 3)).toEqual(['320001', '353433', '32300x'])
        expect(top('Cmaj7', 1)).toEqual(['x32000'])
    })
})

describe('shell names (#72)', () => {
    const f = (s: string) => [...s].map((c) => (c === 'x' ? null : Number(c)))
    it('names only three-note shells: root, third and seventh (or sixth)', () => {
        expect(voicingShape(f('x3x45x'), 'Cmaj7')).toBe('Shell')
        expect(voicingShape(f('3x34xx'), 'G7')).toBe('Shell')
        expect(voicingShape(f('x3x35x'), 'C7')).toBe('Shell')
        // Four notes with a doubled root, or a doubled third, are not shells.
        expect(voicingShape(f('x3250x'), 'Cmaj7')).not.toBe('Shell')
        expect(voicingShape(f('x3241x'), 'Cmaj7')).not.toBe('Shell')
        expect(voicingShape(f('x2241x'), 'Bmaj7')).not.toBe('Shell')
    })
})

describe('names for every voicing (#72)', () => {
    it('names an open-position chord with its top string muted Open', () => {
        expect(voicingShape(frets('x0222x'), 'A')).toBe('Open')
        expect(voicingShape(frets('x1033x'), 'Bb')).toBe('Open')
        expect(voicingShape(frets('0120xx'), 'Edim')).toBe('Open')
    })

    it('names the top strings of a CAGED barre shape after the shape and its strings', () => {
        expect(voicingShape(frets('xx3211'), 'F')).toBe('E shape (strings 1-4)')
        expect(voicingShape(frets('xx8766'), 'Bb')).toBe('E shape (strings 1-4)')
        expect(voicingShape(frets('x-x-10-8-8-8'), 'Cm')).toBe('E shape (strings 1-4)')
        expect(voicingShape(frets('xx5333'), 'Gm')).toBe('E shape (strings 1-4)')
        // Not the strings of a CAGED shape: R 3 R 3 on the low strings.
        expect(voicingShape(frets('2143xx'), 'F#')).toBe('Strings 3-6')
    })

    it('names four-note voicings by the note dropped an octave: drop 2 and drop 3', () => {
        // F#2 E3 A3 C4: E3 F#3 A3 C4 with F#3, third from the top, dropped an octave.
        expect(voicingShape(frets('2x221x'), 'F#m7b5')).toBe('Drop 3 (strings 2-4, 6)')
        expect(voicingShape(frets('3x232x'), 'Gdim7')).toBe('Drop 3 (strings 2-4, 6)')
        // C3 G3 A3 E4: G3 A3 C4 E4 with C4, second from the top, dropped an octave.
        expect(voicingShape(frets('x3525x'), 'C6')).toBe('Drop 2 (strings 2-5)')
        expect(voicingShape(frets('3524xx'), 'G6')).toBe('Drop 2 (strings 3-6)')
        // The CAGED name comes first: Cmaj7 x3545x is the A shape with its top string muted.
        expect(voicingShape(frets('x3545x'), 'Cmaj7')).toBe('A shape')
    })

    it('names the Hendrix grip', () => {
        expect(voicingShape(frets('x3234x'), 'C7#9')).toBe('Hendrix chord')
        expect(voicingShape(frets('x7678x'), 'E7#9')).toBe('Hendrix chord')
    })

    it('names voicings with open strings up the neck by where the open strings ring', () => {
        expect(voicingShape(frets('xx0775'), 'D')).toBe('Open bass')
        expect(voicingShape(frets('x07555'), 'Am')).toBe('Open bass')
        expect(voicingShape(frets('780707'), 'Bdim')).toBe('Open strings')
        expect(voicingShape(frets('070000'), 'Em7')).toBe('Open strings')
    })

    it('gives every voicing of the common chords a name, and keeps the names it gave', () => {
        const roots = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B']
        const suffixes = ['', 'm', '7', 'm7', 'maj7', 'dim', 'aug', 'sus4', 'sus2']
        const unnamed = roots.flatMap((r) =>
            suffixes.flatMap((s) =>
                generateVoicings(r + s)
                    .filter((v) => v.shape === null)
                    .map((v) => `${r + s} ${show(v.frets)}`)
            )
        )
        expect(unnamed).toEqual([])
        expect(voicingShape(frets('133211'), 'F')).toBe('E shape')
        expect(voicingShape(frets('x5777x'), 'D')).toBe('A shape')
        expect(voicingShape(frets('x32010'), 'C')).toBe('Open')
    })
})
