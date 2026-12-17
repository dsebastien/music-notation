/** Tunings of fretted instruments: open-string pitches (MIDI), lowest string first. */
import { languageFrom, t, type Language } from '../i18n/index.js'
import { chromaOf, midiOf } from '../theory/pitch.js'
import {
    RESTRING,
    TUNING_ROWS,
    type TuningFamily,
    type TuningInstrument,
    type TuningRestring
} from './tuning-names.js'

export type { TuningFamily, TuningInstrument, TuningRestring } from './tuning-names.js'

/** One named tuning, as `tunings()` lists it. */
export interface TuningInfo {
    /** A stable id, the same in every language: `drop-d`, `open-g`. */
    id: string
    /** Its name in the language asked: "Open G", "Accord ouvert de sol". */
    name: string
    /** Other names it goes by, in the language asked first; each one works in `tuning:`. */
    aliases: string[]
    /** The open strings, lowest first, with octaves: `['D2', 'G2', 'D3', 'G3', 'B3', 'D4']`. */
    notes: string[]
    /** The same as MIDI numbers. */
    pitches: number[]
    instrument: TuningInstrument
    strings: number
    family: TuningFamily
    /** The lowest and the highest open string (a re-entrant ukulele's lowest is its C4). */
    lowest: string
    highest: string
    /**
     * Null when the instrument's usual strings do. Else the strings go far from their standard
     * pitch: `lighter` gauges, `heavier` gauges (or a baritone), or a `set` made for the tuning.
     */
    restring: TuningRestring | null
}

interface Entry {
    id: string
    names: Record<Language, string>
    aliases: Record<Language, string[]>
    notes: string[]
    pitches: number[]
    family: TuningFamily
    instrument: TuningInstrument
    restring: TuningRestring | null
}

const split = (text: string) => (text ? text.split('|') : [])

const ENTRIES: readonly Entry[] = TUNING_ROWS.map(([id, en, fr, notes, family, enA, frA, inst]) => {
    const list = notes.split(' ')
    return {
        id,
        names: { en, fr },
        aliases: { en: split(enA ?? ''), fr: split(frA ?? '') },
        notes: list,
        pitches: list.map((n) => midiOf(n)!),
        family,
        instrument: inst ?? 'guitar',
        restring: RESTRING[id] ?? null
    }
})

/** Sharps and flats that name one note, as a name is written lowercase: c# and db, do# and réb. */
const ENHARMONIC: Record<string, string> = {}
for (const [a, b] of [
    ['c#', 'db'],
    ['d#', 'eb'],
    ['f#', 'gb'],
    ['g#', 'ab'],
    ['a#', 'bb'],
    ['do#', 'reb'],
    ['re#', 'mib'],
    ['fa#', 'solb'],
    ['sol#', 'lab'],
    ['la#', 'sib']
]) {
    ENHARMONIC[a!] = b!
    ENHARMONIC[b!] = a!
}

/**
 * Words of a name, lowercase, without accents; ♯ ♭ "sharp" "flat" "dièse" "bémol" as # and b; a
 * last "tuning" and a first "accordage" (and its "en") left out: "Open G tuning" is "open g".
 */
