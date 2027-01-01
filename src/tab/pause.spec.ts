import { describe, expect, it, setDefaultTimeout } from 'bun:test'
import * as alphaTab from '@coderline/alphatab'
import { HEAVY_TIMEOUT } from '../test-setup.js'
import { renderTab, type AlphaTabModule } from './index.js'
import { pausedAt } from './pause.js'

// Tabs drawn with alphaTab's real score and lookup; no test waits for what may not come.
setDefaultTimeout(HEAVY_TIMEOUT)

type Found = alphaTab.midi.MidiTickLookupFindBeatResult

/** alphaTab's own score, MIDI and tick lookup of an alphaTex: what its API makes. */
function midiOf(tex: string) {
    const score = alphaTab.importer.ScoreLoader.loadAlphaTex(tex)
    const midi = new alphaTab.midi.MidiFile()
    const handler = new alphaTab.midi.AlphaSynthMidiFileHandler(midi)
    const generator = new alphaTab.midi.MidiFileGenerator(score, new alphaTab.Settings(), handler)
    generator.generate()
    return { score, midi, lookup: generator.tickLookup }
}

/** alphaTab's own answer to a change of its player's state, on a stand-in of its API. */
const answer = (
    e: { state: number; stopped: boolean },
    cursor: Found | null,
    lookup: alphaTab.midi.MidiTickLookup | null,
    player: { tickPosition: number }
) =>
    (
        Reflect.get(alphaTab.AlphaTabApi.prototype, '_onPlayerStateChanged') as (
            this: object,
            e: object
        ) => void
    ).call(
        {
            _isDestroyed: false,
            _currentBeat: cursor,
            _tickCache: lookup,
            _player: player,
            scrollToCursor() {},
            uiFacade: { triggerEvent() {} }
        },
        e
    )

const BAR = 3840
const FOUR = ':4 0.6 1.6 2.6 3.6'
/** Played bars: 1 | 2 3 | 2 3 | 4. */
const TWICE = `${FOUR} | \\ro ${FOUR} | \\rc 2 ${FOUR} | ${FOUR}`

/**
 * A song as alphaTab plays it: the music plays to `last`, the cursor (one step a frame) to `seen`,
 * then a pause. `went`: where alphaTab goes; `cursor`: where its cursor's beat really started;
 * `to`: where the pause belongs (null: alphaTab is there).
 */
function song(tex: string, options: { tracks?: number[]; range?: [number, number] } = {}) {
    const { score, lookup } = midiOf(tex)
    const tracks = options.tracks ?? score.tracks.map((t) => t.index)
    const range = options.range && { startTick: options.range[0], endTick: options.range[1] }
    lookup.playbackRange = range ?? null
    const api = {
        score,
        tracks: score.tracks.filter((t) => tracks.includes(t.index)),
        tickCache: lookup,
        playbackRange: range ?? null,
        tickPosition: 0
    }
    const from = range?.startTick ?? 0
    const pause = (last: number, seen = last) => {
        let cursor: Found | null = null
        for (let tick = from; tick <= seen; tick += tick < seen ? Math.min(40, seen - tick) : 1)
            cursor = lookup.findBeat(new Set(tracks), tick, cursor) ?? cursor
        api.tickPosition = last
        answer({ state: 0, stopped: false }, cursor, lookup, api)
        const went = api.tickPosition
        return {
            went,
            cursor: cursor?.start ?? null,
            to: pausedAt(api as unknown as alphaTab.AlphaTabApi, last)
        }
    }
    return { api, lookup, pause }
}

