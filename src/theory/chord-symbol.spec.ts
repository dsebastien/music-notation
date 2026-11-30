import { describe, expect, it } from 'bun:test'
import { parseChord } from './chord-symbol.js'
import { readChord } from './chord-name.js'
import { toLetters } from './naming.js'
import { chordNoteSet } from './note-set.js'

describe('parseChord', () => {
    it('spells chord symbols out in ASCII', () => {
        expect(parseChord('F#m7')).toMatchObject({
            root: 'F#',
            quality: 'Minor 7',
            name: 'F Sharp Minor 7'
        })
        expect(parseChord('A')?.name).toBe('A Major')
        expect(parseChord('Bb7')?.name).toBe('B Flat 7')
        expect(parseChord('C/G')).toMatchObject({ bass: 'G', name: 'C Major over G' })
        expect(parseChord('E5')?.name).toBe('E 5')
        expect(parseChord('Bm7b5')?.quality).toBe('Minor 7 flat 5')
        expect(parseChord('F♯m')?.name).toBe('F Sharp Minor')
        expect(parseChord('C6/9')).toMatchObject({ quality: '6/9', bass: null })
        expect(parseChord('Cm(maj7)')?.quality).toBe('Minor major 7')
        expect(parseChord('C7b9')).toMatchObject({ quality: '7b9', name: 'C 7b9' })
        expect(parseChord('Cm11')?.quality).toBe('m11')
    })

    it('reads double sharps and double flats', () => {
        expect(parseChord('F##dim')).toMatchObject({
            root: 'F##',
            quality: 'Diminished',
            name: 'F Double Sharp Diminished'
        })
        expect(parseChord('Fxdim')?.root).toBe('F##')
        // x before a digit is a chord sheet's count (Ax2), not a double sharp.
        expect(parseChord('Ax2')).toBeNull()
        expect(parseChord('C##dim7')?.quality).toBe('Diminished 7')
        expect(parseChord('Ebbm7/Bbb')).toMatchObject({ root: 'Ebb', bass: 'Bbb' })
        expect(parseChord('Bbb')?.name).toBe('B Double Flat Major')
        // The longest accidental is the root's, as a single flat is (Cb5 is a C♭ power chord).
        expect(parseChord('Cbb5')?.name).toBe('C Double Flat 5')
        expect(parseChord('C(#5)')?.root).toBe('C')
    })

    it('reads the mi and ma of lead sheets as minor and major, the symbol as typed (#157)', () => {
        const qualities: [string, string][] = [
            ['Cmi', 'Minor'],
            ['Dmi', 'Minor'],
            ['Cmi7', 'Minor 7'],
            ['Cmi7b5', 'Minor 7 flat 5'],
            ['Cmi9', 'Minor 9'],
            ['Cmi6', 'Minor 6'],
            ['Cma', 'Major'],
            ['Cma7', 'Major 7'],
            ['Cma9', 'Major 9'],
            ['Cmin7b5', 'Minor 7 flat 5'],
            ['Cmi(maj7)', 'Minor major 7']
        ]
        for (const [symbol, quality] of qualities) {
            expect(parseChord(symbol)?.quality).toBe(quality)
            const capitals = symbol.replace(
                /^([A-G])(mi|ma)(?![a-z])/,
                (_, r: string, s: string) => r + s.toUpperCase()
            )
            expect(parseChord(capitals)?.quality).toBe(quality)
        }
        expect(parseChord('Cmi7')).toMatchObject({ symbol: 'Cmi7', name: 'C Minor 7' })
        expect(parseChord('F#mi7/E')).toMatchObject({ root: 'F#', bass: 'E', quality: 'Minor 7' })
        // Other suffixes tonal knows get the m spelling as their quality, as Cm11 does.
        expect(parseChord('Cmi11')?.quality).toBe('m11')
        // The same notes; the title keeps the spelling as typed.
        const notes = (symbol: string) => ({ ...chordNoteSet(symbol)!, title: '' })
        expect(notes('Cmi7')).toEqual(notes('Cm7'))
        expect(notes('Cma7')).toEqual(notes('Cmaj7'))
        expect(chordNoteSet('Cmi7')?.title).toBe('Cmi7')
        // Words that start with mi or ma are not these spellings.
        expect(parseChord('Cmaj7')?.quality).toBe('Major 7')
        expect(parseChord('Cmix')).toBeNull()
    })

    it('reads solfège: a capital Mi is the note E, a lowercase mi the minor (#157)', () => {
        const solfege = (text: string) => readChord(toLetters(text, 'solfege', { chord: true }))
        expect(solfege('Do mi')).toMatchObject({ root: 'C', quality: 'Minor' })
        expect(solfege('Do mi7')).toMatchObject({ root: 'C', quality: 'Minor 7' })
        expect(toLetters('Do Mi', 'solfege', { chord: true })).toBe('C E')
        expect(solfege('Do Mi')).toBeNull()
    })

    it('rejects what is not a chord symbol', () => {
        expect(parseChord('Hello')).toBeNull()
        expect(parseChord('Cxyz')).toBeNull()
    })
})
