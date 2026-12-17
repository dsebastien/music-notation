/**
 * Named tunings (#54, #188): every name's notes, the names of origin/main kept as they were,
 * aliases, near names in the message, the name found from the notes, the list for apps and what
 * to change from standard.
 */
import { describe, expect, it } from 'bun:test'
import {
    nameOfTuning,
    notesOf,
    parseTuning,
    retuneSteps,
    similarTunings,
    tuningKey,
    tuningKeys,
    tuningNames,
    tunings,
    unknownTuning
} from './tuning.js'
import { RESTRING, TUNING_ROWS } from './tuning-names.js'
import { retuneInWords } from './retune.js'
import { midiOf } from '../theory/pitch.js'
import { withLanguage } from '../i18n/translate.js'
import { withNaming } from '../theory/naming.js'

const midis = (notes: string) => notes.split(' ').map((n) => midiOf(n)!)

/** The names of origin/main (0.28.1) and their notes: none may change (#188). */
const BEFORE: Record<string, string> = {
    'standard': 'E2 A2 D3 G3 B3 E4',
    'drop d': 'D2 A2 D3 G3 B3 E4',
    'drop c': 'C2 G2 C3 F3 A3 D4',
    'drop b': 'B1 F#2 B2 E3 G#3 C#4',
    'drop a': 'A1 E2 A2 D3 F#3 B3',
    'double drop d': 'D2 A2 D3 G3 B3 D4',
    'dadgad': 'D2 A2 D3 G3 A3 D4',
    'open g': 'D2 G2 D3 G3 B3 D4',
    'open d': 'D2 A2 D3 F#3 A3 D4',
    'open e': 'E2 B2 E3 G#3 B3 E4',
    'open c': 'C2 G2 C3 G3 C4 E4',
    'open a': 'E2 A2 E3 A3 C#4 E4',
    'half step down': 'Eb2 Ab2 Db3 Gb3 Bb3 Eb4',
    'whole step down': 'D2 G2 C3 F3 A3 D4',
    'modal c6': 'C2 A2 C3 G3 C4 E4',
    'c6': 'C2 A2 C3 G3 C4 E4',
    'bass': 'E1 A1 D2 G2',
    'ukulele': 'G4 C4 E4 A4'
}

/** Every named tuning and its open strings, lowest first, checked against tuning references. */
const NOTES: Record<string, string> = {
    'standard': 'E2 A2 D3 G3 B3 E4',
    'seven-string': 'B1 E2 A2 D3 G3 B3 E4',
    'eight-string': 'F#1 B1 E2 A2 D3 G3 B3 E4',
    'bass': 'E1 A1 D2 G2',
    'ukulele': 'G4 C4 E4 A4',
    'baritone-ukulele': 'D3 G3 B3 E4',
    'half-step-down': 'Eb2 Ab2 Db3 Gb3 Bb3 Eb4',
    'whole-step-down': 'D2 G2 C3 F3 A3 D4',
    'c-sharp-standard': 'C#2 F#2 B2 E3 G#3 C#4',
    'c-standard': 'C2 F2 Bb2 Eb3 G3 C4',
    'b-standard': 'B1 E2 A2 D3 F#3 B3',
    'a-standard': 'A1 D2 G2 C3 E3 A3',
    'drop-d': 'D2 A2 D3 G3 B3 E4',
    'drop-c-sharp': 'C#2 G#2 C#3 F#3 A#3 D#4',
    'drop-c': 'C2 G2 C3 F3 A3 D4',
    'drop-b': 'B1 F#2 B2 E3 G#3 C#4',
    'drop-b-flat': 'Bb1 F2 Bb2 Eb3 G3 C4',
    'drop-a': 'A1 E2 A2 D3 F#3 B3',
    'drop-e-flat': 'Eb2 Bb2 Eb3 Ab3 C4 F4',
    'double-drop-d': 'D2 A2 D3 G3 B3 D4',
    'double-drop-c': 'C2 G2 C3 F3 A3 C4',
    'double-drop-b': 'B1 F#2 B2 E3 G#3 B3',
    'double-drop-a': 'A1 E2 A2 D3 F#3 A3',
    'open-g': 'D2 G2 D3 G3 B3 D4',
    'open-d': 'D2 A2 D3 F#3 A3 D4',
    'open-e': 'E2 B2 E3 G#3 B3 E4',
    'open-c': 'C2 G2 C3 G3 C4 E4',
    'open-a': 'E2 A2 E3 A3 C#4 E4',
    'open-a-low-third': 'E2 A2 C#3 E3 A3 E4',
    'open-f': 'F2 A2 C3 F3 C4 F4',
    'open-f-low-c': 'C2 F2 C3 F3 A3 C4',
    'open-c-sharp': 'C#2 G#2 C#3 F3 G#3 C#4',
    'open-e-flat': 'Eb2 Bb2 Eb3 G3 Bb3 Eb4',
    'open-d5': 'D2 A2 D3 D3 A3 D4',
    'open-e-minor': 'E2 B2 E3 G3 B3 E4',
    'open-d-minor': 'D2 A2 D3 F3 A3 D4',
    'open-g-minor': 'D2 G2 D3 G3 Bb3 D4',
    'open-a-minor': 'E2 A2 E3 A3 C4 E4',
    'open-f-minor': 'F2 C3 F3 Ab3 C4 F4',
    'dadgad': 'D2 A2 D3 G3 A3 D4',
    'gsus4': 'D2 G2 D3 G3 C4 D4',
    'csus2': 'C2 G2 C3 G3 C4 D4',
    'dsus2': 'D2 A2 D3 E3 A3 D4',
    'esus2': 'E2 B2 E3 F#3 B3 E4',
    'c6': 'C2 A2 C3 G3 C4 E4',
    'all-fourths': 'E2 A2 D3 G3 C4 F4',
    'major-thirds': 'E2 G#2 C3 E3 G#3 C4',
    'minor-thirds': 'C2 Eb2 Gb2 A2 C3 Eb3',
    'new-standard': 'C2 G2 D3 A3 E4 G4',
    'nashville': 'E3 A3 D4 G4 B3 E4'
}

