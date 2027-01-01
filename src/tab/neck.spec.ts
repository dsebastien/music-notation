/**
 * The neck that follows a tab (#100): which track it follows, what it draws for it, what each note
 * lights, and the follower fed with alphaTab's own score and tick lookup and fake player events
 * (position, state), with a fake output latency.
 */
import { afterEach, describe, expect, it } from 'bun:test'
import { HEAVY_TIMEOUT } from '../test-setup.js'
import * as alphaTab from '@coderline/alphatab'
import { translatorFor } from '../i18n/translate.js'
import { settingsPanel } from '../playback/settings-panel.js'
import {
    followedTrack,
    fretsOf,
    keysOf,
    kindOfTrack,
    latencyOf,
    litOf,
    neckNaming,
    neckTrackOf,
    ringOf,
    tabNeck,
    type NeckOptions,
    type TabNeck
} from './neck.js'
import type { MixerState } from './mixer.js'
import { renderFretboard } from '../fretboard/fretboard.js'
import { renderKeyboard } from '../keyboard/keyboard.js'
import { emptyNoteSet } from '../theory/note-set.js'
import { NAMINGS, withNaming } from '../theory/naming.js'
import { drawShown } from '../theory/shown.js'

/** alphaTab's score of an alphaTex, and its tick lookup: what its API makes as the score loads. */
function scoreOf(tex: string) {
    const score = alphaTab.importer.ScoreLoader.loadAlphaTex(tex)
    const midi = new alphaTab.midi.MidiFile()
    const handler = new alphaTab.midi.AlphaSynthMidiFileHandler(midi)
    const generator = new alphaTab.midi.MidiFileGenerator(score, new alphaTab.Settings(), handler)
    generator.generate()
    return { score, lookup: generator.tickLookup }
}

const emitter = <T = unknown>() => {
    const handlers: ((e: T) => void)[] = []
    return {
        handlers,
        on: (h: (e: T) => void) => {
            handlers.push(h)
            return () => {
                const i = handlers.indexOf(h)
                if (i >= 0) handlers.splice(i, 1)
            }
        },
        fire: (e: T) => handlers.slice().forEach((h) => h(e))
    }
}

const PLAYING = Number(alphaTab.synth.PlayerState.Playing)
const PAUSED = Number(alphaTab.synth.PlayerState.Paused)

/** An alphaTab stand-in: the score, its lookup, the player's events and its output's latency. */
function standIn(tex: string, drawn: number[] | null = null) {
    const { score, lookup } = scoreOf(tex)
    const api = {
        score,
        tracks: drawn ? score.tracks.filter((t) => drawn.includes(t.index)) : score.tracks,
        tickCache: lookup as alphaTab.midi.MidiTickLookup | null,
        player: null as unknown,
        playerState: 0,
        tickPosition: 0,
        playerPositionChanged: emitter<{ currentTick: number; isSeek: boolean }>(),
        playerStateChanged: emitter<{ state: number; stopped: boolean }>()
    }
    /** The player starts, with an output latency (seconds). */
    const start = (latency = 0) => {
        api.player = { output: { context: { outputLatency: latency, currentTime: 0 } } }
    }
    const position = (tick: number, isSeek = false) => {
        api.tickPosition = tick
        api.playerPositionChanged.fire({ currentTick: tick, isSeek })
    }
    const state = (s: number) => {
        api.playerState = s
        api.playerStateChanged.fire({ state: s, stopped: false })
    }
    return { api, score, start, position, state }
}

const made: TabNeck[] = []
afterEach(() => {
    for (const neck of made.splice(0)) neck.destroy()
    document.body.replaceChildren()
})

