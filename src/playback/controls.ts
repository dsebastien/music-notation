/**
 * Hearing the diagrams (#58): the play options, what a diagram plays (read from its drawing), its
 * redrawing for the other instrument, and `attachPlayback`, which gives each block its one bar
 * below it (`block-bar.ts`) and each pattern, progression and chart its bar in time.
 */
import { namingOf, withNaming } from '../theory/naming.js'
import { languageOf, LANGUAGES_OF_TEXTS, type Language } from '../i18n/language.js'
import { currentLanguage, t, translatorFor, withLanguage } from '../i18n/translate.js'
import { rootMarkOf, withRootMark } from '../render/root-mark.js'
import { accessibleName, setAccessibleName } from '../render/dom.js'
import { keyRangeOf, renderKeyboard } from '../keyboard/keyboard.js'
import { renderFretboard } from '../fretboard/fretboard.js'
import type { Hand } from '../render/layout.js'
import { chartNoteName, renderGuitarDiagram, STANDARD_TUNING } from '../chord/guitar.js'
import { generateVoicings } from '../chord/generate.js'
import {
    chordNoteSet,
    intervalLabel,
    listNoteSet,
    scaleNoteSet,
    type NoteLabel,
    type NoteSet
} from '../theory/note-set.js'
import { midiOf, nameOf } from '../theory/pitch.js'
import { DEFAULT_STRUM, lightPlayer, type NotePlayer, type PlayKind, type Sound } from './player.js'
import { chooseEngine, engineOf, engineWish, type Engine } from './engine.js'
import { guitarChoice, guitarToneOf, guitarWish, type GuitarTone } from './guitar-tone.js'
import { roomSeconds, type AmpOptions, type PlayEffects } from './effects.js'
import type { ClickSound } from './click.js'
import { strumBarFor } from './strum-bar.js'
import { progressionBarFor } from './progression-bar.js'
import { pickingBarFor } from './picking-bar.js'
import { blockBarFor, diagramGroup } from './block-bar.js'

export interface PlayOptions {
    /**
     * The language of the bars' texts and of the diagrams they redraw (#136): `'en'` or `'fr'`.
     * Inside `renderBlock` the block's language is used; a standalone call defaults to English.
     */
    language?: Language | (string & {})
    /**
     * Plays the notes: a player, or a function returning one at each play (null for the default),
     * so a soundfont loaded later is used once it's there. The function gets the diagram's window
     * (popouts have their own). The light synthesizer by default.
     */
    player?: NotePlayer | ((win: Window) => NotePlayer | null | undefined)
    /**
     * The players the host has, by engine (#124): GeneralUser GS samples, the sonivox bank, the
     * light synthesizer (the library's own when left out). Each is a player or a function read
     * at each play (null: not there now). When given, a block plays through the first engine the
     * host has, in this order: the block's `engine:` line, `engine`, then GeneralUser GS, sonivox
     * and light. `player` is then not used. Without it, `player` plays, as before.
     */
    engines?: Partial<Record<Engine, NotePlayer | ((win: Window) => NotePlayer | null | undefined)>>
    /** The engine the page or the app chose (a setting): tried first, after a block's own wish. */
    engine?: Engine
    /** Guitar or piano; by default the diagram's (piano for keyboards and piano chords). */
    sound?: Sound
    /**
     * Which guitar plays the guitar sound (#103): `steel` (a steel-string acoustic, the default),
     * `nylon`, `clean` (an electric) or `overdrive`. A function is read at each play, so a setting
     * changed in the app is heard at the next Play. A block's `guitar:` line comes first.
     */
    guitar?: GuitarTone | (() => GuitarTone | null | undefined)
    /**
     * The room's level (#103), 0 (none) to 1: every block plays in a small room, light by default
     * (0.125, the room 18 dB under the notes). A function is read at each play, so a setting changed in the app is heard at the
     * next Play. The level is the page's: the last play sets it for everything that sounds.
     */
    reverb?: number | (() => number | null | undefined)
    /**
     * How long the room rings (#103), in seconds, 0.2 (a small room) to 3 (a hall); 1.2 by
     * default. A function is read at each play. Like the level, it is the page's.
     */
    room?: number | (() => number | null | undefined)
    /**
     * No room and no ceiling (#103): the notes go straight to the output, as they did before the
     * room, for a host that adds its own effects. A function is read at each play.
     */
    dry?: boolean | (() => boolean | null | undefined)
    /**
     * An amplifier for the electric guitars (`clean`, `overdrive`): `drive` 0 to 1, `cabinet` a
     * speaker's sound. None by default. A function is read at each play.
     */
    amp?: AmpOptions | (() => AmpOptions | null | undefined)
    /**
     * 0 to 1, 0.8 by default. The bars have no volume (#58): it is the app's setting. A function
     * is read at each play (and each pass of a loop), so a setting changed in the app applies at
     * once.
     */
    volume?: number | (() => number)
    /**
     * The app's click (#212): called for each click and count-in of the bars in time (strumming
     * and picking patterns, progressions, charts) in place of the library's tick, with its time
     * on the clock the notes play on and the node they go through. None by default: the
     * library's tick. Tabs and scores keep alphaTab's metronome.
     */
    clickSound?: ClickSound
    /** Scales: notes per minute, 90 by default; also strum patterns' tempo when they have none. */
    bpm?: number
    /**
     * Chords: milliseconds between strings; by default 12 on guitar, 0 (a block) on piano. A number
     * is the guitar's (piano chords stay a block); `{ guitar, piano }` sets each instrument's.
     */
    strum?: number | { guitar?: number; piano?: number }
    /**
     * The hand of the page or app (its layout default): a diagram redrawn for guitar from one that
     * has no hand (a keyboard, a piano chord) is drawn for it. Right by default (#60).
     */
    hand?: Hand
    /**
     * Called with each bar that plays a piece in time (strum, picking, progression, ChordPro chart;
     * #77), once it's built, so the app can add its own controls (`bar.add`) and read the tempo set
     * on it. What it returns (a function) is called when the block is destroyed. A hook that
     * throws leaves the bar as it is.
     */
    timedBar?: (bar: TimedBar) => void | (() => void)
    /**
     * `false` leaves Copy as image out of the bars (#11). On by default. `renderBlock` sets it from
     * its own `copy` option, which also works without playback.
     */
    copy?: boolean
    /**
     * `false` leaves Full screen out of the bars (#113). On by default. `renderBlock` sets it from
     * its own `fullScreen` option, which also works without playback.
     */
    fullScreen?: boolean
}

