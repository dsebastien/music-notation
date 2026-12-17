/**
 * A fretboard (or a keyboard) above the player bar of a tab or a score that lights the notes as
 * they sound (#100): a Fretboard button for a track with strings, a Keyboard button for a track
 * without tablature (a piano), none for drums.
 *
 * Timing (the prototype of #100, measured on alphaTab 1.9.0): every player event of alphaTab comes
 * when its worklet has made the samples, about the output latency before they are heard; its beat
 * events come one or two frames later still, and its MIDI events drift at any speed but 100 %. So
 * the neck follows the position event (`playerPositionChanged`), finds the beats of the followed
 * track at its tick (`tickCache.findBeat` with that track alone: a track not drawn or muted works
 * too), and applies each change once the output latency has passed (`outputLatency`, else the
 * context's time less the time its output has reached). It lights notes as sounding only while
 * alphaTab plays; paused, stopped, before the first Play and at a seek or resume point (whose
 * notes alphaTab doesn't sound), the notes there show where the play is, in another style.
 *
 * The drawing is made once (when shown, and again for another track, hand or naming), with a mark
 * on every string and fret (every key): a change of notes changes classes only. A closed neck
 * listens to nothing; a note full of tabs costs one button each.
 */
import type * as AT from '@coderline/alphatab'
import type { Translator } from '../i18n/translate.js'
import { withLanguage } from '../i18n/translate.js'
import type { Language } from '../i18n/language.js'
import { html, uniqueId } from '../render/dom.js'
import type { Hand } from '../render/layout.js'
import { noteInNaming, type Naming } from '../theory/naming.js'
import { drawShown } from '../theory/shown.js'
import { emptyNoteSet } from '../theory/note-set.js'
import { renderFretboard } from '../fretboard/fretboard.js'
import { renderKeyboard } from '../keyboard/keyboard.js'
import { pressedButton, showPressed } from '../playback/bar-parts.js'
import type { SettingsPanel } from '../playback/settings-panel.js'
import type { FirstPlay } from './before-play.js'
import type { MixerState } from './mixer.js'
import { contextOf } from './room.js'

/** What the neck lights: the notes that sound (`beat`), or also the rest of the bar, dimmed. */
export type NeckMode = 'beat' | 'bar'
/** What the followed track gets: a fretboard (strings) or a keyboard (no tablature, no drums). */
export type NeckKind = 'fretboard' | 'keyboard'

/** What an app reads (`TabResult.neck()`, read only). */
export interface NeckState {
    /** The fretboard or the keyboard is shown above the bar. */
    shown: boolean
    /** The track it follows (its place in the score, from 0); -1 when no track can have one. */
    track: number
    /** What that track gets; null when none (drums only, no score). */
    kind: NeckKind | null
    /** What it lights: the notes that sound, or the whole bar too. */
    mode: NeckMode
}

/** The classes of the drawing. Lighting a note changes these only. */
export const LIVE = {
    /** A note that sounds now. */
    now: 'mn-live-now',
    /** Where the play is (paused, stopped, before the first Play, a seek point): not sounding. */
    at: 'mn-live-at',
    /** A note of the current bar that doesn't sound now (bar mode). */
    bar: 'mn-live-bar',
    /** A harmonic. */
    harmonic: 'mn-live-harmonic',
    /** A new attack: one of the two, in turn, so its animation starts again. */
    hitA: 'mn-live-hit-a',
    hitB: 'mn-live-hit-b'
} as const

/** One lit mark: a cell `string:fret` (strings from the highest), a dead string `x:string`, or a key (its pitch). */
export interface LitNote {
    key: string
    /** The beat it comes from (alphaTab's beat id): the same beat again is no new attack. */
    beat: number
    /** Struck now (not a tie's second note). */
    attack: boolean
    /** The fretting finger as the score has it (1 to 4, T), else "". */
    finger: string
    harmonic: boolean
}

