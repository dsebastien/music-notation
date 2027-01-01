/**
 * Tabs and scores (#24): ```tab and ```score blocks in alphaTex (or a Guitar Pro / MusicXML file),
 * drawn and played by alphaTab (MPL-2.0, used unmodified). alphaTab isn't bundled here: the app
 * passes the alphaTab module (its UMD build, `window.alphaTab`), so the app decides how it ships
 * (Music Practice embeds it, Publish pages load it from jsDelivr). Also the converters and
 * exporters behind imports (#25), and a soundfont player for the diagrams' playback (#23).
 */
import type * as AT from '@coderline/alphatab'
import { html } from '../render/dom.js'
import { languageOf, type Language } from '../i18n/language.js'
import { t, translator, translatorFor, withLanguage, type Translator } from '../i18n/translate.js'
import { textTabToAlphaTex } from '../convert/text-tab.js'
import type { NoteEvent, NotePlayer, PlayHandle, Sound } from '../playback/player.js'
import { chooseEngine, engineOf, type Engine } from '../playback/engine.js'
import {
    DEFAULT_GUITAR_TONE,
    GUITAR_PROGRAMS,
    GUITAR_TONES,
    type GuitarTone
} from '../playback/guitar-tone.js'
import { icon, iconButton, playBar, pressedButton, volumeOf } from '../playback/bar-parts.js'
import { followVolume } from '../playback/live-volume.js'
import { loadingLabels, loadingState } from '../playback/loading.js'
import type { PlayEffects } from '../playback/effects.js'
import { throughRoom } from './room.js'
import { appClicks, CLICK_LEAD, outputClock, type OutputClock } from './output-clock.js'
import { fullScreenControl, type FullScreen } from '../playback/full-screen.js'
import { settingsPanel, type SettingsPanel } from '../playback/settings-panel.js'
import { followScroll } from './follow-scroll.js'
import { nameNotes, namesOf } from './note-names.js'
import { namingOf, type Naming } from '../theory/naming.js'
import { scoreFit } from './score-fit.js'
import { withAlphaTabSheets } from './style-sheets.js'
import { withAlphaTabWorker } from './worker.js'
import { alphaTabFiles } from './folder.js'
import { tempoAt, tempoControl, type TempoUnit } from './tempo.js'
import { beatTicks, firstPlay, inRange, type FirstPlay } from './before-play.js'
import { pausedAt, SLACK } from './pause.js'
import { clock, playedBars, tabPosition, type PositionBar } from './position-bar.js'
import { songParts, tabParts, type TabParts } from './sections.js'
import { loopRange, type LoopRange, type Range } from './range.js'
import { speedTrainer, type Trainer } from './trainer.js'
import { barsTyped, keepLoop, lineRange, lineValue, loopLine, type LoopLine } from './loop-line.js'
import { mixerProblems, trackMixer, type MixerState, type TrackMixer } from './mixer.js'
import { tabNeck, type NeckState, type TabNeck } from './neck.js'
import type { Hand } from '../render/layout.js'
import {
    instrumentSounds,
    soundsOfScore,
    type InstrumentSource,
    type Sounds
} from './instruments.js'

export type AlphaTabModule = typeof AT
export type { MixerState, MixerTrack } from './mixer.js'
export type { NeckKind, NeckMode, NeckState } from './neck.js'

/** The alphaTab release these blocks are made for (Publish loads it from jsDelivr). */
export const ALPHATAB_VERSION = '1.9.0'

/** jsDelivr URLs of alphaTab's script, music font and soundfont, for web pages. */
export const alphaTabCdn = (version = ALPHATAB_VERSION) =>
    alphaTabFiles(`https://cdn.jsdelivr.net/npm/@coderline/alphatab@${version}/dist/`)

declare const __MUSIC_NOTATION_VERSION__: string | undefined

/** This library's version, set by the build; `latest` when the code runs from its source. */
export const MUSIC_NOTATION_VERSION: string =
    typeof __MUSIC_NOTATION_VERSION__ === 'string' ? __MUSIC_NOTATION_VERSION__ : 'latest'

/**
 * The music font subset (#164) inside the npm package: Bravura cut to the glyphs alphaTab draws,
 * named MusicNotationGlyphs (Bravura is a Reserved Font Name of its license, the SIL OFL 1.1; the
 * license and the FONTLOG are next to it). An app that serves files from `node_modules` passes
 * this file's URL as `assets.font`; the package exports it as
 * `@dsebastien/music-notation/font/MusicNotationGlyphs.woff2`.
 */
export const MUSIC_FONT_SUBSET = 'dist/font/MusicNotationGlyphs.woff2'

/** jsDelivr URL of the music font subset, at this library's version by default. */
export const musicFontSubsetCdn = (version = MUSIC_NOTATION_VERSION) =>
    `https://cdn.jsdelivr.net/npm/@dsebastien/music-notation@${version}/${MUSIC_FONT_SUBSET}`

export interface TabAssets {
    /** A URL of alphaTab's script (UMD) to run it in workers; null renders on the main thread. */
    scriptFile?: string | null
    /**
     * Start alphaTab's synthesizer worker from alphaTab's own script file instead of a blob URL
     * (#164), when that file is on the document's origin: a policy with `worker-src 'self'` (no
     * `blob:`) then lets playback run. For alphaTab's UMD build (a classic script) only; rendering
     * stays on the main thread (that is `scriptFile`).
     */
    sameOriginWorker?: boolean
    /** The music font (woff2): Bravura or its subset (`musicFontSubsetCdn`), a URL or a data URL. */
    font: string
    /** The soundfont: its bytes or a URL. */
    soundFont: Uint8Array | string
    /**
     * One soundfont per instrument (#108): the folder made by `scripts/sounds/split-soundfont.ts`
     * (its URL, or a function that reads one of its files). A score, and the diagrams' player,
     * then load only the instruments they play; `soundFont` is what plays when the folder can't
     * be read or lacks one of them.
     */
    instruments?: InstrumentSource
}

/**
 * Loads the sounds of `sounds` into an alphaTab API whose player is on: the instrument files when
 * `assets.instruments` has them all, else the whole soundfont (the result says which). Resolves
 * once alphaTab took them (each file is one `soundFontLoaded`); rejects when nothing can be read.
 * `add` keeps what the player has (sounds loaded later); else the first file replaces it.
 */
async function loadSounds(
    api: AT.AlphaTabApi,
    doc: Document,
    assets: TabAssets,
    sounds: Sounds,
    add = false,
    tr: Translator = translator()
): Promise<'instruments' | 'whole'> {
    const win = doc.defaultView
    const made = local(doc)
    let files: Uint8Array[] | null = null
    if (assets.instruments && win) files = await instrumentSounds(assets.instruments, sounds, win)
    const kind = files ? 'instruments' : 'whole'
    if (!files) {
        if (typeof assets.soundFont === 'string') {
            try {
                const response = await win?.fetch(assets.soundFont)
                files = response?.ok ? [new Uint8Array(await response.arrayBuffer())] : null
            } catch {
                files = null
            }
            if (!files) throw new Error(tr('tab.sound.loadFailed', { url: assets.soundFont }))
        } else files = [assets.soundFont]
    }
    const all = files
    let taken = 0
    await new Promise<void>((resolve) => {
        api.soundFontLoaded.on(() => {
            if (++taken >= all.length) resolve()
        })
        // A player that never says so plays anyway.
        setTimeout(resolve, 8000)
        all.forEach((bytes, i) => api.loadSoundFont(made.bytes(bytes), add || i > 0))
    })
    return kind
}

/**
 * The engine a tab or a score plays through (#124): the instrument files (`generaluser`) or the
 * whole soundfont (`sonivox`). The wish first, when the assets have it, then the fallback order.
 * The light synthesizer can't play a score: that wish gets the best sound there is.
 */
export function tabEngine(assets: TabAssets, wish?: Engine | null): 'generaluser' | 'sonivox' {
    const chosen = chooseEngine(wish, (engine) =>
        engine === 'generaluser' ? Boolean(assets.instruments) : engine === 'sonivox'
    )
    return chosen?.engine === 'generaluser' ? 'generaluser' : 'sonivox'
}

/** The assets a tab plays with for an engine: without the instrument files for `sonivox`. */
export function engineAssets(assets: TabAssets, wish?: Engine | null): TabAssets {
    if (!assets.instruments || tabEngine(assets, wish) === 'generaluser') return assets
    const { instruments: _left, ...whole } = assets
    return whole
}

export interface TabOptions {
    alphaTab: AlphaTabModule
    assets: TabAssets
    /**
     * Note names on the notes (#112): whether a block without a `names:` line shows them (default
     * false). The bar's Note names button turns them on and off while reading.
     */
    names?: boolean
    /**
     * How the note names are written: `letters` (C D E, the default), `solfege` (Do Ré Mi) or
     * `german` (H for B). The library's naming, as for the diagrams.
     */
    naming?: Naming
    /**
     * The engine the page or the app chose (#124): `generaluser` (the instrument files of
     * `assets.instruments`) or `sonivox` (`assets.soundFont`, whole). A block's `engine:` line
     * comes first; what the assets don't have falls back (see `tabEngine`).
     */
    engine?: Engine
    /** The bytes of a file a block names (`file: [[Song.gp]]`); null when it can't be found. */
    resolveFile?: (link: string) => Promise<Uint8Array | null>
    /** The player bar (default true). The player itself starts at the first Play. */
    player?: boolean
    /** Called once alphaTab's API exists (before the score is drawn). */
    onApi?: (api: AT.AlphaTabApi) => void
    /**
     * The language of the bar's texts and of the messages the block shows (#136): `'en'` (the
     * default) or `'fr'`; `'fr-BE'` and the like read as French, anything else as English. Read
     * when the block is drawn. The block's syntax and alphaTab's own messages stay as they are.
     */
    language?: Language | (string & {})
    /**
     * The Tab / Score / Both control in the player bar (default true; Music Practice #83): a click
     * draws the block again in that view, without changing its text. Shown when the score has a
     * stringed staff (drums and piano have no tablature, so they have one view only).
     */
    views?: boolean
    /**
     * Called by **Keep this view** with the view chosen, so the app writes `staves:` in the block.
     * Without it, the control has no Keep this view.
     */
    onKeepView?: (staves: Staves) => void
    /** The view of a block with no `staves:` line (default: the block's language). */
    defaultStaves?: Staves
    /**
     * Called by **Keep**, on the loop's chip, with the line of the loop the reader made (`5-8`,
     * `5`, or a part's name as the list shows it: `Chorus`, `Chorus (2)`), so the app writes
     * `loop: <value>` in the block (#98). Without it, the chip has no Keep. Return `true` when the
     * app draws the block again (#238): this block then does not say "Loop kept", and the app calls
     * `sayLoopKept()` on the new one; any other value (none, a promise) and this block says it.
     */
    onKeepLoop?: (value: string) => unknown
    /**
     * The app's volume, 0 to 1 (a number, or a function read at each Play and on `volumeChanged`,
     * #85); 0.8 by default. The bar has no volume of its own (#82).
     */
    volume?: number | (() => number)
    /**
     * The room and the ceiling this tab's sound goes through (#103): the page's or the app's
     * choice (`reverb`, `room`, `dry`), read each time the tab starts to play. The light room by
     * default.
     */
    effects?: PlayEffects | (() => PlayEffects | null | undefined)
    /**
     * The Full screen button at the end of the player bar (default true; #113): the block fills
     * the screen, the score is drawn again at that width and scrolls in an area of its own, where
     * it follows the music. `false` for an app that has its own view.
     */
    fullScreen?: boolean
    /**
     * The unit the bar's tempo shows first (#114): `'bpm'` (default) or `'percent'`; the other one
     * shows next to it. Percent when the score has no tempo.
     */
    tempoUnit?: TempoUnit
    /**
     * Left-handed players (#100): the fretboard that follows the music (the bar's Fretboard) is
     * mirrored with `left`. A block's `hand:` line comes first. Right by default.
     */
    hand?: Hand
    /** The reader switched the tempo's unit on the bar: an app may remember it for the next scores. */
    onTempoUnit?: (unit: TempoUnit) => void
}

export type Staves = 'tab' | 'score' | 'both'