/** A bar that plays a piece in time, as an app sees it (`PlayOptions.timedBar`, #77). */
export interface TimedBar {
    /** What it plays: a strumming or picking pattern, a progression block or a ChordPro chart. */
    kind: 'strum' | 'picking' | 'progression' | 'chart'
    /** The bar itself (`.mn-play`, role group). */
    element: HTMLElement
    /** The drawing it plays: the pattern's SVG, the `.mn-progression` or the `.mn-chart`. */
    drawing: Element
    /** Counted in dotted beats (6/8, 9/8, 12/8): the tempo counts dotted quarters. */
    compound: boolean
    /** The tempo set on the bar (20 to 240), in the beat it counts: what the next pass plays at. */
    tempo(): number
    /** Calls `listener` with each new tempo set on the bar; returns a function that stops it. */
    onTempo(listener: (bpm: number) => void): () => void
    /**
     * Adds an app control at the end of the bar, after the bar's own (so they come last in the
     * focus order), in its `.mn-play-app` slot. It shows and hides with the bar.
     */
    add(control: HTMLElement): void
}

/** A number within bounds; the fallback when it isn't a number at all. */
export const clamp = (n: number | undefined, lo: number, hi: number, fallback: number) =>
    n === undefined || !Number.isFinite(n) ? fallback : Math.min(hi, Math.max(lo, n))

/**
 * Each instrument's strum from the app's `strum` option, clamped: a plain number is the guitar's,
 * so piano chords stay a block unless `{ piano }` is given.
 */
export function strumsOf(strum: PlayOptions['strum']): Record<Sound, number> {
    const given = typeof strum === 'number' ? { guitar: strum } : (strum ?? {})
    return {
        guitar: clamp(given.guitar, 0, 200, DEFAULT_STRUM.guitar),
        piano: clamp(given.piano, 0, 200, DEFAULT_STRUM.piano)
    }
}

export { icon } from './bar-parts.js'

/** One light synthesizer per window. */
const players = new WeakMap<Window, NotePlayer>()
export function lightFor(win: Window): NotePlayer {
    let player = players.get(win)
    if (!player) {
        player = lightPlayer(win)
        players.set(win, player)
    }
    return player
}

/**
 * The player apps passed (read at each play), else the light synthesizer. With `engines` (#124),
 * the first engine the host has: the wish of the block `el` is in, the host's `engine`, then the
 * fallback order; the light synthesizer when it has none.
 */