describe('where a pause belongs (#241)', () => {
    it('in the first pass alphaTab is right: nowhere else to go', () => {
        const { pause } = song(TWICE)
        // Bar 2 beat 2; the cursor one beat behind, in the bar and across a bar line.
        expect(pause(5366)).toEqual({ went: 4800, cursor: 4800, to: null })
        expect(pause(4810, 4790)).toEqual({ went: 3840, cursor: 3840, to: null })
        expect(pause(3850, 3830)).toEqual({ went: 2880, cursor: 2880, to: null })
        // After the repeat, bar 4 plays once.
        expect(pause(5 * BAR + 1000)).toEqual({ went: 20160, cursor: 20160, to: null })
    })

    it('in the first pass also where the lookup of alphaTab gives another beat than its cursor', () => {
        // A 64th note before a grace note: alphaTab ends it before it starts, and its lookup gives
        // the beat before both when it is asked with no beat to go on from.
        const { pause } = song(`\\ts 2 4 :8 0.6 :64 1.6 :16 3.3{gr bb} :16 2.6 :8 3.6 | ${FOUR}`)
        expect(pause(450)).toEqual({ went: 420, cursor: 420, to: null })
        expect(pause(420)).toEqual({ went: 420, cursor: 420, to: null })
    })

    it('in the second pass: the same beat there, also with the cursor one beat behind', () => {
        const { pause } = song(TWICE)
        expect(pause(13026)).toEqual({ went: 4800, cursor: 12480, to: 12480 })
        expect(pause(17900)).toEqual({ went: 9600, cursor: 17280, to: 17280 })
        // Bar 3 beat 1 plays, the cursor is on bar 2 beat 4.
        expect(pause(15364, 15350)).toEqual({ went: 6720, cursor: 14400, to: 14400 })
        // Bar 2 begins again, the cursor is on the first pass's last beat: that one is right.
        expect(pause(11530, 11510)).toEqual({ went: 10560, cursor: 10560, to: null })
    })

    it('a bar played three times or more, also when it repeats itself', () => {
        const three = song(`${FOUR} | \\ro ${FOUR} | \\rc 3 ${FOUR}`)
        expect(three.pause(5 * BAR + 1000).to).toBe(5 * BAR + 960)
        expect(three.pause(3 * BAR + 1000).to).toBe(3 * BAR + 960)
        // Bar 2 four times: at each bar line the cursor may still be in the pass before.
        const one = song(`${FOUR} | \\ro \\rc 4 ${FOUR} | ${FOUR}`)
        expect(one.pause(3 * BAR + 5).to).toBe(3 * BAR)
        expect(one.pause(3 * BAR + 5, 3 * BAR - 5).to).toBe(3 * BAR - 960)
        expect(one.pause(2 * BAR + 5, 2 * BAR - 5).to).toBeNull()
    })

    it('endings, jumps, a pickup, a held note, drums: the place the beat has in the order played', () => {
        const at = (tex: string, last: number) => song(tex).pause(last).to
        // Played 1 2 3 2 4 (two endings), 1 2 3 1 2 (D.C. al Fine), 1 2 3 4 2 3 5 (D.S. al Coda).
        const endings = `${FOUR} | \\ro ${FOUR} | \\ae 1 \\rc 2 ${FOUR} | \\ae 2 ${FOUR}`
        expect(at(endings, 3 * BAR + 2000)).toBe(3 * BAR + 1920)
        expect(at(endings, 4 * BAR + 2000)).toBeNull()
        const fine = `${FOUR} | \\jump fine ${FOUR} | \\jump dacapoalfine ${FOUR}`
        expect(at(fine, 3 * BAR + 2000)).toBe(3 * BAR + 1920)
        const coda = `${FOUR} | \\jump segno ${FOUR} | \\jump dacoda ${FOUR} | \\jump dalsegnoalcoda ${FOUR} | \\jump coda ${FOUR}`
        expect(at(coda, 5 * BAR + 2000)).toBe(5 * BAR + 1920)
        // A pickup of one beat, repeated: 1 [0-960] 2 3 1 [8640-9600] 2 3.
        const pickup = `\\ac \\ro :4 0.6 | ${FOUR} | \\rc 2 ${FOUR}`
        expect(at(pickup, 8640 + 500)).toBe(8640)
        expect(at(pickup, 9600 + 1000)).toBe(9600 + 960)
        // Whole notes, tied over the bar line: the tied one is a beat too.
        const tied = `:1 0.6 | \\ro 1.6 | \\rc 2 -.6 | 2.6`
        expect(at(tied, 4 * BAR - 10)).toBe(3 * BAR)
        expect(at(tied, 5 * BAR - 10)).toBe(4 * BAR)
        const drums = `\\track "D" \\instrument percussion \\staff{score} \\clef neutral :4 36 38 36 38 | \\ro \\rc 2 :4 36 38 36 38`
        expect(at(drums, 2 * BAR + 1000)).toBe(2 * BAR + 960)
    })

    it("a grace note before the repeat's first bar plays in the bar before it, another one in each pass", () => {
        // Bar 2's grace note plays 120 ticks before the bar: in bar 1, then in bar 3.
        const { pause } = song(
            `${FOUR} | \\ro :4 3.3{gr} 1.6 1.6 1.6 1.6 | \\ae 1 \\rc 2 ${FOUR} | \\ae 2 ${FOUR}`
        )
        expect(pause(BAR - 60)).toEqual({ went: BAR - 120, cursor: BAR - 120, to: null })
        expect(pause(3 * BAR - 60)).toEqual({
            went: BAR - 120,
            cursor: 3 * BAR - 120,
            to: 3 * BAR - 120
        })
        // Before the song's first bar: alphaTab's ticks start below 0.
        const first = song(`\\ro :4 3.3{gr} 0.6 0.6 0.6 0.6 | \\rc 2 ${FOUR}`)
        expect(first.pause(2 * BAR - 60)).toMatchObject({ went: -120, to: 2 * BAR - 120 })
    })

    it('after the last note of a bar with fewer beats than its time: that note', () => {
        const { pause } = song(`${FOUR} | \\ro :4 0.6 1.6 | \\rc 2 :4 0.6 1.6 2.6`)
        expect(pause(3 * BAR + 3000)).toEqual({
            went: BAR + 960,
            cursor: 3 * BAR + 960,
            to: 3 * BAR + 960
        })
        expect(pause(BAR + 3000).to).toBeNull()
        // The end of the song, while its last note rings: its position stays there.
        expect(pause(5 * BAR).to).toBe(4 * BAR + 1920)
        expect(song(`${FOUR} | \\ro \\rc 2 ${FOUR}`).pause(3 * BAR).to).toBe(3 * BAR - 960)
    })

    it('several tracks: the beats of the tracks drawn', () => {
        const tex = `\\track "A" \\staff{tabs} :1 0.6 | \\ro \\rc 2 :1 0.6 \\track "B" \\staff{tabs} :1 0.6 | :8 0.6 0.6 0.6 0.6 0.6 0.6 0.6 0.6`
        const last = 2 * BAR + 1000
        expect(song(tex, { tracks: [0] }).pause(last).to).toBe(2 * BAR)
        expect(song(tex, { tracks: [1] }).pause(last).to).toBe(2 * BAR + 960)
        expect(song(tex).pause(last).to).toBe(2 * BAR + 960)
    })

    it('a cursor that stood still (a hidden page): the beat that played last', () => {
        const { pause } = song(TWICE)
        // The page hid in the first bar; the music is in the second pass, then in bar 4.
        expect(pause(13026, 1000)).toEqual({ went: 960, cursor: 960, to: 12480 })
        expect(pause(5 * BAR + 1000, 1000).to).toBe(5 * BAR + 960)
        // Hidden before the first frame: alphaTab stays where the music is.
        expect(pause(13026, -1)).toEqual({ went: 13026, cursor: null, to: null })
    })

    it('in a loop: never before its start, nor at its end', () => {
        const range: [number, number] = [3 * BAR, 5 * BAR]
        const loop = song(TWICE, { range })
        expect(loop.pause(4 * BAR + 1500).to).toBe(4 * BAR + 960)
        expect(loop.pause(5 * BAR).to).toBe(5 * BAR - 960)
        // A new pass of the loop began, the cursor is still on its last beat: the pass that began,
        // not that beat's first time, before the loop (bar 3 beat 4, just before the range).
        loop.api.tickPosition = 10560
        expect(pausedAt(loop.api as unknown as alphaTab.AlphaTabApi, 3 * BAR + 5)).toBe(3 * BAR)
        // A loop that starts inside a whole note: its start, in the first pass too.
        const held = song(`:1 0.6 | \\ro \\rc 2 1.6`, { range: [2 * BAR + 1920, 3 * BAR] })
        expect(held.pause(3 * BAR - 10).to).toBe(2 * BAR + 1920)
        const first = song(`:1 0.6 | 1.6`, { range: [BAR + 1920, 2 * BAR] })
        expect(first.pause(2 * BAR - 10)).toMatchObject({ went: BAR, to: BAR + 1920 })
        const near = song(`:1 0.6 | 1.6`, { range: [BAR + 240, 2 * BAR] })
        expect(near.pause(BAR + 400)).toMatchObject({ went: BAR, to: BAR + 240 })
        // A range set behind the music, just before the pause: inside it (Play would hang at its end).
        const behind = song(TWICE, { range: [BAR, 2 * BAR] })
        behind.api.tickPosition = 2 * BAR
        expect(pausedAt(behind.api as unknown as alphaTab.AlphaTabApi, 2 * BAR + 100)).toBe(
            2 * BAR - 960
        )
        // A range set ahead of the music, just before the pause: its start, as on an idle page.
        const ahead = song(TWICE, { range: [5 * BAR, 6 * BAR] })
        ahead.api.tickPosition = 4800
        expect(pausedAt(ahead.api as unknown as alphaTab.AlphaTabApi, 13026)).toBe(5 * BAR)
        // Right at its start.
        expect(held.pause(2 * BAR + 1920).to).toBe(2 * BAR + 1920)
    })

    it('an alphaTab that stays in the pass by itself is right, also one beat behind', () => {
        const { api } = song(TWICE)
        const at = (tickPosition: number, last: number) =>
            pausedAt({ ...api, tickPosition } as unknown as alphaTab.AlphaTabApi, last)
        expect(at(12480, 13026)).toBeNull()
        expect(at(14400, 15364)).toBeNull()
    })

    it('a bar of one short beat played four times: the pass that plays, not an older one', () => {
        const { pause } = song(`${FOUR} | \\ts 1 8 \\ro \\rc 4 :8 0.6 | \\ts 4 4 ${FOUR}`)
        expect(pause(BAR + 3 * 480 + 100).to).toBe(BAR + 3 * 480)
        expect(pause(BAR + 2 * 480 + 100).to).toBe(BAR + 2 * 480)
    })

    it('a cursor less than half a beat of 4/4 behind is late, further behind it stood still', () => {
        const notes = '0.6 1.6 2.6 3.6 '.repeat(4)
        const { pause } = song(`${FOUR} | \\ro ${FOUR} | \\rc 2 :16 ${notes}`)
        // Bar 3 in the second pass, sixteenths (240): the cursor 400 and 600 ticks behind.
        expect(pause(17290, 16890).to).toBe(16800)
        expect(pause(17290, 16690).to).toBe(17280)
    })

    it('ends when the beats are not in order: a first bar of one 64th note, then a grace note', () => {
        // alphaTab ends that note before it starts (0 to -60): its lookup gives it for tick -1 too.
        const { api, lookup } = song(`:64 0.6 | :4 3.3{gr} 1.6 1.6 1.6 1.6`)
        const find = lookup.findBeat.bind(lookup)
        let calls = 0
        lookup.findBeat = (...a) => {
            if (++calls > 1000) throw new Error('endless')
            return find(...a)
        }
        // A new pass of the loop began, the cursor is still on the song's last beat.
        api.tickPosition = 6720
        expect(pausedAt(api as unknown as alphaTab.AlphaTabApi, 1)).toBe(0)
        expect(calls).toBeLessThan(10)
    })

    it("at every position, with the cursor up to a frame behind: where the cursor's beat started", () => {
        const swing = `\\tf triplet8th :8 0.6 1.6 r 3.6 :16 0.6 1.6 2.6 3.6 :4 0.6`
        const tex = `${FOUR} | \\ro ${swing} | :4 3.3{gr} 0.6 1.6 {tu 3} 1.6 {tu 3} 1.6 {tu 3} | :32 0.6 1.6 2.6 3.6 :64 0.6 1.6 2.6 3.6 :16 0.6 :4 0.6 0.6 0.6 | \\ae 1 \\rc 2 ${FOUR} | \\ae 2 :1 0.6`
        const { api, lookup } = song(tex)
        const tracks = new Set([0])
        const wrong: number[] = []
        for (const behind of [0, 40, 90]) {
            let cursor: Found | null = null
            for (let last = behind; last < lookup.masterBars.at(-1)!.end; last += 15) {
                cursor = lookup.findBeat(tracks, last - behind, cursor) ?? cursor
                answer({ state: 0, stopped: false }, cursor, lookup, api)
                const to = pausedAt(api as unknown as alphaTab.AlphaTabApi, last)
                if ((to ?? api.tickPosition) !== cursor!.start) wrong.push(last)
            }
        }
        expect(wrong).toEqual([])
    })

    it('fails soft when the shape of alphaTab differs: it stays where it is', () => {
        const { api } = song(TWICE)
        const at = (change: object, last = 13026) =>
            pausedAt({ ...api, tickPosition: 4800, ...change } as alphaTab.AlphaTabApi, last)
        expect(at({})).toBe(12480)
        expect(at({ tickCache: null })).toBeNull()
        expect(at({ tickCache: { masterBars: [] } })).toBeNull()
        const findBeat = () => {
            throw new TypeError('not a function')
        }
        expect(at({ tickCache: { masterBars: api.tickCache.masterBars, findBeat } })).toBeNull()
        expect(at({}, NaN)).toBeNull()
        // No list of the tracks drawn: all of them; no range.
        expect(at({ tracks: undefined, playbackRange: undefined })).toBe(12480)
        // No position, or a beat with no start: no seek to a tick that is no number.
        expect(at({ tickPosition: undefined })).toBeNull()
        const { beat } = api.tickCache.findBeat(new Set([0]), 13026)!
        let calls = 0
        const gives = (found: object) => {
            calls = 0
            const findBeat = () => {
                if (++calls > 1000) throw new Error('endless')
                return found
            }
            const { masterBars } = api.tickCache
            return at({ tickCache: { masterBars, findBeat, getBeatStart: () => 9 } }, 100)
        }
        expect(gives({ beat })).toBeNull()
        expect(gives({ beat, start: NaN })).toBeNull()
        // The same beat for each tick: it ends.
        for (const start of [0, 100, 1000]) {
            gives({ beat, start })
            expect(calls).toBeLessThan(10)
        }
    })
})