function neckOn(
    stand: ReturnType<typeof standIn>,
    options: Partial<NeckOptions> = {},
    picked: () => MixerState | null = () => null
) {
    const neck = tabNeck(document, stand.api as unknown as alphaTab.AlphaTabApi, alphaTab, {
        tr: translatorFor(options.language ?? 'en'),
        language: 'en',
        naming: 'letters',
        hand: 'right',
        first: null,
        mixer: picked,
        ...options
    })
    made.push(neck)
    document.body.append(neck.el, ...(neck.button ? [neck.button] : []))
    /** The marks lit in a style: `string:fret` cells, `x:string` dead marks, or keys. */
    const lit = (cls = 'mn-live-now') =>
        [...neck.el.querySelectorAll(`.${cls}`)]
            .map((el) =>
                el.hasAttribute('data-midi')
                    ? el.getAttribute('data-midi')!
                    : el.classList.contains('mn-live-dead')
                      ? `x:${el.getAttribute('data-mn-string')}`
                      : `${el.getAttribute('data-mn-string')}:${el.getAttribute('data-mn-fret')}`
            )
            .sort()
    return { neck, lit }
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))

/** Quarter notes at 960 ticks: bar 1 holds ticks 0 to 3840. */
const Q = 960

const GUITAR = '\\tempo 120\n.\n:4 3.6 2.5 (0.3 1.2) r | :4 5.1 -.1 7.2 7.2'

