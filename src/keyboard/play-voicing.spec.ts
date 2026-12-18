import { describe, expect, it } from 'bun:test'
import { ChordType, Interval, ScaleType } from 'tonal'
import { chordNoteSet, listNoteSet } from '../theory/note-set.js'
import { chordVoicingIn, semitonesOf } from './play-voicing.js'

describe('semitonesOf (#100: a keyboard drawn without tonal)', () => {
    it("gives tonal's semitones for every interval of its chords and scales", () => {
        const names = new Set<string>()
        for (const chord of ChordType.all()) for (const name of chord.intervals) names.add(name)
        for (const scale of ScaleType.all()) for (const name of scale.intervals) names.add(name)
        expect(names.size).toBeGreaterThan(20)
        const differ = [...names].filter((name) => semitonesOf(name) !== Interval.semitones(name))
        expect(differ).toEqual([])
    })

    it('reads every spelling tonal reads, and nothing it rejects', () => {
        const names: string[] = ['', 'x', '0P', '3P', '5M', '5m', 'P', '3', '-0M', '3MM', 'mm3']
        for (let n = 1; n <= 16; n++)
            for (const q of ['P', 'M', 'm', 'd', 'dd', 'A', 'AA', 'AAA'])
                for (const name of [`${n}${q}`, `-${n}${q}`, `+${n}${q}`, `${q}${n}`, `-${q}${n}`])
                    names.push(name)
        const differ = names.filter((name) => {
            const tonal = Interval.semitones(name)
            const own = semitonesOf(name)
            return Number.isNaN(tonal) ? !Number.isNaN(own) : own !== tonal
        })
        expect(differ).toEqual([])
    })
})

const voicing = (symbol: string, from = 60, to = 83) =>
    chordVoicingIn(chordNoteSet(symbol)!, from, to)

describe('chordVoicingIn (#61)', () => {
    it('plays root position from the lowest root drawn', () => {
        // C4–B5: G4 B4 D5 F5, not the 8 lit keys from D4.
        expect(voicing('G7')).toEqual([67, 71, 74, 77])
        expect(voicing('C')).toEqual([60, 64, 67])
        // The 9th sits above the 7th.
        expect(voicing('C9')).toEqual([60, 64, 67, 70, 74])
        expect(voicing('Am')).toEqual([69, 72, 76])
    })

    it('keeps every note on a drawn key: a note past the last key goes an octave down', () => {
        // One octave, C4–B4: G4 B4, then D and F fall to D4 and F4.
        expect(voicing('G7', 60, 71)).toEqual([62, 65, 67, 71])
    })

    it('puts the bass of a slash chord at the bottom, the other notes close above it', () => {
        expect(voicing('C/E')).toEqual([64, 67, 72])
        expect(voicing('C/Bb')).toEqual([70, 72, 76, 79])
    })

    it('falls back to the lit keys when a narrow range has no room for every chord tone', () => {
        // C/G within C4-C5: G4 C5, and E has no key above G4.
        expect(voicing('C/G', 60, 72)).toBeNull()
        expect(voicing('C/G', 60, 71)).toBeNull()
        // Room enough: G4 C5 E5.
        expect(voicing('C/G', 60, 76)).toEqual([67, 72, 76])
        // A root position whose 9th falls below the first key (E4-C5: D4 is not drawn).
        expect(voicing('C9', 64, 72)).toBeNull()
    })

    it('leaves exact pitches, lists without a root and ranges without a root key alone', () => {
        const exact = chordNoteSet('C')!
        exact.pitches = [48, 60, 64, 67]
        expect(chordVoicingIn(exact, 48, 71)).toBeNull()
        expect(chordVoicingIn(listNoteSet('C E G')!, 60, 83)).toBeNull()
        expect(voicing('G7', 60, 66)).toBeNull()
    })
})