/** What the neck reads of an alphaTab note. */
interface NoteView {
    string: number
    fret: number
    realValue: number
    isDead?: boolean
    isTieDestination?: boolean
    isLetRing?: boolean
    isPalmMute?: boolean
    isStaccato?: boolean
    isStringed?: boolean
    harmonicType?: number
    leftHandFinger?: number
    beat: BeatView
}
interface BeatView {
    id: number
    isRest?: boolean
    notes: NoteView[]
    nextBeat?: BeatView | null
    absolutePlaybackStart: number
    playbackDuration: number
    hasNoteOnString?: (string: number) => boolean
    voice: {
        bar: {
            index: number
            staff: { index: number; track: { index: number } }
            masterBar: { calculateDuration(): number }
        }
    }
}
interface StaffView {
    index: number
    isPercussion?: boolean
    tuning?: readonly number[]
    capo?: number
    bars?: readonly { keySignature?: number; voices: readonly { beats: readonly BeatView[] }[] }[]
}
interface TrackView {
    index: number
    name?: string
    isPercussion?: boolean
    staves?: readonly StaffView[]
}

/** The track a neck is drawn for. */
export interface NeckTrack {
    index: number
    name: string
    kind: NeckKind
    /** The staff with strings (a fretboard); null: every staff (a keyboard). */
    staff: number | null
    /** Open strings, lowest first, without the capo (a fretboard). */
    tuning: number[]
    capo: number
    /** Frets 0 to this (a fretboard), or the keys shown (a keyboard). */
    frets: number
    keys: [number, number]
    /** Names with flats (the score's first key signature has flats). */
    flats: boolean
}

/** Whether a track can have a neck: a fretboard for strings, a keyboard without drums. */
export function kindOfTrack(track: TrackView): { kind: NeckKind; staff: number | null } | null {
    const staves = track.staves ?? []
    if (!staves.length || track.isPercussion || staves.some((s) => s.isPercussion)) return null
    const stringed = staves.find((s) => (s.tuning?.length ?? 0) > 0)
    return stringed
        ? { kind: 'fretboard', staff: stringed.index }
        : { kind: 'keyboard', staff: null }
}

/** Every note of a track's staff (or every staff), for its range. */
function* notesOf(track: TrackView, staff: number | null): Generator<NoteView> {
    for (const s of track.staves ?? []) {
        if (staff !== null && s.index !== staff) continue
        for (const bar of s.bars ?? [])
            for (const voice of bar.voices) for (const beat of voice.beats) yield* beat.notes
    }
}

/**
 * The frets a neck shows: 0 to the highest fret the staff plays, at least 5 (the inlays of 3 and
 * 5 give the hand its place): a song in the first position stays large on a phone. A note above
 * fret 24 (a 27-fret guitar) gets its frets drawn, where it is: the neck is that much longer for
 * that track only (its dots about 11 % smaller at fret 27 than at 24), rather than a mark at the
 * end that would show the note away from its place. 36 at most, the library's highest fret
 * (`MAX_FRET`, not imported: it would bring the scales into the tab bundle); no instrument has more.
 */
export const fretsOf = (highest: number): number => Math.min(36, Math.max(5, highest))

/** The keys a keyboard shows: whole octaves around the track's notes (C4 to B4 without notes). */
export function keysOf(low: number, high: number): [number, number] {
    if (!Number.isFinite(low) || !Number.isFinite(high)) return [60, 71]
    return [low - (((low % 12) + 12) % 12), high + 11 - (((high % 12) + 12) % 12)]
}

/** What the neck draws for a track (its tuning, capo, frets or keys); null when it has none. */
export function neckTrackOf(track: TrackView, flats = false): NeckTrack | null {
    const kind = kindOfTrack(track)
    if (!kind) return null
    const staff = track.staves!.find((s) => s.index === kind.staff) ?? null
    let highest = 0
    let low = Infinity
    let high = -Infinity
    for (const note of notesOf(track, kind.staff)) {
        if (kind.kind === 'fretboard') {
            if (!note.isDead && note.fret > highest) highest = note.fret
        } else {
            low = Math.min(low, note.realValue)
            high = Math.max(high, note.realValue)
        }
    }
    return {
        index: track.index,
        name: (track.name ?? '').trim(),
        kind: kind.kind,
        staff: kind.staff,
        tuning: staff?.tuning ? [...staff.tuning].reverse() : [],
        capo: staff?.capo && staff.capo > 0 ? staff.capo : 0,
        frets: fretsOf(highest),
        keys: keysOf(low, high),
        flats
    }
}

