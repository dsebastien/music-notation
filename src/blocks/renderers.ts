/**
 * One renderer per block language. Each takes the block's source and returns the element to
 * show, or throws an Error whose message is meant for the user.
 */
import type { PickOptions } from '../render/pick.js'
import type { Naming } from '../theory/naming.js'
import type { Language } from '../i18n/language.js'
import type { RootMark } from '../render/root-mark.js'
import {
    baseFretOf,
    chartNoteName,
    parseFingers,
    parseFrets,
    renderGuitarDiagram,
    STANDARD_TUNING,
    type FrettedVoicing
} from '../chord/guitar.js'
import {
    capoTuning,
    fretsFromCapo,
    parseCapo,
    parseFretsFrom,
    soundingChord,
    soundsLike
} from '../chord/capo.js'
import { parseChordPro } from '../chords/chordpro.js'
import { renderChart } from '../chords/chart.js'
import { renderFretboard } from '../fretboard/fretboard.js'
import { nameOfTuning, parseTuning, tuningNames, unknownTuning } from '../fretboard/tuning.js'
import { retuneInWords } from '../fretboard/retune.js'
import {
    keyRangeOf,
    parseKeyRange,
    renderKeyboard,
    scaleKeysFrom,
    scaleTonicOf,
    tonicNearMiddleC
} from '../keyboard/keyboard.js'
import {
    autoFingeringNeedsScale,
    autoFingeringHand,
    autoFingeringUnknown,
    isBothHandsFingering,
    parseFingerList,
    scaleFingers,
    standardScaleFingering
} from '../keyboard/scale-fingering.js'
import {
    autoVoicingHand,
    pianoOptionsOf,
    pianoPitches,
    pianoVoicing,
    triadFingering
} from '../keyboard/piano-chord.js'
import {
    chordNoteSet,
    intervalLabel,
    listNoteSet,
    respell,
    type NoteSet
} from '../theory/note-set.js'
import { chromaOf, nameOf, splitChordSymbol } from '../theory/pitch.js'
import { parseChord } from '../theory/chord-symbol.js'
import { readChord, suggestChords } from '../theory/chord-name.js'
import { detectChordFromFrets, detectChordFromPitches } from '../theory/detect.js'
import { fingerVoicing } from '../chord/generate.js'
import { fingeringInWords } from '../chord/fingering-words.js'
import { chordFormula, scaleFormula } from '../theory/formula.js'
import { captionsOf } from './captions.js'
import type { VoicingLookup } from '../voicings/index.js'
import type { PlayOptions } from '../playback/controls.js'
import {
    parseHand,
    parseOrientation,
    type Hand,
    type LayoutDefaults,
    type Orientation
} from '../render/layout.js'
import { parseBlockSource, parseRange, parseStrings, type BlockSource } from './block-source.js'
import type { Instrument, PropertyNames } from './properties.js'
import { labelField, marksOf, noteSetOf, orFail } from './note-set-field.js'
import {
    CAGED_SHAPES,
    isArpeggio,
    MAX_FRET,
    numberingOf,
    positionCount,
    positionOf,
    relativeMinorOf,
    scalePosition,
    type Cell,
    type PositionSystem
} from '../fretboard/positions.js'
import {
    exerciseRun,
    exerciseTex,
    parseDirection,
    parseRhythm,
    DEFAULT_EXERCISE_TEMPO
} from '../fretboard/exercise.js'
import { html } from '../render/dom.js'
import { withScalesFor } from './scales-for.js'
import { renderProgression } from './progression.js'
import { renderCircleBlock } from '../circle/circle.js'
import { renderStrumBlock } from '../strum/render.js'
import { renderPickingBlock } from '../picking/render.js'
import { t } from '../i18n/translate.js'

export interface RenderOptions extends LayoutDefaults {
    /** Finds guitar voicings for chord blocks that only give a symbol (see `/voicings`). */
    voicings?: VoicingLookup
    /** Semitones to transpose chord charts by. */
    transpose?: number
    /**
     * The note's properties (or a function of the block's element returning them, read at each
     * render, so a page can tell embeds from the note itself): an empty
     * `chord`, `fretboard`, `keyboard`, `strum` or `picking` block draws from them (see `blockFromProperties`).
     */
    properties?:
        | Record<string, unknown>
        | ((el: Element) => Record<string, unknown> | null | undefined)
        | null
    /** Property names, when they differ from the defaults. */
    propertyNames?: Partial<PropertyNames>
    /** The note's instrument; from its tags when absent. */
    instrument?: Instrument
    /** A playback bar on diagrams, strum and picking patterns, progressions and charts (true for the defaults). */
    play?: boolean | PlayOptions
    /**
     * Copy as image (#11), on by default: the button on each play bar, or, without `play`, a small
     * bar of its own under each block that draws (it copies the whole block). `false` leaves it out.
     */
    copy?: boolean
    /**
     * Full screen (#113), on by default: a button on each block's bar that makes the block fill
     * the screen, zoomed to fit it. Without `play`, it goes on the small bar of Copy as image.
     * `false` leaves it out. Tabs and scores have their own (`renderTab`'s `fullScreen`).
     */
    fullScreen?: boolean
    /**
     * The chords used row of `chords` blocks, when a chart has no `{diagrams}`: `'top'`,
     * `'bottom'` or `'off'` (the default). Guitar or piano diagrams follow `instrument`.
     */
    chartDiagrams?: 'top' | 'bottom' | 'off'
    /**
     * Draws the tab of a fretboard's `exercise:` (#47): its alphaTex, as a `tab` block holds it, in
     * `holder` (for example with `renderTab` from `/tab`); returns what frees it, called when the
     * block is destroyed. Without it, the alphaTex shows under the diagram in a
     * `pre > code.language-tab`, which the tab bundle draws on web pages.
     */
    tab?: (source: string, holder: HTMLElement) => (() => void) | void
    /**
     * The pick layer on `fretboard` and `keyboard` blocks (Music Practice #73): every string ×
     * fret and every key is a target that a click or the keyboard picks (`onPick`); those
     * diagrams are not playable. Off by default.
     */
    pick?: boolean | PickOptions
    /**
     * How note names show (#12): `letters` (default), `solfege` (Do Ré Mi) or `german` (H for B).
     * A block's `naming:` line wins. Input reads all three.
     */
    naming?: Naming
    /**
     * The language of the texts the block shows and announces (#136): `'en'` (default) or `'fr'`;
     * `'fr-BE'` and the like read as French, anything else as English. Read when the block is drawn.
     * It never changes the block's syntax, nor the note names (`naming`).
     */
    language?: Language | (string & {})
    /**
     * How diagrams mark their root (#14): `color` (default) or `shape` (also a square, so the root
     * doesn't rest on color alone). A block's `root-mark:` line wins.
     */
    rootMark?: RootMark
}