function words(text: string): string[] {
    const list = text
        .trim()
        .replace(/\s*\(.*\)$/, '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/♯/g, '#')
        .replace(/♭/g, 'b')
        .replace(/\s*\b(?:sharp|diese)\b/g, '#')
        .replace(/\s*\b(?:flat|bemol)\b/g, 'b')
        .split(/[\s\-_'’.,/]+/)
        .filter(Boolean)
    if (list.length > 1 && list.at(-1) === 'tuning') list.pop()
    if (list.length > 1 && list[0] === 'accordage') list.shift()
    if (list.length > 1 && list[0] === 'en') list.shift()
    return list
}

/**
 * How a name is looked up: its words run together ("Drop-D", "drop d" and "DROP D" are one);
 * "(…)" at the end is left out, as before.
 */
export const tuningKey = (text: string): string => words(text).join('')

/** Every key of a name: the same note written with a sharp or a flat reads alike. */
export function tuningKeys(name: string): string[] {
    let out = [[] as string[]]
    for (const word of words(name)) {
        const other = ENHARMONIC[word]
        out = out.flatMap((w) =>
            other
                ? [
                      [...w, word],
                      [...w, other]
                  ]
                : [[...w, word]]
        )
    }
    return out.map((w) => w.join(''))
}

const BY_KEY = new Map<string, Entry>()
for (const entry of ENTRIES) {
    const all = [entry.id, ...Object.values(entry.names), ...Object.values(entry.aliases).flat()]
    for (const name of all) {
        for (const key of tuningKeys(name)) if (!BY_KEY.has(key)) BY_KEY.set(key, entry)
    }
}

/** The named tuning a text names, or undefined. */
const named = (text: string): Entry | undefined => BY_KEY.get(tuningKey(text))

/**
 * "standard", "Drop D", "open D minor", "accord ouvert de sol", "E2 A2 D3 G3 B3 E4", or letters
 * only ("DADGAD", "EbAbDbGbBbEb"): letters get octaves going up from the one closest to E2. Names
 * read in any case, with or without spaces and hyphens, sharps and flats as # ♯ b ♭ or the
 * other spelling (Eb or D#), in English or French. Null when invalid.
 */
export function parseTuning(text: string): number[] | null {
    const entry = named(text)
    return entry ? [...entry.pitches] : notesOf(text)
}

/** A tuning written as notes, with octaves or letters only; null when it isn't one. */
export function notesOf(text: string): number[] | null {
    const trimmed = text.trim()
    const spaced = trimmed.split(/[\s,]+/).filter(Boolean)
    if (spaced.length > 1 && spaced.every((t) => midiOf(t) !== null)) {
        return spaced.map((t) => midiOf(t)!)
    }
    // A "b" is a flat only after an uppercase letter: "eadgbe" is six strings, "EbAb…" are flats.
    const names = spaced.length > 1 ? spaced : (trimmed.match(/[A-G][#♯b♭]?|[a-g][#♯♭]?/g) ?? [])
    if (names.length < 2 || names.join('') !== spaced.join('')) return null
    const midis: number[] = []
    for (const name of names) {
        const chroma = chromaOf(name)
        if (chroma === null) return null
        const previous = midis[midis.length - 1]
        if (previous === undefined) {
            // The octave whose pitch is closest to E2 (40).
            const candidates = [28, 40, 52].map((c) => c - (c % 12) + chroma)
            midis.push(candidates.reduce((a, b) => (Math.abs(b - 40) < Math.abs(a - 40) ? b : a)))
        } else {
            let midi = previous - (previous % 12) + chroma
            while (midi <= previous) midi += 12
            midis.push(midi)
        }
    }
    return midis
}

/**
 * The open strings' note names as a tuning writes them, lowest first ("half step down": Eb Ab Db
 * Gb Bb Eb; "Bb1 Eb2 …": Bb Eb …), for words that name strings. Null when the tuning doesn't read.
 */
export function tuningNames(text: string): string[] | null {
    const entry = named(text)
    if (entry) return entry.notes.map((n) => n.replace(/-?\d+$/, ''))
    const trimmed = text.trim()
    if (!parseTuning(trimmed)) return null
    const spaced = trimmed.split(/[\s,]+/).filter(Boolean)
    const names = spaced.length > 1 ? spaced : (trimmed.match(/[A-G][#♯b♭]?|[a-g][#♯♭]?/g) ?? [])
    return names.map((n) => {
        const letter = n.charAt(0).toUpperCase()
        const accidental = n
            .slice(1)
            .replace(/-?\d+$/, '')
            .replace('♯', '#')
            .replace('♭', 'b')
        return letter + accidental
    })
}

/** The options of the tuning helpers: the language of the names (English by default). */
export interface TuningOptions {
    /** `'en'`, `'fr'` (any case or region: `'fr-BE'`); else the language of the drawing. */
    language?: string
}

const pitchesOf = (tuning: string | readonly (string | number)[]): number[] | null => {
    if (typeof tuning === 'string') return parseTuning(tuning)
    const out = tuning.map((p) => (typeof p === 'number' ? p : midiOf(p)))
    return out.every((p): p is number => p !== null && Number.isInteger(p))
        ? out.length > 1
            ? out
            : null
        : null
}

const sameNotes = (a: readonly number[], b: readonly number[]) =>
    a.length === b.length && a.every((p, i) => p === b[i])

/** The named tuning whose open strings are exactly these (octaves count), or undefined. */
function entryOf(tuning: string | readonly (string | number)[]): Entry | undefined {
    const pitches = pitchesOf(tuning)
    return pitches ? ENTRIES.find((e) => sameNotes(e.pitches, pitches)) : undefined
}

/**
 * The name of a tuning from its notes, lowest string first (`['C2', 'G2', 'D3', 'A3', 'E4',
 * 'G4']`, MIDI numbers, or a `tuning:` text): "New standard". Octaves count: E3 A3 D4 G4 B3 E4
 * is Nashville, not standard. Null when no named tuning has these notes.
 */
export function nameOfTuning(
    tuning: string | readonly (string | number)[],
    options: TuningOptions = {}
): string | null {
    const entry = entryOf(tuning)
    return entry ? entry.names[languageFrom(options.language)] : null
}

const FAMILIES: readonly TuningFamily[] = [
    'standard',
    'lowered',
    'drop',
    'open',
    'modal',
    'regular',
    'other'
]

/** The options of `tunings()`. */
export interface TuningListOptions extends TuningOptions {
    /** Only the tunings of this instrument. */
    instrument?: TuningInstrument
    /** Only the tunings a diagram of at most this many strings draws (a voicings block: 8). */
    maxStrings?: number
}

function infoOf(entry: Entry, language: Language): TuningInfo {
    // French players also say the English names: those come after the French ones.
    const aliases = [
        ...entry.aliases[language],
        ...(language === 'en' ? [] : [entry.names.en, ...entry.aliases.en])
    ].filter((a, i, all) => a !== entry.names[language] && all.indexOf(a) === i)
    const sorted = [...entry.pitches].sort((a, b) => a - b)
    const noteAt = (midi: number) => entry.notes[entry.pitches.indexOf(midi)]!
    return {
        id: entry.id,
        name: entry.names[language],
        aliases,
        notes: [...entry.notes],
        pitches: [...entry.pitches],
        instrument: entry.instrument,
        strings: entry.notes.length,
        family: entry.family,
        lowest: noteAt(sorted[0]!),
        highest: noteAt(sorted.at(-1)!),
        restring: entry.restring
    }
}

/**
 * Every named tuning, for apps that offer a list (with a search on names and aliases), grouped
 * by family (standard, lowered, drop, open, modal, regular, other), in the language asked.
 */
export function tunings(options: TuningListOptions = {}): TuningInfo[] {
    const language = languageFrom(options.language)
    return FAMILIES.flatMap((family) =>
        ENTRIES.filter(
            (e) =>
                e.family === family &&
                (!options.instrument || e.instrument === options.instrument) &&
                (options.maxStrings === undefined || e.notes.length <= options.maxStrings)
        ).map((e) => infoOf(e, language))
    )
}

/** Edits from one text to another (a swap of two letters is one), for near names. */
function distance(a: string, b: string): number {
    const d = Array.from({ length: a.length + 1 }, (_, i) =>
        Array.from({ length: b.length + 1 }, (_, j) => (i === 0 ? j : j === 0 ? i : 0))
    )
    for (let i = 1; i <= a.length; i++) {
        for (let j = 1; j <= b.length; j++) {
            const cost = a[i - 1] === b[j - 1] ? 0 : 1
            let best = Math.min(d[i - 1]![j]! + 1, d[i]![j - 1]! + 1, d[i - 1]![j - 1]! + cost)
            if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
                best = Math.min(best, d[i - 2]![j - 2]! + 1)
            }
            d[i]![j] = best
        }
    }
    return d[a.length]![b.length]!
}

/**
 * The named tunings closest to a name that doesn't read ("opne d": Open D), nearest first, at
 * most three, in the language asked. Empty when none is close.
 */
export function similarTunings(text: string, options: TuningOptions = {}): string[] {
    const key = tuningKey(text)
    if (!key) return []
    const language = languageFrom(options.language)
    const limit = key.length <= 4 ? 1 : key.length <= 8 ? 2 : 3
    const best = new Map<Entry, number>()
    for (const [name, entry] of BY_KEY) {
        // A name that starts with what was written is close too ("drop" for the drop tunings),
        // and one that holds it ("ouvert de sol" in "accord ouvert de sol").
        const d =
            key.length >= 4 && name.startsWith(key)
                ? 1
                : key.length >= 6 && name.includes(key)
                  ? 2
                  : distance(key, name)
        if (d <= limit && d < (best.get(entry) ?? Infinity)) best.set(entry, d)
    }
    // The nearest ones only: "opne d" is Open D, not Open G as well.
    const nearest = Math.min(...best.values())
    return [...best]
        .filter(([, d]) => d === nearest)
        .slice(0, 3)
        .map(([entry]) => entry.names[language])
}

/**
 * The message for a tuning that doesn't read, in the language of the drawing: what to write, and
 * the nearest names ("Unknown tuning "opne d". Did you mean Open D? …").
 */
export function unknownTuning(text: string): string {
    const near = similarTunings(text)
    return near.length
        ? t('tuning.didYouMean', {
              text,
              names:
                  near.length > 1
                      ? t('tuning.orList', {
                            head: near.slice(0, -1).join(', '),
                            last: near.at(-1)!
                        })
                      : near[0]!
          })
        : t('tuning.unknown', { text })
}

/** One string to retune: as guitarists count it (1 the highest), from a note to another. */
export interface RetuneStep {
    /** 1 for the highest string. */
    string: number
    from: string
    to: string
    /** Half steps up (positive) or down (negative); 0 when the string stays. */
    semitones: number
}

/** The usual tuning a named one is changed from: its instrument's standard, as many strings. */
function referenceOf(pitches: readonly number[], entry: Entry | undefined): Entry | undefined {
    // A standard tuning is its own reference (a baritone ukulele is not a ukulele retuned).
    if (entry?.family === 'standard') return entry
    // Four strings without a name: a bass below the guitar's low E, else a ukulele.
    const instrument =
        entry?.instrument ??
        (pitches.length === 4 ? (Math.min(...pitches) < 40 ? 'bass' : 'ukulele') : 'guitar')
    return ENTRIES.find(
        (e) =>
            e.family === 'standard' &&
            e.instrument === instrument &&
            e.notes.length === pitches.length
    )
}

/**
 * What to change, string by string, to go from one tuning to another, lowest string first: the
 * reference is the instrument's standard tuning with as many strings (six strings: standard;
 * seven: 7-string; four: ukulele for a ukulele tuning, else bass) unless `from` is given. Null
 * when a tuning doesn't read, or the string counts differ.
 */
export function retuneSteps(
    tuning: string | readonly (string | number)[],
    from?: string | readonly (string | number)[]
): RetuneStep[] | null {
    const target = pitchesOf(tuning)
    if (!target) return null
    const start =
        from === undefined ? referenceOf(target, entryOf(tuning))?.pitches : pitchesOf(from)
    if (!start || start.length !== target.length) return null
    const toNames =
        (typeof tuning === 'string' ? tuningNames(tuning) : null) ??
        entryOf(tuning)?.notes.map((n) => n.replace(/-?\d+$/, '')) ??
        target.map((p) => noteName(p))
    const fromNames =
        (typeof from === 'string' ? tuningNames(from) : null) ??
        entryOf(start)?.notes.map((n) => n.replace(/-?\d+$/, '')) ??
        start.map((p) => noteName(p))
    return target.map((p, s) => ({
        string: target.length - s,
        from: fromNames[s]!,
        to: toNames[s]!,
        semitones: p - start[s]!
    }))
}

const SHARPS = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B']
const noteName = (midi: number) => SHARPS[((midi % 12) + 12) % 12]!

/**
 * The open strings a tuning is changed from (`retuneSteps` without `from`): the instrument's
 * standard tuning with as many strings. Null when the tuning doesn't read or has no reference.
 */
export function referencePitches(tuning: string | readonly (string | number)[]): number[] | null {
    const target = pitchesOf(tuning)
    const reference = target ? referenceOf(target, entryOf(tuning)) : undefined
    return reference ? [...reference.pitches] : null
}

/** The open strings of a tuning written as a text, notes or MIDI numbers; null when invalid. */
export { pitchesOf as tuningPitches }