type Handler = (e: unknown) => void
const emitter = (replay?: unknown) => {
    const handlers: Handler[] = []
    return {
        on: (h: Handler) => {
            handlers.push(h)
            if (replay !== undefined) h(replay)
            return () => {}
        },
        fire: (e?: unknown) => handlers.forEach((h) => h(e))
    }
}

/**
 * An alphaTab API stand-in with alphaTab's real score, MIDI, tick lookup and answer to a pause. Its
 * player is in a worker, as alphaTab's: what it is told, and what it says, comes later, in order.
 */
class FakeApi {
    static made: FakeApi
    calls: string[] = []
    renderFinished = emitter()
    postRenderFinished = emitter()
    error = emitter()
    playerStateChanged = emitter({ state: 0, stopped: false })
    playerPositionChanged = emitter({ currentTime: 0, endTime: 0, currentTick: 0 })
    playerFinished = emitter()
    soundFontLoaded = emitter()
    playerReady = emitter()
    scoreLoaded = emitter()
    midiLoad = emitter()
    beatMouseDown = emitter()
    beatMouseMove = emitter()
    beatMouseUp = emitter()
    renderer = { partialRenderFinished: emitter(), boundsLookup: null }
    settings: { player: Record<string, unknown>; core: Record<string, unknown> }
    player: unknown = null
    score: alphaTab.model.Score | null = null
    tickCache: alphaTab.midi.MidiTickLookup | null = null
    masterVolume = 1
    countInVolume = 0
    /** The player in its worker. */
    worker = { playing: false, tick: 0, countIn: false }
    cursor: Found | null = null
    /** When the page hears what the player says: at once, later on a busy page. */
    hear: (said: () => void) => void = queueMicrotask
    private tick = 0
    constructor(_el: HTMLElement, settings: { player: Record<string, unknown> }) {
        this.settings = { player: { ...settings.player }, core: {} }
        FakeApi.made = this
    }
    tex(text: string) {
        queueMicrotask(() => {
            const { score, midi, lookup } = midiOf(text)
            this.score = score
            this.scoreLoaded.fire(score)
            this.tickCache = lookup
            this.midiLoad.fire(midi)
            this.renderFinished.fire()
            this.postRenderFinished.fire()
        })
    }
    updateSettings() {}
    loadSoundFont() {}
    render() {}
    destroy() {}
    private range: { startTick: number; endTick: number } | null = null
    get playbackRange() {
        return this.range
    }
    /** As alphaTab: the player goes to the range's start. */
    set playbackRange(range) {
        this.range = range
        if (this.tickCache) this.tickCache.playbackRange = range
        if (range) this.moves(() => range.startTick)
    }
    private speed = 1
    get playbackSpeed() {
        return this.speed
    }
    /** As alphaTab: a seek to where the player is. */
    set playbackSpeed(speed) {
        this.speed = speed
        if (this.player) this.moves(() => this.worker.tick)
    }
    /** A seek of the worker: it says so a tick further (rounding), not during a count-in. */
    private moves(to: () => number) {
        queueMicrotask(() => {
            const tick = (this.worker.tick = to())
            if (!this.worker.countIn) this.hear(() => this.position(tick + 1, true))
        })
    }
    /** The worker says where it is; the cursor follows in the next frame, unless none comes. */
    private position(tick: number, isSeek: boolean, frame = true) {
        this.tick = tick
        const lookup = this.tickCache!
        if (frame) this.cursor = lookup.findBeat(new Set([0]), tick, this.cursor) ?? this.cursor
        // 240 quarters a minute: 250 ms for 960 ticks.
        const currentTime = (tick * 250) / 960
        const endTime = (lookup.masterBars.at(-1)!.end * 250) / 960
        this.playerPositionChanged.fire({ currentTime, endTime, currentTick: tick, isSeek })
    }
    private state(playing: boolean, stopped = false) {
        const e = { state: playing ? 1 : 0, stopped }
        answer(e, this.cursor, this.tickCache, this)
        this.playerStateChanged.fire(e)
    }
    get tickPosition() {
        return this.tick
    }
    set tickPosition(tick: number) {
        this.tick = tick
        this.calls.push(`seek ${tick}`)
        this.moves(() => tick)
    }
    /** A click on a beat, as alphaTab: it seeks and forgets its cursor's beat. */
    click(tick: number) {
        this.cursor = null
        this.tickPosition = tick
        this.beatMouseUp.fire(null)
    }
    playPause() {
        this.calls.push('playPause')
        this.toggle(null)
    }
    play() {
        this.calls.push('play')
        this.toggle(true)
    }
    pause() {
        this.calls.push('pause')
        this.toggle(false)
    }
    private toggle(to: boolean | null) {
        const counts = this.countInVolume > 0
        queueMicrotask(() => {
            const { worker } = this
            if (worker.playing === to) return
            const playing = (worker.playing = !worker.playing)
            if (playing) worker.countIn = counts
            this.hear(() => this.state(playing))
        })
    }
    stop(finished = false) {
        if (!finished) this.calls.push('stop')
        queueMicrotask(() => {
            this.worker.playing = false
            const tick = (this.worker.tick = this.playbackRange?.startTick ?? 0)
            this.hear(() => {
                this.position(tick, true)
                this.state(false, true)
            })
        })
    }
    /** The end of a count-in: a second Playing state. */
    counted() {
        this.worker.countIn = false
        this.state(true)
    }
    /** The music plays from where the worker is to `tick`; no frame after `seen` (a hidden page). */
    music(tick: number, seen = Infinity) {
        const { worker } = this
        while (worker.tick < tick) {
            worker.tick = Math.min(tick, worker.tick + 40)
            this.position(worker.tick, false, worker.tick <= seen)
        }
    }
}
const fakeModule = () =>
    ({
        AlphaTabApi: FakeApi,
        FontFileFormat: { Woff2: 3 },
        LogLevel: { Warning: 2 },
        PlayerMode: { Disabled: 0, EnabledSynthesizer: 2 },
        ScrollMode: { Off: 0, Continuous: 1, OffScreen: 2 },
        LayoutMode: { Page: 0, Horizontal: 1 },
        synth: { PlayerState: { Paused: 0, Playing: 1 } }
    }) as unknown as AlphaTabModule