export type Renderer = (doc: Document, source: string, options: RenderOptions) => Element

/** Renders one diagram from a parsed block (the parts of a row share settings, see renderBlock). */
export type DiagramRenderer = (doc: Document, block: BlockSource, options: RenderOptions) => Element

/** Languages that draw diagrams, and so can hold several of them (separated by `---`). */
export type DiagramLanguage = 'chord' | 'keyboard' | 'fretboard'

/** Keys a row's shared settings may hold, per language (plus `columns`, for the row itself). */
export const SHARED_KEYS: Record<DiagramLanguage, readonly string[]> = {
    chord: [
        'orientation',
        'hand',
        'labels',
        'instrument',
        'tuning',
        'range',
        'capo',
        'frets-from',
        'sounds',
        // Piano voicings (#16): one style for a row of chords (a ii-V-I, rootless).
        'voicing',
        'inversion',
        'octave',
        'hands',
        'fingering',
        // Fingering in words under each diagram (#53).
        'caption'
    ],
    keyboard: ['orientation', 'hand', 'labels', 'range', 'highlight', 'compare', 'caption'],
    fretboard: [
        'orientation',
        'hand',
        'labels',
        'tuning',
        'frets',
        'highlight',
        'compare',
        'position',
        'shape',
        'numbering',
        'strings',
        'capo',
        'frets-from',
        // The formula under each diagram (#52).
        'caption'
    ]
}

const field = (block: BlockSource, ...names: string[]) => {
    for (const name of names) {
        const value = block.fields.get(name)
        if (value !== undefined && value !== '') return value
    }
    return undefined
}

/** Bounds that keep one block quick to draw: a 12-string neck, a full 88-key piano. */
const MAX_STRINGS = 12
const MAX_KEYS = 88

const tuningOf = (text: string) => {
    const tuning = orFail(parseTuning(text), unknownTuning(text))
    if (tuning.length > MAX_STRINGS) {
        throw new Error(t('blocks.render.maxStrings', { max: MAX_STRINGS }))
    }
    return tuning
}

const rangeOf = (text: string) =>
    orFail(parseKeyRange(text), t('blocks.render.invalidRange', { text }))

const keyRange = (range: [number, number]): [number, number] => {
    if (range[1] - range[0] + 1 > MAX_KEYS) {
        throw new Error(t('blocks.render.maxKeys', { max: MAX_KEYS }))
    }
    return range
}

/** The block's orientation, else the default for that kind of diagram. */
const orientationOf = (
    block: BlockSource,
    fallback: Orientation | undefined
): Orientation | undefined => {
    const text = field(block, 'orientation')
    return text ? parseOrientation(text) : fallback
}

const handOf = (block: BlockSource, options: RenderOptions): Hand | undefined => {
    const text = field(block, 'hand')
    return text ? parseHand(text) : options.hand
}

/** The root of any symbol that starts with a note name. */
const rootOf = (symbol: string): number | null => {
    const parts = splitChordSymbol(symbol)
    return parts && parseChord(symbol) ? chromaOf(parts.root) : null
}

const positiveInt = (text: string, what: string) => {
    const n = Number(text)
    if (!Number.isInteger(n) || n < 1)
        throw new Error(t('blocks.render.wholeFrom1', { what, text }))
    return n
}

/** Chord (a symbol or words), frets and fingers from a shorthand line ("A Major x02220 x01230"). */
function shorthand(head: string | null) {
    const tokens = head?.split(/\s+/).filter(Boolean) ?? []
    // The chord ends where frets may start (a word starting with x or a digit): at the longest
    // start that reads as a chord ("A Major x02220"); else the words before the first fret-like one
    // ("Mystery x02220" still draws, titled Mystery; "A Majr" is one unknown chord).
    const fretLike = (t: string) => /^[xX\d]/.test(t)
    // A chord is a few words: longer starts aren't tried (a long line stays quick).
    const ends = [tokens.length, ...tokens.map((t, i) => (i > 0 && fretLike(t) ? i : -1))]
        .filter((i) => i > 0 && i <= 8)
        .sort((a, b) => b - a)
    let at = ends.find((i) => readChord(tokens.slice(0, i).join(' '))) ?? -1
    if (at < 0) {
        const first = tokens.findIndex(fretLike)
        at = first < 0 ? tokens.length : tokens[0] && parseFrets(tokens[0]) ? 0 : Math.max(first, 1)
    }
    return {
        symbol: tokens.slice(0, at).join(' ') || undefined,
        frets: tokens[at],
        fingers: tokens[at + 1]
    }
}

const unrecognized = (written: string) =>
    new Error(t('blocks.render.unrecognized', { written, suggestions: suggestChords(written) }))

/** root: in a chord block (or a row it expands into): it only applies to note lists. */
export const rootForListsOnly = () => t('blocks.render.rootForListsOnly')