describe('what the neck draws for a track (#100)', () => {
    const MULTI = [
        '\\tempo 120',
        '.',
        '\\track "Guitar"',
        ':4 0.6 3.6 5.5 12.1',
        '\\track "Bass"',
        '\\tuning (G2 D2 A1 E1)',
        '\\instrument 33',
        ':4 0.4 3.4 5.3 7.3',
        '\\track "Seven"',
        '\\tuning (E4 B3 G3 D3 A2 E2 B1)',
        '\\capo 2',
        ':2 0.7 3.1',
        '\\track "Drop D"',
        '\\tuning (E4 B3 G3 D3 A2 D2)',
        ':1 0.6',
        '\\track "Piano"',
        '\\instrument 0',
        '\\staff {score}',
        ':4 C4 E4 G4 (C3 E3 G3 C5)',
        '\\track "Drums"',
        '\\instrument percussion',
        '\\articulation defaults',
        ':4 (HiHatClosed KickHit) (HiHatClosed SnareHit) (HiHatClosed KickHit) (HiHatClosed SnareHit)'
    ].join('\n')

    it('gives a fretboard to strings, a keyboard to a track without them, and nothing to drums', () => {
        const { score } = scoreOf(MULTI)
        const kinds = score.tracks.map((t) => kindOfTrack(t as never)?.kind ?? null)
        expect(kinds).toEqual([
            'fretboard',
            'fretboard',
            'fretboard',
            'fretboard',
            'keyboard',
            null
        ])
    })

    it('reads the tuning lowest first, the capo, and the frets up to the highest played', () => {
        const { score } = scoreOf(MULTI)
        const [guitar, bass, seven, dropD, piano] = score.tracks.map((t) => neckTrackOf(t as never))
        expect(guitar).toMatchObject({ tuning: [40, 45, 50, 55, 59, 64], capo: 0, frets: 12 })
        expect(bass).toMatchObject({ tuning: [28, 33, 38, 43], frets: 7 })
        expect(seven).toMatchObject({ tuning: [35, 40, 45, 50, 55, 59, 64], capo: 2, frets: 5 })
        expect(dropD!.tuning[0]).toBe(38)
        expect(piano).toMatchObject({ kind: 'keyboard', staff: null, keys: [48, 83] })
    })

    it('shows at least 5 frets, up to the highest played (36 at most), and whole octaves of keys', () => {
        expect([0, 3, 5, 12, 24, 27, 36, 40].map(fretsOf)).toEqual([5, 5, 5, 12, 24, 27, 36, 36])
        expect(keysOf(62, 70)).toEqual([60, 71])
        expect(keysOf(Infinity, -Infinity)).toEqual([60, 71])
    })

    it(
        'draws and lights a note above fret 24 where it is (fret 27)',
        async () => {
            const stand = standIn('\\tempo 120\n.\n:4 12.1 27.1 24.2 r')
            expect(neckTrackOf(stand.score.tracks[0] as never)!.frets).toBe(27)
            const { neck, lit } = neckOn(stand)
            neck.show(true)
            expect(neck.el.querySelectorAll('.mn-live-cell[data-mn-string="1"]').length).toBe(28)
            stand.start(0.005)
            stand.state(PLAYING)
            stand.position(Q + 5)
            await wait(30)
            expect(lit()).toEqual(['1:27'])
        },
        HEAVY_TIMEOUT
    )

    // The neck's light naming (the tab bundle has no tonal) draws the same as the library's.
    const draws: [string, () => SVGElement][] = []
    for (const preferFlats of [false, true]) {
        const set = { ...emptyNoteSet('Lead guitar'), preferFlats }
        for (const hand of ['right', 'left'] as const)
            for (const [tuning, capo] of [
                [[40, 45, 50, 55, 59, 64], 0],
                [[35, 40, 45, 50, 55, 59, 64], 2],
                [[28, 33, 38, 43], 0]
            ] as const)
                draws.push([
                    `fretboard ${preferFlats} ${hand} ${tuning.length} ${capo}`,
                    () =>
                        renderFretboard(document, set, {
                            tuning: [...tuning],
                            capo,
                            frets: [0, 24],
                            hand,
                            live: true
                        })
                ])
        draws.push([
            `keyboard ${preferFlats}`,
            () => renderKeyboard(document, set, { range: [21, 108], live: true })
        ])
    }
    const print = (el: SVGElement) =>
        el.outerHTML.replace(/mn-name-[a-z0-9]+-\d+/g, 'ID').replace(/id="[^"]*"/g, 'id=""')

    for (const naming of NAMINGS)
        it.each(draws)(
            `names its notes in ${naming} as withNaming does, without the chord reading: %s`,
            (name, draw) => {
                const library = print(withNaming(naming, draw))
                const neck = print(drawShown(neckNaming(naming), draw))
                expect(`${naming} ${name} ${neck === library}`).toBe(`${naming} ${name} true`)
                // Not the same for want of names: solfège and German write them otherwise.
                if (naming !== 'letters') expect(neck).not.toBe(print(draw()))
            },
            HEAVY_TIMEOUT
        )

    it("follows the mixer's track picked, else the first drawn with strings, else one with keys", () => {
        const { score } = scoreOf(MULTI)
        const tracks = score.tracks as never[]
        // Picked: the bass, drawn or not.
        expect(followedTrack(tracks, [0], 1)).toBe(1)
        // Drums picked (or nothing): the first drawn track with strings.
        expect(followedTrack(tracks, [5, 4, 2], 5)).toBe(2)
        expect(followedTrack(tracks, [5, 4], -1)).toBe(4)
        expect(followedTrack(tracks, [5], 5)).toBe(0)
        expect(followedTrack([scoreOf(MULTI).score.tracks[5]] as never[], [5], 5)).toBe(-1)
    })
})

