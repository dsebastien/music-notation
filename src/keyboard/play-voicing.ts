/**
 * What a keyboard drawing a chord in every octave plays (#61): one voicing, not every lit key.
 */
import type { NoteSet } from '../theory/note-set.js'
import { chromaOf, splitChordSymbol } from '../theory/pitch.js'

const pc = (midi: number) => ((midi % 12) + 12) % 12

/** Interval names as tonal writes and reads them: "3M", "M3", "-5P", "-P5", "11A". */
const INTERVAL = /^(?:([-+]?\d+)(d+|m|M|P|A+)|(A+|P|M|m|d+)([-+]?\d+)|([-+])(A+|P|M|m|d+)(\d+))$/
const SIZES = [0, 2, 4, 5, 7, 9, 11]

/**
 * The semitones of an interval name, as tonal's `Interval.semitones` gives them (a spec checks
 * every interval of its chords and scales): NaN for a name that isn't one. Here, so a keyboard
 * draws without tonal (a tab's neck, #100, is in the tab bundle, which has no tonal).
 */
export function semitonesOf(name: string): number {
    const m = INTERVAL.exec(name)
    if (!m) return NaN
    const [number, quality] = m[1] ? [m[1], m[2]!] : m[3] ? [m[4]!, m[3]] : [m[5]! + m[7]!, m[6]!]
    const num = Number(number)
    if (num === 0) return NaN
    const step = (Math.abs(num) - 1) % 7
    const perfect = step === 0 || step === 3 || step === 4
    if (perfect ? quality === 'M' || quality === 'm' : quality === 'P') return NaN
    const alt =
        quality === 'M' || quality === 'P'
            ? 0
            : quality === 'm'
              ? -1
              : quality[0] === 'A'
                ? quality.length
                : -(perfect ? quality.length : quality.length + 1)
    const octaves = Math.floor((Math.abs(num) - 1) / 7)
    return Math.sign(num) * (SIZES[step]! + alt + 12 * octaves)
}

/**
 * One voicing of a chord within the keys `from`–`to` (MIDI), struck as a block: root position
 * from the lowest root drawn (G7: G B D F, C9: C E G Bb D), each note an octave lower when it
 * would pass the last key. A slash chord takes its lowest bass key, then the chord's other notes
 * in close position above it (C/E: E G C). Null when the set has exact pitches (they play as
 * drawn), no root, no root key within the range, or when the range is too narrow for a voicing
 * with every chord tone (C/G within C4-C5 has no room for E above G4): the lit keys play then.
 */
export function chordVoicingIn(set: NoteSet, from: number, to: number): number[] | null {
    if (set.pitches || set.root === null || from > to) return null
    const root = set.root
    const bassName = splitChordSymbol(set.title)?.bass
    const bass = bassName ? chromaOf(bassName) : null
    const lowest = (chroma: number, above: number) => {
        for (let midi = Math.max(from, above); midi <= to; midi++)
            if (pc(midi) === chroma) return midi
        return null
    }
    // Every chord tone sounds, or the voicing isn't one.
    const whole = (notes: number[]) => {
        const sounding = new Set(notes.map(pc))
        return set.members.every((m) => sounding.has(m.chroma))
            ? [...new Set(notes)].sort((a, b) => a - b)
            : null
    }
    if (bass !== null && bass !== undefined && bass !== root) {
        const low = lowest(bass, from)
        // Each other note on its lowest key above the bass; one with no key there is left out.
        if (low !== null)
            return whole([
                low,
                ...set.members
                    .filter((m) => m.chroma !== bass)
                    .map((m) => lowest(m.chroma, low + 1))
                    .filter((midi): midi is number => midi !== null)
            ])
    }
    const start = lowest(root, from)
    if (start === null) return null
    const notes = set.members
        .filter((m) => m.interval !== null && m.chroma !== bass)
        .map((m) => {
            const steps = semitonesOf(m.interval!)
            let midi = start + (!Number.isFinite(steps) ? pc(m.chroma - root) : steps)
            while (midi > to) midi -= 12
            return midi
        })
        .filter((midi) => midi >= from)
    return whole([start, ...notes])
}