describe('the names of origin/main', () => {
    it('keep their notes', () => {
        for (const [name, notes] of Object.entries(BEFORE)) {
            expect([name, parseTuning(name)]).toEqual([name, midis(notes)])
            // Spelled as before, for the words that name strings.
            expect([name, tuningNames(name)]).toEqual([
                name,
                notes.split(' ').map((n) => n.replace(/\d$/, ''))
            ])
        }
    })

    it('read as before when written as notes, letters or with a "(…)"', () => {
        expect(parseTuning('E2 A2 D3 G3 B3 E4')).toEqual(midis('E2 A2 D3 G3 B3 E4'))
        expect(parseTuning('DADGAD')).toEqual(midis('D2 A2 D3 G3 A3 D4'))
        expect(parseTuning('EbAbDbGbBbEb')).toEqual(midis('Eb2 Ab2 Db3 Gb3 Bb3 Eb4'))
        expect(parseTuning('eadgbe')).toEqual(midis('E2 A2 D3 G3 B3 E4'))
        expect(parseTuning('D A D G B E')).toEqual(midis('D2 A2 D3 G3 B3 E4'))
        expect(parseTuning('C G C F A D')).toEqual(midis('C2 G2 C3 F3 A3 D4'))
        expect(parseTuning('Drop D (DADGBE)')).toEqual(midis('D2 A2 D3 G3 B3 E4'))
        expect(parseTuning('E1 A1 D2 G2')).toEqual(midis('E1 A1 D2 G2'))
        expect(tuningNames('Bb1 Eb2 Ab2 Db3 F3 Bb3')).toEqual(['Bb', 'Eb', 'Ab', 'Db', 'F', 'Bb'])
        expect(parseTuning('nonsense')).toBeNull()
        expect(parseTuning('')).toBeNull()
    })
})

describe('every named tuning', () => {
    it('has its notes, with octaves', () => {
        const list = tunings()
        expect(list.map((t) => t.id).sort()).toEqual(Object.keys(NOTES).sort())
        for (const tuning of list) {
            expect([tuning.id, tuning.notes.join(' ')]).toEqual([tuning.id, NOTES[tuning.id]!])
            expect(parseTuning(tuning.name)).toEqual(midis(NOTES[tuning.id]!))
        }
    })

    it('has notes no other name has', () => {
        const seen = new Set(tunings().map((t) => t.pitches.join(' ')))
        expect(seen.size).toBe(tunings().length)
    })

    it('has names and aliases that each lead to it alone, in both languages', () => {
        for (const language of ['en', 'fr']) {
            for (const tuning of tunings({ language })) {
                for (const name of [tuning.name, ...tuning.aliases]) {
                    expect([name, parseTuning(name)]).toEqual([name, tuning.pitches])
                }
            }
        }
    })

    it('has no alias that reads otherwise as letters', () => {
        // "DGDGCD" is Gsus4 by name and as letters alike; a name may not change what letters say.
        for (const tuning of tunings()) {
            for (const name of [tuning.name, ...tuning.aliases]) {
                const letters = notesOf(name)
                if (letters) expect([name, letters]).toEqual([name, tuning.pitches])
            }
        }
    })
})