describe('Pause in a later pass of a repeat (#241)', () => {
    const wait = () => new Promise((r) => setTimeout(r, 0))
    /** The song plays, from `from`: a repeat of bars 2 and 3, with a position bar (it has parts). */
    async function playing(from: number) {
        const h = document.createElement('div')
        document.body.appendChild(h)
        const result = renderTab('tab', `\\tempo 240 . \\section "Intro" ${TWICE}`, h, {
            alphaTab: fakeModule(),
            assets: { scriptFile: null, font: 'data:font/woff2;base64,', soundFont: 'sonivox.sf3' }
        })
        expect((await result.ready).ok).toBe(true)
        const api = FakeApi.made
        const button = (cls: string) => h.querySelector<HTMLButtonElement>(cls)!
        const play = button('.mn-play-toggle')
        play.click()
        api.player = {}
        api.playerReady.fire()
        await wait()
        expect(api.worker.playing).toBe(true)
        api.tickPosition = from
        await wait()
        api.calls.length = 0
        const press = async (b = play) => {
            b.click()
            await wait()
        }
        const count = (value: string) => button(`.mn-tab-count [data-value="${value}"]`).click()
        /** What the position bar said at each position since (seconds), after the library heard it. */
        const seen: number[] = []
        api.playerPositionChanged.on(() =>
            seen.push(
                Number(button('.mn-tab-position [role="slider"]').getAttribute('aria-valuenow'))
            )
        )
        seen.length = 0
        return { api, result, play, press, count, button, seen }
    }

    it('goes to the beat in the pass that plays, and Play goes on from there', async () => {
        const { api, press, play, result } = await playing(3 * BAR)
        api.music(13026)
        await press()
        // alphaTab's own seek, to the first pass, then the library's.
        expect(api.calls).toEqual(['playPause', 'seek 4800', 'seek 12480'])
        expect(play.getAttribute('aria-label')).toBe('Play')
        await press()
        expect(api.calls.slice(3)).toEqual(['playPause'])
        expect(api.worker).toEqual({ playing: true, tick: 12480, countIn: false })
        // Again, further on.
        api.music(17900)
        await press()
        expect(api.worker).toMatchObject({ playing: false, tick: 17280 })
        result.destroy()
    })

    it("in the first pass alphaTab's seek is the only one; a Stop has none", async () => {
        const { api, press, button, result } = await playing(BAR)
        api.music(5366)
        await press()
        expect(api.calls).toEqual(['playPause', 'seek 4800'])
        await press()
        api.music(13026)
        api.calls.length = 0
        await press(button('.mn-tab-stop'))
        expect(api.calls).toEqual(['stop'])
        expect(api.worker.tick).toBe(0)
        // An app's seek just before alphaTab says it stopped.
        await press()
        api.music(13026)
        api.calls.length = 0
        api.tickPosition = 1920
        api.playerStateChanged.fire({ state: 0, stopped: true })
        expect(api.calls).toEqual(['seek 1920'])
        await wait()
        result.destroy()
    })

    it('a paused player that says so again keeps the point chosen since', async () => {
        const { api, press, result } = await playing(3 * BAR)
        api.music(13026)
        await press()
        api.calls.length = 0
        api.tickPosition = 1920
        api.playerStateChanged.fire({ state: 0, stopped: false })
        expect(api.calls).toEqual(['seek 1920'])
        await wait()
        result.destroy()
    })

    it("an app's own pause (`result.api`) too, in a page that is hidden: the beat that played last", async () => {
        const { api, result } = await playing(3 * BAR)
        api.music(17900, 13026)
        api.pause()
        await wait()
        expect(api.calls).toEqual(['pause', 'seek 4800', 'seek 17280'])
        result.destroy()
    })

    it('Play and Pause in a row, also before the first position: the same place', async () => {
        const { api, press, play, result } = await playing(3 * BAR)
        api.music(13026)
        for (let i = 0; i < 5; i++) {
            play.click()
            // The library hands each click on in a microtask or two; the player answers later.
            await Promise.resolve()
        }
        await wait()
        expect(api.worker).toMatchObject({ playing: false, tick: 12480 })
        await press()
        await press()
        expect(api.worker).toMatchObject({ playing: false, tick: 12480 })
        result.destroy()
    })

    it('a point chosen just before the pause counts, not the music before it', async () => {
        const { api, press, result } = await playing(3 * BAR)
        api.music(13026)
        // No frame came since: alphaTab's cursor is still on bar 2.
        const { cursor } = api
        api.tickPosition = 1920
        await wait()
        api.cursor = cursor
        await press()
        expect(api.worker.tick).toBe(1920)
        result.destroy()
    })

    // What the reader asks between a pause and alphaTab's word of it (a busy page): alphaTab's own
    // seek comes after it.
    const END = new KeyboardEvent('keydown', { key: 'End' })
    type Bar = Awaited<ReturnType<typeof playing>>
    const asked: [string, (bar: Bar) => void, number][] = [
        [
            'a point of the position bar',
            ({ button }) => button('.mn-tab-position [role="slider"]').dispatchEvent(END),
            5 * BAR
        ],
        ["a part's name", ({ button }) => button('.mn-tab-part-name').click(), 0],
        ['a click on a bar', ({ api }) => api.click(1920), 1920],
        ['a Stop', ({ button }) => button('.mn-tab-stop').click(), 0]
    ]
    for (const [name, ask, tick] of asked)
        it(`${name} just after the pause counts, not the pause`, async () => {
            const bar = await playing(0)
            const { api, seen, result } = bar
            const from = async (tick: number) => {
                if (api.playbackRange) api.playbackRange = null
                api.tickPosition = tick
                api.play()
                await wait()
            }
            // In the second pass and in the first; positions of the music that come after it: none,
            // one with no frame, one with a frame.
            for (const last of [13026, 5366])
                for (const frame of [null, 0, Infinity]) {
                    await from(last - 1500)
                    api.music(last)
                    api.pause()
                    ask(bar)
                    if (frame !== null) api.music(last + 40, frame)
                    seen.length = 0
                    await wait()
                    expect(api.worker.playing).toBe(false)
                    // Each seek may say a tick more (rounding).
                    expect(api.worker.tick - tick).toBeOneOf([0, 1])
                    // The position bar (seconds) shows no other place meanwhile.
                    expect(new Set(seen)).toEqual(new Set([Math.round(tick / 3840)]))
                }
            // It counts once: the next pause is where the music is.
            await from(3 * BAR)
            api.music(13026)
            api.pause()
            await wait()
            expect(api.worker.tick).toBe(12480)
            result.destroy()
        })

    it('the last one counts also when alphaTab has not said the ones before it: a point, a Play', async () => {
        const { api, play, button, result } = await playing(3 * BAR)
        const part = () => button('.mn-tab-part-name').click()
        const end = () => button('.mn-tab-position [role="slider"]').dispatchEvent(END)
        const stop = () => button('.mn-tab-stop').click()
        const pause = () => play.click()
        for (const [orders, tick] of [
            [[end, pause, stop], 0],
            [[part, pause, end], 5 * BAR],
            [[() => api.click(1920), pause, stop], 0],
            [[pause, pause, pause, stop], 0],
            [[pause, pause, pause, end], 5 * BAR],
            // Pause, a point, Play, Pause.
            [[pause, end, pause, pause], 5 * BAR],
            // A Stop is no answer to a Play or a Pause.
            [[stop, pause, pause, end], 5 * BAR],
            // A new speed is answered as a seek.
            [[() => (api.playbackSpeed = 0.5), pause, end], 5 * BAR],
            // Nothing asked after the pause: the beat of the point.
            [[() => api.click(2400), pause], 1920]
        ] as const) {
            api.hear = queueMicrotask
            api.tickPosition = 3 * BAR
            api.play()
            await wait()
            api.music(13026)
            // A busy page: it hears nothing until all is pressed.
            api.hear = (said) => void setTimeout(said, 0)
            for (const order of orders) {
                order()
                for (let i = 0; i < 9; i++) await Promise.resolve()
            }
            for (let i = 0; i < 4; i++) await wait()
            expect(api.worker.playing).toBe(false)
            expect(api.worker.tick - tick).toBeOneOf([0, 1])
        }
        result.destroy()
    })

    it('a press that no player answers is not waited for: later pauses are where the music is', async () => {
        const { api, press, result } = await playing(3 * BAR)
        await press()
        // An app turned alphaTab's player off: two presses get no answer. Then it is back.
        api.playPause = () => {}
        await press()
        await press()
        Reflect.deleteProperty(api, 'playPause')
        api.playerReady.fire()
        for (let i = 0; i < 2; i++) {
            api.click(1920)
            await press()
            api.music(13026)
            await press()
            expect(api.worker).toMatchObject({ playing: false, tick: 12480 })
        }
        result.destroy()
    })

    it('a player that answers at once (an app gave alphaTab another one): the same', async () => {
        const { api, press, result } = await playing(3 * BAR)
        await press()
        api.playPause = () => {
            api.worker.playing = !api.worker.playing
            api['state'](api.worker.playing)
        }
        await press()
        api.click(1920)
        await wait()
        api.music(13026)
        await press()
        expect(api.worker).toMatchObject({ playing: false, tick: 12480 })
        result.destroy()
    })

    it("a point just after the pause counts too when alphaTab's cursor has no beat: it seeks nowhere", async () => {
        // Just after a click in the score, before a frame.
        for (const [, ask, tick] of asked.slice(0, 2)) {
            const bar = await playing(3 * BAR)
            const { api, result } = bar
            api.music(13026)
            api.cursor = null
            api.pause()
            ask(bar)
            await wait()
            expect(api.calls).toEqual(['pause', `seek ${tick}`])
            expect(api.worker.tick).toBe(tick)
            result.destroy()
        }
    })

    it('a Stop just after the pause, in a loop: its start', async () => {
        const { api, button, result } = await playing(3 * BAR)
        api.playbackRange = { startTick: 3 * BAR, endTick: 5 * BAR }
        await wait()
        api.music(17900)
        api.pause()
        button('.mn-tab-stop').click()
        await wait()
        expect(api.worker).toMatchObject({ playing: false, tick: 3 * BAR })
        result.destroy()
    })

    it('a point chosen while it plays counts once: a later pause is where the music is', async () => {
        const { api, button, result } = await playing(3 * BAR)
        for (const [ask, last, to] of [
            [() => button('.mn-tab-part-name').click(), 5366, 4800],
            [() => api.click(3 * BAR), 17900, 17280],
            // A press on the score that seeks nowhere (a drag that a finger takes back).
            [() => api.beatMouseUp.fire(null), 17900, 17280]
        ] as const) {
            api.tickPosition = 3 * BAR
            api.play()
            await wait()
            api.music(13026)
            ask()
            await wait()
            api.music(last)
            api.pause()
            await wait()
            expect(api.worker).toMatchObject({ playing: false, tick: to })
        }
        result.destroy()
    })

    it('of two points the later one counts, also when it comes after the pause is said', async () => {
        const { api, button, result } = await playing(3 * BAR)
        let paused: (() => void) | null = null
        api.playerStateChanged.on((e) => {
            if (!(e as { state: number }).state) paused?.()
        })
        for (const [ask, tick] of [
            [() => api.click(1920), 1920],
            [() => button('.mn-tab-position [role="slider"]').dispatchEvent(END), 5 * BAR],
            // Paused, it plays from there.
            [() => button('.mn-tab-part-name').click(), 0]
        ] as const)
            for (const late of [false, true]) {
                api.tickPosition = 3 * BAR
                api.play()
                await wait()
                api.music(13026)
                api.pause()
                api.click(2880)
                const said = new Promise<void>((resolve) => (paused = resolve))
                if (late) await said
                ask()
                await wait()
                expect(api.worker.tick).toBe(tick)
            }
        result.destroy()
    })

    it('Pause, a point, Play in a row: it plays from the point', async () => {
        const { api, result } = await playing(3 * BAR)
        api.music(13026)
        api.pause()
        api.click(1920)
        api.play()
        await wait()
        expect(api.worker).toMatchObject({ playing: true, tick: 1920 })
        result.destroy()
    })

    it('Loop, or a new speed, just after the pause: the start of the beat, inside the loop', async () => {
        const bar = await playing(0)
        const { api, button, result } = bar
        const loop = button('.mn-tab-loop')
        for (const [last, to, looped] of [
            // Its range is the bar that plays: alphaTab goes to its start, the library back.
            [13026, 12480, 12480],
            // The same range, ahead of the music now: its start.
            [5366, 4800, 3 * BAR]
        ] as const)
            for (const late of [false, true])
                for (const [ask, rests] of [
                    [() => loop.click(), looped],
                    [() => (api.playbackSpeed = 0.5), to]
                ] as const) {
                    api.tickPosition = last - 1500
                    api.play()
                    await wait()
                    api.music(last)
                    api.pause()
                    ask()
                    if (late) api.music(last + 40)
                    await wait()
                    expect(api.worker.playing).toBe(false)
                    expect(api.worker.tick).toBe(rests)
                    if (loop.getAttribute('aria-pressed') === 'true') loop.click()
                    await wait()
                }
        result.destroy()
    })

    it('Pause and Play in a row with a count-in the library did not start: its seeks get no answer', async () => {
        const { api, seen, result } = await playing(3 * BAR)
        api.music(13026)
        api.countInVolume = 1
        api.pause()
        api.play()
        await wait()
        expect(api.worker.countIn).toBe(true)
        api.counted()
        api.music(13500)
        // A seek later on, to the place of alphaTab's own, is shown.
        api.tickPosition = 4800
        await wait()
        expect(seen.at(-1)).toBe(1)
        result.destroy()
    })

    it('a pause after such a count-in is where the music is', async () => {
        const { api, result } = await playing(3 * BAR)
        api.music(13026)
        api.countInVolume = 1
        api.pause()
        api.play()
        await wait()
        api.counted()
        api.music(17900)
        api.pause()
        await wait()
        expect(api.worker.tick).toBe(17280)
        result.destroy()
    })

    it("the end of an app's own count-in (a second Playing state) is no pause", async () => {
        const { api, press, result } = await playing(3 * BAR)
        api.music(13026)
        await press()
        api.calls.length = 0
        api.countInVolume = 1
        api.play()
        await wait()
        api.tickPosition = 1920
        api.counted()
        expect(api.calls).toEqual(['play', 'seek 1920'])
        await wait()
        result.destroy()
    })

    it('a Stop in a count-in, then a point: a seek to the start after it is shown', async () => {
        const { api, press, count, button, seen, result } = await playing(3 * BAR)
        api.music(13026)
        await press()
        count('start')
        await press()
        await press(button('.mn-tab-stop'))
        button('.mn-tab-position [role="slider"]').dispatchEvent(END)
        api.counted()
        await wait()
        expect(api.worker).toMatchObject({ playing: false, tick: 5 * BAR })
        // alphaTab's seek of a stop is answered before it says it stopped: nothing else to hide.
        api.click(0)
        await wait()
        expect(seen.at(-1)).toBe(0)
        result.destroy()
    })

    it('a pause where alphaTab made no seek of its own hides no later one', async () => {
        const { api, seen, result } = await playing(3 * BAR)
        api.music(13026)
        api.pause()
        // alphaTab's cursor has no beat after a click; the music said one more position.
        api.click(1920)
        api.music(17900, 0)
        await wait()
        expect(api.worker).toMatchObject({ playing: false, tick: 1920 })
        api.tickPosition = 17900
        await wait()
        expect(seen.at(-1)).toBe(5)
        result.destroy()
    })

    it("a Pause in a count-in has its own place: one seek after alphaTab's", async () => {
        const { api, press, count, seen, result } = await playing(3 * BAR)
        api.music(13026)
        await press()
        count('start')
        await press()
        expect(api.worker.countIn).toBe(true)
        await press()
        api.calls.length = seen.length = 0
        api.counted()
        await wait()
        expect(api.calls).toEqual(['pause', 'seek 4800', 'seek 12481'])
        // The position bar: 3 s, never 1 s.
        expect(new Set(seen)).toEqual(new Set([3]))
        result.destroy()
    })

    it("an app's own pause in a count-in gets no seek of the library: it would play every note it skips", async () => {
        const { api, press, count, result } = await playing(3 * BAR)
        api.music(13026)
        await press()
        count('start')
        await press()
        api.calls.length = 0
        api.pause()
        await wait()
        expect(api.calls).toEqual(['pause', 'seek 4800'])
        result.destroy()
    })

    it('the end of a pass with a count-in before every pass is no pause: the next one starts', async () => {
        const { api, count, button, result } = await playing(3 * BAR)
        button('.mn-tab-loop').click()
        count('pass')
        await wait()
        api.playbackRange = { startTick: 3 * BAR, endTick: 5 * BAR }
        await wait()
        api.music(5 * BAR)
        api.calls.length = 0
        api.playerFinished.fire()
        api.stop(true)
        await wait()
        expect(api.calls).toEqual(['play'])
        expect(api.worker).toEqual({ playing: true, tick: 3 * BAR, countIn: true })
        result.destroy()
    })

    it('the position bar never shows the first pass; a point chosen there after it does', async () => {
        const { api, press, seen, result } = await playing(3 * BAR)
        // The sound card says a last block of music after alphaTab said it is paused.
        api.playerStateChanged.on(() => {
            if (api.worker.tick === 17900) api.music(17940)
        })
        api.music(17900)
        seen.length = 0
        await press()
        // In seconds: bar 3 beat 3 is 4.5 s in the second pass, 2.5 s in the first.
        expect(api.calls).toEqual(['playPause', 'seek 9600', 'seek 17280'])
        expect(new Set(seen)).toEqual(new Set([5]))
        api.tickPosition = 9600
        await wait()
        expect(seen.at(-1)).toBe(3)
        result.destroy()
    })

    it('fails soft with another alphaTab: no lookup, a lookup that throws', async () => {
        for (const broken of [null, { masterBars: [] }]) {
            const { api, play, result } = await playing(3 * BAR)
            api.music(13026)
            const { tickCache } = api
            api.playerStateChanged.on(() => (api.tickCache = tickCache))
            const state = api.playerStateChanged.fire
            // alphaTab's own answer has its lookup; the library's listener doesn't.
            api.playerStateChanged.fire = (e) => {
                api.tickCache = broken as unknown as typeof tickCache
                state(e)
            }
            play.click()
            await wait()
            expect(api.calls).toEqual(['playPause', 'seek 4800'])
            expect(play.getAttribute('aria-label')).toBe('Play')
            result.destroy()
        }
    })
})

describe('the alphaTab the library is built with (#241)', () => {
    it("still pauses in the first pass of the cursor's beat", () => {
        // Why a pause seeks again (`pausedAt`). When this fails after an alphaTab update, pause in
        // the second pass of a repeat without the library's seek: if alphaTab stays in that pass
        // now, `pause.ts` can go.
        const { lookup } = midiOf(TWICE)
        const cursor = lookup.findBeat(new Set([0]), 13026)!
        expect(cursor.start).toBe(12480)
        const player = { tickPosition: 13026 }
        answer({ state: 0, stopped: false }, cursor, lookup, player)
        expect(player.tickPosition).toBe(4800)
        // A stop and a start seek nowhere: only a pause does.
        for (const e of [
            { state: 0, stopped: true },
            { state: 1, stopped: false }
        ]) {
            const other = { tickPosition: 13026 }
            answer(e, cursor, lookup, other)
            expect(other.tickPosition).toBe(13026)
        }
    })
})
