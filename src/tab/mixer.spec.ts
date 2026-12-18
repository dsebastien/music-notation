/**
 * The track mixer of a tab or a score (#96): one row for each track (its name and instrument in
 * words, Show, Mute, Solo, Play along, the level), the calls it makes to alphaTab, and what it
 * keeps while the player is off.
 */
import { afterEach, describe, expect, it } from 'bun:test'
import { translatorFor } from '../i18n/translate.js'
import { listeners } from '../playback/listeners.fixture.js'
import { instrumentOf, mixerProblems, trackMixer, type TrackMixer } from './mixer.js'
import type * as AT from '@coderline/alphatab'

const made: TrackMixer[] = []
afterEach(() => {
    for (const mixer of made.splice(0)) mixer.destroy()
    document.body.replaceChildren()
})

const emitter = () => {
    const handlers: ((e?: unknown) => void)[] = []
    return {
        on: (h: (e?: unknown) => void) => {
            handlers.push(h)
            return () => handlers.splice(handlers.indexOf(h) >>> 0, 1)
        },
        fire: (e?: unknown) => handlers.slice().forEach((h) => h(e))
    }
}

interface FakeTrack {
    index: number
    name: string
    shortName: string
    isPercussion: boolean
    playbackInfo: {
        program: number
        volume: number
        primaryChannel: number
        secondaryChannel: number
        isMute: boolean
        isSolo: boolean
    }
}

const TRACKS: [string, number, boolean][] = [
    ['Lead guitar', 27, false],
    ['Bass', 33, false],
    ['Drums', 0, true]
]

/** An alphaTab stand-in with the calls the mixer makes, each one written down. */
function standIn(count = 3, shown: number[] | null = null) {
    const calls: unknown[][] = []
    const tracks: FakeTrack[] = TRACKS.slice(0, count).map(([name, program, drums], index) => ({
        index,
        name,
        shortName: name.slice(0, 3),
        isPercussion: drums,
        playbackInfo: {
            program,
            volume: index === 2 ? 12 : 16,
            primaryChannel: drums ? 9 : index * 2,
            secondaryChannel: drums ? 9 : index * 2 + 1,
            isMute: false,
            isSolo: false
        }
    }))
    const indexes = (list: FakeTrack[]) => list.map((t) => t.index)
    const api = {
        score: { tracks },
        tracks: shown ? tracks.filter((t) => shown.includes(t.index)) : tracks.slice(),
        player: null as unknown,
        playerReady: emitter(),
        renderFinished: emitter(),
        changeTrackMute: (list: FakeTrack[], on: boolean) =>
            calls.push(['mute', indexes(list), on]),
        changeTrackSolo: (list: FakeTrack[], on: boolean) =>
            calls.push(['solo', indexes(list), on]),
        changeTrackVolume: (list: FakeTrack[], v: number) =>
            calls.push(['volume', indexes(list), Math.round(v * 1000) / 1000]),
        renderTracks(list: FakeTrack[]) {
            calls.push(['render', indexes(list)])
            api.tracks = list
        }
    }
    return { api, calls, tracks }
}

type Lines = Parameters<typeof trackMixer>[3]
const NO_LINES: Lines = { tracks: null, mute: null, solo: null }

/** A bar on the page with the mixer's button and panel. */
function mixerOn(
    api: ReturnType<typeof standIn>['api'] | Record<string, unknown>,
    lines: Lines = NO_LINES,
    language: 'en' | 'fr' = 'en',
    doc: Document = document
) {
    const bar = doc.createElement('div')
    bar.className = 'mn-play'
    const mixer = trackMixer(doc, api as unknown as AT.AlphaTabApi, translatorFor(language), lines)
    made.push(mixer)
    if (mixer.button) bar.append(mixer.button, mixer.panel!)
    doc.body.appendChild(bar)
    const rows = () => [...(mixer.panel?.querySelectorAll<HTMLElement>('.mn-mixer-row') ?? [])]
    const control = (row: number, cls: string) =>
        rows()[row]!.querySelector<HTMLButtonElement & HTMLInputElement>(`.${cls}`)!
    return { mixer, bar, rows, control }
}