const renderChord: DiagramRenderer = (doc, block, options) => {
    // root: is for note lists (#33); a chord has its own root.
    if (block.fields.get('root')?.trim()) throw new Error(rootForListsOnly())
    const short = shorthand(block.head)
    const name = field(block, 'name')
    // A chord written as a symbol or in words; a `name` that reads as a chord ("name: A Major")
    // also gives the root marks. The words stay the title.
    const written = field(block, 'symbol', 'chord') ?? short.symbol
    const chord = written ? readChord(written) : name ? readChord(name) : null
    let symbol = chord?.symbol ?? written
    let title = field(block, 'title') ?? name ?? written
    const instrument = field(block, 'instrument')?.toLowerCase()
    const pitchesText = field(block, 'pitches', 'notes')

    const capoText = field(block, 'capo')
    const capo = capoText ? parseCapo(capoText) : 0
    if (instrument === 'piano' || instrument === 'keyboard' || (pitchesText && !instrument)) {
        if (capo) throw new Error(t('blocks.chord.capoNotPiano'))
        // Inversion, octave, voicing style and hands (#16).
        const voicingOptions = pianoOptionsOf((key) => field(block, key))
        const fingering = field(block, 'fingering', 'fingers')
        let auto: Map<number, string> | null = null
        let captionHands: Map<number, 'left'> | undefined
        let hands: Map<number, 'left' | 'right'> | undefined
        let set: NoteSet
        if (pitchesText) {
            const given =
                ['inversion', 'octave'].find((key) => field(block, key)) ??
                (voicingOptions.voicing ? 'voicing' : undefined)
            if (given) {
                throw new Error(t('blocks.chord.pitchesGivenKeys', { given }))
            }
            if (fingering?.trim().toLowerCase() === 'auto') {
                throw new Error(t('blocks.chord.autoNeedsSymbol'))
            }
            set = orFail(
                listNoteSet(pitchesText),
                t('blocks.chord.invalidPitches', { text: pitchesText })
            )
            if (!set.pitches) {
                // Pitch classes only: stack them upwards from octave 4.
                let previous = 59
                set.pitches = set.members.map((m) => {
                    let midi = 60 + m.chroma
                    while (midi <= previous) midi += 12
                    previous = midi
                    return midi
                })
            }
            // Hands over given keys: the lowest in the left hand with left+right, else all in one.
            if (voicingOptions.hands) {
                const low = Math.min(...set.pitches)
                hands = new Map(
                    set.pitches.map((p): [number, 'left' | 'right'] => [
                        p,
                        voicingOptions.hands === 'left+right'
                            ? p === low
                                ? 'left'
                                : 'right'
                            : voicingOptions.hands === 'left'
                              ? 'left'
                              : 'right'
                    ])
                )
            }
            const known = symbol ? chordNoteSet(symbol) : null
            // A symbol spells the keys (Cdim7: Bbb, as from the symbol alone).
            if (known) respell(set, known)
            else if (!written) {
                // No symbol: the chord the pitches play names it, spelled as they are (Db9).
                const detected = detectChordFromPitches(
                    set.pitches,
                    set.members.map((m) => m.name)
                )
                if (detected) {
                    symbol = detected.symbol
                    set.root = chordNoteSet(symbol)?.root ?? set.root
                    title ??= symbol
                }
            }
        } else if (symbol) {
            if (!chord) throw unrecognized(symbol)
            set = pianoPitches(symbol, voicingOptions)
            const voiced = pianoVoicing(symbol, voicingOptions)!
            // An inversion is titled with its slash name, as lead sheets write it: C/E (#63).
            if (voiced.inversion > 0 && !field(block, 'title') && !name) {
                const bass = set.members.filter((m) => m.interval !== null)[voiced.inversion]
                if (bass) title = `${chord.symbol}/${bass.name}`
            }
            if (voiced.hands) {
                hands = new Map([
                    ...voiced.left.map((p): [number, 'left'] => [p, 'left']),
                    ...voiced.right.map((p): [number, 'right'] => [p, 'right'])
                ])
            }
            if (fingering?.trim().toLowerCase() === 'auto') {
                auto = triadFingering(voiced)
                // A voicing auto gives to the left hand says so in the caption.
                if (autoVoicingHand(voiced) === 'left') {
                    captionHands = new Map(voiced.pitches.map((p): [number, 'left'] => [p, 'left']))
                }
                if (!auto) {
                    throw new Error(t('blocks.chord.autoCovers'))
                }
            }
        } else {
            throw new Error(t('blocks.chord.addSymbolOrPitches'))
        }
        const fingers =
            auto ?? (fingering ? fingersFor(set.pitches!, fingering) : new Map<number, string>())
        const range = field(block, 'range')
        // Checked even though keyboards ignore it, so a typo doesn't go unnoticed.
        handOf(block, options)
        const captions = captionsOf(block)
        // Checked before drawing, so an unknown chord says what to add.
        const formula = captions.includes('formula') ? chordCaption(symbol) : null
        const keyboard = named(
            renderKeyboard(doc, set, {
                // A piano chord plays together.
                playAs: 'chord',
                title,
                label: labelField(block, fingers.size ? 'fingers' : 'notes', fingers.size > 0),
                fingers,
                ...(hands ? { hands } : {}),
                range: keyRange(range ? rangeOf(range) : keyRangeOf(set)),
                // Piano chords follow the keyboards' default.
                orientation: orientationOf(block, options.orientation?.keyboard)
            }),
            symbol
        )
        if (!captions.length) return keyboard
        const names = new Map(set.members.map((m) => [m.chroma, m.name]))
        return captioned(
            doc,
            keyboard,
            captions.includes('fingering')
                ? fingeringInWords({
                      keys: set.pitches!,
                      fingers,
                      ...(hands ? { hands } : captionHands ? { hands: captionHands } : {}),
                      names
                  })
                : null,
            formula
        )
    }

    if (instrument && instrument !== 'guitar' && !field(block, 'tuning')) {
        throw new Error(t('blocks.chord.unknownInstrument', { instrument }))
    }
    const fretsText = field(block, 'frets') ?? short.frets
    // Checked even without a capo, so a typo doesn't go unnoticed.
    const fretsFrom = parseFretsFrom(field(block, 'frets-from'))
    // Frets written from the nut: the diagram shows the real neck (only frets you write).
    const fromNut = capo > 0 && fretsFrom === 'nut' && fretsText !== undefined
    let voicing: FrettedVoicing
    if (fretsText) {
        const frets = orFail(
            parseFrets(fretsText),
            t('blocks.chord.invalidFrets', { text: fretsText })
        )
        if (frets.length > MAX_STRINGS) {
            throw new Error(t('blocks.render.maxStrings', { max: MAX_STRINGS }))
        }
        if (fromNut && !fretsFromCapo(frets, capo)) {
            throw new Error(t('blocks.chord.nutAtCapo', { capo }))
        }
        if (!fromNut && capo && frets.some((f) => f !== null && f + capo > 36)) {
            throw new Error(t('blocks.chord.capoMaxFret', { capo, max: 36 - capo }))
        }
        const fingersText = field(block, 'fingers') ?? short.fingers
        const fingers = fingersText ? parseFingers(fingersText) : []
        if (fingersText && fingers.length !== frets.length) {
            throw new Error(
                t('blocks.chord.fingersCount', {
                    text: fingersText,
                    fingers: fingers.length,
                    strings: frets.length
                })
            )
        }
        voicing = { frets, fingers: frets.map((_, i) => fingers[i] ?? null) }
    } else if (written && !chord) {
        throw unrecognized(written)
    } else if (symbol && options.voicings) {
        const n = field(block, 'voicing')
        const index = n ? positiveInt(n, 'voicing') - 1 : 0
        voicing = orFail(
            options.voicings(symbol, index),
            t('blocks.chord.noVoicing', { n: index + 1, symbol })
        )
    } else {
        throw new Error(
            symbol ? t('blocks.chord.addFretsFor', { symbol }) : t('blocks.chord.addSymbolAndFrets')
        )
    }
    const position = field(block, 'position', 'base')
    if (position) {
        const base = positiveInt(position, 'position')
        const fretted = voicing.frets.filter((f): f is number => f !== null && f > 0)
        if (fretted.length && base > Math.min(...fretted)) {
            throw new Error(
                t('blocks.chord.positionAboveLowest', { base, fret: Math.min(...fretted) })
            )
        }
        voicing.baseFret = base
    } else voicing.baseFret ??= baseFretOf(voicing.frets)
    const tuningText = field(block, 'tuning')
    const tuning = tuningText ? tuningOf(tuningText) : undefined
    if (tuning && tuning.length !== voicing.frets.length) {
        throw new Error(
            t('blocks.chord.tuningStrings', { tuning: tuning.length, frets: voicing.frets.length })
        )
    }
    // The shape as played: frets from the capo. Chords are named from it (an A shape is A), and
    // sound `capo` semitones higher (B with a capo on 2).
    const shape: FrettedVoicing = fromNut
        ? { ...voicing, frets: fretsFromCapo(voicing.frets, capo)! }
        : voicing
    if (!written && !chord) {
        // No chord given: the one the frets play names it.
        const detected = detectChordFromFrets(
            shape.frets,
            tuning ?? (voicing.frets.length === 6 ? STANDARD_TUNING : [])
        )
        if (detected) {
            symbol = detected.symbol
            title ??= symbol
        }
    }
    const sounding = symbol && capo ? soundingChord(symbol, capo) : symbol
    const sounds = soundsField(field(block, 'sounds'), symbol, capo)
    // `sounds: title`: the chord heard titles the diagram, the shape played after it ("Gm (Em
    // shape)"); a title written by hand stays.
    if (capo && sounding && soundsInTitle(field(block, 'sounds')) && !field(block, 'title'))
        title = t('blocks.chord.soundsTitle', { sounding, shape: title ?? symbol ?? '' })
    // A symbol the theory doesn't know still titles the diagram; only its root marks are lost.
    // Root marks follow the sounding notes (B's with an A shape and a capo on 2).
    const root = sounding ? (chordNoteSet(sounding)?.root ?? rootOf(sounding)) : null
    const strings = tuning ?? (voicing.frets.length === 6 ? STANDARD_TUNING : undefined)
    const labels = dotLabels(
        field(block, 'labels'),
        sounding,
        shape,
        strings && capo ? capoTuning(strings, capo) : tuning
    )
    // Transitions: strings whose finger stays (anchors) or slides (guides), as guitarists count.
    const count = voicing.frets.length
    const marked = (key: string) => {
        const text = field(block, key)
        return text ? parseStrings(text, count).map((n) => count - n) : []
    }
    const anchors = marked('anchors')
    const guides = marked('guides')
    const marks = voicing.frets.map((_, s) =>
        anchors.includes(s) ? 'anchor' : guides.includes(s) ? 'guide' : null
    )
    const diagram = named(
        renderGuitarDiagram(doc, voicing, {
            title,
            root,
            tuning,
            ...(labels ? { labels } : {}),
            ...(anchors.length || guides.length ? { marks } : {}),
            ...(capo ? { capo, fretsFrom: fromNut ? 'nut' : 'capo' } : {}),
            ...(capo && sounds ? { sounds } : {}),
            orientation: orientationOf(block, options.orientation?.chord),
            hand: handOf(block, options),
            // Frets written without fingers still show a full barre's bar (#73).
            ...(voicing.fingers.some((f) => f)
                ? {}
                : { barreFingers: fingerVoicing(voicing.frets) })
        }),
        symbol
    )
    // What the shape sounds, for playback's redrawing and tools that read diagrams.
    if (capo && sounding && sounding !== symbol) diagram.setAttribute('data-mn-sounds', sounding)
    const captions = captionsOf(block)
    if (!captions.length) return diagram
    return captioned(
        doc,
        diagram,
        captions.includes('fingering')
            ? fingeringInWords({
                  frets: voicing.frets,
                  fingers: voicing.fingers,
                  ...(strings ? { tuning: strings } : {}),
                  ...(tuningText && tuning ? { tuningNames: tuningNames(tuningText) ?? [] } : {}),
                  ...(capo ? { capo, fretsFrom: fromNut ? 'nut' : 'capo' } : {})
              })
            : null,
        // The chord heard (with a capo, the one the shape sounds).
        captions.includes('formula') ? chordCaption(sounding) : null
    )
}