export interface TabSource {
    staves: Staves
    /** Whether the block has a `staves:` line (else `staves` is the language's default). */
    stavesWritten: boolean
    /** A file to draw instead of alphaTex (`[[Song.gp]]` or a path). */
    file: string | null
    /** Tracks to draw (1-based); all by default. */
    tracks: number[] | null
    /** The block's wish for an engine (`engine:`, #124); null without one. */
    engine: Engine | null
    /**
     * `layout: line` draws the music on one line that scrolls sideways (#97); `page`, the
     * default, in systems one under the other.
     */
    layout: 'page' | 'line'
    /**
     * `names: on` writes the name of every note (#112), `names: off` doesn't; null without the
     * line (the app's default then).
     */
    names: boolean | null
    /**
     * `mute:` and `solo:` (#96): the tracks muted, and the tracks heard alone, when the block is
     * drawn (numbers from 1, as `tracks:`); null without the line. The track mixer starts there.
     */
    mute: number[] | null
    solo: number[] | null
    /** `hand: left` or `right` (#100): the neck's hand; null without the line (the app's then). */
    hand: Hand | null
    /**
     * `loop: 5-8`, `loop: 5` or `loop: Chorus` (#98): the range the block is drawn with, Loop on;
     * null without the line or with a wrong one (said in `notes`).
     */
    loop: LoopLine | null
    /**
     * Messages for lines the block is drawn without (a wrong `mute:`, `solo:` or `hand:`: they say
     * what to write); shown above the music, which is drawn all the same.
     */
    notes: string[]
    /** The alphaTex itself. */
    tex: string
    /** Lines of the block before the alphaTex (settings, blank lines), for error positions. */
    texLine: number
    /**
     * Whether `tex` was converted from a plain-text tab written in the block (a tab pasted from
     * the web, #71): `textTabToAlphaTex`, in memory, the block's text unchanged.
     */
    fromText: boolean
}

/**
 * The keys of a tab block's settings lines (#238), the ones `parseTabSource` reads: for an app
 * that splits those lines from the music. Frozen.
 */
export const TAB_SETTING_KEYS = Object.freeze([
    'staves',
    'file',
    'track',
    'tracks',
    'engine',
    'layout',
    'names',
    'mute',
    'solo',
    'hand',
    'loop'
] as const)
export type TabSettingKey = (typeof TAB_SETTING_KEYS)[number]

/**
 * A settings line, as `parseTabSource` reads it (#238): `key: value`, any case, spaces around;
 * the key is group 1 and the value group 2. Made from `TAB_SETTING_KEYS`.
 */
export const TAB_SETTING_LINE = new RegExp(
    `^\\s*(${TAB_SETTING_KEYS.join('|')})\\s*:\\s*(.*)\\r?$`,
    'i'
)

/** Track numbers from 1 (`2 3`, `2, 3`); null when the value isn't that. */
function trackNumbers(value: string): number[] | null {
    const numbers = value
        .split(/[\s,]+/)
        .filter(Boolean)
        .map(Number)
    return numbers.length && numbers.every((n) => Number.isInteger(n) && n >= 1) ? numbers : null
}

/**
 * A tab block's own settings (lines `staves:`, `file:`, `tracks:`, `engine:`, `layout:`, `names:`,
 * `mute:`, `solo:`, `hand:`, `loop:` at the top, `//` comments allowed among them), then its
 * alphaTex, or a plain-text tab, converted (#71). ```tab blocks show tablature, ```score blocks
 * standard notation, unless `staves:` says otherwise. Throws a message for the user; a wrong
 * `mute:`, `solo:`, `hand:` or `loop:` only adds one to `notes` (the music is still worth
 * reading); `mute:` and
 * `solo:` are no setting at all when the block from it on is a text tab (a `Solo:` label), nor
 * is a `loop:` line whose value is a name or empty (a `Loop: x4` label, #238).
 */