/**
 * The track the neck follows: the one picked in the track mixer (also muted or not drawn) when it
 * can have a neck, else the first drawn track with strings, else the first drawn one with a
 * keyboard, else the first of the score that has either; -1 when none.
 */
export function followedTrack(
    tracks: readonly TrackView[],
    drawn: readonly number[],
    picked: number
): number {
    const can = (i: number) => {
        const track = tracks.find((t) => t.index === i)
        return track ? kindOfTrack(track) : null
    }
    if (picked >= 0 && can(picked)) return picked
    const shown = drawn.length ? drawn : tracks.map((t) => t.index)
    return (
        shown.find((i) => can(i)?.kind === 'fretboard') ??
        shown.find((i) => can(i)) ??
        tracks.find((t) => kindOfTrack(t))?.index ??
        -1
    )
}

const FINGERS = ['T', '1', '2', '3', '4']

/** The marks a note lights on a drawing of `track`; none for a note of another staff. */
export function litOf(note: NoteView, track: NeckTrack): LitNote | null {
    const beat = note.beat
    let key: string
    if (track.kind === 'fretboard') {
        if (beat.voice.bar.staff.index !== track.staff) return null
        // alphaTab's string 1 is the lowest; the library's is the highest.
        const string = track.tuning.length - note.string + 1
        key = note.isDead ? `x:${string}` : `${string}:${note.fret}`
    } else key = String(note.realValue)
    const finger =
        track.kind === 'fretboard' && typeof note.leftHandFinger === 'number'
            ? (FINGERS[note.leftHandFinger] ?? '')
            : ''
    return {
        key,
        beat: beat.id,
        attack: !note.isTieDestination,
        finger: note.isDead ? '' : finger,
        harmonic: track.kind === 'fretboard' && Boolean(note.harmonicType) && !note.isDead
    }
}

/**
 * How long a let-ring note sounds after its beat starts (ticks), as alphaTab's MIDI makes it
 * (`MidiFileGenerator`, 1.9.0): until the next beat of its voice that is a rest or has a note on
 * its string, at most a bar; 0 for a note that isn't let ring or rings no longer than its beat. A
 * dead, palm-muted or staccato note never rings on: alphaTab cuts it short before its let ring
 * (`_getNoteDuration`), so it stays lit for its beat, as the other notes.
 */
export function ringOf(note: NoteView): number {
    if (!note.isLetRing || note.isDead || note.isPalmMute || note.isStaccato) return 0
    const first = note.beat
    let last = first
    let end = 0
    const most = first.voice.bar.masterBar.calculateDuration()
    while (last.nextBeat) {
        const next = last.nextBeat
        if (next.isRest) break
        if (note.isStringed !== false && next.hasNoteOnString?.(note.string)) break
        last = next
        end = last.absolutePlaybackStart - first.absolutePlaybackStart + last.playbackDuration
        if (end > most) {
            end = most
            break
        }
    }
    return last === first ? 0 : end
}

/** Every mark of the notes of a bar of a track (bar mode). */
function barOf(beat: BeatView, track: TrackView, neck: NeckTrack): Set<string> {
    const keys = new Set<string>()
    const index = beat.voice.bar.index
    for (const staff of track.staves ?? []) {
        if (neck.staff !== null && staff.index !== neck.staff) continue
        const bar = staff.bars?.[index]
        if (!bar) continue
        for (const voice of bar.voices)
            for (const b of voice.beats)
                for (const note of b.notes) {
                    const lit = litOf(note, neck)
                    if (lit) keys.add(lit.key)
                }
    }
    return keys
}

/** A lookup of alphaTab's (`findBeat`'s result), as far as the neck reads it. */
interface Found {
    start: number
    end: number
    masterBar: { start: number }
    beatLookup: {
        start: number
        highlightedBeats: readonly { beat: BeatView; playbackStart: number }[]
    }
}