describe('aliases', () => {
    const same = (a: string, b: string) => expect([a, parseTuning(a)]).toEqual([a, parseTuning(b)])

    it('read in any case, with or without spaces and hyphens', () => {
        same('DROP D', 'drop d')
        same('drop-d', 'drop d')
        same('dropd', 'drop d')
        same('Open  D  Minor', 'open d minor')
        same('new standard tuning', 'new standard')
        same('Open G tuning', 'open g')
    })

    it('read sharps and flats written either way, and the other name of the note', () => {
        same('drop c#', 'drop c#')
        same('Drop C♯', 'drop c#')
        same('drop Db', 'drop c#')
        same('drop D♭', 'drop c#')
        same('drop c sharp', 'drop c#')
        same('Eb standard', 'half step down')
        same('E♭ standard', 'half step down')
        same('D# standard', 'half step down')
        same('E flat standard', 'half step down')
        same('drop A#', 'drop bb')
        same('drop D#', 'drop eb')
        same('open Db', 'open c#')
        same('open D#', 'open eb')
        same('Db standard', 'c# standard')
    })

    it('give one tuning several names', () => {
        same('cross-note D', 'open d minor')
        same('open Dm', 'open d minor')
        same('Dsus4', 'dadgad')
        same('D standard', 'whole step down')
        same('high strung', 'nashville')
        same('NST', 'new standard')
        same('7 strings', 'B1 E2 A2 D3 G3 B3 E4')
        same('8-string', 'F#1 B1 E2 A2 D3 G3 B3 E4')
        same('baritone', 'B1 E2 A2 D3 F#3 B3')
        same('Gsus4 (DGDGCD)', 'D2 G2 D3 G3 C4 D4')
    })

    it('read in French, with or without accents', () => {
        same('accord ouvert de sol', 'open g')
        same('Open de ré', 'open d')
        same('open de re', 'open d')
        same('un demi-ton plus bas', 'half step down')
        same('accordage en mi bémol', 'half step down')
        same('un ton plus bas', 'whole step down')
        same('accordage standard', 'standard')
        same('accordage en quartes', 'all fourths')
        same('ré modal', 'dadgad')
        same('Ukulélé baryton', 'D3 G3 B3 E4')
        same('drop do#', 'drop c#')
        same('drop réb', 'drop c#')
    })

    it('holds no alias that another name of its tuning already gives', () => {
        // The lookup reads any case, spaces, hyphens, a last "tuning", a first "accordage en" and
        // either name of a note: an alias that reads like one before it adds nothing.
        const redundant: string[] = []
        for (const [id, en, fr, , , enAliases, frAliases] of TUNING_ROWS) {
            const seen = new Set([id, en, fr].flatMap((name) => tuningKeys(name)))
            for (const alias of [enAliases, frAliases].flatMap((a) => (a ? a.split('|') : []))) {
                const keys = tuningKeys(alias)
                if (keys.some((k) => seen.has(k))) redundant.push(`${id}: ${alias}`)
                for (const k of keys) seen.add(k)
            }
        }
        expect(redundant).toEqual([])
    })

    it('still read the spellings the aliases left out', () => {
        same('half-step down', 'half step down')
        same('E flat standard', 'half step down')
        same('mi bémol', 'half step down')
        same('whole-step down', 'whole step down')
        same('seven-string', '7 strings')
        same('eight-string', '8 strings')
        same('Csus2', 'open csus2')
        same('Dsus2', 'open dsus2')
        same('Esus2', 'open esus2')
        same('celte', 'dadgad')
        same('quartes', 'all fourths')
        same('tierces majeures', 'major thirds')
        same('tierces mineures', 'minor thirds')
        same('high-strung', 'nashville')
        same('accordage standard', 'standard')
        same('open de ré5', 'open d5')
    })

    it('make one key from the words', () => {
        expect(tuningKey(' Drop-D ')).toBe('dropd')
        expect(tuningKey('Open G tuning')).toBe('openg')
        expect(tuningKey('Accordage en mi bémol')).toBe('mib')
    })
})