/** A chord's formula caption, or what to add when the library doesn't know the chord. */
function chordCaption(symbol: string | undefined): string[] {
    return orFail(symbol ? chordFormula(symbol) : null, t('blocks.chord.captionFormulaChord'))
}

/** A keyboard's or fretboard's formula caption: its scale's, else its chord's. */
function setCaption(set: NoteSet): string[] {
    const formula = set.scaleType
        ? scaleFormula(set.title)
        : set.root !== null && !set.list && !set.pitches
          ? chordFormula(set.title)
          : null
    return orFail(formula, t('blocks.chord.captionFormulaSet'))
}

/**
 * A diagram with its captions under it, in HTML so they wrap, and screen readers and search read
 * them (the diagram's accessible name stays its title). One caption is the figure's
 * `figcaption.mn-fingering`, `figcaption.mn-formula` or `figcaption.mn-tuning`; several are spans
 * of one `figcaption.mn-captions`, in that order.
 */
function captioned(
    doc: Document,
    diagram: Element,
    fingering: string[] | null,
    formula: string[] | null = null,
    tuning: string | null = null
): HTMLElement {
    const figure = html(doc, 'figure', 'mn-captioned')
    const parts = [
        ['mn-fingering', fingering?.join(' ')],
        ['mn-formula', formula?.join(' ')],
        ['mn-tuning', tuning]
    ].filter((part): part is [string, string] => typeof part[1] === 'string')
    if (parts.length > 1) {
        const all = html(doc, 'figcaption', 'mn-captions')
        all.append(...parts.map(([cls, text]) => html(doc, 'span', cls, text)))
        figure.append(diagram, all)
    } else {
        const [cls, text] = parts[0] ?? ['mn-formula', '']
        figure.append(diagram, html(doc, 'figcaption', cls, text))
    }
    return figure
}