/** What the neck shows at a moment. */
export interface Lit {
    /** The marks lit, by key. */
    notes: Map<string, LitNote>
    /** `now` (sounding) or `at` (where the play is). */
    style: 'now' | 'at'
    /** The current bar's marks (bar mode); empty otherwise. */
    bar: Set<string>
}

const EMPTY: Lit = { notes: new Map(), style: 'at', bar: new Set() }

/**
 * Paints `lit` on a live drawing (`renderFretboard` or `renderKeyboard` with `live`): classes
 * only, and only where they change. Returns what it painted, for the next call.
 */
export function paint(marks: ReadonlyMap<string, Element>, before: Lit, lit: Lit): Lit {
    const cls = lit.style === 'now' ? LIVE.now : LIVE.at
    const other = lit.style === 'now' ? LIVE.at : LIVE.now
    for (const [key, was] of before.notes) {
        if (lit.notes.has(key)) continue
        const el = marks.get(key)
        if (!el) continue
        el.classList.remove(LIVE.now, LIVE.at, LIVE.harmonic)
        if (was.finger) setFinger(el, '')
    }
    for (const [key, note] of lit.notes) {
        const el = marks.get(key)
        if (!el) continue
        const was = before.notes.get(key)
        el.classList.add(cls)
        el.classList.remove(other)
        el.classList.toggle(LIVE.harmonic, note.harmonic)
        if (note.finger !== (was?.finger ?? '')) setFinger(el, note.finger)
        // A new attack of a note already lit (the same string and fret struck again): its mark
        // starts again. Never for a tie's second note, nor for the same beat still ringing.
        if (lit.style === 'now' && note.attack && was && was.beat !== note.beat) {
            const next = el.classList.contains(LIVE.hitA) ? LIVE.hitB : LIVE.hitA
            el.classList.remove(LIVE.hitA, LIVE.hitB)
            el.classList.add(next)
        }
    }
    for (const key of before.bar) if (!lit.bar.has(key)) marks.get(key)?.classList.remove(LIVE.bar)
    for (const key of lit.bar) if (!before.bar.has(key)) marks.get(key)?.classList.add(LIVE.bar)
    return lit
}

const setFinger = (el: Element, finger: string) => {
    const mark = el.querySelector('.mn-live-finger')
    if (mark) mark.textContent = finger
}

/** Lit marks with the same keys, styles and fingers: nothing to paint. */
const same = (a: Lit, b: Lit) => {
    if (a.style !== b.style || a.notes.size !== b.notes.size || a.bar.size !== b.bar.size)
        return false
    for (const [key, note] of a.notes) {
        const other = b.notes.get(key)
        if (!other || other.beat !== note.beat || other.finger !== note.finger) return false
    }
    for (const key of a.bar) if (!b.bar.has(key)) return false
    return true
}

/**
 * The delay (ms) from alphaTab's report of a position to its sound: the output latency of its
 * context (`outputLatency`; else what the context has made less what its output has reached).
 * 0 without a context (before the first Play) or when it says nothing usable.
 */
export function latencyOf(ctx: BaseAudioContext | null): number {
    if (!ctx) return 0
    try {
        const own = (ctx as AudioContext).outputLatency
        if (typeof own === 'number' && Number.isFinite(own) && own > 0)
            return Math.min(own, 1) * 1000
        const stamp = (ctx as AudioContext).getOutputTimestamp?.()
        const ahead = ctx.currentTime - (stamp?.contextTime ?? NaN)
        return Number.isFinite(ahead) && ahead > 0 ? Math.min(ahead, 1) * 1000 : 0
    } catch {
        return 0
    }
}

/**
 * How a neck shows its texts in a naming: the note names of its dots, strings and keys (a
 * fretboard's fret numbers stay). The same names as `withNaming` gives them (a spec checks every
 * drawing), without the chord reading it brings (tonal): the tab bundle has none.
 */