describe('a name that does not read', () => {
    it('gives the nearest names', () => {
        expect(similarTunings('opne d')).toEqual(['Open D'])
        expect(similarTunings('dadgda')).toEqual(['DADGAD'])
        expect(similarTunings('open f minr')).toEqual(['Open F minor'])
        expect(similarTunings('drop')).toEqual(['Drop D', 'Drop C#', 'Drop C'])
        expect(similarTunings('nashvile')).toEqual(['Nashville'])
        expect(similarTunings('qwertyuiop')).toEqual([])
        expect(similarTunings('opne d', { language: 'fr' })).toEqual(['Open de ré'])
    })

    it('gives the nearest names of a French name that does not read', () => {
        expect(similarTunings('ouvert de sol', { language: 'fr' })).toEqual(['Open de sol'])
        expect(similarTunings('ouvert de ré', { language: 'fr' })).toEqual(['Open de ré'])
        expect(similarTunings('ouvert de sol')).toEqual(['Open G'])
        expect(similarTunings('tierce majeure', { language: 'fr' })).toEqual([
            'Accordage en tierces majeures'
        ])
    })

    it('says what to write, with the nearest names', () => {
        expect(unknownTuning('opne d')).toBe(
            'Unknown tuning "opne d". Did you mean Open D? Else write the open strings, lowest first: E2 A2 D3 G3 B3 E4'
        )
        expect(unknownTuning('drop')).toContain('Did you mean Drop D, Drop C# or Drop C?')
        expect(unknownTuning('xyz')).toBe(
            'Unknown tuning "xyz": write a name (standard, drop D, open G, DADGAD…) or the open strings, lowest first: E2 A2 D3 G3 B3 E4'
        )
        expect(withLanguage('fr', () => unknownTuning('opne d'))).toBe(
            'Accordage « opne d » inconnu. Vouliez-vous dire Open de ré ? Sinon, écrivez les cordes à vide, de la plus grave à la plus aiguë : E2 A2 D3 G3 B3 E4'
        )
    })
})

describe('nameOfTuning', () => {
    it('names notes, MIDI numbers or a tuning text', () => {
        expect(nameOfTuning(['C2', 'G2', 'D3', 'A3', 'E4', 'G4'])).toBe('New standard')
        expect(nameOfTuning(midis('D2 A2 D3 F3 A3 D4'))).toBe('Open D minor')
        expect(nameOfTuning('C2 G2 D3 A3 E4 G4')).toBe('New standard')
        expect(nameOfTuning('cross-note d')).toBe('Open D minor')
        expect(nameOfTuning('DADGAD')).toBe('DADGAD')
        expect(nameOfTuning(['E2', 'A2', 'D3', 'G3', 'B3', 'E4'])).toBe('Standard')
    })

    it('counts octaves', () => {
        expect(nameOfTuning('E3 A3 D4 G4 B3 E4')).toBe('Nashville')
        expect(nameOfTuning('E3 A3 D4 G4 B4 E5')).toBeNull()
        expect(nameOfTuning('G3 C4 E4 A4')).toBeNull()
    })

    it('gives null for notes no name has, or for what is not a tuning', () => {
        expect(nameOfTuning('E2 A2 D3 G3 B3 F4')).toBeNull()
        expect(nameOfTuning(['E2'])).toBeNull()
        expect(nameOfTuning(['X9', 'E2'])).toBeNull()
        expect(nameOfTuning('nonsense')).toBeNull()
    })

    it('names in the language asked, or the one of the drawing', () => {
        expect(nameOfTuning('D2 G2 D3 G3 B3 D4', { language: 'fr' })).toBe('Open de sol')
        expect(nameOfTuning('D2 G2 D3 G3 B3 D4', { language: 'fr-BE' })).toBe('Open de sol')
        expect(withLanguage('fr', () => nameOfTuning('Eb2 Ab2 Db3 Gb3 Bb3 Eb4'))).toBe(
            'Un demi-ton plus bas'
        )
    })
})