export function parseTabSource(language: 'tab' | 'score', source: string): TabSource {
    const lines = source.split(/\r?\n/)
    const out: TabSource = {
        staves: language,
        stavesWritten: false,
        file: null,
        tracks: null,
        engine: null,
        layout: 'page',
        names: null,
        mute: null,
        solo: null,
        hand: null,
        loop: null,
        notes: [],
        tex: '',
        texLine: 0,
        fromText: false
    }
    /** The conversion of a text tab that starts at a `Solo:` label (#96), done once. */
    let textTab: string | null = null
    let i = 0
    /**
     * Whether line `i` is a section label of a pasted text tab (`Solo:`, `Solo: (bars 9-16)`,
     * `Loop: x4`; #96, #238): with no file, the block from it on reads as a text tab, label
     * included, with no message.
     */
    const label = () =>
        !out.file && (textTab = textTabToAlphaTex(lines.slice(i).join('\n').trimEnd())) !== null
    for (; i < lines.length; i++) {
        const line = lines[i]!
        if (!line.trim() || /^\s*\/\//.test(line)) continue
        const m = TAB_SETTING_LINE.exec(line)
        if (!m) break
        const key = m[1]!.toLowerCase()
        const value = m[2]!.trim()
        if (key === 'staves') {
            const v = value.toLowerCase()
            if (v !== 'tab' && v !== 'score' && v !== 'both') {
                throw new Error(t('tab.source.staves', { value }))
            }
            out.staves = v
            out.stavesWritten = true
        } else if (key === 'file') {
            // [[Song.gp|Alias]], [[Song.gp#Heading]]: the file.
            out.file =
                value
                    .replace(/^!?\[\[|\]\]$/g, '')
                    .split(/[|#]/)[0]!
                    .trim() || null
        } else if (key === 'engine') {
            const engine = engineOf(value)
            if (!engine) {
                throw new Error(t('playback.engine.invalid', { value }))
            }
            out.engine = engine
        } else if (key === 'layout') {
            const v = value.toLowerCase()
            if (v !== 'page' && v !== 'line') {
                throw new Error(t('tab.source.layout', { value }))
            }
            out.layout = v
        } else if (key === 'hand') {
            // The neck's hand only (#100): a wrong value is said above the music, drawn all
            // the same with the app's hand, as a wrong `mute:`.
            const v = value.toLowerCase()
            if (v === 'left' || v === 'right') out.hand = v
            else out.notes.push(t('tab.source.hand', { value }))
        } else if (key === 'loop') {
            // The range drawn with Loop on (#98): a wrong value is said, the music drawn. A text
            // tab has no parts: any value but bars there is a label (`Loop: x4`, `Loop: ×4`,
            // `Loop:`; #238), bars typed wrong (`8-5`) keep their message.
            const loop = loopLine(value)
            if (!loop?.bars && !barsTyped(value) && label()) break
            out.loop = loop
            if (!loop) out.notes.push(t('tab.source.loop', { value }))
        } else if (key === 'names') {
            const names = namesOf(value)
            if (names === null) throw new Error(t('tab.source.names', { value }))
            out.names = names
        } else if (key === 'mute' || key === 'solo') {
            const tracks = trackNumbers(value)
            if (!tracks && label()) break
            if (!tracks) {
                out[key] = null
                out.notes.push(t('tab.source.trackList', { key, example: '2 3', value }))
            } else out[key] = tracks
        } else if (key === 'track' || key === 'tracks') {
            const tracks = trackNumbers(value)
            if (!tracks) throw new Error(t('tab.source.tracks', { value }))
            out.tracks = tracks
        } else throw new Error(key) // A key of TAB_SETTING_KEYS with no branch here.
    }
    while (i < lines.length && !lines[i]!.trim()) i++
    out.texLine = i
    // Only the end is trimmed: columns in alphaTab's messages stay right.
    out.tex = lines.slice(i).join('\n').trimEnd()
    if (!out.file && !out.tex) throw new Error(t('tab.source.empty', { example: '[[Song.gp]]' }))
    // A tab pasted from the web (e|---0---|) isn't alphaTex: drawn from its conversion (#71).
    const converted = out.file ? null : (textTab ?? textTabToAlphaTex(out.tex))
    if (converted !== null) {
        out.tex = converted
        out.fromText = true
    }
    return out
}

/**
 * alphaTab's message for a mistake, with the first diagnostic's place in the block when known;
 * no place for alphaTex the block doesn't show (`lineOffset` null: a converted text tab).
 */
function messageOf(error: unknown, lineOffset: number | null, tr: Translator): string {
    return diagnosis(error, lineOffset, tr).message
}

/** Where in the block a mistake is: the same numbers the message shows, whatever its language. */
export interface TabErrorPlace {
    /** The block's line, from 1. */
    line?: number
    /** The column, as the message shows it. */
    column?: number
}

/** The message of a mistake and its place (none when the message shows none). */
function diagnosis(
    error: unknown,
    lineOffset: number | null,
    tr: Translator
): { message: string } & TabErrorPlace {
    const cause = (error as { cause?: unknown } | null)?.cause ?? error
    for (const kind of ['lexerDiagnostics', 'parserDiagnostics', 'semanticDiagnostics']) {
        const items = (cause as Record<string, { items?: unknown } | undefined> | null)?.[kind]
            ?.items
        if (!Array.isArray(items)) continue
        const first = (
            items as {
                severity?: number
                message?: string
                start?: { line: number; col: number }
            }[]
        ).find((d) => d.severity === 2 && d.message)
        if (first) {
            if (first.start && lineOffset !== null) {
                const line = first.start.line + lineOffset
                const column = first.start.col
                return {
                    message: `${tr('tab.error.at', { line, column })}${first.message}`,
                    line,
                    column
                }
            }
            return { message: first.message! }
        }
    }
    return { message: error instanceof Error ? error.message : String(error) }
}

/** The staves alphaTab can draw for a staff (the part of `AT.model.Staff` read and set here). */
interface StaffView {
    isPercussion: boolean
    tuning: number[]
    showTablature: boolean
    showStandardNotation: boolean
    showSlash: boolean
    showNumbered: boolean
    /** Bars, with the clef alphaTab draws (0 is its neutral percussion clef). */
    bars?: { clef: number }[]
}

/** alphaTab's `Clef.Neutral`: the percussion clef. */
const NEUTRAL_CLEF = 0

/**
 * Chooses what each staff shows, once the score is loaded (alphaTex or a file) and before it's
 * drawn. alphaTab's stave profile applies to the whole block, so the profile stays Default and
 * the choice is made staff by staff: `tab` shows tablature on stringed staves and notation on the
 * others (drums, piano: they have no tablature, else they'd draw nothing); `score` shows notation
 * only; `both` notation, plus tablature on stringed staves (slash and numbered staves as written).
 */
function chooseStaves(staves: Staves, score: { tracks: { staves: StaffView[] }[] }): void {
    for (const track of score.tracks) {
        for (const staff of track.staves) {
            // Drums written without a clef get the percussion clef, not the default treble.
            if (staff.isPercussion) for (const bar of staff.bars ?? []) bar.clef = NEUTRAL_CLEF
            const stringed = !staff.isPercussion && staff.tuning.length > 0
            if (staves === 'both') {
                staff.showStandardNotation = true
                staff.showTablature = stringed
                continue
            }
            staff.showSlash = false
            staff.showNumbered = false
            staff.showTablature = staves === 'tab' && stringed
            staff.showStandardNotation = !staff.showTablature
        }
    }
}

/** The part of alphaTab's score read and set to hide its default dynamics. */
interface DynamicsView {
    stylesheet: { hideDynamics: boolean }
    tracks: {
        staves: { bars: { voices: { beats: { dynamics: number; isRest: boolean }[] }[] }[] }[]
    }[]
}

/** alphaTab's `DynamicValue.F`: the dynamic of every beat that has none written. */
const DEFAULT_DYNAMIC = 5

/**
 * Hides the dynamics nobody wrote (#66): alphaTab gives every beat forte and draws an "f" at the
 * start of each staff. They stay when a beat has another dynamic, or the alphaTex writes one
 * (`{dy f}`) or `\showDynamics`.
 */
export function hideDefaultDynamics(score: DynamicsView, tex: string | null): void {
    if (tex !== null && /\bdy\b|\\showdynamics/i.test(tex)) return
    const written = score.tracks.some((track) =>
        track.staves.some((staff) =>
            staff.bars.some((bar) =>
                bar.voices.some((voice) =>
                    voice.beats.some((beat) => !beat.isRest && beat.dynamics !== DEFAULT_DYNAMIC)
                )
            )
        )
    )
    if (!written) score.stylesheet.hideDynamics = true
}

/** The line alphaTab draws under every score. */
const CREDIT = 'rendered by alphaTab'

/**
 * Hides the "rendered by alphaTab" line under each score (#66): a part of the drawing of its own,
 * found by its text once drawn (SVG). alphaTab's license (MPL-2.0) doesn't ask for it on screen;
 * its notice stays in alphaTab's script, loaded unmodified.
 */
function hideCredit(api: AT.AlphaTabApi, surface: HTMLElement): void {
    const renderer = (api as Partial<AT.AlphaTabApi>).renderer
    renderer?.partialRenderFinished?.on((e) => {
        // alphaTab reuses the parts' elements: each one shows again unless it's the credit.
        for (const part of surface.querySelectorAll<HTMLElement>('.at-surface > div')) {
            if ((part as { layoutResultId?: string }).layoutResultId !== e.id) continue
            const credit = typeof e.renderResult === 'string' && e.renderResult.includes(CREDIT)
            part.style.visibility = credit ? 'hidden' : ''
        }
    })
}

/**
 * A CSS color as rgba(), whatever the theme wrote (oklch(), color(srgb …), names): alphaTab only
 * reads hex and rgb()/rgba(). Read through a canvas; null when it can't be.
 */
function rgbaOf(doc: Document, color: string, alpha = 1): string | null {
    const canvas = doc.createElement('canvas')
    canvas.width = 1
    canvas.height = 1
    const ctx = canvas.getContext('2d', { willReadFrequently: true })
    if (!ctx) return null
    ctx.fillStyle = '#000'
    ctx.fillStyle = color
    ctx.fillRect(0, 0, 1, 1)
    const data = ctx.getImageData(0, 0, 1, 1).data
    if (data.length < 4) return null
    return `rgba(${data[0]}, ${data[1]}, ${data[2]}, ${((data[3]! / 255) * alpha).toFixed(3)})`
}

/** The host's text colors, so the music shows in light and dark themes (alphaTab draws black). */
function colorsOf(el: HTMLElement): Record<string, string> {
    const doc = el.ownerDocument
    const raw = doc.defaultView?.getComputedStyle(el).color || ''
    const fg = (raw && rgbaOf(doc, raw)) || (/^rgba?\(/.test(raw) ? raw : 'rgba(0, 0, 0, 1)')
    const muted = (raw && rgbaOf(doc, raw, 0.6)) || fg
    return {
        mainGlyphColor: fg,
        secondaryGlyphColor: muted,
        scoreInfoColor: fg,
        staffLineColor: muted,
        barSeparatorColor: fg,
        barNumberColor: muted
    }
}

/** Black music on white paper, for printing. */
const PRINT_COLORS = {
    mainGlyphColor: 'rgba(0, 0, 0, 1)',
    secondaryGlyphColor: 'rgba(0, 0, 0, 0.6)',
    scoreInfoColor: 'rgba(0, 0, 0, 1)',
    staffLineColor: 'rgba(0, 0, 0, 0.6)',
    barSeparatorColor: 'rgba(0, 0, 0, 1)',
    barNumberColor: 'rgba(0, 0, 0, 0.6)'
}

/** Prints a drawn score in black on white, whatever the theme. Throws when the app can't print. */
export function printTab(result: TabResult): void {
    if (!result.api) throw new Error('The score is not drawn yet')
    const api = result.api
    // The print window's own API adds alphaTab's shared style to this page's head (#164).
    withAlphaTabSheets(result.el.ownerDocument, () =>
        api.print(undefined, { display: { resources: PRINT_COLORS } })
    )
}

/**
 * Objects alphaTab checks with `instanceof` (Map, Uint8Array) made in the window it runs in: a
 * popout window has its own constructors.
 */
const local = (doc: Document) => {
    const win = doc.defaultView ?? globalThis
    return {
        map: <K, V>(entries: [K, V][]) => new win.Map<K, V>(entries),
        bytes: (data: Uint8Array) => {
            const copy = new win.Uint8Array(data.length)
            copy.set(data)
            return copy
        }
    }
}

export interface TabResult {
    el: HTMLElement
    /** Resolves once drawn (or failed, or removed), with the message shown when it failed. */
    ready: Promise<{ ok: boolean; error: string | null } & TabErrorPlace>
    /** The alphaTab API, for exports and playback. */
    api: AT.AlphaTabApi | null
    /**
     * The speed set on the player bar (0.25 to 1.5; 1 without a bar). alphaTab's `playbackSpeed`
     * takes it only once the player starts (the first Play), so an app reads it here.
     */
    speed(): number
    /**
     * Closes the Settings panel of the player bar (#201), with or without the focus in the
     * window. It doesn't choose a new place for the focus: when the focus was in the panel, the
     * browser drops it to the page's body unless the app moves it (with `focusSettings()` or to
     * its own control). Does nothing when the panel is closed, before the bar is drawn, without a
     * bar, and after `destroy`. A button the app puts in the panel closes it on a click with
     * `data-mn-close-settings`.
     */
    closeSettings(): void
    /**
     * Closes whichever panel of the player bar is open (#96): the Settings panel, the Tracks
     * panel of the track mixer, or the list of parts (#99), as `closeSettings()` does (no new
     * place for the focus). Does nothing when all are closed, before the bar is drawn, without a
     * bar, and after `destroy`.
     * `closeSettings()` keeps to the Settings panel.
     */
    closePanels(): void
    /**
     * Gives the focus to the Settings button of the player bar (#201): for an app that draws the
     * block again after **Keep this view** (`onKeepView`), on the new block once `ready`. True
     * when the button has the focus; false before the bar is drawn, without a bar, after
     * `destroy`, or when the block is hidden.
     */
    focusSettings(): boolean
    /**
     * Gives the focus to the clear button of the loop's chip on the position bar (#238): for an
     * app that draws the block again after **Keep** (`onKeepLoop`), on the new block once `ready`.
     * Before the first Play too; it loads nothing. True when the button has the focus; false when
     * no range is set, without a position bar (a short riff, no player bar), before it is drawn,
     * after `destroy`, or when the block is hidden.
     */
    focusLoopClear(): boolean
    /**
     * Says "Loop kept" ("Boucle gardée") once, in the position bar's live region, as Keep does
     * (#238): for the new block an app draws after **Keep** (`onKeepLoop` returned `true`), once
     * `ready`. It speaks once the region is 500 ms old (a screen reader may miss the first change
     * of a region just added), never after `destroy`; a second call while it waits adds nothing.
     * True at once when it will; false when no range is set (a wrong `loop:` line sets none),
     * without a position bar, before it is drawn, after `destroy`, or when the block is hidden
     * (`display: none`, `visibility: hidden`).
     */
    sayLoopKept(): boolean
    /**
     * The track mixer (#96), read only (a copy): each track of the score (its name, instrument,
     * whether it is drawn, muted, solo, heard, and its level) and the track picked (a click on its
     * name in the mixer, else the first one drawn). For a score of one track too, which has no
     * Tracks button. Null before the bar is drawn, without a bar, and after `destroy`.
     */
    mixer(): MixerState | null
    /**
     * The fretboard (or keyboard) that follows the music (#100), read only (a copy): whether it
     * is shown, the track it follows (the one picked in the mixer, else the first drawn with
     * strings), what it draws for it, and what it lights (`beat` or `bar`). Null before the bar
     * is drawn, without a bar, and after `destroy`.
     */
    neck(): NeckState | null
    destroy(): void
}

const time = clock

/** The count-in of a tab's bar (#98, decision 11): none, at Play, or before every pass of a loop. */
type CountIn = 'off' | 'start' | 'pass'

/**
 * The player bar under a score (#82: like every bar, #58): play / pause, stop, loop, metronome,
 * count-in and speed, from the shared bar parts; always shown, below the score. No volume on the
 * bar: the app's (`volume`), heard at once when it changes (`volumeChanged`, #85). The player (an
 * audio context, the synthesizer, the soundfont) starts at the first Play, so a note full of tabs
 * costs nothing until one plays.
 */
function playerBar(
    doc: Document,
    api: AT.AlphaTabApi,
    alphaTab: AlphaTabModule,
    assets: TabAssets,
    volume: TabOptions['volume'],
    tempoOptions: Pick<TabOptions, 'tempoUnit' | 'onTempoUnit'> = {},
    first: FirstPlay | null = null
): {
    bar: HTMLElement
    failed: (message: string) => void
    speed: () => number
    /**
     * The count-in, a choice of the settings panel (#185, #98): off, at the start (Play), or
     * before every pass of a loop (`pass`, only when alphaTab says when a pass ends).
     */
    count: { value: () => CountIn; set: (value: CountIn) => void; passes: boolean }
    /** The speed trainer (#98), with `playerFinished` only. */
    trainer: Trainer | null
    /**
     * alphaTab plays a pass the library started (a count-in before every pass), not the reader's
     * Play: a pause of Follow by a scroll by hand stays (owner, 2026-12-20).
     */
    passing: () => boolean
    /**
     * The time on the bar, and where the position goes: `to` sends it to the position bar (#99),
     * which takes the time off the bar (decision 1).
     */
    time: { to: (show: PositionBar['show']) => void }
    /** Plays from a tick: a part's name (#99). */
    playFrom: (tick: number) => void
    /** Goes to a tick (a point of the position bar); during a count-in, at its end. May throw. */
    seekTo: (tick: number) => void
    /**
     * A count-in plays (#228): what changes alphaTab's range waits (`now`), and is given at its
     * end (`after`, called before the music goes where a point asked). `skipped`: alphaTab took no
     * part of the last press on the score (a count-in held it): the library seeks for it.
     */
    held: { now: () => boolean; after: (fn: () => void) => void; skipped: () => boolean }
    destroy: () => void
} {
    // Kept: the Play button's title changes with the player's state, after the draw.
    const tr = translator()
    const bar = playBar(doc, 'mn-tab-bar', tr('playback.bar'))
    const state = { loop: false, metronome: false, count: 'off' as CountIn, speed: 1 }
    const counts = () => (state.count === 'off' ? 0 : 1)
    /** alphaTab's own loop has no count-in: before every pass, the library plays each pass. */
    const loops = () => state.loop && state.count !== 'pass'
    const level = () => volumeOf(volume)
    /** Says on the Play button why playback can't happen; the score stays. */
    let cant: (message: string) => void = () => {}
    let started: Promise<boolean> | null = null
    /** Settles the start when playback can't happen (alphaTab reports it as an error). */
    let cantStart: (() => void) | null = null
    /** Turns the player on, loads the soundfont, and waits until it can play. */
    const start = () => {
        started ??= new Promise<boolean>((resolve) => {
            cantStart = () => resolve(false)
            // alphaTab's worker, and Play says when the page blocks it (#164): alphaTab doesn't.
            const watch = () => ({
                sameOrigin: Boolean(assets.sameOriginWorker),
                scriptFile: assets.sameOriginWorker ? api.settings.core.scriptFile : null,
                onError: () => {
                    resolve(false)
                    cant(tr('tab.player.workerBlocked'))
                }
            })
            api.settings.player.playerMode = alphaTab.PlayerMode.EnabledSynthesizer
            // Off while a start marked before (#182) waits: the mark shows it until the music
            // starts.
            api.settings.player.enableCursor = first ? first.starting() : true
            if (!assets.instruments) {
                api.playerReady.on(() => resolve(true))
                if (typeof assets.soundFont === 'string')
                    api.settings.player.soundFont = assets.soundFont
                withAlphaTabWorker(doc.defaultView, watch(), () => api.updateSettings())
                if (assets.soundFont instanceof Uint8Array)
                    api.loadSoundFont(local(doc).bytes(assets.soundFont), false)
                return
            }
            // One soundfont per instrument (#108): the files of what the score plays. alphaTab is
            // ready after the first one; Play waits for them all.
            let ready = false
            let loaded = false
            const settle = () => {
                if (ready && loaded) resolve(true)
            }
            api.playerReady.on(() => {
                ready = true
                settle()
            })
            withAlphaTabWorker(doc.defaultView, watch(), () => api.updateSettings())
            const sounds = api.score ? soundsOfScore(api.score) : { programs: [], drums: false }
            loadSounds(api, doc, assets, sounds, false, tr).then(
                () => {
                    loaded = true
                    settle()
                },
                (e: unknown) => {
                    // Said on the Play button, as when alphaTab can't play.
                    resolve(false)
                    cant(e instanceof Error ? e.message : String(e))
                }
            )
        }).then((ok) => {
            if (ok) {
                api.isLooping = loops()
                api.metronomeVolume = state.metronome ? 1 : 0
                api.countInVolume = counts()
                api.playbackSpeed = state.speed
                api.masterVolume = level()
            }
            return ok
        })
        return started
    }
    /** Applies a setting to the player when it runs; it's applied at start otherwise. */
    const live = (apply: () => void) => {
        if (api.player) apply()
    }
    const play = iconButton(doc, 'mn-play-toggle', tr('playback.play'), 'play')
    /** Play, or Pause while it plays. */
    const look = (playing: boolean) => {
        play.replaceChildren(icon(doc, playing ? 'pause' : 'play'))
        play.title = playing ? tr('tab.player.pause') : tr('playback.play')
        play.setAttribute('aria-label', play.title)
    }
    // While the sounds load (#183): a click meanwhile (Play or Stop) cancels the start, never
    // queues a second.
    const loading = loadingState(play, loadingLabels(tr), () => look(false))
    let pending = false
    /** The Play asked by a part's name from a stop counts in (#99, decision 3). */
    let countOnce = false
    /** alphaTab plays (its state; a count-in too). */
    let playing = false
    /** A pass ended with a count-in before every pass: the next one, once alphaTab stopped. */
    let again = false
    /**
     * alphaTab plays a pass the library started (`again`), not the reader's Play: its Playing
     * states end no pause of Follow (owner, 2026-12-20). Until alphaTab next stops or pauses.
     */
    let passing = false
    /** The last position alphaTab said, of the music or of a seek: the pass of a pause (#241). */
    let last = 0
    /**
     * Where a seek of the reader or the library goes, until alphaTab's player says a seek. Still
     * there as alphaTab says it is paused: it was asked after the pause (a busy page), so it counts.
     */
    let asked: number | null = null
    /**
     * The library's plays and pauses that alphaTab has not said yet (a busy page): `asked` is kept
     * until then, also past the answer to an older seek (a point, a new speed) or an older Play.
     */
    let sent = 0
    /** Where alphaTab went by itself at a pause, until its position event: not shown. */
    let astray: number | null = null
    /** Seeks: never past the end of a loop (`inRange`: alphaTab's Play would hang there). */
    const seek = (tick: number) => {
        try {
            api.tickPosition = asked = inRange(api, tick)
        } catch {
            // Another alphaTab: it plays from where it is.
        }
    }
    /** Seeks after the seek alphaTab makes by itself at a pause, which is not shown. */
    const seekBack = (tick: number) => {
        // Where alphaTab said it is: it made none (a stop, or no beat under its cursor).
        astray = api.tickPosition === last ? null : api.tickPosition
        seek(tick)
    }
    /**
     * A count-in that plays (#99): alphaTab 1.9.0 does not end one on a pause (the next Play then
     * hangs) or a stop (the next Play waits a silent bar), and a seek during one plays every note
     * it skips at once when the music starts (guard specs in `sections.spec.ts`). So what is
     * pressed during a count-in waits for its end: a Pause or a Stop silences its rest, then
     * pauses back where it started (the next Play counts in again) or stops; a part's name plays
     * that part after it; Play gives a silenced rest its sound back. `seen`: its Playing states
     * (the second one is its end).
     */
    let counting: {
        from: number
        then: 'play' | 'pause' | 'stop'
        to: number | null
        seen: number
    } | null = null
    /**
     * After a count-in's Pause or Stop, until alphaTab says it is paused: where to go then, whether
     * to play, and whether the next Play counts in again (a pause: that count-in never ended).
     */
    let settling: { to: number | null; play: boolean; again: boolean } | null = null
    /** A speed set during a count-in: given to alphaTab at its end (a speed change seeks). */
    let speedLate = false
    /** Called at the end of a count-in (the loop range's change, #228). */
    const ends: (() => void)[] = []
    /**
     * During a count-in a click in the score is the library's (#228): alphaTab would seek at once
     * (it reads both settings at each click, `_onBeatMouseUp`). Off until a press that began in it
     * ends, even after its end: alphaTab set no start of a selection then, and its release would
     * throw. Given back as they were (a host's own values).
     */
    let kept: [boolean, boolean] | null = null
    /** A press on the score that lasts (alphaTab's beat mouse events). */
    let down: AT.model.Beat | null = null
    const hold = (on: boolean) => {
        const player = api.settings.player
        if (on) {
            kept ??= [player.enableSeekToClick, player.enablePlaybackRangeSelection]
            player.enableSeekToClick = player.enablePlaybackRangeSelection = false
        } else if (kept && !down) {
            ;[player.enableSeekToClick, player.enablePlaybackRangeSelection] = kept
            kept = null
        }
    }
    const muted = () => (counting !== null && counting.then !== 'play') || settling !== null
    /** Play (`'play'`), Stop (`'stop'`) or a part's name (its tick) during a count-in. */
    const press = (what: 'play' | 'stop' | number) => {
        const c = counting!
        const was = muted()
        if (what === 'stop') {
            c.then = 'stop'
            // A stop goes where stops go; a point chosen after it, there.
            c.to = null
        } else if (typeof what === 'number') {
            c.then = 'play'
            c.to = what
        } else if (c.then === 'play') c.then = 'pause'
        else {
            // After a Stop, from where a stop goes (or the point chosen since).
            if (c.then === 'stop') c.to ??= api.playbackRange?.startTick ?? 0
            c.then = 'play'
        }
        if (muted() !== was) api.masterVolume = was ? level() : 0
        look(!muted())
    }
    /** The count-in is over (its second Playing state, or the music moves). */
    const counted = () => {
        const c = counting!
        counting = null
        hold(false)
        live(() => (api.metronomeVolume = state.metronome ? 1 : 0))
        for (const end of ends) end()
        if (speedLate) {
            speedLate = false
            live(() => (api.playbackSpeed = state.speed))
        }
        if (c.then === 'play') {
            if (c.to !== null) seek(c.to)
            return
        }
        const again = c.then === 'pause'
        settling = { to: again ? (c.to ?? c.from) : c.to, play: false, again }
        // A pause seeks to the beat of alphaTab's cursor: the seek back comes once it is paused.
        try {
            if (c.then === 'pause') api.pause()
            else api.stop()
        } catch {
            // Another alphaTab: the sound back at once.
            settled()
        }
    }
    /** Paused or stopped after a count-in's Pause or Stop: back to its place, the sound back. */
    const settled = () => {
        const s = settling!
        settling = null
        if (s.to !== null) seekBack(s.to)
        // That count-in never ended: the next Play counts in again.
        if (s.again) countOnce = true
        api.masterVolume = level()
        if (s.play) play.click()
    }
    const cancel = () => {
        again = false
        pending = false
        countOnce = false
        loading.wait(false)
    }
    play.addEventListener('click', () => {
        if (counting) return press('play')
        if (settling) {
            settling.play = !settling.play
            return
        }
        // A pause as a pass ends: alphaTab stops by itself.
        if (again) return void (again = false)
        pending = !pending
        loading.wait(pending)
        if (!pending) return
        void start().then(
            async (ok) => {
                if (!pending) return
                if (!ok) return cancel()
                // Starts at the beat or the range marked before (#182), as the music starts: a
                // start that never plays (a cancel, the block gone) keeps its mark.
                try {
                    await first?.play()
                } catch {
                    // Plays from where alphaTab's player is, as before.
                }
                // A click or Stop during the hand-over cancels too.
                if (!pending) return
                const once = countOnce
                cancel()
                if (!playing && (once || counts())) {
                    counting = {
                        from: Number(api.tickPosition) || 0,
                        then: 'play',
                        to: null,
                        seen: 0
                    }
                    hold(true)
                }
                // alphaTab reads the count-in as it starts: this Play only.
                if (once) api.countInVolume = 1
                try {
                    // A point asked before it is answered before it.
                    if (!sent++) asked = null
                    api.playPause()
                } catch {
                    // Another alphaTab: no count-in waits, the settings come back, Play plays again.
                    sent = 0
                    counting = null
                    hold(false)
                }
                if (once) api.countInVolume = counts()
            },
            // A start that throws: said on Play, as when alphaTab can't play.
            (e: unknown) => cant(e instanceof Error ? e.message : String(e))
        )
    })
    cant = (message) => {
        cancel()
        play.disabled = true
        play.title = tr('tab.player.cantPlay', { message })
        play.setAttribute('aria-label', play.title)
    }
    const stop = iconButton(doc, 'mn-tab-stop', tr('playback.stop'), 'stop')
    stop.addEventListener('click', () => {
        cancel()
        trainer?.stop()
        if (counting) return press('stop')
        if (settling) settling.play = false
        else
            live(() => {
                asked = api.playbackRange?.startTick ?? 0
                api.stop()
            })
    })
    const toggles = () =>
        live(() => {
            api.isLooping = loops()
            // The count-in plays on the metronome's channel, whose volume alphaTab sets at once:
            // 0 would silence the rest of it. Given at its end (`counted`).
            if (!counting) api.metronomeVolume = state.metronome ? 1 : 0
            api.countInVolume = counts()
        })
    const loop = pressedButton(doc, 'mn-tab-loop', tr('playback.loop'), 'loop', false, (on) => {
        state.loop = on
        toggles()
    })
    const metronome = pressedButton(
        doc,
        'mn-tab-click',
        tr('tab.player.metronome'),
        'click',
        false,
        (on) => {
            state.metronome = on
            toggles()
        }
    )
    const events = api as Partial<AT.AlphaTabApi>
    // In the settings panel (#185), not on the bar.
    const count = {
        value: () => state.count,
        set: (value: CountIn) => {
            state.count = value
            toggles()
        },
        passes: Boolean(events.playerFinished)
    }
    // The tempo where the music is (#114): the score's, then each tempo change as it plays.
    let tempoNow: number | null = api.score?.tempo ?? null
    const speed = tempoControl(doc, {
        ...(tempoOptions.tempoUnit ? { unit: tempoOptions.tempoUnit } : {}),
        tempo: () => tempoNow,
        set: (n) => {
            toSpeed(n)
            trainer?.hand(n)
        },
        ...(tempoOptions.onTempoUnit ? { unitChanged: tempoOptions.onTempoUnit } : {})
    })
    function toSpeed(n: number) {
        state.speed = n
        // A speed change seeks: during a count-in it would lose where the music starts.
        if (counting) speedLate = true
        else live(() => (api.playbackSpeed = state.speed))
        showStart()
    }
    // The speed trainer (#98): it steps the speed as a pass of the loop ends.
    const trainer = count.passes
        ? speedTrainer(doc, tr, {
              speed: () => state.speed,
              set: (n) => {
                  speed.to(n)
                  toSpeed(n)
              },
              unit: speed.unit,
              tempo: () => tempoNow,
              loop: () => state.loop || loop.click()
          })
        : null
    events.playerFinished?.on(() => {
        if (!state.loop) return
        // The next pass plays from the range's start: its tempo, for the step said in BPM and
        // the tempo control (a tempo change inside the range).
        tempoTo(api.playbackRange?.startTick ?? 0)
        // At once: the next pass sounds about 85 ms later (prototype 2).
        trainer?.passed()
        again = state.count === 'pass'
    })
    const position = html(doc, 'span', 'mn-tab-time', '')
    bar.append(play, stop, loop, metronome, speed.field, position)
    // The app's volume while this score plays (#85); the bar no longer has one (#82).
    const unfollow = followVolume(
        level,
        () => [
            {
                stop() {},
                // A count-in silenced keeps its silence: the volume comes back after it.
                setVolume: (v: number) => live(() => muted() || (api.masterVolume = v))
            }
        ],
        level()
    )
    // A player made again (an app turned it off and on) never answers what the old one was told.
    api.playerReady.on(() => (sent = 0))
    api.playerStateChanged.on((e) => {
        const paused = playing && e.stopped === false
        if (sent && !e.stopped) sent--
        // PlayerState.Playing (the module's enum, compared by value).
        playing = Number(e.state) === Number(alphaTab.synth.PlayerState.Playing)
        if (!playing) passing = false
        // A seek made during a count-in gets no answer.
        else {
            astray = null
            if (!sent) asked = null
        }
        if (counting && playing && ++counting.seen > 1) counted()
        else if (settling && !playing) settled()
        else if (again && !playing) {
            // Stopped at the start of the range: the next pass, with its count-in (prototype 3).
            again = false
            passing = true
            counting = { from: Number(api.tickPosition) || 0, then: 'play', to: null, seen: 0 }
            hold(true)
            try {
                api.play()
            } catch {
                counting = null
                hold(false)
            }
        } else if (paused && !playing && !counting) {
            // alphaTab went to the first pass (#241): back to the pass that played, or to what was
            // asked since the pause.
            const to = asked ?? pausedAt(api, last)
            if (to !== null && to !== api.tickPosition) seekBack(to)
        }
        look(counting ? counting.then === 'play' : !settling && playing)
    })
    /** The tempo at a tick (#114). */
    const tempoTo = (tick: number) => {
        const tempo = tempoAt(api.tickCache?.masterBars ?? [], tick, api.score?.tempo ?? null)
        if (tempo !== tempoNow) {
            tempoNow = tempo
            speed.refresh()
        }
    }
    /**
     * Before the first Play (#182): the length, and the time of the beat marked, at the speed
     * set, as alphaTab shows them once it plays. Then alphaTab's position says it.
     */
    function showStart() {
        const at = first?.times()
        if (!first || !at) return
        tell(first.tick(), at.start / state.speed, at.length / state.speed)
        tempoTo(first.tick())
    }
    /** The position, on the bar (`m:ss / m:ss`) until the position bar takes it (#99). */
    let show: PositionBar['show'] = (_tick, now, length) => {
        position.textContent = `${time(now)} / ${time(length)}`
    }
    let told: Parameters<PositionBar['show']> = [0, 0, 0]
    const tell: PositionBar['show'] = (...at) => {
        told = at
        show(...at)
    }
    if (first) first.changed = showStart
    api.playerPositionChanged.on((e) => {
        if (e.isSeek && !sent) asked = null
        // alphaTab's own seek, just before the library's: a busy page painted it for a frame.
        if (e.isSeek && astray !== null && Math.abs(e.currentTick - astray) <= SLACK) {
            astray = null
            return
        }
        last = e.currentTick
        // The music moves: no count-in plays (an alphaTab that says no second Playing state).
        if (counting && e.isSeek === false) counted()
        // alphaTab says 0:00 / 0:00 until its player runs (also when this listener is added).
        if (first?.times()) return showStart()
        tell(e.currentTick, e.currentTime, e.endTime)
        tempoTo(e.currentTick)
    })
    showStart()
    // A part's name (#99): plays from its start. From a stop it counts in (decision 3); while
    // playing it jumps there, no pause, no count-in. Before the first Play it marks the start and
    // plays as Play does: with Play, the only control that starts the player. A Play that waits
    // for its sounds is not a stop: it plays from the part, as it was asked.
    const playFrom = (tick: number) => {
        if (counting) return press(tick)
        if (settling) {
            settling = { to: tick, play: true, again: true }
            return
        }
        if (first?.times()) first.markAt(tick)
        else live(() => seek(tick))
        if (playing || pending) return
        countOnce = true
        play.click()
    }
    /**
     * A point of the position bar (a click, a release, a key): during a count-in, where the music
     * goes at its end, as a name (a seek then plays every note it skips at once); while a count-in's
     * Pause settles, where it pauses.
     */
    const seekTo = (tick: number) => {
        if (counting) counting.to = tick
        else if (settling && settling.to !== null) settling.to = tick
        // A point outside a loop switches it off first (`PositionBar.seeking`): never past its end.
        else api.tickPosition = asked = tick
    }
    // A click on a beat during a count-in (#228): alphaTab doesn't seek (`hold`), the music goes
    // there at its end, as for a point of the position bar; pressed in one and released after
    // it, there at once. A drag makes a range (`loopRange` sends the music to its start).
    let dragged = false
    let skipped = false
    events.beatMouseDown?.on((beat) => {
        // Only when a release will clear it: else the settings would stay off for good.
        if (events.beatMouseUp) down = beat
        dragged = false
    })
    events.beatMouseMove?.on((beat) => {
        if (down && beat !== down) dragged = true
    })
    events.beatMouseUp?.on((beat) => {
        // After alphaTab's own handling of the release, which read the settings.
        skipped = kept !== null
        try {
            // alphaTab went to the beat clicked.
            if (api.tickPosition !== last) asked = api.tickPosition
            // A host that turned alphaTab's seek on a click off gets none from the library either.
            if (skipped && kept![0] && beat && !dragged) {
                const tick = beatTicks(api.tickCache!, beat)[0]
                // While a count-in's Pause settles: where it pauses.
                if (counting || settling) seekTo(tick)
                else seek(tick)
            }
        } catch {
            // Another alphaTab: the click stays where the count-in ends.
        }
        down = null
        if (!counting) hold(false)
    })
    return {
        bar,
        speed: () => state.speed,
        playFrom,
        seekTo,
        held: {
            now: () => counting !== null,
            after: (fn) => ends.push(fn),
            skipped: () => skipped
        },
        count,
        trainer,
        passing: () => passing,
        time: {
            to: (next) => {
                show = next
                position.remove()
                show(...told)
            }
        },
        // A start still waiting never plays, and its spinner never shows.
        destroy: () => {
            cancel()
            unfollow()
        },
        // The score stays; only playback is off (no soundfont, no audio).
        failed: (message) => {
            cantStart?.()
            cant(message)
        }
    }
}

/** Whether a score has a staff with tablature (stringed, not drums) among the tracks drawn. */
function hasTablature(score: { tracks: { staves: StaffView[] }[] }, tracks: number[] | null) {
    return score.tracks.some(
        (track, i) =>
            (!tracks || tracks.includes(i + 1)) &&
            track.staves.some((staff) => !staff.isPercussion && staff.tuning.length > 0)
    )
}

type ViewLabel = 'tab.view.tab' | 'tab.view.score' | 'tab.view.both'
type ViewWhat = 'tab.view.whatTab' | 'tab.view.whatScore' | 'tab.view.whatBoth'
const VIEWS: { staves: Staves; label: ViewLabel; what: ViewWhat }[] = [
    { staves: 'tab', label: 'tab.view.tab', what: 'tab.view.whatTab' },
    { staves: 'score', label: 'tab.view.score', what: 'tab.view.whatScore' },
    { staves: 'both', label: 'tab.view.both', what: 'tab.view.whatBoth' }
]

/**
 * The view control of the player bar (Music Practice #83): Tab, Score, Both, the view drawn
 * pressed. `own` is the block's view (its `staves:` line, else the default, which the button's
 * title says). A click calls `choose`; **Keep this view** (only with `keep`) shows while the view
 * drawn isn't the block's own, and calls `keep` with it.
 */
function viewControl(
    doc: Document,
    own: { staves: Staves; written: boolean },
    choose: (staves: Staves) => void,
    keep?: (staves: Staves) => void
): { el: HTMLElement; set: (staves: Staves) => void } {
    // Kept: the Keep button's title is written again at each click, after the draw.
    const tr = translator()
    const group = html(doc, 'span', 'mn-tab-views')
    group.setAttribute('role', 'group')
    group.setAttribute('aria-label', tr('tab.view.group'))
    let current = own.staves
    const keepButton = keep ? html(doc, 'button', 'mn-tab-keep', tr('tab.view.keep')) : null
    const buttons = VIEWS.map(({ staves, label, what }) => {
        const b = html(doc, 'button', 'mn-tab-view', tr(label))
        b.type = 'button'
        b.dataset['staves'] = staves
        b.title =
            staves !== own.staves
                ? tr('tab.view.drawAs', { what: tr(what) })
                : own.written
                  ? tr('tab.view.drawAsWritten', { what: tr(what) })
                  : tr('tab.view.drawAsDefault', { what: tr(what) })
        b.addEventListener('click', () => set(staves))
        group.appendChild(b)
        return b
    })
    /** Draws the view asked for (a click, or the settings panel's Reset). */
    const set = (staves: Staves) => {
        if (staves === current) return
        current = staves
        show()
        choose(staves)
    }
    const show = () => {
        for (const b of buttons) {
            const on = b.dataset['staves'] === current
            b.classList.toggle('mn-on', on)
            b.setAttribute('aria-pressed', String(on))
        }
        if (keepButton) {
            keepButton.hidden = current === own.staves
            keepButton.title = tr('tab.view.keepTitle', { staves: current })
        }
    }
    if (keepButton && keep) {
        keepButton.type = 'button'
        keepButton.addEventListener('click', () => keep(current))
        group.appendChild(keepButton)
    }
    show()
    return { el: group, set }
}

/**
 * Draws a ```tab or ```score block into `host`, with its player bar. Never throws and `ready`
 * never rejects: a mistake (in the alphaTex, a missing or unreadable file, no alphaTab) shows an
 * inline message; an empty block draws nothing.
 */
export function renderTab(
    language: 'tab' | 'score',
    source: string,
    host: HTMLElement,
    options: TabOptions
): TabResult {
    const doc = host.ownerDocument
    // The block's language (the API's default is English), kept for what runs after the draw.
    const lang: Language = languageOf(options.language) ?? 'en'
    const tr = translatorFor(lang)
    const el = html(doc, 'div', `mn-block mn-block-${language} mn-tab`)
    host.appendChild(el)
    let api: AT.AlphaTabApi | null = null
    /** The player bar's speed, once the bar exists. */
    let speedOf = (): number => 1
    let unbar = (): void => {}
    /** Gives alphaTab's audio context back as it was (its room, #103). */
    let unroom = (): void => {}
    /** The bar's Settings panel, once the bar is drawn and until destroy (#201). */
    let panelOf: SettingsPanel | null = null
    /** The track mixer (#96), once the bar is drawn and until destroy. */
    let mixerOf: TrackMixer | null = null
    /** The neck that follows the music (#100), once the bar is drawn and until destroy. */
    let neckOf: TabNeck | null = null
    /** The parts on the position bar (#99), once drawn and until destroy. */
    let partsOf: TabParts | null = null
    /** The position bar (#99), once placed: its loop's chip and its live region (#238). */
    let position: PositionBar | null = null
    /** When it was placed (`Date.now()`): its live region's age (#238). */
    let placed = 0
    /** The timer of a "Loop kept" that waits (#238), else 0. */
    let saying: unknown = 0
    let gone = false
    let settled = false
    let settle: (result: { ok: boolean; error: string | null } & TabErrorPlace) => void = () => {}
    const ready = new Promise<{ ok: boolean; error: string | null } & TabErrorPlace>((resolve) => {
        settle = (result) => {
            if (settled) return
            settled = true
            resolve(result)
        }
    })
    const fail = (message: string, place: TabErrorPlace = {}) => {
        el.replaceChildren(html(doc, 'div', 'mn-error-message', `${language}: ${message}`))
        el.classList.add('mn-error')
        settle({ ok: false, error: message, ...place })
    }
    if (!source.trim()) {
        el.classList.add('mn-empty')
        settle({ ok: true, error: null })
    } else {
        void (async () => {
            // The caller may still be placing `el` on the page: colors are read once it's there.
            await Promise.resolve()
            const parsed = withLanguage(lang, () => parseTabSource(language, source))
            // The block's own view, and the one drawn (the view control changes it, #83).
            const own = {
                staves: parsed.stavesWritten
                    ? parsed.staves
                    : (options.defaultStaves ?? parsed.staves),
                written: parsed.stavesWritten
            }
            let view = own.staves
            let tablature = false
            const at = options.alphaTab
            if (!at?.AlphaTabApi) throw new Error("alphaTab isn't loaded")
            const surface = html(doc, 'div', 'mn-tab-surface')
            el.appendChild(surface)
            // Lines the block is drawn without (a wrong `mute:`, #96): said above the music.
            const say = (messages: readonly string[]) => {
                for (const message of messages)
                    el.insertBefore(
                        html(doc, 'div', 'mn-error-message mn-tab-message', message),
                        surface
                    )
            }
            say(parsed.notes)
            // One line that scrolls sideways in its own area (#97).
            const line = parsed.layout === 'line'
            el.classList.toggle('mn-tab-line', line)
            const { assets } = options
            const made = local(doc)
            const settings: AT.json.SettingsJson = {
                core: {
                    useWorkers: Boolean(assets.scriptFile),
                    ...(assets.scriptFile ? { scriptFile: assets.scriptFile } : {}),
                    smuflFontSources: made.map([[at.FontFileFormat.Woff2, assets.font]]),
                    logLevel: at.LogLevel.Warning,
                    // Every part of the drawing is drawn right away (#82). Lazy loading draws a
                    // part only once an IntersectionObserver sees it, and that observer never
                    // reports while the page isn't painted (an Obsidian window on another
                    // desktop, a background tab, a PDF export): the parts stayed empty, the
                    // block blank, with no error. A block is a few systems: drawing it all is
                    // cheap.
                    enableLazyLoading: false
                },
                display: {
                    // No stave profile (alphaTab deprecated it; its default shows each staff as
                    // the staff says): what each staff shows is set when the score loads
                    // (chooseStaves).
                    resources: colorsOf(el),
                    ...(line ? { layoutMode: at.LayoutMode?.Horizontal ?? 1 } : {})
                },
                // The player starts at the first Play (playerBar). It never scrolls the page: the
                // default (Continuous) jumped it at each Play, OffScreen to the page's end. A block
                // is a few systems, in view while it plays.
                player: {
                    playerMode: at.PlayerMode.Disabled,
                    // Click to seek and drag to select a range (alphaTab 1.9 split
                    // `enableUserInteraction` into these two).
                    enableSeekToClick: true,
                    enablePlaybackRangeSelection: true,
                    scrollMode: at.ScrollMode.Off
                }
            }
            // Its styles as constructed stylesheets: no <style> element for a strict CSP (#164).
            const current = withAlphaTabSheets(doc, () => new at.AlphaTabApi(surface, settings))
            api = current
            // Its sound goes through the room and the ceiling (#103); a score has its own tracks,
            // so no amplifier.
            const roomWindow = host.ownerDocument.defaultView
            if (roomWindow)
                unroom = throughRoom(
                    current,
                    (state) => Number(state) === Number(at.synth.PlayerState.Playing),
                    {
                        effects: () =>
                            typeof options.effects === 'function'
                                ? options.effects()
                                : options.effects
                    },
                    roomWindow
                ).stop
            // What may scroll when the score follows the music: the score's own area, which
            // scrolls only in full screen (#113), never the page (alphaTab's default, and it
            // keeps the first element it finds). Set here, not in the settings above: those go
            // to alphaTab's workers, and with an element among them the score was drawn far too
            // wide (1,202 px in a 657 px column, on one line).
            current.settings.player.scrollElement = surface
            // The length and a start before the first Play (#182): alphaTab makes its MIDI as
            // the score loads, so this watches from now.
            const first = options.player !== false ? firstPlay(current, surface) : null
            if (gone) {
                current.destroy()
                unroom()
                return
            }
            options.onApi?.(current)
            /** The block's `loop:` line (#98) until it is taken. */
            let asked = parsed.loop
            /** The range it asks for in this song, until the loop range takes it. */
            let lined: Range | null = null
            /**
             * Takes the line once the song's bars are known: with the MIDI, which alphaTab makes
             * before the score is drawn (so a message moves nothing), else at the position bar.
             */
            const take = () => {
                const lookup = current.tickCache
                const score = current.score
                const bars = lookup && playedBars(lookup)
                if (!asked || !score || !bars?.length) return
                const parts = songParts(bars, (i) => score.masterBars[i]?.section)
                const r = lineRange(asked, bars, parts, tr)
                asked = null
                if (typeof r === 'string') say([r])
                else lined = r
            }
            // The length known (`firstPlay` hears the MIDI): the bars are. In alphaTab's
            // loadMidiForScore, which catches nothing.
            if (first)
                first.changed = () => {
                    try {
                        take()
                    } catch {
                        // Another alphaTab: the line waits for the position bar.
                    }
                }
            /** Note names (#112): the block's `names:` line, else the app's default. */
            let named = parsed.names ?? options.names === true
            const naming: Naming = namingOf(options.naming) ?? 'letters'
            /** Takes the names off the score that has them. */
            let unname: (() => void) | null = null
            /** Slash and numbered staves as written: `both` shows them again after a switch. */
            let written: { showSlash: boolean; showNumbered: boolean }[] = []
            current.scoreLoaded.on((score) => {
                written = score.tracks.flatMap((t) =>
                    t.staves.map((s) => ({ showSlash: s.showSlash, showNumbered: s.showNumbered }))
                )
                chooseStaves(view, score)
                tablature = hasTablature(score, parsed.tracks)
                hideDefaultDynamics(score, parsed.file ? null : parsed.tex)
                // Note names (#112), before the first drawing.
                unname = null
                if (named) unname = nameNotes(score, naming)
            })
            hideCredit(current, surface)
            let bar: ReturnType<typeof playerBar> | null = null
            current.renderFinished.on(() =>
                withLanguage(lang, () => {
                    if (settled || gone) return
                    // Track numbers the score doesn't have (#96): said, and left out.
                    const count = current.score?.tracks.length
                    if (count) say(mixerProblems(parsed, count, tr))
                    if (options.player !== false) {
                        const wish = parsed.engine ?? engineOf(options.engine)
                        if (parsed.engine) el.setAttribute('data-mn-engine', parsed.engine)
                        bar = playerBar(
                            doc,
                            current,
                            at,
                            engineAssets(assets, wish),
                            options.volume,
                            options,
                            first
                        )
                        unbar = bar.destroy
                        speedOf = bar.speed
                        // In a full-width area of its own, the container its narrow rules read
                        // (#185): the block itself can't be one, its width would no longer come
                        // from the score (0 px in a parent sized by its content).
                        const area = html(doc, 'div', 'mn-tab-bar-area')
                        area.appendChild(bar.bar)
                        el.appendChild(area)
                        const played = bar
                        // The options you rarely change, in words, in a panel (#185): the view,
                        // Note names, Follow the music and Count-in. The bar keeps what you use
                        // while you play.
                        const settings = settingsPanel(doc, tr, 'mn-tab-settings')
                        bar.bar.append(settings.button, settings.panel)
                        panelOf = settings
                        // The track mixer (#96), in a module of its own: its button after the
                        // metronome (on a touch screen's first line, which has room for it), its
                        // panel right after its button, as Settings has it: Tab goes from the
                        // button into the panel and on to the bar, and a screen reader reads
                        // them in that order. None for a score of one track.
                        const mixer = trackMixer(doc, current, tr, parsed)
                        mixerOf = mixer
                        if (mixer.button && mixer.panel) {
                            const click = bar.bar.querySelector('.mn-tab-click')
                            if (click) click.after(mixer.button)
                            else settings.button.before(mixer.button)
                            mixer.button.after(mixer.panel)
                        }
                        // The fretboard or keyboard that follows the music (#100), in a module of
                        // its own: its button after Tracks (else the metronome), on a touch
                        // screen's first line; its drawing above the bar, in the area that stays
                        // at the bottom of the screen.
                        const neck = tabNeck(doc, current, at, {
                            tr,
                            language: lang,
                            naming,
                            hand: (parsed.hand ?? options.hand) === 'left' ? 'left' : 'right',
                            first,
                            mixer: () => mixer.state()
                        })
                        neckOf = neck
                        if (neck.button)
                            (mixer.panel ?? bar.bar.querySelector('.mn-tab-click'))?.after(
                                neck.button
                            )
                        area.insertBefore(neck.el, bar.bar)
                        mixer.onChange(() => neck.trackChanged())
                        /** The loop range (#98), on the position bar and the score. */
                        let ranged: LoopRange | null = null
                        /**
                         * Places the position bar (#99), in a module of its own: between the neck and
                         * the bar, once alphaTab made the song's MIDI and its tick lookup (with the
                         * drawing, or just after it); it takes the time off the bar.
                         */
                        const place = () => {
                            if (position || gone || !first) return
                            take()
                            const r = lined
                            const made = tabPosition(doc, tr, current, first, line, played.seekTo)
                            if (!made) {
                                // A short riff (no position bar, no range model): its bars marked
                                // as a drag over them marks them, alphaTab gets them at the first
                                // Play, and Loop loops them.
                                if (!r || !first.song()) return
                                lined = null
                                const loop = played.bar.querySelector<HTMLElement>('.mn-tab-loop')
                                if (first.markRange(r.start, r.end)) loop?.click()
                                return
                            }
                            lined = null
                            position = made
                            placed = Date.now()
                            // The parts of the song on it (#99, slice 2); none from another
                            // alphaTab (no sections, a section that throws).
                            try {
                                partsOf = current.score
                                    ? tabParts(doc, tr, made, current.score, played.playFrom)
                                    : null
                            } catch {
                                partsOf = null
                            }
                            area.insertBefore(made.el, played.bar)
                            played.time.to((...at) => made.show(...at))
                            try {
                                ranged = loopRange(current, tr, first, made, surface, played)
                                // A part's loop icon (slice 4).
                                partsOf?.loops(ranged)
                                // The trainer's pass on the chip, before its clear button, and
                                // its steps said in the live region (#98, slice 6).
                                const trainer = played.trainer
                                if (trainer) {
                                    made.el.querySelector('.mn-tab-clear')?.before(trainer.pass)
                                    trainer.say = (text) => made.say(text)
                                    // A new range restarts the run (owner, 2026-12-19).
                                    const loop = ranged
                                    loop.listen(() => {
                                        const r = loop.range()
                                        trainer.range(r && `${r.start}-${r.end}`, loop.looping())
                                    })
                                }
                                // The `loop:` line (slice 7): the range set and Loop pressed.
                                if (r) ranged.set(r, true)
                                const keep = options.onKeepLoop
                                if (keep) {
                                    const score = current.score!
                                    const parts = songParts(
                                        made.bars,
                                        (i) => score.masterBars[i]?.section
                                    )
                                    const valueOf = (x: Range) => lineValue(x, made.bars, parts)
                                    keepLoop(doc, tr, ranged, made, valueOf, r && valueOf(r), keep)
                                }
                            } catch {
                                // Another alphaTab: Loop loops the whole song, as before.
                            }
                        }
                        if (first) {
                            const told = first.changed
                            first.changed = () => {
                                told()
                                neck.startChanged()
                                place()
                            }
                        }
                        place()
                        // Drums and piano have one view only: no control then.
                        if (options.views !== false && tablature) {
                            const views = viewControl(
                                doc,
                                own,
                                (staves) => {
                                    // Drawn again from the loaded score: the player, its song
                                    // and soundfont stay (only the staves change, not the sound).
                                    view = staves
                                    const score = current.score
                                    if (gone || !score) return
                                    const all = score.tracks.flatMap((t) => t.staves)
                                    all.forEach((staff, i) => Object.assign(staff, written[i]))
                                    chooseStaves(staves, score)
                                    current.render()
                                },
                                options.onKeepView
                            )
                            settings.row(tr('tab.view.group'), views.el, {
                                changed: () => view !== own.staves,
                                reset: () => views.set(own.staves)
                            })
                        }
                        // Note names (#112): on and off while reading. The score is drawn again from
                        // the one loaded, as for the views: the player and its song stay.
                        const ownNames = named
                        const setNames = (on: boolean) => {
                            named = on
                            const score = current.score
                            if (gone || !score) return
                            unname?.()
                            unname = on ? nameNotes(score, naming) : null
                            current.render()
                        }
                        settings.toggle({
                            cls: 'mn-tab-names',
                            label: tr('tab.names'),
                            on: () => named,
                            press: () => setNames(!named),
                            changed: () => named !== ownNames,
                            reset: () => setNames(ownNames)
                        })
                        // Follow the music (#97). Three cases, one switch. In full screen the score
                        // follows by default: only its own area scrolls there (alphaTab does it).
                        // On one line (`layout: line`) it follows by default too: only its own area
                        // scrolls, sideways. Else it is off until the reader asks (the page never
                        // moves by itself, #89), and then the nearest scroll area or the page moves
                        // by the smallest step that shows the system that plays (`followScroll`).
                        let full: FullScreen | null = null
                        /** Full screen lets the score follow now (not after a scroll by hand there). */
                        let fullFollows = false
                        /** The reader's choice in full screen: on unless turned off there. */
                        let fullWish = true
                        const inFull = () => full?.active() ?? false
                        /** The switch of the settings panel (#185), once made. */
                        let followSwitch: HTMLElement | null = null
                        const followOn = () => (inFull() ? fullWish : follow.on())
                        const followPaused = () =>
                            inFull() ? fullWish && !fullFollows : follow.on() && !follow.active()
                        const showFollow = () => {
                            followSwitch?.classList.toggle('mn-follow-paused', followPaused())
                            // Full screen and a scroll by hand change it too: the panel's mark.
                            settings.refresh()
                        }
                        /** What alphaTab scrolls by itself: its own area only, never the page. */
                        const applyScroll = () => {
                            const along = line ? at.ScrollMode.Continuous : at.ScrollMode.OffScreen
                            const mode = inFull()
                                ? fullFollows && fullWish
                                    ? along
                                    : at.ScrollMode.Off
                                : line && follow.active()
                                  ? along
                                  : at.ScrollMode.Off
                            if (current.settings.player.scrollMode !== mode) {
                                current.settings.player.scrollMode = mode
                                current.updateSettings()
                            }
                            showFollow()
                        }
                        const follow = followScroll(el, { on: line, changed: applyScroll })
                        if (line) {
                            // Room before the bar that plays, so the cursor isn't on the edge.
                            current.settings.player.scrollOffsetX = -24
                            current.settings.player.scrollMode = at.ScrollMode.Continuous
                            current.updateSettings()
                        }
                        followSwitch = settings
                            .toggle({
                                cls: 'mn-tab-follow',
                                label: tr('tab.follow'),
                                on: followOn,
                                press: () => {
                                    if (!inFull()) return follow.press()
                                    // Paused by a scroll in full screen: follows again. Else on or off there.
                                    if (fullWish && !fullFollows) full?.playing()
                                    else fullWish = !fullWish
                                    applyScroll()
                                },
                                // Said in words: a touch screen shows no tooltip.
                                note: () => (followPaused() ? tr('tab.followPausedNote') : null),
                                title: () => (followPaused() ? tr('tab.followPaused') : null),
                                // The block's own: on in full screen and on one line, else off.
                                // Both choices count, the page's and full screen's, in either
                                // place: Reset reaches the one that isn't shown too.
                                changed: () => follow.on() !== line || !fullWish,
                                reset: () => {
                                    fullWish = true
                                    follow.set(line)
                                    applyScroll()
                                }
                            })
                            .el.querySelector<HTMLElement>('.mn-tab-follow')
                        // One row for the count-in (decision 11): before every pass is the loop's.
                        const { count } = played
                        settings.choice<CountIn>({
                            cls: 'mn-tab-count',
                            label: tr('playback.countIn'),
                            values: count.passes ? ['off', 'start', 'pass'] : ['off', 'start'],
                            names: {
                                off: tr('tab.count.off'),
                                start: tr('tab.count.start'),
                                pass: tr('tab.count.pass')
                            },
                            value: count.value,
                            choose: count.set,
                            changed: () => count.value() !== 'off',
                            reset: () => count.set('off')
                        })
                        neck.addRows(settings)
                        // The speed trainer (#98), in a group of its own after the other rows.
                        played.trainer?.rows(settings.group(tr('playback.loop')))
                        current.playerStateChanged.on((e) => {
                            // The reader's Play, not a pass the library starts (owner, 2026-12-20).
                            if (
                                Number(e.state) === Number(at.synth?.PlayerState.Playing) &&
                                !played.passing()
                            )
                                follow.playing()
                        })
                        current.playerPositionChanged.on(() => {
                            if (line || inFull() || !follow.active()) return
                            const cursor = surface.querySelector('.at-cursor-bar')
                            if (!cursor) return
                            const { top, bottom } = cursor.getBoundingClientRect()
                            // The area stays at the bottom of the view, over the music: the bar
                            // and the neck above it (#100), read now (it opens and closes, and
                            // its height follows the track). The panels open over the music
                            // (positioned): they take no room in it and move nothing.
                            follow.show({ top, bottom }, area.offsetHeight + 12)
                        })
                        showFollow()
                        {
                            const off = unbar
                            unbar = () => {
                                panelOf = null
                                mixerOf = null
                                neckOf = null
                                partsOf?.destroy()
                                partsOf = null
                                position?.destroy()
                                ranged?.destroy()
                                settings.destroy()
                                mixer.destroy()
                                neck.destroy()
                                follow.destroy()
                                off()
                            }
                        }
                        if (options.fullScreen !== false) {
                            // In full screen the score follows the music: only its own area scrolls
                            // there. Out of it, the page never moves (#89).
                            // The score uses the screen there: its last line stretched, and larger
                            // while it fits (a short score stayed small at the left).
                            let page: { scale: number; fill: number } | null = null
                            const fit = scoreFit(
                                (scale, stretch) => {
                                    const display = current.settings.display as
                                        typeof current.settings.display | undefined
                                    // Nothing to draw again once the block is gone.
                                    if (gone || !display) return
                                    page ??= {
                                        scale: display.scale,
                                        fill: display.lastSystemFillThreshold
                                    }
                                    display.scale = stretch ? scale : page.scale
                                    display.lastSystemFillThreshold = stretch ? 0 : page.fill
                                    current.updateSettings()
                                    current.render()
                                },
                                () => surface.scrollHeight <= surface.clientHeight + 1
                            )
                            const control = fullScreenControl(
                                doc,
                                el,
                                surface,
                                (on) => {
                                    fullFollows = on
                                    applyScroll()
                                },
                                {
                                    changed: (on) => {
                                        if (on) fit.enter()
                                        else {
                                            fit.leave()
                                            // Full screen ended with the panel open (Escape in
                                            // the browser's full screen: the page hears no key).
                                            // It closes; the focus goes where full screen puts it.
                                            settings.close(false)
                                            mixer.close(false)
                                        }
                                        // The Follow row and the mark show the page's state
                                        // again (a scroll by hand there left nothing to tell).
                                        showFollow()
                                    }
                                }
                            )
                            full = control
                            // Once the drawing is in the page (alphaTab sets its area's size last).
                            current.postRenderFinished.on(() => {
                                // alphaTab 1.9.0 gives its drawing area the wrong height at a scale
                                // above 1 (half of it at 2), and the area hides the rest: it gets the
                                // height of its parts.
                                const area = surface.querySelector<HTMLElement>('.at-surface')
                                if (area && control.active()) {
                                    const bottom = Math.max(
                                        0,
                                        ...[...area.children].map((part) => {
                                            const p = part as HTMLElement
                                            return p.offsetTop + p.offsetHeight
                                        })
                                    )
                                    if (bottom > area.offsetHeight)
                                        area.style.height = `${bottom}px`
                                }
                                fit.drawn()
                            })
                            current.playerStateChanged.on((e) => {
                                if (
                                    Number(e.state) === Number(at.synth.PlayerState.Playing) &&
                                    !played.passing()
                                )
                                    control.playing()
                            })
                            // Drawn again at its own width after full screen: its height is its own.
                            current.renderFinished.on(() => control.drawn())
                            bar.bar.appendChild(control.button)
                            const off = unbar
                            unbar = () => {
                                control.destroy()
                                off()
                            }
                        }
                        // Touch screens have no hover: a tap on the score shows the bar.
                        el.addEventListener('pointerdown', (event) => {
                            const target = event.target as Node
                            if (
                                event.pointerType !== 'touch' ||
                                bar?.bar.contains(target) ||
                                position?.el.contains(target)
                            )
                                return
                            el.classList.toggle('mn-play-open')
                        })
                    }
                    settle({ ok: true, error: null })
                })
            )
            current.error.on((e: Error) => {
                const found = parsed.fromText ? null : diagnosis(e, parsed.texLine, tr)
                const message = found
                    ? found.message
                    : tr('tab.error.textTab', { message: messageOf(e, null, tr) })
                const place: TabErrorPlace = {
                    ...(found?.line !== undefined ? { line: found.line } : {}),
                    ...(found?.column !== undefined ? { column: found.column } : {})
                }
                // Drawn already: only playback failed (the soundfont, the audio); the score stays.
                if (settled) bar?.failed(message)
                else fail(message, place)
            })
            // alphaTex: all tracks unless the block names some; a file without `tracks:`: its first
            // track only (alphaTab's own choice; the mixer's Show follows what is drawn, #96).
            const tracks = parsed.tracks?.map((t) => t - 1)
            if (parsed.file) {
                let bytes: Uint8Array | null
                try {
                    bytes = options.resolveFile ? await options.resolveFile(parsed.file) : null
                } catch (e) {
                    throw new Error(
                        tr('tab.error.fileRead', {
                            file: parsed.file,
                            message: e instanceof Error ? e.message : String(e)
                        }),
                        { cause: e }
                    )
                }
                if (gone) return
                if (!bytes) throw new Error(tr('tab.error.fileMissing', { file: parsed.file }))
                const loaded = current.load(made.bytes(bytes), tracks)
                if (!loaded) throw new Error(tr('tab.error.fileUnknown', { file: parsed.file }))
            } else {
                current.tex(parsed.tex, tracks ?? 'all')
            }
        })().catch((e: unknown) => {
            if (!gone) fail(e instanceof Error ? e.message : String(e))
        })
    }
    /** Gives the focus to a button of the bar, as `focusSettings()` says (#201, #238). */
    const focus = (button: HTMLElement | null | undefined) => {
        if (gone || !button?.isConnected) return false
        button.focus({ preventScroll: true })
        return button.ownerDocument.activeElement === button
    }
    return {
        el,
        ready,
        get api() {
            return api
        },
        speed: () => speedOf(),
        // The panel's own close, without sending the focus to the button: the app moves it.
        closeSettings: () => panelOf?.close(false),
        closePanels() {
            panelOf?.close(false)
            mixerOf?.close(false)
            partsOf?.close(false)
        },
        focusSettings: () => focus(panelOf?.button),
        // The chip shows while a range is set (#238).
        focusLoopClear: () =>
            focus(position?.el.querySelector('.mn-tab-chip:not([hidden]) .mn-tab-clear')),
        sayLoopKept() {
            const chip = position?.el.querySelector('.mn-tab-chip:not([hidden])')
            // Hidden: `display: none`, a closed `<details>` and `visibility: hidden` (none is read).
            if (gone || !chip || chip.checkVisibility?.({ visibilityProperty: true }) === false)
                return false
            // Once its live region is 500 ms old: a screen reader may miss the first change of a
            // region just added (decided on 2026-12-20). A second call while it waits says nothing
            // more. At most 500 ms: a clock set back cannot hold it.
            saying ||= (doc.defaultView ?? globalThis).setTimeout(
                () => {
                    saying = 0
                    if (!gone) position!.say(tr('tab.range.kept'))
                },
                Math.min(500, Math.max(0, placed + 500 - Date.now()))
            )
            return true
        },
        mixer: () => (gone ? null : (mixerOf?.state() ?? null)),
        neck: () => (gone ? null : (neckOf?.state() ?? null)),
        destroy() {
            gone = true
            unbar()
            try {
                api?.destroy()
            } catch {
                // Already gone.
            }
            unroom()
            el.remove()
            settle({ ok: false, error: null })
        }
    }
}

/**
 * General MIDI programs for the diagrams' sounds: the piano, and the guitar the play asks for
 * (#103; the steel-string acoustic by default).
 */
const PIANO_PROGRAM = 0
const programOf = (sound: Sound, guitar?: GuitarTone): number =>
    sound === 'piano' ? PIANO_PROGRAM : GUITAR_PROGRAMS[guitar ?? DEFAULT_GUITAR_TONE]
/**
 * Percussive notes (`NoteEvent.kind`): a muted string on GM program 28, Electric Guitar (muted),
 * on its own channel; a click on the percussion channel, GM key 33 (Metronome Click, the key
 * alphaTab's metronome uses, so it's always loaded).
 */
const MUTED = { channel: 1, program: 28 }
const CLICK = { channel: 9, key: 33 }

/**
 * Seconds the song goes on after the last note ends, so the soundfont's release rings: alphaTab
 * silences every note the moment a song ends.
 */
const SOUNDFONT_TAIL = 0.5

/**
 * Diagram playback through alphaTab's synthesizer and soundfont (realistic sound): a NotePlayer
 * for the `play` render option. `api` is an alphaTab API used only for this (not a score's: its
 * song would stop), with its soundfont loaded and a song that uses both sounds (guitar, program
 * 25, and piano, program 0): alphaTab only loads the presets its song uses.
 */
export function soundfontPlayer(
    alphaTab: AlphaTabModule,
    api: () => AT.AlphaTabApi | null,
    clock?: OutputClock
): NotePlayer {
    /** The library's clicks are silent (#212): an app's click played in their place. */
    let muted = false
    return {
        reportsStart: true,
        play(
            events: NoteEvent[],
            { sound, volume, onEnd, onStart, onScheduled, guitar, clickSound }
        ) {
            const current = api()
            const player = current?.player
            if (!current || !player) throw new Error('The soundfont player is not ready')
            // The app's click (#212): only where the start can be known on the page's clock.
            const appClick = clock && clickSound ? clickSound : null
            const hasClicks = events.some((e) => e.kind === 'click')
            // The notes come a little later, so the start is known before the first click; every
            // pass of the play, clicks or not, so the passes stay a loop's length apart.
            const lead = appClick ? CLICK_LEAD : 0
            const quiet = (silent: boolean) => {
                if (muted === silent) return
                muted = silent
                try {
                    player.setChannelVolume(CLICK.channel, silent ? 0 : 1)
                } catch {
                    // The clicks keep the volume they had.
                }
            }
            const midi = new alphaTab.midi.MidiFile()
            const handler = new alphaTab.midi.AlphaSynthMidiFileHandler(midi, true)
            // At 60 beats a minute, a quarter note (division ticks) lasts a second.
            const ticks = (seconds: number) => Math.round(seconds * midi.division)
            handler.addTempo(0, 60)
            handler.addProgramChange(0, 0, 0, programOf(sound, guitar))
            if (sound === 'guitar' && events.some((e) => e.kind === 'muted'))
                handler.addProgramChange(0, 0, MUTED.channel, MUTED.program)
            // The percussion channel takes the drum kit only once told (else it plays preset 0).
            if (events.some((e) => e.kind === 'click'))
                handler.addProgramChange(0, 0, CLICK.channel, 0)
            const level = Number.isFinite(volume) ? Math.min(1, Math.max(0, volume)) : 0.8
            current.masterVolume = level
            for (const e of events) {
                // Velocity (1–127) as given, 100 by default.
                const velocity =
                    e.velocity === undefined || !Number.isFinite(e.velocity)
                        ? 100
                        : Math.round(Math.min(127, Math.max(1, e.velocity)))
                // A muted strum's dead strings on the muted guitar, a click on the percussion channel.
                const channel =
                    e.kind === 'click'
                        ? CLICK.channel
                        : e.kind === 'muted' && sound === 'guitar'
                          ? MUTED.channel
                          : 0
                handler.addNote(
                    0,
                    ticks(e.time + lead),
                    Math.max(1, ticks(e.duration)),
                    e.kind === 'click' ? CLICK.key : e.midi,
                    velocity,
                    channel
                )
            }
            const end = Math.max(...events.map((e) => e.time + e.duration), 0)
            // The song ends after the release: a pedal-up that changes nothing.
            handler.addControlChange(
                0,
                ticks(end + lead + SOUNDFONT_TAIL),
                0,
                alphaTab.midi.ControllerType.HoldPedal,
                0
            )
            current.playbackSpeed = 1
            quiet(Boolean(appClick))
            let stopped = false
            let heard: ReturnType<typeof setTimeout> | undefined
            const clicks =
                appClick && clock && hasClicks
                    ? appClicks(clock, events, appClick, lead, level)
                    : null
            // Back to the library's clicks in the song when no report comes: they sound in the
            // song itself, from the next notes the synthesizer makes.
            if (clicks) clicks.failed = () => quiet(false)
            player.playOneTimeMidiFile(midi)
            onScheduled?.()
            if (clicks)
                // The first note is heard once the song's start is known, after the lead.
                clicks.heard = (delay) => {
                    heard = setTimeout(() => {
                        if (!stopped) onStart?.()
                    }, delay * 1000)
                }
            // The synthesizer starts the song right away: its notes sound from now (after the
            // lead, in a play with the app's click).
            else if (lead)
                heard = setTimeout(() => {
                    if (!stopped) onStart?.()
                }, lead * 1000)
            else
                queueMicrotask(() => {
                    if (!stopped) onStart?.()
                })
            const timer = setTimeout(() => onEnd?.(), (end + lead + 0.2) * 1000)
            return {
                stop() {
                    stopped = true
                    clearTimeout(timer)
                    clearTimeout(heard)
                    clicks?.stop()
                    player.stop()
                },
                setVolume(next) {
                    // A stopped play leaves the synthesizer to whatever plays now.
                    if (stopped || !Number.isFinite(next)) return
                    current.masterVolume = Math.min(1, Math.max(0, next))
                    clicks?.setVolume(current.masterVolume)
                }
            }
        }
    }
}

/** A soundfont player with its own hidden alphaTab instance; `destroy` frees it. */
export interface SoundfontPlayer extends NotePlayer {
    destroy(): void
}

/**
 * A soundfont player that makes its own hidden alphaTab instance on the first play (for pages
 * and notes without a tab block, and so a score's song isn't stopped). The first notes wait for
 * the soundfont; when it can't load, notes play through `fallback`.
 */
export function createSoundfontPlayer(
    alphaTab: AlphaTabModule,
    assets: TabAssets,
    doc: Document,
    fallback?: NotePlayer
): SoundfontPlayer {
    let api: AT.AlphaTabApi | null = null
    let host: HTMLElement | null = null
    let ready: Promise<boolean> | null = null
    /** alphaTab's worker failed (a policy that blocks it), and what settles `ready` then. */
    let workerFailed = false
    let workerFails: (() => void) | null = null
    /**
     * With instrument files (#108), a sound's files are read at its first use: a page of guitar
     * chords never reads the piano. The sounds the player has, and the ones being read.
     */
    const have = new Set<number>()
    const reading = new Map<number, Promise<boolean>>()
    /** The whole soundfont is in (no folder, or it lacked something): every sound is there. */
    let whole = !assets.instruments
    /** A sound's programs, the one that names it first: a guitar comes with its muted strings. */
    const programsOf = (sound: Sound, guitar?: GuitarTone) =>
        sound === 'guitar' ? [programOf(sound, guitar), MUTED.program] : [programOf(sound)]
    const start = (first: Sound = 'guitar', guitar?: GuitarTone) => {
        if (ready) return ready
        host = html(doc, 'div', 'mn-tab-hidden')
        host.setAttribute('aria-hidden', 'true')
        doc.body.appendChild(host)
        const made = local(doc)
        const hidden = host
        api = withAlphaTabSheets(doc, () =>
            withAlphaTabWorker(
                doc.defaultView,
                {
                    sameOrigin: Boolean(assets.sameOriginWorker),
                    // What the blob would import: the script given, else alphaTab's own.
                    scriptFile: assets.sameOriginWorker
                        ? (assets.scriptFile ?? new alphaTab.Settings().core.scriptFile)
                        : null,
                    onError: () => {
                        workerFailed = true
                        workerFails?.()
                    }
                },
                () =>
                    new alphaTab.AlphaTabApi(hidden, {
                        core: {
                            useWorkers: Boolean(assets.scriptFile),
                            ...(assets.scriptFile ? { scriptFile: assets.scriptFile } : {}),
                            smuflFontSources: made.map([
                                [alphaTab.FontFileFormat.Woff2, assets.font]
                            ])
                        },
                        player: {
                            playerMode: alphaTab.PlayerMode.EnabledSynthesizer,
                            // Nothing to follow on a hidden instance: with its cursor on, alphaTab scrolled the
                            // page to it (the host is at the end of the page) at every diagram played.
                            enableCursor: false,
                            scrollMode: alphaTab.ScrollMode.Off,
                            ...(typeof assets.soundFont === 'string' && !assets.instruments
                                ? { soundFont: assets.soundFont }
                                : {})
                        }
                    })
            )
        )
        const current = api
        // Its sound goes through the room and the ceiling, and an electric guitar's amplifier
        // when one is asked for (#103): what the play in progress asked.
        const view = doc.defaultView
        if (view)
            room = throughRoom(
                current,
                (state) => Number(state) === Number(alphaTab.synth.PlayerState.Playing),
                {
                    effects: () => asked.effects,
                    guitar: () => asked.guitar,
                    connected: (entry) => clock.connected(entry)
                },
                view
            )
        // Ready once the soundfont is in and the player has its song (alphaTab loads the presets
        // then; playing before that is silent, and the song loading later cuts it). A player that
        // never says it's ready plays anyway after a few seconds.
        ready = new Promise<boolean>((resolve) => {
            // A blocked worker (#164): the notes play through the fallback.
            workerFails = () => resolve(false)
            if (workerFailed) resolve(false)
            let soundFont = false
            let player = !current.playerReady
            const settle = () => {
                if (soundFont && player) resolve(true)
            }
            const loaded = () => {
                soundFont = true
                settle()
                setTimeout(() => {
                    player = true
                    settle()
                }, 4000)
            }
            current.playerReady?.on(() => {
                player = true
                settle()
            })
            current.error.on(() => resolve(false))
            // One soundfont per instrument (#108): the sound that plays first (a guitar with its
            // muted strings, or a piano) and the click, all in before the first note; the other
            // sound at its first use (`sounding`). Else the whole soundfont.
            if (assets.instruments)
                loadSounds(current, doc, assets, {
                    programs: programsOf(first, guitar),
                    drums: false
                }).then(
                    (kind) => {
                        if (kind === 'whole') whole = true
                        else for (const one of programsOf(first, guitar)) have.add(one)
                        loaded()
                    },
                    () => resolve(false)
                )
            else current.soundFontLoaded.on(loaded)
        })
        if (assets.soundFont instanceof Uint8Array && !assets.instruments)
            current.loadSoundFont(made.bytes(assets.soundFont), false)
        // The player needs a song loaded to be ready, and alphaTab loads only the soundfont presets
        // its song uses: one rest per diagram sound (each guitar, the piano, and the muted guitar
        // of muted strums), else piano or another guitar would play nothing.
        current.tex(
            [
                ...GUITAR_TONES.map(
                    (tone) => `\\track "Guitar ${tone}" \\instrument ${GUITAR_PROGRAMS[tone]} r`
                ),
                `\\track "Piano" \\instrument ${PIANO_PROGRAM} r`,
                `\\track "Muted" \\instrument ${MUTED.program} r`
            ].join(' ')
        )
        return ready
    }
    /** The player started and the sound is in it: its files are added when it is new. */
    const sounding = async (sound: Sound, guitar?: GuitarTone): Promise<boolean> => {
        if (!(await start(sound, guitar))) return false
        const program = programOf(sound, guitar)
        if (whole || have.has(program) || !api) return true
        const current = api
        let more = reading.get(program)
        if (!more) {
            // The muted guitar came with the first guitar: not read again with another one.
            const programs = programsOf(sound, guitar).filter(
                (one) => one === program || !have.has(MUTED.program)
            )
            more = loadSounds(
                current,
                doc,
                assets,
                { programs, drums: false, click: false },
                true
            ).then(
                (kind) => {
                    if (kind === 'whole') whole = true
                    else for (const one of programs) have.add(one)
                    return true
                },
                () => false
            )
            reading.set(program, more)
        }
        return more
    }
    const clock = outputClock(() => api?.player)
    const inner = soundfontPlayer(alphaTab, () => api, clock)
    /** The hook that sends this player's sound through the room (#103), once it has started. */
    let room: { look: () => void; stop: () => void } | null = null
    /** What the play in progress asked for, read when alphaTab starts its output (#103). */
    const asked: { effects: PlayEffects | undefined; guitar: GuitarTone | null } = {
        effects: undefined,
        guitar: null
    }
    return {
        // Its notes start once the soundfont is in: `onStart` says when (the fallback's too).
        reportsStart: true,
        play(events, options) {
            let handle: PlayHandle | null = null
            let stopped = false
            // A volume changed while the soundfont loads is the one the notes start with (#85).
            let volume = options.volume
            void sounding(options.sound, options.guitar).then((ok) => {
                if (stopped) return
                try {
                    if (ok) {
                        asked.effects = options.effects
                        asked.guitar =
                            options.sound === 'guitar' ? (options.guitar ?? 'steel') : null
                        handle = inner.play(events, { ...options, volume })
                        // alphaTab starts these notes without a state change: look for its
                        // output node now.
                        room?.look()
                        return
                    }
                } catch {
                    // Falls through to the fallback.
                }
                // Nothing plays: the play ends, so a bar no longer waits for it (#183).
                if (!fallback) {
                    options.onEnd?.()
                    return
                }
                handle = fallback.play(events, { ...options, volume })
                // A fallback that doesn't say when it starts starts now.
                if (!fallback.reportsStart) {
                    options.onScheduled?.()
                    options.onStart?.()
                }
            })
            return {
                stop() {
                    stopped = true
                    handle?.stop()
                },
                setVolume(next) {
                    volume = next
                    handle?.setVolume?.(next)
                }
            }
        },
        destroy() {
            clock.release()
            try {
                api?.destroy()
            } catch {
                // Already gone.
            }
            room?.stop()
            room = null
            host?.remove()
            api = null
            ready = null
            have.clear()
            reading.clear()
            whole = !assets.instruments
        }
    }
}

/** A score file's alphaTex (Guitar Pro 3–8, MusicXML, Capella), for inline imports. */
export function scoreToAlphaTex(alphaTab: AlphaTabModule, bytes: Uint8Array): string {
    const score = alphaTab.importer.ScoreLoader.loadScoreFromBytes(bytes)
    return new alphaTab.exporter.AlphaTexExporter().exportToString(score)
}

const scoreOf = (alphaTab: AlphaTabModule, music: string | Uint8Array) =>
    typeof music === 'string'
        ? alphaTab.importer.ScoreLoader.loadAlphaTex(music)
        : alphaTab.importer.ScoreLoader.loadScoreFromBytes(music)

/** A Guitar Pro 7 file of alphaTex or a score file. */
export function exportGp7(alphaTab: AlphaTabModule, music: string | Uint8Array): Uint8Array {
    return new alphaTab.exporter.Gp7Exporter().export(scoreOf(alphaTab, music))
}

/** A MIDI file of alphaTex or a score file. */
export function exportMidi(alphaTab: AlphaTabModule, music: string | Uint8Array): Uint8Array {
    const score = scoreOf(alphaTab, music)
    const midi = new alphaTab.midi.MidiFile()
    const settings = new alphaTab.Settings()
    new alphaTab.midi.MidiFileGenerator(
        score,
        settings,
        new alphaTab.midi.AlphaSynthMidiFileHandler(midi, true)
    ).generate()
    return midi.toBinary()
}

export { alphaTabFiles, type AlphaTabFiles } from './folder.js'
export { textTabToAlphaTex } from '../convert/text-tab.js'
export { chordSheetToChordPro } from '../convert/chord-sheet.js'