const slide = (input: HTMLInputElement, value: number) => {
    input.value = String(value)
    input.dispatchEvent(new Event('input', { bubbles: true }))
}

/** The player starts: alphaTab made it, then said it is ready (its own volumes come first). */
const start = (api: ReturnType<typeof standIn>['api']) => {
    api.player = {}
    api.playerReady.fire()
}

describe('instrumentOf (#96)', () => {
    const tr = translatorFor('en')
    const fr = translatorFor('fr')
    const track = (program: number, isPercussion = false) => ({
        isPercussion,
        playbackInfo: { program }
    })
    it('names guitars and basses as guitarists say them, other programs by their family', () => {
        expect(instrumentOf(track(25), tr)).toBe('Steel-string guitar')
        expect(instrumentOf(track(27), tr)).toBe('Electric guitar, clean')
        expect(instrumentOf(track(30), tr)).toBe('Electric guitar, distortion')
        expect(instrumentOf(track(33), tr)).toBe('Electric bass, finger')
        expect(instrumentOf(track(37), tr)).toBe('Slap bass')
        expect(instrumentOf(track(0), tr)).toBe('Piano')
        expect(instrumentOf(track(40), tr)).toBe('Strings')
        expect(instrumentOf(track(53), tr)).toBe('Voice')
        expect(instrumentOf(track(0, true), tr)).toBe('Drums')
        expect(instrumentOf(track(29), fr)).toBe('Guitare électrique, crunch')
        expect(instrumentOf(track(34), fr)).toBe('Basse électrique, au médiator')
        expect(instrumentOf(track(0, true), fr)).toBe('Batterie')
    })

    it('names a program it does not know by nothing rather than throw', () => {
        expect(instrumentOf(track(200), tr)).toBe('')
        expect(instrumentOf({}, tr)).toBe('')
    })
})

describe('mixerProblems (#96)', () => {
    it('says which numbers the score does not have, and what to write', () => {
        const tr = translatorFor('en')
        expect(mixerProblems({ tracks: null, mute: [2], solo: [1] }, 3, tr)).toEqual([])
        expect(mixerProblems({ tracks: null, mute: [2, 5], solo: [4] }, 3, tr)).toEqual([
            'mute: this score has tracks 1 to 3, got "5"',
            'solo: this score has tracks 1 to 3, got "4"'
        ])
        expect(
            mixerProblems({ tracks: null, mute: [9], solo: null }, 3, translatorFor('fr'))
        ).toEqual(['mute: cette partition a les pistes 1 à 3, reçu « 9 »'])
    })
})

