/**
 * The track mixer of a tab or a score (#96): a Tracks button on the player bar, when the score has
 * more than one track, opens a panel with one row for each track: its name and its instrument in
 * words, Show (drawn or not), Mute, Solo, Play along (this track muted, every other one heard)
 * and its level. A click on a name draws that track alone: it is the track picked, which what
 * follows one track reads (a fretboard that follows the music, #100).
 *
 * What alphaTab 1.9.0 gives (read in its source): `changeTrackMute`, `changeTrackSolo` and
 * `changeTrackVolume` set the track's two MIDI channels in the synthesizer; mute and solo are
 * flags, apart from the level, so a level keeps its value through a mute. Its player wrapper
 * drops these calls while the player is off (before the first Play), so the mixer keeps its
 * state and sends it all when alphaTab says its player is ready (`playerReady`), and again each
 * time it says so (each sound file loaded): alphaTab sets every drawn track's level to its own
 * volume in the file at that moment, just before the mixer's listener runs. The level sent is that
 * file volume times the mixer's level, for every track, drawn or not. `renderTracks` with tracks
 * of the same score draws again without a new MIDI: the sounds and the position stay.
 *
 * The panel is the shared part of the Settings panel (`barPanel`): the same open and close
 * handling, its own document only, and only while open.
 */
import type * as AT from '@coderline/alphatab'
import { html } from '../render/dom.js'
import type { Translator } from '../i18n/translate.js'
import { iconButton, pressedButton, showPressed, valueSlider } from '../playback/bar-parts.js'
import { barPanel } from '../playback/settings-panel.js'

/** One track as the mixer has it (a copy: changing it changes nothing). */
export interface MixerTrack {
    /** The track's place in the score, from 0 (alphaTab's `track.index`). */
    index: number
    name: string
    /** Its instrument in words, in the block's language ("" when unknown). */
    instrument: string
    percussion: boolean
    /** Drawn in the score. */
    shown: boolean
    muted: boolean
    solo: boolean
    /** 0 to 1: a factor of the track's own volume in the file (1 by default). */
    level: number
    /** Heard: not muted, and solo or no track is solo. */
    heard: boolean
}

/** The mixer's state: what an app reads (`TabResult.mixer()`). */
export interface MixerState {
    tracks: MixerTrack[]
    /** The track picked (a click on its name), else the first one drawn; -1 without a track. */
    picked: number
}

/** The block's lines for the start, as written (track numbers from 1); null without the line. */
export interface MixerLines {
    tracks: readonly number[] | null
    mute: readonly number[] | null
    solo: readonly number[] | null
}

export interface TrackMixer {
    /** The Tracks button and its panel, for the bar; null for a score of one track. */
    button: HTMLButtonElement | null
    panel: HTMLElement | null
    state(): MixerState
    /** Whether a track differs from the block's own (the button's mark, Reset). */
    changed(): boolean
    /** Back to the block's own tracks. */
    reset(): void
    /** Hears each change (the state after it); gives back what stops it. */
    onChange(listener: (state: MixerState) => void): () => void
    close(focusBack?: boolean): void
    destroy(): void
}

/** What the mixer reads of an alphaTab track. */
interface TrackView {
    index: number
    name?: string
    shortName?: string
    isPercussion?: boolean
    playbackInfo?: { program?: number; volume?: number; isMute?: boolean; isSolo?: boolean }
}

/** General MIDI families (eight programs each), by their first program / 8. */
const FAMILIES = [
    'piano',
    'chromatic',
    'organ',
    'guitar',
    'bass',
    'strings',
    'ensemble',
    'brass',
    'reed',
    'pipe',
    'lead',
    'pad',
    'effects',
    'ethnic',
    'percussive',
    'sound'
] as const
/** Guitars (programs 24 to 31) and basses (32 to 39) by name: what guitarists tell apart. */
const GUITARS = [
    'nylon',
    'steel',
    'jazz',
    'clean',
    'muted',
    'overdrive',
    'distortion',
    'harmonics'
] as const
const BASSES = [
    'acousticBass',
    'fingerBass',
    'pickBass',
    'fretless',
    'slap',
    'slap',
    'synthBass',
    'synthBass'
] as const
/** Choir, voice and synth voice (programs 52 to 54). */
const VOICES = [52, 53, 54]

