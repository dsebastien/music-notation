/**
 * What every fretted drawing shares with guitar chord diagrams: the standard tuning and how a dot
 * writes its note. Apart from the chord diagram (`guitar.ts`), so a fretboard alone (a tab's neck,
 * #100) doesn't bring the chord diagram and its fingering words with it.
 */
import { chromaOf, nameOf } from '../theory/pitch.js'

/** Standard tuning, lowest string first. */
export const STANDARD_TUNING = [40, 45, 50, 55, 59, 64]

/**
 * A note name as guitar charts write it on a dot: a double sharp or flat becomes the plain note
 * (E7#9's F## is G, Bbb is A); any other name or label stays.
 */
export function chartNoteName(name: string): string {
    if (!/^[A-G](##|bb)$/.test(name)) return name
    return nameOf(chromaOf(name)!, name.endsWith('b'))
}