/** `sounds: title` (any case): the chord the shape sounds titles the diagram. */
const soundsInTitle = (text: string | undefined): boolean => /^title$/i.test(text?.trim() ?? '')

/**
 * `sounds:` with a capo: `yes` (or `auto`) captions the chord the shape sounds, a chord name
 * captions that chord when it is the one the shape sounds, `title` titles the diagram with it
 * (no caption), `no` (default) captions nothing. Undefined for no caption.
 */
function soundsField(
    text: string | undefined,
    shape: string | undefined,
    capo: number
): string | undefined {
    const value = text?.trim()
    if (!value || /^(no|false|off)$/i.test(value)) return undefined
    if (soundsInTitle(value)) {
        // In the title, not the caption; a title the library can't read as a chord can't move up.
        if (capo && (!shape || !chordNoteSet(shape))) {
            throw new Error(t('blocks.chord.soundsTitleNeedsChord'))
        }
        return undefined
    }
    const auto = /^(yes|true|on|auto)$/i.test(value)
    if (!capo) {
        if (auto) return undefined
        throw new Error(t('blocks.chord.soundsNeedsCapo'))
    }
    if (auto) {
        // A title the library can't read as a chord can't be moved up.
        if (!shape || !chordNoteSet(shape)) {
            throw new Error(t('blocks.chord.soundsYesNeedsChord'))
        }
        return soundingChord(shape, capo)
    }
    const read = readChord(value)
    if (!read) throw unrecognized(value)
    if (shape && !soundsLike(read.symbol, shape, capo)) {
        throw new Error(
            t('blocks.chord.soundsMismatch', {
                capo,
                shape,
                sounding: soundingChord(shape, capo),
                value
            })
        )
    }
    return value
}

/** The chord a diagram draws, for tools that read diagrams. */
function named(el: SVGElement, symbol: string | undefined): SVGElement {
    if (symbol) el.setAttribute('data-mn-chord', symbol)
    return el
}

/**
 * What a guitar diagram's dots say: fingers (default), the chord's intervals (R, 3, 5, as triad
 * charts show them), note names, or nothing. Null for fingers.
 */
function dotLabels(
    text: string | undefined,
    symbol: string | undefined,
    voicing: FrettedVoicing,
    tuning: number[] | undefined
): (string | null)[] | null {
    const value = text?.toLowerCase()
    if (value === undefined || value === 'fingers') return null
    if (!['intervals', 'notes', 'none'].includes(value)) {
        throw new Error(t('blocks.chord.unknownLabels', { text: text ?? '' }))
    }
    if (value === 'none') return voicing.frets.map(() => null)
    const set = symbol ? chordNoteSet(symbol) : null
    const strings = tuning ?? (voicing.frets.length === 6 ? STANDARD_TUNING : null)
    if (!set || !strings) throw new Error(t('blocks.chord.labelsNeedChord', { value }))
    return voicing.frets.map((fret, s) => {
        if (fret === null || fret === 0) return null
        const member = set.members.find((m) => m.chroma === (strings[s]! + fret) % 12)
        if (!member) return null
        return value === 'notes' || member.interval === null
            ? chartNoteName(member.name)
            : intervalLabel(member.interval)
    })
}

/** Finger per key, low to high ("5-3-1", "1 2 3 1 2 3 4 5"); fingers are 1 to 5. */
function fingersFor(pitches: number[], fingering: string): Map<number, string> {
    const sorted = [...pitches].sort((a, b) => a - b)
    const fingers = new Map<number, string>()
    parseFingerList(fingering).forEach((finger, i) => {
        if (sorted[i] !== undefined) fingers.set(sorted[i], finger)
    })
    return fingers
}