describe('tunings()', () => {
    it('lists every tuning, grouped by family', () => {
        const list = tunings()
        const families: string[] = list.map((t) => t.family)
        const order = ['standard', 'lowered', 'drop', 'open', 'modal', 'regular', 'other']
        expect(families).toEqual([...families].sort((a, b) => order.indexOf(a) - order.indexOf(b)))
        expect(new Set(families)).toEqual(new Set(order))
        expect(new Set(list.map((t) => t.id)).size).toBe(list.length)
    })

    it('gives each one its notes, instrument, strings, lowest and highest note', () => {
        const byId = new Map(tunings().map((t) => [t.id, t]))
        expect(byId.get('open-g')).toEqual({
            id: 'open-g',
            name: 'Open G',
            aliases: [],
            notes: ['D2', 'G2', 'D3', 'G3', 'B3', 'D4'],
            pitches: [38, 43, 50, 55, 59, 62],
            instrument: 'guitar',
            strings: 6,
            family: 'open',
            lowest: 'D2',
            highest: 'D4',
            restring: null
        })
        // A re-entrant ukulele: its lowest string is not the first one.
        expect(byId.get('ukulele')).toMatchObject({ lowest: 'C4', highest: 'A4', strings: 4 })
        expect(byId.get('nashville')).toMatchObject({ lowest: 'E3', highest: 'G4' })
        expect(byId.get('eight-string')).toMatchObject({ lowest: 'F#1', strings: 8 })
        expect(byId.get('bass')).toMatchObject({ instrument: 'bass', lowest: 'E1' })
    })

    it('names in the language asked, with the English names as aliases in French', () => {
        const fr = new Map(tunings({ language: 'fr' }).map((t) => [t.id, t]))
        expect(fr.get('open-g')!.name).toBe('Open de sol')
        expect(fr.get('open-g')!.aliases).toContain('Open G')
        expect(fr.get('open-g')!.aliases).toContain('accord ouvert de sol')
        expect(fr.get('half-step-down')!.aliases).toContain('Eb standard')
    })

    it('names the French tunings in one style', () => {
        const fr = tunings({ language: 'fr' })
        // Open tunings of a major or minor chord: "Open de sol", as French guitarists write it;
        // tunings named by a chord symbol keep it ("Open D5", "Open Csus2").
        const note = '(do|ré|mi|fa|sol|la|si)(#|b)?'
        const open = new RegExp(`^Open de ${note}( mineur)?(, .+)?$|^Open [A-G][#b]?(5|sus2)$`)
        for (const t of fr.filter((t) => t.family === 'open' || t.id.endsWith('sus2'))) {
            expect([t.id, open.test(t.name)]).toEqual([t.id, true])
        }
        // Tunings by one interval: "Accordage en quartes", "Accordage en tierces majeures".
        expect(fr.filter((t) => t.family === 'regular').map((t) => t.name)).toEqual([
            'Accordage en quartes',
            'Accordage en tierces majeures',
            'Accordage en tierces mineures',
            'New standard'
        ])
    })

    it('says which tunings need other strings than the usual set', () => {
        const byId = new Map(tunings().map((t) => [t.id, t]))
        expect(Object.keys(RESTRING).filter((id) => !byId.has(id))).toEqual([])
        expect(byId.get('open-f-minor')!.restring).toBe('lighter')
        expect(byId.get('open-f')!.restring).toBe('lighter')
        expect(byId.get('open-d5')!.restring).toBe('heavier')
        expect(byId.get('new-standard')!.restring).toBe('set')
        expect(byId.get('minor-thirds')!.restring).toBe('set')
        expect(byId.get('drop-d')!.restring).toBeNull()
        // Every tuning with a string 3 half steps up or more, or 5 down or more, is marked.
        for (const t of tunings()) {
            const steps = retuneSteps(t.notes)!.map((s) => s.semitones)
            const far = steps.some((n) => n >= 3 || n <= -5)
            if (far) expect([t.id, t.restring]).not.toEqual([t.id, null])
            if (t.family === 'standard') expect([t.id, t.restring]).toEqual([t.id, null])
        }
    })

    it('keeps an instrument, or what a diagram of so many strings draws', () => {
        expect(tunings({ instrument: 'ukulele' }).map((t) => t.id)).toEqual([
            'ukulele',
            'baritone-ukulele'
        ])
        expect(tunings({ maxStrings: 6 }).some((t) => t.strings > 6)).toBe(false)
        expect(tunings({ maxStrings: 8 })).toHaveLength(tunings().length)
    })

    it('gives copies an app may change', () => {
        tunings()[0]!.notes.push('X')
        expect(tunings()[0]!.notes).toEqual(['E2', 'A2', 'D3', 'G3', 'B3', 'E4'])
    })
})