export function playerFor(win: Window, options: PlayOptions, el?: Element | null): NotePlayer {
    return toned(enginePlayerFor(win, options, el), options, el)
}

/**
 * `player` playing the guitar an element asks for (#103); `player` itself when nothing names a
 * guitar, so an app that names none gets exactly the player it gave.
 */
export function toned(player: NotePlayer, options: PlayOptions, el?: Element | null): NotePlayer {
    const tone = guitarFor(options, el)
    const effects = effectsOf(options)
    return tone || effects ? withPlay(player, tone, effects) : player
}

/**
 * The effects a host asks for (#103): its room level (to the thousandth: the default is 0.125)
 * and length, `dry`, an amplifier; null when it names none, so the players use their defaults and
 * an app that names nothing gets its own player.
 */
export function effectsOf(options: PlayOptions): PlayEffects | null {
    const read = <T>(value: T | (() => T | null | undefined) | undefined): T | null => {
        try {
            return (
                (typeof value === 'function' ? (value as () => T | null | undefined)() : value) ??
                null
            )
        } catch {
            return null
        }
    }
    const reverb = read(options.reverb)
    const room = read(options.room)
    const amp = read(options.amp)
    const effects: PlayEffects = {
        ...(typeof reverb === 'number' && Number.isFinite(reverb)
            ? { reverb: Math.round(Math.min(1, Math.max(0, reverb)) * 1000) / 1000 }
            : {}),
        ...(typeof room === 'number' && Number.isFinite(room)
            ? { room: Math.round(roomSeconds(room) * 100) / 100 }
            : {}),
        ...(read(options.dry) === true ? { dry: true } : {}),
        ...(amp &&
        typeof amp === 'object' &&
        (amp.cabinet === true || typeof amp.drive === 'number')
            ? {
                  amp: {
                      ...(amp.cabinet === true ? { cabinet: true } : {}),
                      ...(typeof amp.drive === 'number' && Number.isFinite(amp.drive)
                          ? { drive: Math.round(Math.min(1, Math.max(0, amp.drive)) * 100) / 100 }
                          : {})
                  }
              }
            : {})
    }
    return Object.keys(effects).length ? effects : null
}

/**
 * The guitar that plays for an element: the one its reader chose in a bar's Sound menu, else its
 * block's `guitar:` line, else the app's or page's.
 */
export function guitarFor(options: PlayOptions, el?: Element | null): GuitarTone | null {
    const wish = guitarChoice(el) ?? guitarWish(el)
    if (wish) return wish
    try {
        return guitarToneOf(
            typeof options.guitar === 'function' ? options.guitar() : options.guitar
        )
    } catch {
        return null
    }
}

/**
 * A player's twins that play a guitar or with effects: one per player, guitar and effects, so a
 * bar meets the same one. The last 32 are kept (a level changed with a slider makes many).
 */
const twinPlayers = new WeakMap<NotePlayer, Map<string, NotePlayer>>()
const TWINS_KEPT = 32

/** `player`, with `guitar` and `effects` given to each play that doesn't name its own. */
function withPlay(
    player: NotePlayer,
    guitar: GuitarTone | null,
    effects: PlayEffects | null
): NotePlayer {
    let twins = twinPlayers.get(player)
    if (!twins) {
        twins = new Map<string, NotePlayer>()
        twinPlayers.set(player, twins)
    }
    const key = `${guitar ?? ''}|${effects ? JSON.stringify(effects) : ''}`
    let twin = twins.get(key)
    if (!twin) {
        twin = {
            get reportsStart() {
                return player.reportsStart
            },
            play: (events, options) =>
                player.play(events, {
                    ...options,
                    ...(guitar && !options.guitar ? { guitar } : {}),
                    ...(effects && !options.effects ? { effects } : {})
                })
        }
        if (twins.size >= TWINS_KEPT) twins.delete(twins.keys().next().value!)
        twins.set(key, twin)
    }
    return twin
}

function enginePlayerFor(win: Window, options: PlayOptions, el?: Element | null): NotePlayer {
    const engines = options.engines
    if (engines) {
        const chosen = chooseEngine(engineWish(el) ?? engineOf(options.engine), (engine) => {
            const given = engines[engine]
            // The light synthesizer is the library's own: there even when the host names none.
            if (given === undefined && engine === 'light') return lightFor(win)
            try {
                return typeof given === 'function' ? given(win) : given
            } catch {
                return null
            }
        })
        return chosen?.value ?? lightFor(win)
    }
    const given = typeof options.player === 'function' ? options.player(win) : options.player
    return given ?? lightFor(win)
}

