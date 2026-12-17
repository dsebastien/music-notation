/**
 * The drawings of existing fretboards and keyboards, pinned: the neck that follows a tab (#100)
 * added an option to both renderers, and blocks drawn without it must not change by one
 * character. Each case is drawn, its page-unique ids taken out, and its text compared with the
 * one the renderers made before that option existed.
 */
import { describe, expect, it } from 'bun:test'
import { renderFretboard, type FretboardOptions } from './fretboard.js'
import { renderKeyboard, type KeyboardOptions } from '../keyboard/keyboard.js'
import {
    chordNoteSet,
    emptyNoteSet,
    listNoteSet,
    scaleNoteSet,
    type NoteSet
} from '../theory/note-set.js'
import { withNaming } from '../theory/naming.js'

/** The drawing's text without its page-unique ids (a counter behind a random prefix). */
const textOf = (el: Element) => el.outerHTML.replace(/mn-name-[a-z0-9]+-\d+/g, 'ID')

/** A short fingerprint of a text: equal texts, equal prints. */
const print = (text: string) => `${text.length}:${Bun.hash(text).toString(36)}`

const FRETBOARDS: [string, () => NoteSet, FretboardOptions][] = [
    ['A minor pentatonic', () => scaleNoteSet('A minor pentatonic')!, {}],
    [
        'C major, left hand, vertical',
        () => scaleNoteSet('C major')!,
        { hand: 'left', orientation: 'vertical' }
    ],
    ['G major, capo 2, frets 0-7', () => scaleNoteSet('G major')!, { capo: 2, frets: [0, 7] }],
    ['G major, capo 3 from the nut', () => scaleNoteSet('G major')!, { capo: 3, fretsFrom: 'nut' }],
    [
        'Am7, cells',
        () => chordNoteSet('Am7')!,
        {
            cells: [
                { string: 5, fret: 0 },
                { string: 4, fret: 2 },
                { string: 3, fret: 0 },
                { string: 2, fret: 1 }
            ]
        }
    ],
    ['bass, a list', () => listNoteSet('E G A')!, { tuning: [28, 33, 38, 43] }],
    [
        '7 strings, intervals',
        () => chordNoteSet('E7')!,
        { tuning: [35, 40, 45, 50, 55, 59, 64], label: 'intervals' }
    ],
    ['pick layer, empty', () => emptyNoteSet(), { pick: true, frets: [0, 5] }],
    [
        'title, strings, ghosts',
        () => scaleNoteSet('D dorian')!,
        { title: 'Dorian', strings: [0, 1, 2], marks: { ghosts: new Set([1, 6]) } }
    ]
]

const KEYBOARDS: [string, () => NoteSet, KeyboardOptions][] = [
    ['C major', () => scaleNoteSet('C major')!, {}],
    [
        'Cmaj7, fingers',
        () => chordNoteSet('Cmaj7')!,
        {
            playAs: 'chord',
            fingers: new Map([
                [60, '1'],
                [64, '2'],
                [67, '3'],
                [71, '5']
            ])
        }
    ],
    ['exact list, vertical', () => listNoteSet('A3 C#4 E4')!, { orientation: 'vertical' }],
    [
        'range, hands',
        () => listNoteSet('C3 E4 G4')!,
        {
            range: [48, 72],
            hands: new Map([
                [48, 'left'],
                [64, 'right'],
                [67, 'right']
            ])
        }
    ],
    ['pick layer', () => emptyNoteSet(), { pick: true, range: [60, 72] }]
]

/** What each case drew before the neck's option existed. */
const PINNED: Record<string, string> = {
    'fretboard A minor pentatonic': '14996:1e1rz6mumc1qz',
    'fretboard C major, left hand, vertical': '19283:x02gdm4e69ii',
    'fretboard G major, capo 2, frets 0-7': '12422:2wlbmg2mi41qt',
    'fretboard G major, capo 3 from the nut': '19161:1g5a3dis4saiu',
    'fretboard Am7, cells': '2263:3jatv4nh4wi82',
    'fretboard bass, a list': '7867:2v6cphlboo23a',
    'fretboard 7 strings, intervals': '14620:2qewq3y217iyx',
    'fretboard pick layer, empty': '12009:23oby722dbdwh',
    'fretboard title, strings, ghosts': '12149:287mzhckoajju',
    'fretboard solfège': '20347:3vh9xsal7s9io',
    'keyboard C major': '4298:398if14ns0k8',
    'keyboard Cmaj7, fingers': '3462:hmo2vesh7sm9',
    'keyboard exact list, vertical': '2999:oocewd2k4d3z',
    'keyboard range, hands': '3547:2m6ovnrwgz2xa',
    'keyboard pick layer': '4661:sfhej1ukf2ym'
}

const draw = (run: () => Element) => print(textOf(withNaming('letters', run)))
const drawSolfege = (run: () => Element) => print(textOf(withNaming('solfege', run)))

describe('fretboards and keyboards drawn without the neck option (#100)', () => {
    for (const [name, set, options] of FRETBOARDS) {
        it(`draws the fretboard "${name}" as before`, () => {
            const got = draw(() => renderFretboard(document, set(), options))
            expect(got).toBe(PINNED[`fretboard ${name}`]!)
        })
    }
    it('draws a fretboard in solfège as before', () => {
        const got = drawSolfege(() => renderFretboard(document, scaleNoteSet('E minor')!))
        expect(got).toBe(PINNED['fretboard solfège']!)
    })
    for (const [name, set, options] of KEYBOARDS) {
        it(`draws the keyboard "${name}" as before`, () => {
            const got = draw(() => renderKeyboard(document, set(), options))
            expect(got).toBe(PINNED[`keyboard ${name}`]!)
        })
    }
})