describe('what to change from standard', () => {
    it('lists each string, lowest first', () => {
        expect(retuneSteps('new standard')).toEqual([
            { string: 6, from: 'E', to: 'C', semitones: -4 },
            { string: 5, from: 'A', to: 'G', semitones: -2 },
            { string: 4, from: 'D', to: 'D', semitones: 0 },
            { string: 3, from: 'G', to: 'A', semitones: 2 },
            { string: 2, from: 'B', to: 'E', semitones: 5 },
            { string: 1, from: 'E', to: 'G', semitones: 3 }
        ])
        // From another tuning; string counts must match.
        expect(retuneSteps('open d', 'drop d')!.map((s) => s.semitones)).toEqual([
            0, 0, 0, -1, -2, -2
        ])
        expect(retuneSteps('E2 A2 D3 G3', 'standard')).toBeNull()
        expect(retuneSteps('nonsense')).toBeNull()
    })

    it('starts from the standard tuning of the instrument and its strings', () => {
        expect(retuneSteps('B1 E2 A2 D3 G3 B3 F4')!.at(-1)).toEqual({
            string: 1,
            from: 'E',
            to: 'F',
            semitones: 1
        })
        expect(retuneSteps('D1 A1 D2 G2')!.map((s) => s.semitones)).toEqual([-2, 0, 0, 0])
        expect(retuneSteps('A4 C4 E4 A4')!.map((s) => s.semitones)).toEqual([2, 0, 0, 0])
    })

    it('says it in words', () => {
        expect(retuneInWords('new standard')).toBe(
            'Start from Standard. The low E string down 4 half steps to C, the A string down 2 half steps to G, the G string up 2 half steps to A, the B string up 5 half steps to E, the high E string up 3 half steps to G; the D string stays.'
        )
        expect(retuneInWords('drop d')).toBe(
            'Start from Standard. The low E string down 2 half steps to D; the A string, the D string, the G string, the B string and the high E string stay.'
        )
        expect(retuneInWords('drop c#')).toContain('the high E string down a half step to D#')
        expect(retuneInWords('nashville')).toContain('The low E string up an octave to E')
        expect(retuneInWords('standard')).toBe('Standard: no string to change.')
        expect(retuneInWords('7 strings')).toBe('7-string standard: no string to change.')
        // Drop D has two D strings: every string goes by its number and note.
        expect(retuneInWords('open d', { from: 'drop d' })).toBe(
            'Start from Drop D. The 3rd string (G) down a half step to F#, the 2nd string (B) down 2 half steps to A, the 1st string (E) down 2 half steps to D; the 6th string (D), the 5th string (A) and the 4th string (D) stay.'
        )
        expect(retuneInWords('nonsense')).toBeNull()
    })

    it('names the notes in the naming asked, else in the naming of the drawing', () => {
        expect(retuneInWords('drop d', { naming: 'solfege' })).toBe(
            'Start from Standard. The low Mi string down 2 half steps to Ré; the La string, the Ré string, the Sol string, the Si string and the high Mi string stay.'
        )
        expect(retuneInWords('drop d', { language: 'fr', naming: 'solfege' })).toBe(
            'Accordage de départ : Standard. La corde Mi grave descend de 2 demi-tons, en Ré ; la corde La, la corde Ré, la corde Sol, la corde Si et la corde Mi aiguë ne changent pas.'
        )
        expect(retuneInWords('half step down', { naming: 'german' })).toContain(
            'the H string down a half step to B'
        )
        expect(withNaming('solfege', () => retuneInWords('open d', { from: 'D A D G B E' }))).toBe(
            'Start from Drop D. The 3rd string (Sol) down a half step to Fa♯, the 2nd string (Si) down 2 half steps to La, the 1st string (Mi) down 2 half steps to Ré; the 6th string (Ré), the 5th string (La) and the 4th string (Ré) stay.'
        )
    })

    it('says it in French', () => {
        expect(retuneInWords('drop d', { language: 'fr' })).toBe(
            'Accordage de départ : Standard. La corde E grave descend de 2 demi-tons, en D ; la corde A, la corde D, la corde G, la corde B et la corde E aiguë ne changent pas.'
        )
    })
})