/** The diagram's own playback data, set by its renderer. */
export interface DiagramData {
    kind: PlayKind
    pitches: number[]
    sound: Sound
    /** The tonic's pitch class, from the root mark (scales start on it); null without one. */
    root: number | null
}

/** The pitch classes of a chord drawn over a scale (its tones), or undefined. */
export function tonesOf(drawing: Element): number[] | undefined {
    const tones = [...drawing.querySelectorAll('.mn-tone[data-midi]')]
        .map((el) => Number(el.getAttribute('data-midi')))
        .filter((midi) => Number.isFinite(midi))
        .map((midi) => ((midi % 12) + 12) % 12)
    return tones.length ? [...new Set(tones)] : undefined
}

/** The pitch class of a drawing's root mark (a root dot or key), or null. */
export function rootOf(drawing: Element): number | null {
    const mark = drawing.querySelector('.mn-root[data-midi]')
    const midi = Number(mark?.getAttribute('data-midi'))
    return mark && Number.isFinite(midi) ? ((midi % 12) + 12) % 12 : null
}

export function dataOf(diagram: Element): DiagramData | null {
    const pitches = (diagram.getAttribute('data-mn-pitches') ?? '')
        .split(' ')
        .filter(Boolean)
        .map(Number)
        .filter((n) => Number.isFinite(n))
    if (!pitches.length) return null
    return {
        kind: diagram.getAttribute('data-mn-play') === 'chord' ? 'chord' : 'scale',
        pitches,
        sound: diagram.getAttribute('data-mn-sound') === 'piano' ? 'piano' : 'guitar',
        root: rootOf(diagram)
    }
}

/**
 * The hand a title ends with (", left hand"), in each language: a title is redrawn from the text
 * on the page, whichever language drew it.
 */
const HAND_SUFFIX = new RegExp(
    `,\\s*(?:${LANGUAGES_OF_TEXTS.flatMap((language) =>
        (['render.hand.left', 'render.hand.right'] as const).map((key) =>
            translatorFor(language)(key).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
        )
    ).join('|')})$`
)

const LABELS = new Set<NoteLabel>(['notes', 'degrees', 'intervals', 'none'])

/** A note name with the octave that gives this pitch ("B#3" is MIDI 60, "Cb5" is 71). */
function spelledNote(name: string, midi: number): string {
    const octave = Math.floor(midi / 12) - 1
    for (const o of [octave, octave + 1, octave - 1])
        if (midiOf(`${name}${o}`) === midi) return `${name}${o}`
    return `${nameOf(midi)}${octave}`
}

/**
 * The same notes drawn for the other instrument: a keyboard for a guitar diagram or a fretboard,
 * a fretboard for a keyboard. The diagram's own chord or scale with its exact pitches, so notes
 * keep their spelling (Gm's Bb) and labels their meaning (C9's 9); a list rebuilt from its notes
 * and root otherwise. With the title, the labels and the orientation (between fretboards and
 * keyboards); null when nothing can be drawn (no note within a guitar's range).
 */
export function redrawFor(
    doc: Document,
    diagram: Element,
    data: DiagramData,
    pageHand: Hand = 'right'
): Element | null {
    // The block's root mark (#14) too.
    const mark = rootMarkOf(
        diagram.closest('[data-mn-root-mark]')?.getAttribute('data-mn-root-mark')
    )
    if (mark) return withRootMark(mark, () => redrawNamed(doc, diagram, data, pageHand))
    return redrawNamed(doc, diagram, data, pageHand)
}

function redrawNamed(
    doc: Document,
    diagram: Element,
    data: DiagramData,
    pageHand: Hand
): Element | null {
    // Redrawn in the block's naming (#12), its title as it is shown already (never shown twice).
    const naming = namingOf(diagram.closest('[data-mn-naming]')?.getAttribute('data-mn-naming'))
    if (!naming) return redrawLetters(doc, diagram, data, pageHand)
    const title = diagram.querySelector('.mn-title')?.textContent ?? ''
    const name = accessibleName(diagram) ?? ''
    return withNaming(naming, () => redrawLetters(doc, diagram, data, pageHand), [
        title,
        title.replace(HAND_SUFFIX, ''),
        name
    ])
}