export const neckNaming = (naming: Naming): ((text: string) => string) | null =>
    naming === 'letters' ? null : (text) => noteInNaming(text, naming)

/** How far (ticks) a seek may land after a beat's start and still sound it. */
const ON_BEAT = 10

export interface NeckOptions {
    tr: Translator
    language: Language
    naming: Naming
    hand: Hand
    /** The start marked before the first Play (#182), else null. */
    first: FirstPlay | null
    /** The track mixer's state, for the track picked (#96); null without a mixer. */
    mixer: () => MixerState | null
}

export interface TabNeck {
    /** The bar's Fretboard (or Keyboard) button; null when no track can have one. */
    button: HTMLButtonElement | null
    /** Where the drawing shows, above the bar (empty while closed). */
    el: HTMLElement
    state(): NeckState
    show(on: boolean): void
    setMode(mode: NeckMode): void
    /** The Settings panel's row for the mode (beat or bar). */
    addRows(settings: SettingsPanel): void
    /** The followed track may have changed (the mixer's pick). */
    trackChanged(): void
    /** The start marked before the first Play changed. */
    startChanged(): void
    destroy(): void
}

/**
 * The neck of `api`'s score, in `doc`, with the texts of `tr`. Made once the score is drawn;
 * draws nothing and listens to nothing until shown. Fails soft: when alphaTab's shape differs
 * (no score, no tick lookup, a call that throws), it shows nothing and the tab still plays.
 */