const renderKeyboardBlock: DiagramRenderer = (doc, block, options) => {
    const set = noteSetOf(block)
    const range = field(block, 'range')
    handOf(block, options)
    // A scale's fingering: one octave from the root, fingers in order (or `auto`: the standard
    // fingering of a major or minor scale, #68). Without a range the keyboard shows two
    // octaves from the tonic, as an unfingered scale (an octave lower for the left hand), with
    // fingers in both; with one, every octave stays lit and every key of the scale gets its
    // finger. A chord's fingering covers one octave from the first root inside the range (or the
    // lowest one).
    const fingering = field(block, 'fingering')
    const keys = range ? rangeOf(range) : undefined
    let fingers: Map<number, string> | undefined
    let title = field(block, 'title')
    const autoHand = fingering ? autoFingeringHand(fingering) : null
    // Both hands split the block into two keyboards (#49), which a diagram of a row can't do.
    if (fingering && isBothHandsFingering(fingering)) {
        throw new Error(t('blocks.keyboard.autoBothAlone'))
    }
    if (autoHand && (set.root === null || set.list || set.pitches || !set.scaleType)) {
        throw new Error(autoFingeringNeedsScale())
    }
    if (fingering && set.scaleType && set.root !== null && !set.list && !set.pitches) {
        const chromas = set.members.map((m) => m.chroma)
        let octave: string[]
        if (autoHand) {
            const standard = standardScaleFingering(set.root, set.scaleType, autoHand)
            if (!standard) {
                throw new Error(autoFingeringUnknown(set.title))
            }
            octave = standard
            title ??= t(
                autoHand === 'left'
                    ? 'blocks.keyboard.handTitleLeft'
                    : 'blocks.keyboard.handTitleRight',
                { title: set.title }
            )
        } else {
            octave = parseFingerList(fingering)
            if (octave.length !== chromas.length + 1) {
                throw new Error(
                    t('blocks.keyboard.fingersCount', {
                        fingers: octave.length,
                        title: set.title,
                        needed: chromas.length + 1
                    })
                )
            }
        }
        const scaleKeys: number[] = []
        if (keys) {
            for (let midi = keys[0]; midi <= keys[1]; midi++) {
                if (chromas.includes(midi % 12)) scaleKeys.push(midi)
            }
        } else {
            // Two octaves from the tonic, as without fingering (the left hand an octave lower).
            scaleKeys.push(...scaleKeysFrom(set, scaleTonicOf(set, autoHand === 'left' ? -1 : 0)!))
            set.pitches = scaleKeys
        }
        fingers = scaleFingers(scaleKeys, set.root, chromas, octave)
    } else if (fingering && set.root !== null && !set.list && !set.pitches) {
        let start = 60 + set.root
        if (keys) {
            const first = keys[0] + ((((set.root - keys[0]) % 12) + 12) % 12)
            start = first <= keys[1] ? first : keys[0] - ((((keys[0] - set.root) % 12) + 12) % 12)
        }
        const octave = [
            ...set.members.map((m) => start + ((m.chroma - set.root! + 12) % 12)),
            start + 12
        ].sort((a, b) => a - b)
        fingers = fingersFor(octave, fingering)
        if (!keys) set.pitches = octave
    } else if (fingering && set.list) {
        // A list (a five-finger position, a hand position): one finger per note, in the order
        // written, so G F E D C with 5 4 3 2 1 puts 5 on G. Exact pitches as written; pitch
        // classes each in the octave nearest the note before, the first in middle C's octave (or
        // its first key inside the range): C D E F G is C4 to G4, G F E D C is G4 down to C4.
        const fingerList = parseFingerList(fingering)
        let pitches = set.pitches
        if (!pitches) {
            const chromas = set.title
                .split(/[\s,]+/)
                .filter(Boolean)
                .map((name) => chromaOf(name) ?? 0)
            const first = chromas[0] ?? 0
            let at = keys ? keys[0] + ((((first - keys[0]) % 12) + 12) % 12) : 60 + first
            pitches = chromas.map((chroma, i) => {
                if (i > 0) {
                    const up = (((chroma - at) % 12) + 12) % 12
                    // The same note again is the octave above; else the nearer way (a tritone up).
                    at += up === 0 ? 12 : up <= 6 ? up : up - 12
                }
                return at
            })
            if (!keys) set.pitches = pitches
        }
        if (fingerList.length !== pitches.length) {
            throw new Error(
                t('blocks.keyboard.fingersForNotes', {
                    fingers: fingerList.length,
                    notes: pitches.length
                })
            )
        }
        if (new Set(pitches).size !== pitches.length) {
            throw new Error(t('blocks.keyboard.keyTwice'))
        }
        if (keys && pitches.some((midi) => midi < keys[0] || midi > keys[1])) {
            throw new Error(t('blocks.keyboard.pastRange'))
        }
        fingers = new Map(pitches.map((midi, i) => [midi, fingerList[i]!]))
    } else if (
        !keys &&
        block.fields.has('arpeggio') &&
        set.root !== null &&
        !set.list &&
        !set.pitches
    ) {
        // An arpeggio without a range: two octaves from the root to the root, as scales go (the
        // root from G3 up to F#4: Am7 A3-A5, C C4-C6).
        set.pitches = scaleKeysFrom(set, tonicNearMiddleC(set.root))
    }
    const formula = captionsOf(block, 'keyboard').length ? setCaption(set) : null
    const keyboard = renderKeyboard(doc, set, {
        // The pick layer (Music Practice #73): every key a target.
        pick: Boolean(options.pick),
        // A chord plays together; scales, lists and arpeggios one note at a time.
        playAs:
            !set.scaleType && !set.list && set.root !== null && !block.fields.has('arpeggio')
                ? 'chord'
                : 'scale',
        title,
        label: labelField(block, fingers ? 'fingers' : 'notes', fingers !== undefined),
        fingers,
        // Fingered keys show from the lowest to the highest (a scale: tonic to tonic); without a
        // range, a scale shows its two octaves from the tonic and other notes keyRangeOf's.
        range: keys
            ? keyRange(keys)
            : (fingers || block.fields.has('arpeggio')) && set.pitches
              ? keyRange([Math.min(...set.pitches), Math.max(...set.pitches)])
              : scaleTonicOf(set) === null
                ? keyRange(keyRangeOf(set))
                : undefined,
        orientation: orientationOf(block, options.orientation?.keyboard),
        marks: marksOf(block, set)
    })
    return formula ? captioned(doc, keyboard, null, formula) : keyboard
}

/** Keys that give a fretboard its notes; without any, a `tuning:` draws its open strings. */
const NOTE_KEYS = ['scale', 'chord', 'arpeggio', 'notes', 'root']

/**
 * The keys a fretboard with only a tuning uses. Any other one (`exercise`, `highlight`, `strings`,
 * `intervals`, `degrees`, `mode`…) needs notes: the block says to add them, as it did before the
 * open-strings view, instead of drawing the open strings without it.
 */
const TUNING_ONLY_KEYS = new Set([
    'tuning',
    'capo',
    'frets-from',
    'frets',
    'caption',
    'title',
    'labels',
    'orientation',
    'hand'
])

/** The open strings take their note names as labels, or none. */
const TUNING_ONLY_LABELS = ['notes', 'none']

/**
 * A fretboard with a tuning and no notes (#188): its open strings, a dot on each, titled with the
 * tuning's name (found from its notes: `C2 G2 D3 A3 E4 G4` is New standard), playing them as a
 * reference to tune by ear. `caption: tuning` says what to change from standard.
 */