function redrawLetters(
    doc: Document,
    diagram: Element,
    data: DiagramData,
    pageHand: Hand
): Element | null {
    // A guitar drawing keeps the diagram's own hand, else the page's (a keyboard has none).
    const own = diagram.getAttribute('data-mn-hand')
    const hand: Hand = own === 'left' || own === 'right' ? own : pageHand
    // A guitar can't play below its low E (MIDI 40) or past fret 24 of the high E (88).
    const toGuitar = data.sound === 'piano'
    const pitches = [...new Set(data.pitches)]
        .sort((a, b) => a - b)
        .filter((midi) => !toGuitar || (midi >= 40 && midi <= 88))
    if (!pitches.length) return null
    // A shape played with a capo: the chord it sounds (an A shape with a capo on 2 is B).
    const sounds = diagram.getAttribute('data-mn-sounds')
    const chord = sounds ?? diagram.getAttribute('data-mn-chord')
    const named = diagram.getAttribute('data-mn-set')
    let set: NoteSet | null =
        (chord && chordNoteSet(chord)) ||
        (named && (scaleNoteSet(named) ?? (named.includes(' ') ? null : chordNoteSet(named)))) ||
        null
    if (set && !pitches.every((midi) => set!.members.some((m) => m.chroma === midi % 12)))
        set = null
    if (set) set.pitches = pitches
    else {
        // A list: its notes as drawn, its root from the root mark.
        const flats = [...diagram.querySelectorAll('[data-mn-note]')].some((el) =>
            /^[A-G]b/.test(el.getAttribute('data-mn-note') ?? '')
        )
        const nameAt = (midi: number) =>
            diagram
                .querySelector(`[data-midi="${midi}"][data-mn-note]`)
                ?.getAttribute('data-mn-note') ?? nameOf(midi, flats)
        const rootEl = diagram.querySelector('.mn-root[data-midi]')
        const rootMidi = rootEl ? Number(rootEl.getAttribute('data-midi')) : null
        set = listNoteSet(
            pitches.map((midi) => spelledNote(nameAt(midi), midi)).join(' '),
            rootMidi === null ? undefined : nameAt(rootMidi)
        )
        if (!set) return null
    }
    const written = diagram.getAttribute('data-mn-labels') as NoteLabel | null
    const label: NoteLabel =
        written &&
        LABELS.has(written) &&
        (set.root !== null || written === 'notes' || written === 'none')
            ? written
            : 'notes'
    // A hand belongs to the piano: "C major, right hand" is "C major" on a guitar.
    const shownTitle = diagram.querySelector('.mn-title')?.textContent ?? undefined
    const heading = toGuitar ? shownTitle?.replace(HAND_SUFFIX, '') : shownTitle
    // A piano plays what the guitar sounds: the title says which chord that is.
    const title =
        sounds && heading
            ? t('playback.redraw.sounds', { heading, chord: sounds })
            : (heading ?? sounds ?? undefined)
    // A piano chord on guitar: a grip a guitarist plays (the easiest voicing of the chord), not a
    // map of its pitches over the neck. An inversion keeps its bass (C first inversion: C/E's
    // grip); a rootless voicing has no bass of its own.
    const given = chord ?? named
    const chordSet = toGuitar && data.kind === 'chord' && given ? chordNoteSet(given) : null
    const chroma = (midi: number) => ((midi % 12) + 12) % 12
    const lowest = chroma(Math.min(...data.pitches))
    const bassName = chordSet?.members.find((m) => m.chroma === lowest)?.name
    const rooted = data.pitches.some((midi) => chroma(midi) === chordSet?.root)
    const symbol =
        given && rooted && !given.includes('/') && bassName && chordSet?.root !== lowest
            ? `${given}/${bassName}`
            : given
    const grip =
        chordSet && chordSet.root !== null && symbol ? generateVoicings(symbol)[0] : undefined
    if (grip && chordSet) {
        const members = chordSet.members
        const labels =
            label === 'intervals' || label === 'notes'
                ? grip.frets.map((fret, s) => {
                      if (fret === null) return null
                      const member = members.find(
                          (m) => m.chroma === (STANDARD_TUNING[s]! + fret) % 12
                      )
                      if (!member) return null
                      return label === 'notes' || member.interval === null
                          ? chartNoteName(member.name)
                          : intervalLabel(member.interval)
                  })
                : label === 'none'
                  ? grip.frets.map(() => null)
                  : null
        const drawn = renderGuitarDiagram(doc, grip, {
            hand,
            ...(title ? { title } : {}),
            root: chordSet.root,
            ...(labels ? { labels } : {})
        })
        drawn.setAttribute('data-mn-chord', symbol!)
        const name = accessibleName(diagram)
        if (name) setAccessibleName(drawn, t('playback.redraw.guitar', { name }))
        drawn.classList.add('mn-redrawn')
        return drawn
    }
    // A fretboard and a keyboard share their orientation; a chord diagram's is its own.
    const orientation =
        diagram.getAttribute('data-mn-orientation') === 'vertical' ? 'vertical' : undefined
    const drawn = toGuitar
        ? renderFretboard(doc, set, {
              label,
              hand,
              ...(title ? { title } : {}),
              ...(orientation ? { orientation } : {}),
              frets: [0, Math.max(12, Math.min(24, pitches[pitches.length - 1]! - 64))]
          })
        : renderKeyboard(doc, set, {
              label,
              ...(title ? { title } : {}),
              ...(orientation ? { orientation } : {}),
              range: keyRangeOf(set),
              playAs: data.kind
          })
    // Its name stays the diagram's, for screen readers.
    const name = accessibleName(diagram)
    if (name)
        setAccessibleName(
            drawn,
            toGuitar ? t('playback.redraw.guitar', { name }) : t('playback.redraw.piano', { name })
        )
    drawn.classList.add('mn-redrawn')
    return drawn
}