type InstrumentKey = `tab.instrument.${
    | (typeof FAMILIES)[number]
    | (typeof GUITARS)[number]
    | (typeof BASSES)[number]
    | 'drums'
    | 'voice'}`

/** A track's instrument in words: drums, a guitar or a bass by name, else its family. */
export function instrumentOf(
    track: { isPercussion?: boolean; playbackInfo?: { program?: number } },
    tr: Translator
): string {
    if (track.isPercussion) return tr('tab.instrument.drums')
    const program = track.playbackInfo?.program
    if (typeof program !== 'number' || !Number.isInteger(program) || program < 0 || program > 127)
        return ''
    let key: InstrumentKey
    if (program >= 24 && program < 32) key = `tab.instrument.${GUITARS[program - 24]!}`
    else if (program >= 32 && program < 40) key = `tab.instrument.${BASSES[program - 32]!}`
    else if (VOICES.includes(program)) key = 'tab.instrument.voice'
    else key = `tab.instrument.${FAMILIES[Math.floor(program / 8)]!}`
    return tr(key)
}

/**
 * The numbers of the `mute:` and `solo:` lines the score doesn't have, as messages that say what
 * to write. The score is drawn all the same; those numbers are left out.
 */
export function mixerProblems(lines: MixerLines, count: number, tr: Translator): string[] {
    const out: string[] = []
    for (const key of ['mute', 'solo'] as const)
        for (const n of lines[key] ?? [])
            if (n > count) out.push(tr('tab.source.trackRange', { key, count, value: String(n) }))
    return out
}

/** Runs one of alphaTab's calls; another alphaTab (a missing or throwing call) changes nothing. */
function attempt(run: () => void): void {
    try {
        run()
    } catch {
        // Another alphaTab: the mixer's state stays, the sound doesn't follow.
    }
}

/** The level a slider shows, in percent. */
const percent = (level: number) => Math.round(level * 100)

/**
 * The track mixer of `api`'s score, in `doc`, with the texts of `tr` (the block's language), from
 * the block's `lines`. Made once the score is drawn.
 */