function renderTuningBlock(
    doc: Document,
    block: BlockSource,
    options: RenderOptions,
    text: string
): Element {
    for (const [key, value] of block.fields) {
        const label = key === 'labels' ? value.trim().toLowerCase() : ''
        if (!TUNING_ONLY_KEYS.has(key) || (label && !TUNING_ONLY_LABELS.includes(label))) {
            throw new Error(
                t('blocks.fretboard.tuningOnlyKey', { key: label ? `${key}: ${label}` : key })
            )
        }
    }
    const tuning = tuningOf(text)
    const names = tuningNames(text) ?? []
    const capoText = field(block, 'capo')
    const capo = capoText ? parseCapo(capoText) : 0
    // What the open strings sound: at the capo (spelled as the tuning writes them without one).
    const sounding = tuning.map((p) => p + capo)
    const set = orFail(
        listNoteSet((capo ? sounding.map((p) => nameOf(p % 12)) : names).join(' ')),
        unknownTuning(text)
    )
    set.pitches = sounding
    const fretsFrom = parseFretsFrom(field(block, 'frets-from'))
    const fromNut = capo > 0 && fretsFrom === 'nut'
    const fretsText = field(block, 'frets')
    const frets = fretsText
        ? orFail(parseRange(fretsText), t('blocks.fretboard.invalidFrets', { text: fretsText }))
        : ([fromNut ? capo : 0, (fromNut ? capo : 0) + 4] as [number, number])
    if (frets[1] > MAX_FRET - (fromNut ? 0 : capo)) {
        throw new Error(t('blocks.fretboard.maxFret', { max: MAX_FRET - (fromNut ? 0 : capo) }))
    }
    if (fromNut && frets[0] < capo) {
        throw new Error(t('blocks.fretboard.nutStartsAtCapo', { capo, example: capo + 5 }))
    }
    // The open strings are drawn where they are played open: frets that leave it out show none.
    const open = fromNut ? capo : 0
    if (frets[0] > open) {
        throw new Error(t('blocks.fretboard.tuningOnlyFrets', { from: open, to: frets[1] }))
    }
    const captions = captionsOf(block, 'tuning')
    const drawn = renderFretboard(doc, set, {
        pick: Boolean(options.pick),
        title: field(block, 'title') ?? nameOfTuning(tuning) ?? names.join(' '),
        label: labelField(block, 'notes'),
        frets,
        openOnly: true,
        tuning,
        ...(capo ? { capo, fretsFrom } : {}),
        orientation: orientationOf(block, options.orientation?.fretboard),
        hand: handOf(block, options)
    })
    const retune = captions.includes('tuning') ? retuneInWords(text) : null
    return retune ? captioned(doc, drawn, null, null, retune) : drawn
}

const renderFretboardBlock: DiagramRenderer = (doc, block, options) => {
    const tuningOnly = field(block, 'tuning')
    if (tuningOnly && !block.head && !NOTE_KEYS.some((key) => block.fields.has(key))) {
        return renderTuningBlock(doc, block, options, tuningOnly)
    }
    const set = noteSetOf(block)
    const at = positionOf(field(block, 'position'), field(block, 'shape'))
    const capoText = field(block, 'capo')
    const capo = capoText ? parseCapo(capoText) : 0
    const fretsFrom = parseFretsFrom(field(block, 'frets-from'))
    // With a capo, frets count from it (as players read them) unless they count from the nut.
    const fromNut = capo > 0 && fretsFrom === 'nut'
    const fretsText = field(block, 'frets')
    const frets = fretsText
        ? orFail(parseRange(fretsText), t('blocks.fretboard.invalidFrets', { text: fretsText }))
        : undefined
    if (frets && frets[1] > MAX_FRET - (fromNut ? 0 : capo)) {
        throw new Error(t('blocks.fretboard.maxFret', { max: MAX_FRET - (fromNut ? 0 : capo) }))
    }
    if (frets && fromNut && frets[0] < capo) {
        throw new Error(t('blocks.fretboard.nutStartsAtCapo', { capo, example: capo + 5 }))
    }
    const tuningText = field(block, 'tuning')
    const tuning = tuningText ? tuningOf(tuningText) : undefined
    let cells: Cell[] | undefined
    if (!at && field(block, 'numbering')) {
        throw new Error(t('blocks.fretboard.numberingNeedsPosition'))
    }
    // A chord's positions are arpeggios: they show which chord tone each note is.
    const arpeggio = at !== null && isArpeggio(set)
    if (at) {
        if (set.root === null || set.list) {
            throw new Error(t('blocks.fretboard.positionsNeedSet'))
        }
        // A numbered position of a 7-note scale is a CAGED one; boxes are for 5-note scales.
        // Arpeggios have CAGED shapes.
        if (at.system === 'box' && (arpeggio || set.members.length !== 5)) at.system = 'caged'
        if (arpeggio && at.system === '3nps') {
            throw new Error(t('blocks.fretboard.arpeggioCaged'))
        }
        const count = positionCount(set, at.system)
        const named = { 'box': 'box', 'caged': 'CAGED', '3nps': '3nps' }[at.system]
        // With frets, the lowest octave inside them (how `positions:` puts them in neck order).
        const numbering = numberingOf(field(block, 'numbering'), set, at.system)
        // Positions are found from the capo, as if it were the nut.
        const shift = fromNut ? capo : 0
        const relative = orFail(
            scalePosition(set, capoTuning(tuning ?? STANDARD_TUNING, capo), at.system, at.n, {
                within: frets ? [frets[0] - shift, frets[1] - shift] : undefined,
                numbering
            }),
            t('blocks.fretboard.positionCount', { title: set.title, count, named })
        )
        cells = relative.map((cell) => ({ ...cell, fret: cell.fret + shift }))
        if (frets && cells.some((cell) => cell.fret < frets[0] || cell.fret > frets[1])) {
            throw new Error(
                t('blocks.fretboard.positionNotFit', {
                    title: set.title,
                    n: at.n,
                    from: frets[0],
                    to: frets[1]
                })
            )
        }
    }
    const stringsText = field(block, 'strings')
    const count = (tuning ?? STANDARD_TUNING).length
    const strings = stringsText ? parseStrings(stringsText, count).map((n) => count - n) : undefined
    const exercise = exerciseOf(
        block,
        options,
        set,
        tuning ?? STANDARD_TUNING,
        cells,
        capo,
        fromNut,
        strings
    )
    // A single position is titled like the diagrams of `positions:` ("G major, E shape",
    // "A minor pentatonic, box 2", "G7 arpeggio, A shape") (#73).
    const shapeTitle = at ? positionTitle(set, at, arpeggio, field(block, 'numbering')) : undefined
    const captions = captionsOf(block, 'fretboard')
    const formula = captions.includes('formula') ? setCaption(set) : null
    const retune = captions.includes('tuning') && tuningText ? retuneInWords(tuningText) : null
    const drawn = renderFretboard(doc, set, {
        // The pick layer (Music Practice #73): every string × fret a target.
        pick: Boolean(options.pick),
        title: field(block, 'title') ?? shapeTitle,
        ...(strings ? { strings } : {}),
        // Arpeggios (`arpeggio:`, or a chord's position) show intervals unless told otherwise.
        label: labelField(block, arpeggio || block.fields.has('arpeggio') ? 'intervals' : 'notes'),
        frets,
        cells,
        marks: marksOf(block, set),
        tuning,
        ...(capo ? { capo, fretsFrom } : {}),
        orientation: orientationOf(block, options.orientation?.fretboard),
        hand: handOf(block, options)
    })
    const diagram = formula || retune ? captioned(doc, drawn, null, formula, retune) : drawn
    if (!exercise) return diagram
    // The tab under the diagram, as a `tab` block's source: the app (or the tab bundle) draws it.
    const wrap = html(doc, 'div', 'mn-exercise-block')
    const pre = html(doc, 'pre', 'mn-exercise')
    pre.setAttribute(
        'data-mn-exercise',
        exercise.direction === 'both' ? 'up-down' : exercise.direction
    )
    pre.setAttribute('data-mn-rhythm', exercise.rhythm)
    pre.setAttribute('data-mn-tempo', String(exercise.tempo))
    pre.setAttribute('data-mn-notes', exercise.notes.join(' '))
    if (exercise.capo) pre.setAttribute('data-mn-capo', String(exercise.capo))
    pre.appendChild(html(doc, 'code', 'language-tab', exercise.tex))
    wrap.append(diagram, pre)
    return wrap
}