describe('what a note lights (#100)', () => {
    const notes = (tex: string) => {
        const { score } = scoreOf(tex)
        const track = neckTrackOf(score.tracks[0] as never)!
        const beats = score.tracks[0]!.staves[0]!.bars.flatMap((b) => b.voices[0]!.beats)
        return { track, beats }
    }

    it("puts alphaTab's lowest string (1) on the library's highest number, at its fret", () => {
        const { track, beats } = notes(':4 3.6 (0.1 2.2) r')
        expect(litOf(beats[0]!.notes[0] as never, track)!.key).toBe('6:3')
        expect(beats[1]!.notes.map((n) => litOf(n as never, track)!.key).sort()).toEqual([
            '1:0',
            '2:2'
        ])
        expect(beats[2]!.notes).toHaveLength(0)
    })

    it('marks a dead note on its string, a harmonic, the finger, and no new attack on a tie', () => {
        const { track, beats } = notes(':4 x.2 12.3{nh} 3.5{lf 3} -.5')
        expect(litOf(beats[0]!.notes[0] as never, track)).toMatchObject({ key: 'x:2', finger: '' })
        expect(litOf(beats[1]!.notes[0] as never, track)).toMatchObject({
            key: '3:12',
            harmonic: true
        })
        expect(litOf(beats[2]!.notes[0] as never, track)).toMatchObject({
            key: '5:3',
            finger: '2',
            attack: true
        })
        expect(litOf(beats[3]!.notes[0] as never, track)).toMatchObject({
            key: '5:3',
            attack: false
        })
    })

    it('rings a let-ring note as alphaTab sounds it: to the next note on its string or a rest', () => {
        const { beats } = notes(':4 5.2{lr} 7.1 7.2 r | :4 5.2{lr} 7.3 7.4 0.1 | :4 1.1')
        // On to the next note on string 2 (beat 3): two beats.
        expect(ringOf(beats[0]!.notes[0] as never)).toBe(2 * Q)
        // Nothing else on string 2 in the bar: a bar at most.
        expect(ringOf(beats[4]!.notes[0] as never)).toBe(4 * Q)
        expect(ringOf(beats[1]!.notes[0] as never)).toBe(0)
    })

    it('rings no dead, palm-muted or staccato note on: alphaTab cuts them short, let ring or not', () => {
        // alphaTab 1.9.0 (`MidiFileGenerator._getNoteDuration`): a dead, palm-muted or staccato
        // note sounds shorter than its beat, and its let ring is never applied.
        const { beats } = notes(
            ':4 5.2{lr pm} 7.1 7.3 r | :4 5.2{lr st} 7.1 7.3 r | :4 x.2{lr} 7.1 7.3 r | :4 5.2{lr} 7.1 7.3 r'
        )
        expect(beats[0]!.notes[0]!.isPalmMute).toBe(true)
        expect(beats[4]!.notes[0]!.isStaccato).toBe(true)
        expect(beats[8]!.notes[0]!.isDead).toBe(true)
        expect([0, 4, 8, 12].map((i) => ringOf(beats[i]!.notes[0] as never))).toEqual([
            0,
            0,
            0,
            3 * Q
        ])
    })

    it('reads the output latency, or what the context made less what its output reached', () => {
        expect(latencyOf(null)).toBe(0)
        expect(latencyOf({ outputLatency: 0.06 } as never)).toBeCloseTo(60)
        const old = { currentTime: 10.05, getOutputTimestamp: () => ({ contextTime: 10 }) }
        expect(latencyOf(old as never)).toBeCloseTo(50)
        expect(latencyOf({ outputLatency: 0, currentTime: 0 } as never)).toBe(0)
    })
})