describe('trackMixer (#96)', () => {
    it('shows no Tracks button for a score of one track, but still knows its track', () => {
        const { api } = standIn(1)
        const { mixer } = mixerOn(api)
        expect(mixer.button).toBeNull()
        expect(mixer.panel).toBeNull()
        expect(mixer.state()).toMatchObject({
            picked: 0,
            tracks: [{ index: 0, name: 'Lead guitar', shown: true, heard: true }]
        })
    })

    it('is a Tracks button with a closed dialog of one row for each track, named in words', () => {
        const { api } = standIn()
        const { mixer, rows } = mixerOn(api)
        const button = mixer.button!
        expect(button.getAttribute('aria-label')).toBe('Tracks')
        expect(button.getAttribute('aria-haspopup')).toBe('dialog')
        expect(button.getAttribute('aria-expanded')).toBe('false')
        expect(mixer.panel!.getAttribute('role')).toBe('dialog')
        expect(mixer.panel!.getAttribute('aria-label')).toBe('Tracks')
        expect(mixer.panel!.hidden).toBe(true)
        expect(rows().map((r) => r.getAttribute('aria-label'))).toEqual([
            'Lead guitar, Electric guitar, clean',
            'Bass, Electric bass, finger',
            'Drums, Drums'
        ])
        expect(rows().every((r) => r.getAttribute('role') === 'group')).toBe(true)
        const first = rows()[0]!
        const names = [...first.querySelectorAll('button, input')].map((b) =>
            b.getAttribute('aria-label')
        )
        expect(names).toEqual([
            'Draw Lead guitar alone',
            'Draw Lead guitar',
            'Mute Lead guitar',
            'Solo Lead guitar',
            'Play along: mute Lead guitar, hear the others',
            'Level of Lead guitar'
        ])
        const level = first.querySelector('input')!
        expect(level.getAttribute('aria-valuetext')).toBe('100 %')
        expect(first.querySelector('.mn-mixer-show')!.getAttribute('aria-pressed')).toBe('true')
        expect(first.querySelector('.mn-mixer-mute')!.getAttribute('aria-pressed')).toBe('false')
        expect(first.querySelector('.mn-mixer-name')!.getAttribute('aria-current')).toBe('true')
    })

    it('opens and closes as the Settings panel does: focus in, Escape, focus back', () => {
        const { api } = standIn()
        const { mixer } = mixerOn(api)
        mixer.button!.click()
        expect(mixer.panel!.hidden).toBe(false)
        expect(mixer.button!.getAttribute('aria-expanded')).toBe('true')
        expect(document.activeElement?.classList.contains('mn-mixer-name')).toBe(true)
        mixer.panel!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
        expect(mixer.panel!.hidden).toBe(true)
        expect(document.activeElement).toBe(mixer.button)
    })

    it('keeps a mute, a solo and a level chosen before the first Play, and applies them as it starts', () => {
        const { api, calls } = standIn()
        const { control, mixer } = mixerOn(api)
        control(1, 'mn-mixer-mute').click()
        control(0, 'mn-mixer-solo').click()
        slide(control(2, 'mn-play-field input'), 40)
        // The player is off: alphaTab would drop these calls (its wrapper has no synthesizer).
        expect(calls).toEqual([])
        expect(mixer.state().tracks.map((t) => [t.muted, t.solo, t.level, t.heard])).toEqual([
            [false, true, 1, true],
            [true, false, 1, false],
            [false, false, 0.4, false]
        ])
        start(api)
        expect(calls).toEqual([
            ['volume', [0], 1],
            ['mute', [0], false],
            ['solo', [0], true],
            ['volume', [1], 1],
            ['mute', [1], true],
            ['solo', [1], false],
            // The track's own volume in the file (12 of 16) times the level.
            ['volume', [2], 0.3],
            ['mute', [2], false],
            ['solo', [2], false]
        ])
        // Every time alphaTab says it is ready again (a sound file added), its own volumes come
        // first: the mixer's are sent again after them.
        calls.length = 0
        api.playerReady.fire()
        expect(calls).toHaveLength(9)
    })

    it('calls alphaTab at once while the player runs, one call per change', () => {
        const { api, calls } = standIn()
        const { control } = mixerOn(api)
        start(api)
        calls.length = 0
        control(1, 'mn-mixer-mute').click()
        expect(calls).toEqual([['mute', [1], true]])
        calls.length = 0
        control(2, 'mn-mixer-solo').click()
        expect(calls).toEqual([['solo', [2], true]])
        calls.length = 0
        slide(control(0, 'mn-play-field input'), 50)
        expect(calls).toEqual([['volume', [0], 0.5]])
    })

    it('mutes as a flag: the level keeps its value through a mute', () => {
        const { api, calls } = standIn()
        const { control, mixer } = mixerOn(api)
        start(api)
        const level = control(0, 'mn-play-field input')
        slide(level, 30)
        calls.length = 0
        control(0, 'mn-mixer-mute').click()
        control(0, 'mn-mixer-mute').click()
        expect(calls).toEqual([
            ['mute', [0], true],
            ['mute', [0], false]
        ])
        expect(level.value).toBe('30')
        expect(mixer.state().tracks[0]!.level).toBe(0.3)
    })

    it('plays along: mutes the track, lets every other one be heard, and a second press gives the mix before back', () => {
        const { api, calls } = standIn()
        const { control, mixer } = mixerOn(api)
        control(2, 'mn-mixer-mute').click()
        control(1, 'mn-mixer-solo').click()
        start(api)
        calls.length = 0
        const along = control(0, 'mn-mixer-along')
        const mix = () => mixer.state().tracks.map((t) => [t.muted, t.solo, t.heard])
        const before = mix()
        expect(along.getAttribute('aria-pressed')).toBe('false')
        expect(along.title).toBe('Play along: mute Lead guitar, hear the others')
        along.click()
        expect(mix()).toEqual([
            [true, false, false],
            [false, false, true],
            [false, false, true]
        ])
        expect(along.getAttribute('aria-pressed')).toBe('true')
        // The title and the name say what the next press does.
        expect(along.title).toBe('Stop playing along: Lead guitar and the others back as before')
        expect(along.getAttribute('aria-label')).toBe(along.title)
        expect(control(0, 'mn-mixer-mute').getAttribute('aria-pressed')).toBe('true')
        expect(control(1, 'mn-mixer-solo').getAttribute('aria-pressed')).toBe('false')
        expect(calls).toContainEqual(['mute', [0], true])
        expect(calls).toContainEqual(['mute', [2], false])
        expect(calls).toContainEqual(['solo', [1], false])
        calls.length = 0
        along.click()
        // The mutes and solos of before are back, and sent.
        expect(mix()).toEqual(before)
        expect(calls).toContainEqual(['mute', [0], false])
        expect(calls).toContainEqual(['mute', [2], true])
        expect(calls).toContainEqual(['solo', [1], true])
        expect(along.getAttribute('aria-pressed')).toBe('false')
        expect(control(2, 'mn-mixer-mute').getAttribute('aria-pressed')).toBe('true')
        expect(control(1, 'mn-mixer-solo').getAttribute('aria-pressed')).toBe('true')
        expect(along.title).toBe('Play along: mute Lead guitar, hear the others')
    })

    it('keeps the mix before Play along from one track to another, and drops it at a change by hand', () => {
        const { api } = standIn()
        const { control, mixer } = mixerOn(api)
        const mix = () => mixer.state().tracks.map((t) => [t.muted, t.solo])
        control(2, 'mn-mixer-solo').click()
        const before = mix()
        // From the guitar's part to the bass's: the second press on the bass gives the first mix.
        control(0, 'mn-mixer-along').click()
        control(1, 'mn-mixer-along').click()
        expect(mix()).toEqual([
            [false, false],
            [true, false],
            [false, false]
        ])
        expect(control(0, 'mn-mixer-along').getAttribute('aria-pressed')).toBe('false')
        control(1, 'mn-mixer-along').click()
        expect(mix()).toEqual(before)
        // A mute by hand in between drops the memory: the press then only gives the track back.
        control(0, 'mn-mixer-along').click()
        control(2, 'mn-mixer-mute').click()
        control(2, 'mn-mixer-mute').click()
        const along = control(0, 'mn-mixer-along')
        expect(along.getAttribute('aria-pressed')).toBe('true')
        expect(along.title).toBe('Stop playing along: hear Lead guitar again')
        along.click()
        expect(mix()).toEqual([
            [false, false],
            [false, false],
            [false, false]
        ])
        expect(along.title).toBe('Play along: mute Lead guitar, hear the others')
        // A solo by hand drops it too.
        along.click()
        control(1, 'mn-mixer-solo').click()
        control(1, 'mn-mixer-solo').click()
        expect(along.title).toBe('Stop playing along: hear Lead guitar again')
        // So does Reset (the bass's Play along keeps a mix with the guitar muted, which Reset
        // drops); a level, Show or a pick keep it.
        control(1, 'mn-mixer-along').click()
        mixer.reset()
        control(0, 'mn-mixer-along').click()
        const level = control(1, 'mn-play-field input')
        level.value = '50'
        level.dispatchEvent(new Event('input', { bubbles: true }))
        control(2, 'mn-mixer-show').click()
        control(1, 'mn-mixer-name').click()
        expect(control(0, 'mn-mixer-along').title).toBe(
            'Stop playing along: Lead guitar and the others back as before'
        )
        control(0, 'mn-mixer-along').click()
        expect(mix()).toEqual([
            [false, false],
            [false, false],
            [false, false]
        ])
    })

    it('draws the tracks shown, keeps one drawn, and a name draws its track alone (the track picked)', () => {
        const { api, calls } = standIn()
        const { control, mixer } = mixerOn(api)
        control(1, 'mn-mixer-show').click()
        expect(calls).toEqual([['render', [0, 2]]])
        expect(mixer.state().tracks.map((t) => t.shown)).toEqual([true, false, true])
        calls.length = 0
        control(2, 'mn-mixer-name').click()
        expect(calls).toEqual([['render', [2]]])
        expect(mixer.state().picked).toBe(2)
        expect(control(2, 'mn-mixer-name').getAttribute('aria-current')).toBe('true')
        expect(control(0, 'mn-mixer-name').hasAttribute('aria-current')).toBe(false)
        // The last track drawn can't be hidden.
        const last = control(2, 'mn-mixer-show')
        expect(last.disabled).toBe(true)
        expect(last.getAttribute('aria-label')).toBe('Draw Drums (one track stays drawn)')
        // A track hidden that was picked gives the pick to the first one drawn.
        control(0, 'mn-mixer-show').click()
        control(2, 'mn-mixer-show').click()
        expect(mixer.state().picked).toBe(0)
        // Showing changes no sound.
        expect(calls.some((c) => c[0] !== 'render')).toBe(false)
    })

    it('tells its listeners each change, for what follows the track picked (#100)', () => {
        const { api } = standIn()
        const { control, mixer } = mixerOn(api)
        const seen: number[] = []
        const off = mixer.onChange((state) => seen.push(state.picked))
        control(1, 'mn-mixer-name').click()
        control(1, 'mn-mixer-mute').click()
        off()
        control(0, 'mn-mixer-name').click()
        expect(seen).toEqual([1, 1])
    })

    it('starts Show from the tracks alphaTab draws, not from the tracks: line (a file draws its first)', () => {
        // A file: block without tracks: — alphaTab draws track 1 only.
        const { api, calls } = standIn(3, [0])
        const { mixer, control } = mixerOn(api)
        expect(mixer.state().tracks.map((t) => t.shown)).toEqual([true, false, false])
        expect(mixer.changed()).toBe(false)
        expect(control(0, 'mn-mixer-show').disabled).toBe(true)
        expect(control(1, 'mn-mixer-show').getAttribute('aria-pressed')).toBe('false')
        // Show on the bass draws the guitar and the bass, never the drums.
        control(1, 'mn-mixer-show').click()
        expect(calls).toEqual([['render', [0, 1]]])
        // Show off the bass draws the guitar alone again.
        control(1, 'mn-mixer-show').click()
        expect(calls.at(-1)).toEqual(['render', [0]])
        // A tracks: line that names a track past the score: what is drawn counts.
        const other = standIn(3, [1])
        const second = mixerOn(other.api, { tracks: [2, 9], mute: null, solo: null })
        expect(second.mixer.state().tracks.map((t) => t.shown)).toEqual([false, true, false])
        expect(second.mixer.state().picked).toBe(1)
    })

    it('keeps Show in step with every drawing, also one it did not ask for', () => {
        const { api } = standIn()
        const { mixer, control } = mixerOn(api)
        const seen: boolean[][] = []
        mixer.onChange((s) => seen.push(s.tracks.map((t) => t.shown)))
        // An app draws the drums alone.
        api.tracks = [api.score.tracks[2]!]
        api.renderFinished.fire()
        expect(mixer.state().tracks.map((t) => t.shown)).toEqual([false, false, true])
        expect(mixer.state().picked).toBe(2)
        expect(control(2, 'mn-mixer-show').getAttribute('aria-pressed')).toBe('true')
        expect(control(0, 'mn-mixer-show').getAttribute('aria-pressed')).toBe('false')
        expect(mixer.changed()).toBe(true)
        expect(seen).toEqual([[false, false, true]])
        // A drawing of the same tracks (a resize, another view) tells nothing.
        api.renderFinished.fire()
        expect(seen).toHaveLength(1)
        mixer.destroy()
        api.tracks = api.score.tracks.slice()
        api.renderFinished.fire()
        expect(seen).toHaveLength(1)
    })

    it('starts from the block: tracks:, mute: and solo:, and the file own mute and solo', () => {
        const { api, calls, tracks } = standIn(3, [1])
        tracks[2]!.playbackInfo.isMute = true
        const { mixer, control } = mixerOn(api, { tracks: [2], mute: [1], solo: [2] })
        expect(mixer.state()).toMatchObject({ picked: 1 })
        expect(mixer.state().tracks.map((t) => [t.shown, t.muted, t.solo])).toEqual([
            [false, true, false],
            [true, false, true],
            [false, true, false]
        ])
        expect(mixer.changed()).toBe(false)
        expect(control(0, 'mn-mixer-mute').getAttribute('aria-pressed')).toBe('true')
        // Nothing drawn again: alphaTab drew the block's own tracks.
        expect(calls).toEqual([])
    })

    it('lets mute win when mute: and solo: name the same track: silent, with no message', () => {
        const { api, calls } = standIn()
        const lines = { tracks: null, mute: [2], solo: [2] }
        const { mixer } = mixerOn(api, lines)
        expect(mixerProblems(lines, 3, translatorFor('en'))).toEqual([])
        // Muted and in solo: not heard; its solo still keeps the others silent.
        expect(mixer.state().tracks.map((t) => [t.muted, t.solo, t.heard])).toEqual([
            [false, false, false],
            [true, true, false],
            [false, false, false]
        ])
        start(api)
        // Both flags reach alphaTab, whose synthesizer silences a muted channel, solo or not.
        expect(calls).toContainEqual(['mute', [1], true])
        expect(calls).toContainEqual(['solo', [1], true])
    })

    it('says in words, not by color alone, that a track is not heard', () => {
        const { api } = standIn()
        const { control, rows } = mixerOn(api)
        const said = () => rows().map((r) => r.getAttribute('aria-label'))
        const shown = () =>
            rows().map((r) => {
                const state = r.querySelector<HTMLElement>('.mn-mixer-state')!
                return state.hidden ? '' : state.textContent
            })
        expect(said()).toEqual([
            'Lead guitar, Electric guitar, clean',
            'Bass, Electric bass, finger',
            'Drums, Drums'
        ])
        expect(shown()).toEqual(['', '', ''])
        control(1, 'mn-mixer-mute').click()
        expect(said()[1]).toBe('Bass, Electric bass, finger, not heard')
        expect(shown()).toEqual(['', 'Not heard', ''])
        control(2, 'mn-mixer-solo').click()
        expect(said()).toEqual([
            'Lead guitar, Electric guitar, clean, not heard',
            'Bass, Electric bass, finger, not heard',
            'Drums, Drums'
        ])
        expect(shown()).toEqual(['Not heard', 'Not heard', ''])
        expect(rows()[0]!.classList.contains('mn-mixer-silent')).toBe(true)
        // In French.
        const fr = mixerOn(standIn().api, { tracks: null, mute: [1], solo: null }, 'fr')
        expect(fr.rows()[0]!.getAttribute('aria-label')).toBe(
            'Lead guitar, Guitare électrique, son clair, inaudible'
        )
        expect(fr.rows()[0]!.querySelector('.mn-mixer-state')!.textContent).toBe('Inaudible')
    })

    it('marks its button while a track differs from the block, and Reset goes back', () => {
        const { api, calls } = standIn()
        const { mixer, control } = mixerOn(api, { tracks: null, mute: [3], solo: null })
        const reset = () => mixer.panel!.querySelector<HTMLButtonElement>('.mn-mixer-reset')!
        expect(mixer.button!.classList.contains('mn-settings-changed')).toBe(false)
        expect(reset().disabled).toBe(true)
        control(1, 'mn-mixer-show').click()
        slide(control(0, 'mn-play-field input'), 20)
        control(2, 'mn-mixer-mute').click()
        expect(mixer.changed()).toBe(true)
        expect(mixer.button!.classList.contains('mn-settings-changed')).toBe(true)
        expect(mixer.button!.getAttribute('aria-label')).toBe(
            "Tracks (some differ from the block's own)"
        )
        expect(reset().disabled).toBe(false)
        start(api)
        calls.length = 0
        reset().click()
        expect(mixer.changed()).toBe(false)
        expect(mixer.button!.classList.contains('mn-settings-changed')).toBe(false)
        expect(control(0, 'mn-play-field input').value).toBe('100')
        expect(control(2, 'mn-mixer-mute').getAttribute('aria-pressed')).toBe('true')
        expect(control(1, 'mn-mixer-show').getAttribute('aria-pressed')).toBe('true')
        expect(calls).toContainEqual(['render', [0, 1, 2]])
        expect(calls).toContainEqual(['mute', [2], true])
        expect(calls).toContainEqual(['volume', [0], 1])
    })

    it('fails soft when alphaTab has another shape: no throw, the state still follows', () => {
        const bare = { score: standIn().api.score, tracks: [], player: {} }
        const { mixer, control } = mixerOn(bare)
        // No renderTracks: no Show buttons and no name to pick (nothing can be drawn again).
        expect(control(0, 'mn-mixer-show')).toBeNull()
        expect(() => control(0, 'mn-mixer-mute').click()).not.toThrow()
        expect(mixer.state().tracks[0]!.muted).toBe(true)
        const throwing = standIn().api
        const boom = () => {
            throw new Error('another alphaTab')
        }
        Object.assign(throwing, {
            changeTrackMute: boom,
            changeTrackSolo: boom,
            changeTrackVolume: boom,
            renderTracks: boom,
            player: {}
        })
        const other = mixerOn(throwing)
        expect(() => other.control(0, 'mn-mixer-mute').click()).not.toThrow()
        expect(() => other.control(1, 'mn-mixer-show').click()).not.toThrow()
        expect(() => throwing.playerReady.fire()).not.toThrow()
        // No score, or a score with no track: no mixer controls, and no throw.
        expect(mixerOn({ score: null }).mixer.button).toBeNull()
        expect(mixerOn({}).mixer.state()).toEqual({ tracks: [], picked: -1 })
    })

    it('writes every text in French', () => {
        const { api } = standIn()
        const { mixer, rows } = mixerOn(api, NO_LINES, 'fr')
        expect(mixer.button!.getAttribute('aria-label')).toBe('Pistes')
        const names = [...rows()[1]!.querySelectorAll('button, input')].map((b) =>
            b.getAttribute('aria-label')
        )
        expect(names).toEqual([
            'Afficher Bass seule',
            'Afficher Bass',
            'Couper le son de Bass',
            'Bass en solo',
            'Jouer par-dessus : couper Bass, entendre le reste du groupe',
            'Volume de Bass'
        ])
        expect(rows()[2]!.getAttribute('aria-label')).toBe('Drums, Batterie')
        expect(mixer.panel!.querySelector('.mn-mixer-reset')!.textContent).toBe('Réinitialiser')
        const along = rows()[1]!.querySelector<HTMLButtonElement>('.mn-mixer-along')!
        along.click()
        expect(along.getAttribute('aria-label')).toBe(
            'Arrêter de jouer par-dessus : Bass et le reste du groupe comme avant'
        )
    })

    it('works in the document it is drawn in, and stops listening once closed or destroyed', () => {
        const other = document.implementation.createHTMLDocument('popout')
        const live = listeners(other)
        try {
            const { api } = standIn()
            const { mixer } = mixerOn(api, NO_LINES, 'en', other)
            expect(mixer.button!.ownerDocument).toBe(other)
            mixer.button!.click()
            expect(mixer.panel!.hidden).toBe(false)
            expect(live.now()).toContain('document pointerdown capture')
            // A press outside, in its own document, closes it.
            other.body.dispatchEvent(new Event('pointerdown', { bubbles: true }))
            expect(mixer.panel!.hidden).toBe(true)
            expect(live.now()).toEqual([])
            mixer.button!.click()
            mixer.destroy()
            expect(live.now()).toEqual([])
        } finally {
            live.stop()
        }
    })
})