/**
 * A fretboard's `exercise:` (with `rhythm:` and `tempo:` or `bpm:`; the app's tempo, else 60): the
 * run of its position's notes as alphaTex (#47). Null without `exercise:`. With a capo (#76), the
 * tab shows the frets the diagram shows: counted from the capo with `\capo` (alphaTab sounds them
 * a capo higher), or with `frets-from: nut` the real neck's frets and no `\capo`.
 */
function exerciseOf(
    block: BlockSource,
    options: RenderOptions,
    set: NoteSet,
    open: number[],
    cells: Cell[] | undefined,
    capo: number,
    fromNut: boolean,
    strings: number[] | undefined
) {
    const text = field(block, 'exercise')
    const rhythmText = field(block, 'rhythm')
    if (text === undefined) {
        if (rhythmText !== undefined) {
            throw new Error(t('blocks.fretboard.rhythmNeedsExercise'))
        }
        return null
    }
    const direction = parseDirection(text)
    const rhythm = rhythmText === undefined ? '8ths' : parseRhythm(rhythmText)
    if (!cells) throw new Error(t('blocks.fretboard.exerciseNeedsPosition'))
    const tempoText = field(block, 'tempo', 'bpm')
    let tempo = typeof options.play === 'object' ? options.play.bpm : undefined
    if (tempoText !== undefined) {
        tempo = Number(tempoText.replace(/\s*bpm$/i, ''))
        if (!Number.isFinite(tempo) || tempo < 20 || tempo > 240) {
            throw new Error(t('blocks.fretboard.invalidTempo', { text: tempoText }))
        }
    }
    tempo = tempo === undefined || !Number.isFinite(tempo) ? DEFAULT_EXERCISE_TEMPO : tempo
    tempo = Math.min(240, Math.max(20, Math.round(tempo)))
    const shown = strings ? cells.filter((c) => strings.includes(c.string)) : cells
    // Frets from the capo sound on strings a capo higher; frets from the nut on the open strings.
    const fromCapo = capo > 0 && !fromNut
    const run = exerciseRun(shown, fromCapo ? capoTuning(open, capo) : open, set.root, direction)
    return {
        direction,
        rhythm,
        tempo,
        capo: fromCapo ? capo : 0,
        notes: run.map((c) => `${c.fret}.${open.length - c.string}`),
        tex: exerciseTex(run, open, { rhythm, tempo, ...(fromCapo ? { capo } : {}) })
    }
}

/** A single position's title, as `positions:` titles each of its diagrams. */
function positionTitle(
    set: NoteSet,
    at: { system: PositionSystem; n: number },
    arpeggio: boolean,
    numbering: string | undefined
): string {
    const name = arpeggio ? t('blocks.fretboard.arpeggioTitle', { name: set.title }) : set.title
    const from =
        numberingOf(numbering, set, at.system) === 'minor'
            ? t('blocks.fretboard.fromMinor', { minor: relativeMinorOf(set) ?? '' })
            : ''
    if (at.system === 'caged') {
        return t('blocks.fretboard.shapeTitle', { name, shape: CAGED_SHAPES[at.n - 1]! })
    }
    if (at.system === '3nps') return t('blocks.fretboard.threeNpsTitle', { name, n: at.n, from })
    return t('blocks.fretboard.boxTitle', { name, n: at.n, from })
}

/** Diagram languages and their renderers. */
export const DIAGRAMS: Record<DiagramLanguage, DiagramRenderer> = {
    chord: renderChord,
    keyboard: withScalesFor(renderKeyboardBlock),
    fretboard: withScalesFor(renderFretboardBlock)
}

const fromSource =
    (render: DiagramRenderer): Renderer =>
    (doc, source, options) =>
        render(doc, parseBlockSource(source), options)

const renderChordsBlock: Renderer = (doc, source, options) =>
    renderChart(doc, parseChordPro(source), {
        transpose: options.transpose,
        ...(options.chartDiagrams ? { diagrams: options.chartDiagrams } : {}),
        ...(options.instrument ? { instrument: options.instrument } : {}),
        ...(options.voicings ? { voicings: options.voicings } : {}),
        ...(options.orientation ? { orientation: options.orientation } : {}),
        ...(options.hand ? { hand: options.hand } : {})
    })

/** Block languages (code fence names) and their renderers. */
export const RENDERERS = {
    chord: fromSource(renderChord),
    chords: renderChordsBlock,
    keyboard: fromSource(DIAGRAMS.keyboard),
    fretboard: fromSource(DIAGRAMS.fretboard),
    strum: renderStrumBlock,
    picking: renderPickingBlock,
    progression: (doc: Document, source: string, options: RenderOptions) =>
        renderProgression(doc, source, options, DIAGRAMS.chord),
    circle: renderCircleBlock
} satisfies Record<string, Renderer>

export type NotationLanguage = keyof typeof RENDERERS