describe('the neck follows the music (#100)', () => {
    it('makes a Fretboard button, draws nothing and listens to nothing until shown', () => {
        const stand = standIn(GUITAR)
        const { neck } = neckOn(stand)
        expect(neck.button!.getAttribute('aria-label')).toBe('Fretboard')
        expect(neck.button!.getAttribute('aria-pressed')).toBe('false')
        expect(neck.el.hidden).toBe(true)
        expect(neck.el.children).toHaveLength(0)
        expect(stand.api.playerPositionChanged.handlers).toHaveLength(0)
        expect(stand.api.playerStateChanged.handlers).toHaveLength(0)
        expect(neck.state()).toEqual({ shown: false, track: 0, kind: 'fretboard', mode: 'beat' })
    })

    it('shows the first beat where the play is before the first Play, with no player made', () => {
        const stand = standIn(GUITAR)
        const { neck, lit } = neckOn(stand)
        neck.button!.click()
        expect(neck.state().shown).toBe(true)
        expect(neck.el.querySelectorAll('.mn-live-cell').length).toBe(6 * 8)
        expect(lit('mn-live-at')).toEqual(['6:3'])
        expect(lit()).toEqual([])
        expect(stand.api.player).toBeNull()
        // Hidden from a screen reader, which hears what it shows instead.
        expect(neck.el.getAttribute('role')).toBe('img')
        const name = neck.el.ownerDocument.getElementById(neck.el.getAttribute('aria-labelledby')!)!
        expect(name.textContent).toBe('Fretboard of Track 1: lights the notes as they sound')
        expect(neck.el.querySelector('svg')!.getAttribute('aria-hidden')).toBe('true')
    })

    it('shows the start marked before the first Play', () => {
        const stand = standIn(GUITAR)
        const first = { times: () => ({ start: 0, length: 1 }), tick: () => 2 * Q }
        const { neck, lit } = neckOn(stand, { first: first as never })
        neck.show(true)
        expect(lit('mn-live-at')).toEqual(['2:1', '3:0'])
        first.tick = () => 4 * Q
        neck.startChanged()
        expect(lit('mn-live-at')).toEqual(['1:5'])
    })

    it(
        'lights the notes that sound once the output latency has passed, only while playing',
        async () => {
            const stand = standIn(GUITAR)
            const { neck, lit } = neckOn(stand)
            neck.show(true)
            stand.start(0.03)
            stand.state(PLAYING)
            stand.position(Q + 10)
            expect(lit()).toEqual([])
            await wait(60)
            expect(lit()).toEqual(['5:2'])
            expect(lit('mn-live-at')).toEqual([])
            stand.position(2 * Q + 5)
            await wait(60)
            expect(lit()).toEqual(['2:1', '3:0'])
            // A rest: nothing lit.
            stand.position(3 * Q + 5)
            await wait(60)
            expect(lit()).toEqual([])
        },
        HEAVY_TIMEOUT
    )

    it(
        'leaves nothing lit as sounding at a pause, and shows where the play is',
        async () => {
            const stand = standIn(GUITAR)
            const { neck, lit } = neckOn(stand)
            neck.show(true)
            stand.start(0.01)
            stand.state(PLAYING)
            stand.position(Q + 10)
            await wait(30)
            stand.state(PAUSED)
            await wait(30)
            expect(lit()).toEqual([])
            expect(lit('mn-live-at')).toEqual(['5:2'])
            // Resume inside the beat: alphaTab doesn't sound it again, so it isn't lit twice.
            stand.api.tickPosition = Q + 200
            stand.state(PLAYING)
            stand.position(Q + 200)
            await wait(30)
            expect(lit()).toEqual([])
            expect(lit('mn-live-at')).toEqual(['5:2'])
            // The next beat sounds.
            stand.position(2 * Q)
            await wait(30)
            expect(lit()).toEqual(['2:1', '3:0'])
            expect(lit('mn-live-at')).toEqual([])
        },
        HEAVY_TIMEOUT
    )

    it('shows the start where the play is after Stop (alphaTab seeks to 0 while stopped)', async () => {
        const stand = standIn(GUITAR)
        const { neck, lit } = neckOn(stand)
        neck.show(true)
        stand.start(0.01)
        stand.state(PLAYING)
        stand.position(5 * Q)
        await wait(30)
        stand.state(PAUSED)
        stand.position(0, true)
        await wait(30)
        expect(lit()).toEqual([])
        expect(lit('mn-live-at')).toEqual(['6:3'])
    })

    it(
        'keeps the start where the play is during a count-in, and lights it as the music starts',
        async () => {
            // alphaTab plays a count-in at each Play when its volume is on: it says Playing at once,
            // and the tick stays at the start (no position of its own) until the music starts.
            for (const start of [0, 2 * Q]) {
                const stand = standIn(GUITAR)
                const { neck, lit } = neckOn(stand)
                neck.show(true)
                stand.start(0.01)
                ;(stand.api as { countInVolume?: number }).countInVolume = 1
                stand.position(start, true)
                stand.state(PLAYING)
                await wait(30)
                const first = start === 0 ? ['6:3'] : ['2:1', '3:0']
                expect(lit()).toEqual([])
                expect(lit('mn-live-at')).toEqual(first)
                // The count-in ends: alphaTab sets the time of the start (the tick still there).
                stand.position(start + 1, true)
                await wait(30)
                expect(lit()).toEqual([])
                // The music has started: the tick passes the start.
                stand.position(start + 40)
                await wait(30)
                expect(lit()).toEqual(first)
                expect(lit('mn-live-at')).toEqual([])
                // A loop back to the start: no count-in then (alphaTab counts in at Play only).
                stand.position(start + Q - 5)
                stand.position(start, true)
                await wait(30)
                expect(lit()).toEqual(first)
                // Paused, and Play again: it counts in again.
                stand.state(PAUSED)
                stand.api.tickPosition = start
                stand.state(PLAYING)
                await wait(30)
                expect(lit()).toEqual([])
                expect(lit('mn-live-at')).toEqual(first)
                stand.position(start + 40)
                await wait(30)
                expect(lit()).toEqual(first)
                neck.destroy()
            }
        },
        HEAVY_TIMEOUT
    )

    it('lights the start at once without a count-in', async () => {
        const stand = standIn(GUITAR)
        const { neck, lit } = neckOn(stand)
        neck.show(true)
        stand.start(0.01)
        ;(stand.api as { countInVolume?: number }).countInVolume = 0
        stand.state(PLAYING)
        await wait(30)
        expect(lit()).toEqual(['6:3'])
    })

    it('shows a seek point inside a beat where the play is, and lights from the next beat', async () => {
        const stand = standIn(GUITAR)
        const { neck, lit } = neckOn(stand)
        neck.show(true)
        stand.start(0.01)
        stand.state(PLAYING)
        stand.position(10)
        await wait(30)
        stand.position(4 * Q + 300, true)
        await wait(30)
        expect(lit()).toEqual([])
        expect(lit('mn-live-at')).toEqual(['1:5'])
        // A loop back to a beat's start: it sounds, and nothing from before stays lit.
        stand.position(Q, true)
        await wait(30)
        expect(lit()).toEqual(['5:2'])
        expect(lit('mn-live-at')).toEqual([])
    })

    it(
        "keeps a tie's second note lit with no new attack, and marks a note struck again",
        async () => {
            const stand = standIn(GUITAR)
            const { neck } = neckOn(stand)
            neck.show(true)
            stand.start(0.005)
            stand.state(PLAYING)
            const cell = (key: string) =>
                neck.el.querySelector(
                    `.mn-live-cell[data-mn-string="${key.split(':')[0]}"][data-mn-fret="${key.split(':')[1]}"]`
                )!
            const hit = (key: string) =>
                [...cell(key).classList].filter((c) => c.startsWith('mn-live-hit')).join()
            stand.position(4 * Q + 5)
            await wait(20)
            expect(hit('1:5')).toBe('')
            stand.position(5 * Q + 5)
            await wait(20)
            // The tie: lit, no new attack.
            expect(cell('1:5').classList.contains('mn-live-now')).toBe(true)
            expect(hit('1:5')).toBe('')
            stand.position(6 * Q + 5)
            stand.position(7 * Q + 5)
            await wait(20)
            // 7 on string 2, struck again on the next beat: its mark starts again.
            expect(hit('2:7')).toBe('mn-live-hit-a')
        },
        HEAVY_TIMEOUT
    )

    it(
        'keeps a let-ring note lit while it rings',
        async () => {
            const stand = standIn('\\tempo 120\n.\n:4 5.2{lr} 7.1 7.2 r')
            const { neck, lit } = neckOn(stand)
            neck.show(true)
            stand.start(0.005)
            stand.state(PLAYING)
            stand.position(5)
            await wait(20)
            stand.position(Q + 5)
            await wait(20)
            expect(lit()).toEqual(['1:7', '2:5'])
            stand.position(2 * Q + 5)
            await wait(20)
            expect(lit()).toEqual(['2:7'])
        },
        HEAVY_TIMEOUT
    )

    it('marks a dead note with the x of its string', () => {
        const stand = standIn('\\tempo 120\n.\n:4 x.3 3.3')
        const { neck, lit } = neckOn(stand)
        neck.show(true)
        stand.start(0)
        stand.state(PLAYING)
        stand.position(5)
        expect(lit()).toEqual(['x:3'])
    })

    it('dims the rest of the bar in bar mode, from the Settings panel, and resets to the beat', () => {
        const stand = standIn(GUITAR)
        const { neck, lit } = neckOn(stand)
        const settings = settingsPanel(document, translatorFor('en'))
        neck.addRows(settings)
        document.body.append(settings.button, settings.panel)
        neck.show(true)
        settings.open()
        const bar = settings.panel.querySelector<HTMLButtonElement>(
            '.mn-tab-neck-mode [data-value="bar"]'
        )!
        bar.click()
        expect(neck.state().mode).toBe('bar')
        expect(lit('mn-live-bar')).toEqual(['2:1', '3:0', '5:2', '6:3'])
        expect(settings.button.classList.contains('mn-settings-changed')).toBe(true)
        settings.panel.querySelector<HTMLButtonElement>('.mn-settings-reset')!.click()
        expect(neck.state().mode).toBe('beat')
        expect(lit('mn-live-bar')).toEqual([])
        settings.destroy()
    })

    it("follows the mixer's pick, drawn again with that track's strings", () => {
        const tex = [
            '\\tempo 120',
            '.',
            '\\track "Guitar"',
            ':4 0.6 3.6 5.5 7.5',
            '\\track "Bass"',
            '\\tuning (G2 D2 A1 E1)',
            ':4 0.4 3.4 5.3 7.3'
        ].join('\n')
        const stand = standIn(tex, [0])
        let picked = 0
        const { neck, lit } = neckOn(stand, {}, () => ({ tracks: [], picked }))
        neck.show(true)
        expect(neck.el.querySelectorAll('.mn-live-dead')).toHaveLength(6)
        picked = 1
        neck.trackChanged()
        expect(neck.state()).toMatchObject({ track: 1, kind: 'fretboard' })
        expect(neck.el.querySelectorAll('.mn-live-dead')).toHaveLength(4)
        expect(neck.el.dataset['mnTrack']).toBe('1')
        expect(lit('mn-live-at')).toEqual(['4:0'])
    })

    it('draws a keyboard for a piano, named so, and lights its keys', () => {
        const stand = standIn(
            '\\tempo 120\n.\n\\track "Piano"\n\\instrument 0\n\\staff {score}\n:4 C4 (E4 G4) r C5'
        )
        const { neck, lit } = neckOn(stand)
        expect(neck.button!.getAttribute('aria-label')).toBe('Keyboard')
        neck.show(true)
        expect(neck.state().kind).toBe('keyboard')
        expect(lit('mn-live-at')).toEqual(['60'])
        stand.start(0)
        stand.state(PLAYING)
        stand.position(Q + 5)
        expect(lit()).toEqual(['64', '67'])
    })

    it('has no button for drums alone', () => {
        const stand = standIn(
            '\\tempo 120\n.\n\\track "Drums"\n\\instrument percussion\n\\articulation defaults\n:4 KickHit SnareHit'
        )
        const { neck } = neckOn(stand)
        expect(neck.button).toBeNull()
        expect(neck.state()).toEqual({ shown: false, track: -1, kind: null, mode: 'beat' })
    })

    it('mirrors for the left hand and says so', () => {
        const stand = standIn(GUITAR)
        const { neck } = neckOn(stand, { hand: 'left' })
        neck.show(true)
        expect(neck.el.querySelector('svg')!.getAttribute('data-mn-hand')).toBe('left')
        const name = document.getElementById(neck.el.getAttribute('aria-labelledby')!)!
        expect(name.textContent).toContain('left-handed')
    })

    it(
        'paints the changes in their order when the output latency changes between them',
        async () => {
            const stand = standIn(GUITAR)
            const { neck, lit } = neckOn(stand)
            neck.show(true)
            stand.start(0.06)
            const context = (stand.api.player as { output: { context: { outputLatency: number } } })
                .output.context
            stand.state(PLAYING)
            stand.position(Q + 5)
            // The latency drops (alphaTab's output settling): the next change waits for this one.
            context.outputLatency = 0.01
            stand.position(2 * Q + 5)
            await wait(30)
            expect(lit()).toEqual([])
            await wait(60)
            expect(lit()).toEqual(['2:1', '3:0'])
            // A pause right after a change, with no latency then: nothing stays lit as sounding.
            context.outputLatency = 0.06
            stand.position(4 * Q + 5)
            context.outputLatency = 0
            stand.state(PAUSED)
            await wait(100)
            expect(lit()).toEqual([])
            expect(lit('mn-live-at')).toEqual(['1:5'])
        },
        HEAVY_TIMEOUT
    )

    it('stops listening and its timers when closed or destroyed', async () => {
        const stand = standIn(GUITAR)
        const { neck, lit } = neckOn(stand)
        neck.show(true)
        stand.start(0.02)
        stand.state(PLAYING)
        stand.position(Q + 5)
        neck.show(false)
        expect(stand.api.playerPositionChanged.handlers).toHaveLength(0)
        expect(stand.api.playerStateChanged.handlers).toHaveLength(0)
        // Shown again at once (drawn again, nothing heard since): a change of before never
        // paints on it.
        neck.show(true)
        await wait(40)
        expect(lit()).toEqual([])
        // Destroyed with a change waiting: its timer never fires.
        const win = document.defaultView!
        const set = win.setTimeout.bind(win)
        const cleared = win.clearTimeout.bind(win)
        const pending = new Set<unknown>()
        win.setTimeout = ((fn: () => void, ms?: number) => {
            const id = set(() => {
                pending.delete(id)
                fn()
            }, ms)
            pending.add(id)
            return id
        }) as typeof win.setTimeout
        win.clearTimeout = ((id: number) => {
            pending.delete(id)
            cleared(id)
        }) as typeof win.clearTimeout
        try {
            stand.state(PLAYING)
            stand.position(2 * Q + 5)
            expect(pending.size).toBe(1)
            neck.destroy()
            expect(pending.size).toBe(0)
        } finally {
            win.setTimeout = set
            win.clearTimeout = cleared
        }
        expect(stand.api.playerPositionChanged.handlers).toHaveLength(0)
    })

    it('fails soft: no tick lookup, or a score that throws, shows nothing and throws nothing', () => {
        const stand = standIn(GUITAR)
        stand.api.tickCache = null
        const { neck, lit } = neckOn(stand)
        neck.show(true)
        stand.start(0)
        stand.state(PLAYING)
        stand.position(Q)
        expect(lit()).toEqual([])
        const broken = {
            get score(): never {
                throw new Error('another alphaTab')
            }
        }
        const other = tabNeck(document, broken as never, alphaTab, {
            tr: translatorFor('en'),
            language: 'en',
            naming: 'letters',
            hand: 'right',
            first: null,
            mixer: () => null
        })
        expect(other.button).toBeNull()
        expect(() => other.show(true)).not.toThrow()
        other.destroy()
    })

    it('speaks French', () => {
        const stand = standIn(GUITAR)
        const { neck } = neckOn(stand, { tr: translatorFor('fr'), language: 'fr' })
        expect(neck.button!.getAttribute('aria-label')).toBe('Manche')
        neck.show(true)
        const name = document.getElementById(neck.el.getAttribute('aria-labelledby')!)!
        expect(name.textContent).toBe('Manche de Piste 1 : allume les notes quand elles sonnent')
    })
})