export function tabNeck(
    doc: Document,
    api: AT.AlphaTabApi,
    alphaTab: { synth?: { PlayerState?: { Playing?: number } } },
    options: NeckOptions
): TabNeck {
    const { tr } = options
    const at = api as Partial<AT.AlphaTabApi>
    const win = doc.defaultView
    const PLAYING = Number(alphaTab.synth?.PlayerState?.Playing ?? 1)
    const tracks = (): TrackView[] => {
        try {
            return [...((at.score?.tracks ?? []) as unknown as TrackView[])]
        } catch {
            return []
        }
    }
    const drawn = (): number[] => {
        try {
            return ((at.tracks ?? []) as unknown as TrackView[]).map((t) => t.index)
        } catch {
            return []
        }
    }
    /** Flats when the track's first bar has a key with flats (sharps else, as tab names, #112). */
    const flats = (track: TrackView) => {
        try {
            return (track.staves?.[0]?.bars?.[0]?.keySignature ?? 0) < 0
        } catch {
            return false
        }
    }
    const followed = () => followedTrack(tracks(), drawn(), options.mixer()?.picked ?? -1)
    const trackOf = (index: number) => tracks().find((t) => t.index === index) ?? null

    let shown = false
    let mode: NeckMode = 'beat'
    const el = html(doc, 'div', 'mn-neck')
    el.hidden = true
    el.id = uniqueId()

    const anyTrack = tracks().some((t) => kindOfTrack(t))
    const labelFor = () => {
        const kind = kindOfNow()
        return tr(kind === 'keyboard' ? 'tab.neck.keyboard' : 'tab.neck.fretboard')
    }
    const kindOfNow = (): NeckKind | null => {
        const track = trackOf(followed())
        return track ? (kindOfTrack(track)?.kind ?? null) : null
    }
    let button: HTMLButtonElement | null = null
    if (anyTrack) {
        const kind = kindOfNow()
        button = pressedButton(
            doc,
            'mn-tab-neck',
            labelFor(),
            kind === 'keyboard' ? 'keys' : 'neck',
            false,
            (on) => show(on)
        )
        button.setAttribute('aria-controls', el.id)
    }

    // The drawing of the track followed, and its marks by key.
    let drawnFor: NeckTrack | null = null
    let trackModel: TrackView | null = null
    const marks = new Map<string, Element>()
    let painted: Lit = EMPTY
    const draw = () => {
        marks.clear()
        painted = EMPTY
        el.replaceChildren()
        drawnFor = null
        trackModel = null
        const index = followed()
        const track = trackOf(index)
        let neck: NeckTrack | null = null
        try {
            neck = track ? neckTrackOf(track, flats(track)) : null
        } catch {
            neck = null
        }
        if (!track || !neck) return
        let svgEl: SVGElement
        try {
            svgEl = withLanguage(options.language, () =>
                drawShown(neckNaming(options.naming), () =>
                    neck.kind === 'fretboard'
                        ? renderFretboard(
                              doc,
                              { ...emptyNoteSet(neck.name), preferFlats: neck.flats },
                              {
                                  tuning: neck.tuning,
                                  capo: neck.capo,
                                  frets: [0, neck.frets],
                                  hand: options.hand,
                                  live: true
                              }
                          )
                        : renderKeyboard(
                              doc,
                              { ...emptyNoteSet(neck.name), preferFlats: neck.flats },
                              { range: neck.keys, live: true }
                          )
                )
            )
        } catch {
            return
        }
        svgEl.setAttribute('aria-hidden', 'true')
        if (neck.kind === 'fretboard') {
            for (const cell of svgEl.querySelectorAll('.mn-live-cell'))
                marks.set(
                    `${cell.getAttribute('data-mn-string')}:${cell.getAttribute('data-mn-fret')}`,
                    cell
                )
            for (const dead of svgEl.querySelectorAll('.mn-live-dead'))
                marks.set(`x:${dead.getAttribute('data-mn-string')}`, dead)
        } else
            for (const key of svgEl.querySelectorAll('rect[data-midi]'))
                marks.set(key.getAttribute('data-midi')!, key)
        // A screen reader hears what it shows, once: the drawing changes many times a second.
        const name = html(
            doc,
            'span',
            'mn-neck-name',
            tr(neck.kind === 'fretboard' ? 'tab.neck.what' : 'tab.neck.whatKeys', {
                name: neck.name || tr('tab.mixer.track', { n: neck.index + 1 })
            }) + (neck.kind === 'fretboard' && options.hand === 'left' ? tr('tab.neck.left') : '')
        )
        name.id = uniqueId()
        name.hidden = true
        el.setAttribute('role', 'img')
        el.setAttribute('aria-labelledby', name.id)
        el.dataset['mnKind'] = neck.kind
        el.dataset['mnTrack'] = String(neck.index)
        el.dataset['mnMode'] = mode
        el.append(name, svgEl)
        drawnFor = neck
        trackModel = track
    }

    // Following the music.
    let hint: unknown = null
    let playing = false
    let lastFound: Found | null = null
    /** The lookup of a seek or resume point that doesn't sound: shown where the play is. */
    let quiet: Found | null = null
    /**
     * A count-in that runs (alphaTab plays one at each Play while its volume is on): the tick the
     * music starts at. alphaTab says Playing at once and its tick stays there until the music
     * starts: the notes there show where the play is until the tick passes it. Null when none.
     */
    let countIn: number | null = null
    /** Let-ring notes still sounding: their end tick. */
    let ringing: { lit: LitNote; end: number }[] = []
    let lastTick = -1
    let barKey: number | null = null
    let barMarks = new Set<string>()
    /** What will be painted last (the timers' queue end), to skip a change that changes nothing. */
    let target: Lit = EMPTY
    /** Changes waiting for the output latency, by the time they are due. */
    const queue: { due: number; lit: Lit; timer: number }[] = []

    const find = (tick: number): Found | null => {
        const cache = at.tickCache
        if (!cache || !drawnFor) return null
        try {
            const found = cache.findBeat(
                new Set([drawnFor.index]),
                tick,
                hint as AT.midi.MidiTickLookupFindBeatResult | null
            ) as unknown as Found | null
            if (found) hint = found
            return found
        } catch {
            hint = null
            return null
        }
    }
    const beatsOf = (found: Found | null) =>
        (found?.beatLookup.highlightedBeats ?? []).filter(
            (item) => item.beat.voice.bar.staff.track.index === drawnFor?.index
        )
    const barOfFound = (found: Found | null): Set<string> => {
        if (mode !== 'bar' || !found || !drawnFor || !trackModel) return new Set()
        const first = beatsOf(found)[0]?.beat
        if (!first) return barMarks
        const index = first.voice.bar.index
        if (index !== barKey) {
            barKey = index
            barMarks = barOf(first, trackModel, drawnFor)
        }
        return barMarks
    }
    /** What the neck shows at `tick` in `style`; notes ringing on (let ring) only when sounding. */
    const litAt = (found: Found | null, tick: number, style: 'now' | 'at'): Lit => {
        const notes = new Map<string, LitNote>()
        if (style === 'now') {
            ringing = ringing.filter((r) => r.end > tick)
            for (const r of ringing) notes.set(r.lit.key, r.lit)
        }
        for (const item of beatsOf(found)) {
            const start = (found?.masterBar.start ?? 0) + item.playbackStart
            for (const note of item.beat.notes) {
                if (!drawnFor) break
                const lit = litOf(note, drawnFor)
                if (!lit) continue
                notes.set(lit.key, lit)
                if (style !== 'now') continue
                const ring = ringOf(note)
                if (
                    ring > 0 &&
                    !ringing.some((r) => r.lit.beat === lit.beat && r.lit.key === lit.key)
                )
                    ringing.push({ lit, end: start + ring })
            }
        }
        return { notes, style, bar: barOfFound(found) }
    }
    /** The time now (ms), as the timers count it. */
    const clock = () => win?.performance?.now?.() ?? Date.now()
    /** Paints every change due up to `due` (ms), in the order they came. */
    const flush = (due: number) => {
        while (queue.length && queue[0]!.due <= due) {
            const next = queue.shift()!
            win?.clearTimeout(next.timer)
            painted = paint(marks, painted, next.lit)
        }
    }
    /**
     * Paints `lit` once the output latency has passed. Its latency is read again at each change
     * and moves while it plays (0 to 64 ms seen as the audio starts): a change is never painted
     * before one that came before it (it waits for it), so a pause never leaves a note lit as
     * sounding.
     */
    const later = (lit: Lit) => {
        if (same(lit, target)) return
        target = lit
        const now = clock()
        const due = Math.max(
            now + latencyOf(contextOf(at.player ?? null)),
            queue.at(-1)?.due ?? -Infinity
        )
        if (due <= now || !win) {
            flush(Infinity)
            painted = paint(marks, painted, lit)
            return
        }
        const change = { due, lit, timer: 0 }
        change.timer = win.setTimeout(() => flush(change.due), due - now)
        queue.push(change)
    }
    const clearTimers = () => {
        for (const change of queue) win?.clearTimeout(change.timer)
        queue.length = 0
    }
    /** Before the first Play: the notes at the start marked (or the first beat). */
    const beforePlay = () => !at.player || (options.first?.times() ?? null) !== null
    const showStart = () => {
        const tick = options.first?.tick() ?? 0
        const found = find(tick)
        target = EMPTY
        painted = paint(marks, painted, litAt(found, tick, 'at'))
        target = painted
    }
    const onPosition = (e: { currentTick: number; isSeek: boolean }) => {
        if (!drawnFor) return
        if (beforePlay()) return showStart()
        const tick = e.currentTick
        // Back in time (a loop's next pass, a seek back): nothing rings on from before.
        if (tick < lastTick || e.isSeek) ringing = []
        lastTick = tick
        const found = find(tick)
        if (!playing) {
            quiet = null
            return later(litAt(found, tick, 'at'))
        }
        // The music started after a count-in: the tick passed its start (or went elsewhere).
        if (countIn !== null && (tick > countIn + ON_BEAT || tick < countIn - ON_BEAT))
            countIn = null
        // A seek or a resume inside a beat: alphaTab doesn't sound the notes held there.
        if (e.isSeek && found && tick > found.start + ON_BEAT) quiet = found
        if (quiet && found !== quiet && found?.start !== quiet.start) quiet = null
        lastFound = found
        later(litAt(found, tick, quiet || countIn !== null ? 'at' : 'now'))
    }
    const countsIn = () => {
        try {
            return Number(at.countInVolume) > 0
        } catch {
            return false
        }
    }
    const onState = (e: { state: unknown }) => {
        const now = Number(e.state) === PLAYING
        if (now === playing) return
        playing = now
        ringing = []
        if (!drawnFor) return
        let tick = lastTick
        try {
            tick = at.tickPosition ?? lastTick
        } catch {
            // The last tick heard.
        }
        const found = find(Math.max(0, tick))
        if (now) {
            // A resume inside a beat: its notes don't sound again.
            quiet = found && tick > found.start + ON_BEAT ? found : null
            // A count-in first: nothing sounds yet.
            countIn = countsIn() ? Math.max(0, tick) : null
            return later(litAt(found, tick, quiet || countIn !== null ? 'at' : 'now'))
        }
        quiet = null
        countIn = null
        later(litAt(found ?? lastFound, tick, 'at'))
    }
    const unlisten: (() => void)[] = []
    const listen = () => {
        const on = <T>(
            emitter: { on(h: (e: T) => void): unknown } | undefined,
            h: (e: T) => void
        ) => {
            try {
                const off = emitter?.on(h)
                if (typeof off === 'function') unlisten.push(off as () => void)
            } catch {
                // No event: nothing follows it.
            }
        }
        try {
            playing = Number(at.playerState) === PLAYING
        } catch {
            playing = false
        }
        // Opened while it plays with a count-in on: maybe in the count-in (alphaTab doesn't say).
        // The next position past the tick says the music runs: one position late at most.
        if (playing && countsIn()) {
            try {
                countIn = Math.max(0, at.tickPosition ?? 0)
            } catch {
                countIn = null
            }
        }
        on(at.playerStateChanged, onState)
        // A new listener gets the last position at once (alphaTab): the neck shows it.
        on(at.playerPositionChanged, onPosition)
    }
    const stop = () => {
        for (const off of unlisten.splice(0)) off()
        clearTimers()
        ringing = []
        quiet = null
        countIn = null
        hint = null
        lastTick = -1
        barKey = null
        barMarks = new Set()
        target = EMPTY
    }

    function show(on: boolean) {
        if (on === shown) return
        shown = on
        if (button) showPressed(button, on)
        el.hidden = !on
        if (!on) {
            stop()
            marks.clear()
            painted = EMPTY
            el.replaceChildren()
            el.removeAttribute('role')
            el.removeAttribute('aria-labelledby')
            drawnFor = null
            return
        }
        draw()
        if (beforePlay()) showStart()
        listen()
    }
    const redraw = () => {
        if (!shown) return
        stop()
        draw()
        if (beforePlay()) showStart()
        listen()
    }
    const showButton = () => {
        if (!button) return
        const label = labelFor()
        button.title = label
        button.setAttribute('aria-label', label)
    }

    function setMode(next: NeckMode) {
        if (next === mode) return
        mode = next
        el.dataset['mnMode'] = mode
        barKey = null
        barMarks = new Set()
        if (!shown || !drawnFor) return
        // Shown again at once in the new mode, where the play is.
        if (beforePlay()) return showStart()
        const lit = { ...painted, bar: barOfFound(lastFound ?? find(Math.max(0, lastTick))) }
        target = lit
        painted = paint(marks, painted, lit)
    }

    return {
        button,
        el,
        state: () => {
            const index = followed()
            return { shown, track: index, kind: kindOfNow(), mode }
        },
        show,
        setMode,
        addRows(settings) {
            if (!button) return
            settings.choice<NeckMode>({
                cls: 'mn-tab-neck-mode',
                label: tr('tab.neck.mode'),
                values: ['beat', 'bar'],
                names: { beat: tr('tab.neck.beat'), bar: tr('tab.neck.bar') },
                value: () => mode,
                choose: setMode,
                changed: () => mode !== 'beat',
                reset: () => setMode('beat')
            })
        },
        trackChanged() {
            showButton()
            if (shown && followed() !== drawnFor?.index) redraw()
        },
        startChanged() {
            if (shown && drawnFor && beforePlay()) showStart()
        },
        destroy() {
            stop()
            shown = false
            el.replaceChildren()
        }
    }
}