/**
 * Makes what `el` draws playable: each block's diagrams (an SVG with notes to play) get one bar
 * below them, strumming and picking patterns, progressions and ChordPro charts their bar in time.
 * Returns a function that stops whatever plays.
 */
export function attachPlayback(el: HTMLElement, options: PlayOptions = {}): () => void {
    // The language asked (a standalone call), else the block's (inside `renderBlock`); the bars keep
    // it for what they redraw and say later.
    return withLanguage(languageOf(options.language) ?? currentLanguage(), () =>
        attachPlaybackIn(el, options)
    )
}

function attachPlaybackIn(el: HTMLElement, options: PlayOptions): () => void {
    const doc = el.ownerDocument
    const win = doc.defaultView
    if (!win) return () => {}
    const stops: (() => void)[] = []
    // Strumming patterns (#22): their own bar, with tempo and count-in.
    for (const pattern of [...el.querySelectorAll('svg[data-mn-strum]')])
        stops.push(strumBarFor(doc, win, pattern, options))
    // Picking patterns (#51): the same bar, with a click.
    for (const pattern of [...el.querySelectorAll('svg[data-mn-picking]')])
        stops.push(pickingBarFor(doc, win, pattern, options))
    // The diagrams, by block: those of a progression or a chart play on a click, its bar in time
    // being the block's one bar; the others get a bar of their own block.
    const timed = [...el.querySelectorAll('[data-mn-progression-play]')]
    const byBlock = new Map<Element, { diagram: Element; data: DiagramData }[]>()
    const byDrawing = new Map<Element, { diagram: Element; data: DiagramData }[]>()
    for (const diagram of [...el.querySelectorAll('svg[data-mn-pitches]')]) {
        // A diagram with a pick layer (Music Practice #73): the layer owns its clicks and keys.
        if (diagram.hasAttribute('data-mn-pick')) continue
        const data = dataOf(diagram)
        if (!data) continue
        const drawing = timed.find((t) => t.contains(diagram))
        const key = drawing ?? diagram.closest('.mn-block') ?? el
        const map = drawing ? byDrawing : byBlock
        map.set(key, [...(map.get(key) ?? []), { diagram, data }])
    }
    for (const [block, diagrams] of byBlock)
        stops.push(blockBarFor(doc, win, block, diagrams, options))
    // Progressions and ChordPro charts (#46): one chord a bar, in time.
    for (const drawing of timed) {
        const groupOf = (diagrams: { diagram: Element; data: DiagramData }[] | undefined) =>
            diagrams?.length
                ? diagramGroup(doc, win, diagrams, options, { bar: false }).group
                : null
        let group = groupOf(byDrawing.get(drawing))
        // A chart drawn again with other chords (#45) has other diagrams: a new group for them.
        const regroup = () => {
            group?.destroy()
            group = groupOf(
                [...drawing.querySelectorAll('svg[data-mn-pitches]')].flatMap((diagram) => {
                    const data = diagram.hasAttribute('data-mn-pick') ? null : dataOf(diagram)
                    return data ? [{ diagram, data }] : []
                })
            )
            return group
        }
        const bar = progressionBarFor(doc, win, drawing, options, group, regroup)
        stops.push(() => {
            bar()
            group?.destroy()
        })
    }
    return () => stops.forEach((stop) => stop())
}