export function trackMixer(
    doc: Document,
    api: AT.AlphaTabApi,
    tr: Translator,
    lines: MixerLines
): TrackMixer {
    // Parts may be missing from another alphaTab or a stand-in.
    const at = api as Partial<AT.AlphaTabApi>
    let all: TrackView[]
    try {
        all = [...((at.score?.tracks ?? []) as TrackView[])]
    } catch {
        all = []
    }
    const count = all.length
    const tracks = all.map((track, i) => {
        const index = typeof track.index === 'number' ? track.index : i
        const name =
            (track.name ?? '').trim() ||
            (track.shortName ?? '').trim() ||
            tr('tab.mixer.track', { n: index + 1 })
        return { track, index, name, instrument: instrumentOf(track, tr) }
    })
    const has = (list: readonly number[] | null, i: number) => Boolean(list?.includes(i + 1))
    /**
     * The tracks alphaTab draws now (`api.tracks`), one flag a track; null when it says none. Not
     * the block's `tracks:` line: a `file:` block without one draws its first track only, and a
     * number past the score's tracks draws nothing.
     */
    const drawnNow = (): boolean[] | null => {
        try {
            const list: unknown = at.tracks
            if (!Array.isArray(list)) return null
            const views = list as readonly (TrackView | null | undefined)[]
            const drawn = new Set(views.map((t) => t?.index))
            const flags = tracks.map((t) => drawn.has(t.index))
            return flags.some(Boolean) ? flags : null
        } catch {
            return null
        }
    }
    /**
     * The block's own state: what alphaTab drew first (else the `tracks:` line, else all), its
     * lines and what the file says for the sound, else all heard.
     */
    const shownLine = lines.tracks?.filter((n) => n >= 1 && n <= count) ?? []
    const drawnFirst = drawnNow()
    const own = tracks.map((t, i) => ({
        shown: drawnFirst ? drawnFirst[i]! : shownLine.length ? has(shownLine, i) : true,
        muted: has(lines.mute, i) || Boolean(t.track.playbackInfo?.isMute),
        solo: has(lines.solo, i) || Boolean(t.track.playbackInfo?.isSolo),
        level: 1
    }))
    const now = own.map((o) => ({ ...o }))
    let picked = now.findIndex((t) => t.shown)

    const anySolo = () => now.some((t) => t.solo)
    const heard = (i: number) => !now[i]!.muted && (!anySolo() || now[i]!.solo)
    const state = (): MixerState => ({
        tracks: tracks.map((t, i) => ({
            index: t.index,
            name: t.name,
            instrument: t.instrument,
            percussion: Boolean(t.track.isPercussion),
            ...now[i]!,
            heard: heard(i)
        })),
        picked
    })
    const changed = () =>
        now.some(
            (t, i) =>
                t.shown !== own[i]!.shown ||
                t.muted !== own[i]!.muted ||
                t.solo !== own[i]!.solo ||
                t.level !== own[i]!.level
        )

    // To alphaTab: only while its player runs (else its wrapper drops the call); all at once
    // when it says it is ready.
    const running = () => {
        try {
            return Boolean(at.player)
        } catch {
            return false
        }
    }
    const fileVolume = (i: number) => {
        const v = tracks[i]!.track.playbackInfo?.volume
        return typeof v === 'number' && Number.isFinite(v) ? Math.min(1, Math.max(0, v / 16)) : 1
    }
    const sendMute = (i: number) =>
        attempt(() => api.changeTrackMute([tracks[i]!.track as AT.model.Track], now[i]!.muted))
    const sendSolo = (i: number) =>
        attempt(() => api.changeTrackSolo([tracks[i]!.track as AT.model.Track], now[i]!.solo))
    const sendLevel = (i: number) =>
        attempt(() =>
            api.changeTrackVolume(
                [tracks[i]!.track as AT.model.Track],
                fileVolume(i) * now[i]!.level
            )
        )
    const sendAll = () => {
        for (let i = 0; i < count; i++) {
            sendLevel(i)
            sendMute(i)
            sendSolo(i)
        }
    }
    let unready = (): void => {}
    try {
        const off = at.playerReady?.on(sendAll)
        if (typeof off === 'function') unready = off
    } catch {
        // No event: a player that never says it is ready gets nothing.
    }
    const canDraw = typeof at.renderTracks === 'function'
    /** Draws the tracks shown, in the score's order. */
    const draw = () =>
        attempt(() =>
            api.renderTracks(
                tracks.filter((_, i) => now[i]!.shown).map((t) => t.track as AT.model.Track)
            )
        )

    const listeners = new Set<(state: MixerState) => void>()
    let show = () => {}
    const changedNow = () => {
        show()
        const s = state()
        for (const listener of listeners) listener(s)
    }
    // Each drawing: Show follows what alphaTab drew (an app's `renderTracks`, or another draw).
    let undrawn = (): void => {}
    try {
        const off = at.renderFinished?.on(() => {
            const drawn = drawnNow()
            if (!drawn || drawn.every((on, i) => on === now[i]!.shown)) return
            drawn.forEach((on, i) => (now[i]!.shown = on))
            if (!now[picked]?.shown) picked = now.findIndex((t) => t.shown)
            changedNow()
        })
        if (typeof off === 'function') undrawn = off
    } catch {
        // No event: Show follows the mixer's own draws only.
    }

    // Changes, each made by a control or by Reset.
    const setShown = (i: number, on: boolean) => {
        if (now[i]!.shown === on) return
        if (!on && now.filter((t) => t.shown).length <= 1) return
        now[i]!.shown = on
        if (!now[picked]?.shown) picked = now.findIndex((t) => t.shown)
        draw()
        changedNow()
    }
    const pick = (i: number) => {
        const alone = now.every((t, j) => t.shown === (j === i))
        picked = i
        if (!alone) {
            now.forEach((t, j) => (t.shown = j === i))
            draw()
        }
        changedNow()
    }
    const setMute = (i: number, on: boolean, quiet = false) => {
        if (now[i]!.muted === on) return
        now[i]!.muted = on
        if (running()) sendMute(i)
        if (!quiet) changedNow()
    }
    const setSolo = (i: number, on: boolean, quiet = false) => {
        if (now[i]!.solo === on) return
        now[i]!.solo = on
        if (running()) sendSolo(i)
        if (!quiet) changedNow()
    }
    const setLevel = (i: number, level: number, quiet = false) => {
        const value = Number.isFinite(level) ? Math.min(1, Math.max(0, level)) : 1
        if (now[i]!.level === value) return
        now[i]!.level = value
        if (running()) sendLevel(i)
        if (!quiet) changedNow()
    }
    /** Play along: this track alone muted, no solo, so every other one is heard. */
    const along = (i: number) => now.every((t, j) => t.muted === (j === i) && !t.solo)
    /**
     * The mix (each track's mute and solo) before Play along, which its second press gives back;
     * kept from one track's Play along to another's, dropped by a mute or a solo by hand and by
     * Reset (then the second press only unmutes the track).
     */
    let before: { muted: boolean; solo: boolean }[] | null = null
    const playAlong = (i: number) => {
        if (along(i)) {
            const mix = before
            before = null
            if (mix)
                mix.forEach((m, j) => {
                    setMute(j, m.muted, true)
                    setSolo(j, m.solo, true)
                })
            else setMute(i, false, true)
        } else {
            before ??= now.map((t) => ({ muted: t.muted, solo: t.solo }))
            now.forEach((_, j) => {
                setMute(j, j === i, true)
                setSolo(j, false, true)
            })
        }
        changedNow()
    }
    const reset = () => {
        before = null
        const drawn = now.some((t, i) => t.shown !== own[i]!.shown)
        now.forEach((_, i) => {
            setMute(i, own[i]!.muted, true)
            setSolo(i, own[i]!.solo, true)
            setLevel(i, own[i]!.level, true)
            now[i]!.shown = own[i]!.shown
        })
        picked = now.findIndex((t) => t.shown)
        if (drawn) draw()
        changedNow()
    }

    let close: (focusBack?: boolean) => void = () => {}
    let button: HTMLButtonElement | null = null
    let panel: HTMLElement | null = null
    if (count > 1) {
        const label = tr('tab.mixer.tracks')
        button = iconButton(doc, 'mn-tab-tracks', label, 'tracks')
        panel = html(doc, 'div', 'mn-settings-panel mn-mixer-panel')
        const rows = html(doc, 'div', 'mn-mixer-rows')
        const footer = html(doc, 'div', 'mn-settings-footer')
        const resetButton = html(doc, 'button', 'mn-settings-reset mn-mixer-reset')
        resetButton.type = 'button'
        resetButton.textContent = tr('playback.settings.reset')
        resetButton.title = tr('tab.mixer.resetTitle')
        footer.appendChild(resetButton)
        panel.append(rows, footer)
        const shows = tracks.map((t, i) => {
            const row = html(doc, 'div', 'mn-mixer-row')
            row.setAttribute('role', 'group')
            const rowLabel = t.instrument
                ? tr('tab.mixer.row', { name: t.name, instrument: t.instrument })
                : t.name
            row.setAttribute('aria-label', rowLabel)
            const head = html(doc, 'div', 'mn-mixer-head')
            const name = html(doc, 'button', 'mn-mixer-name')
            name.type = 'button'
            // "Not heard" in words under the name, not by the dimming alone; the row's name says
            // it to a screen reader (the button's own name is what it does).
            const silent = html(doc, 'span', 'mn-mixer-state', tr('tab.mixer.notHeard'))
            silent.hidden = true
            const detail = html(doc, 'span', 'mn-mixer-detail')
            detail.append(html(doc, 'span', 'mn-mixer-instrument', t.instrument), silent)
            name.append(html(doc, 'span', 'mn-mixer-track', t.name), detail)
            const pickLabel = tr('tab.mixer.pick', { name: t.name })
            name.title = pickLabel
            name.setAttribute('aria-label', pickLabel)
            // No drawing again without alphaTab's call: the name is a label then.
            name.disabled = !canDraw
            name.addEventListener('click', () => pick(i))
            const showButton = canDraw
                ? pressedButton(
                      doc,
                      'mn-mixer-show',
                      tr('tab.mixer.show', { name: t.name }),
                      'eye',
                      now[i]!.shown,
                      (on) => setShown(i, on)
                  )
                : null
            const mute = pressedButton(
                doc,
                'mn-mixer-mute',
                tr('tab.mixer.mute', { name: t.name }),
                'mute',
                now[i]!.muted,
                (on) => {
                    before = null
                    setMute(i, on)
                }
            )
            const solo = pressedButton(
                doc,
                'mn-mixer-solo',
                tr('tab.mixer.solo', { name: t.name }),
                'solo',
                now[i]!.solo,
                (on) => {
                    before = null
                    setSolo(i, on)
                }
            )
            const playAlongButton = iconButton(
                doc,
                'mn-mixer-along',
                tr('tab.mixer.along', { name: t.name }),
                'along'
            )
            playAlongButton.addEventListener('click', () => playAlong(i))
            const level = valueSlider(
                doc,
                tr('tab.mixer.level', { name: t.name }),
                '%',
                0,
                100,
                percent(now[i]!.level),
                (n) => setLevel(i, n / 100)
            )
            level.field.classList.add('mn-mixer-level')
            const buttons = html(doc, 'span', 'mn-mixer-buttons')
            buttons.append(...(showButton ? [showButton] : []), mute, solo, playAlongButton)
            head.append(name, buttons)
            row.append(head, level.field)
            rows.appendChild(row)
            return () => {
                const t = now[i]!
                if (i === picked) name.setAttribute('aria-current', 'true')
                else name.removeAttribute('aria-current')
                if (showButton) {
                    showPressed(showButton, t.shown)
                    const last = t.shown && now.filter((x) => x.shown).length <= 1
                    showButton.disabled = last
                    const showLabel = tr(last ? 'tab.mixer.showLast' : 'tab.mixer.show', {
                        name: tracks[i]!.name
                    })
                    showButton.title = showLabel
                    showButton.setAttribute('aria-label', showLabel)
                }
                showPressed(mute, t.muted)
                showPressed(solo, t.solo)
                // Pressed while it holds; the name says what the next press does.
                const alongNow = along(i)
                showPressed(playAlongButton, alongNow)
                const alongLabel = tr(
                    !alongNow
                        ? 'tab.mixer.along'
                        : before
                          ? 'tab.mixer.alongBack'
                          : 'tab.mixer.alongOff',
                    { name: tracks[i]!.name }
                )
                playAlongButton.title = alongLabel
                playAlongButton.setAttribute('aria-label', alongLabel)
                level.show(percent(t.level))
                const notHeard = !heard(i)
                row.classList.toggle('mn-mixer-silent', notHeard)
                silent.hidden = !notHeard
                row.setAttribute(
                    'aria-label',
                    notHeard ? tr('tab.mixer.rowNotHeard', { row: rowLabel }) : rowLabel
                )
            }
        })
        const mark = button
        const resetOf = resetButton
        show = () => {
            for (const s of shows) s()
            const differs = changed()
            mark.classList.toggle('mn-settings-changed', differs)
            const name = differs ? tr('tab.mixer.changed') : label
            mark.title = name
            mark.setAttribute('aria-label', name)
            resetOf.disabled = !differs
        }
        const opened = barPanel(doc, button, panel, label, show)
        close = opened.close
        resetButton.addEventListener('click', () => {
            reset()
            // Reset is disabled now: the focus goes to the first row.
            if (opened.isOpen()) opened.focusables()[0]?.focus({ preventScroll: true })
        })
        show()
    }

    return {
        button,
        panel,
        state,
        changed,
        reset,
        onChange(listener) {
            listeners.add(listener)
            return () => listeners.delete(listener)
        },
        close: (focusBack) => close(focusBack),
        destroy() {
            close(false)
            unready()
            undrawn()
            listeners.clear()
        }
    }
}
