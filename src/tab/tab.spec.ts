import { describe, expect, it } from 'bun:test'
import * as alphaTab from '@coderline/alphatab'
import { volumeChanged } from '../playback/live-volume.js'
import { listeners } from '../playback/listeners.fixture.js'
import {
    alphaTabCdn,
    ALPHATAB_VERSION,
    createSoundfontPlayer,
    exportGp7,
    exportMidi,
    hideDefaultDynamics,
    parseTabSource,
    renderTab,
    scoreToAlphaTex,
    soundfontPlayer,
    TAB_SETTING_KEYS,
    TAB_SETTING_LINE,
    type AlphaTabModule,
    type TabSettingKey
} from './index.js'
import { textTabToAlphaTex } from '../convert/text-tab.js'
import { chordSheetToChordPro } from '../convert/chord-sheet.js'
import { withLanguage } from '../i18n/translate.js'

describe('parseTabSource', () => {
    it('reads the settings on top, then the alphaTex', () => {
        expect(parseTabSource('tab', ':4 3.3 0.2')).toEqual({
            staves: 'tab',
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
            tex: ':4 3.3 0.2',
            texLine: 0,
            fromText: false
        })
        const parsed = parseTabSource('score', 'staves: both\ntracks: 1 2\n\n:4 3.3')
        expect(parsed).toMatchObject({
            staves: 'both',
            stavesWritten: true,
            tracks: [1, 2],
            tex: ':4 3.3',
            texLine: 3
        })
        expect(parseTabSource('tab', 'file: [[Songs/Blues.gp|Blues]]').file).toBe('Songs/Blues.gp')
    })

    it('reads the hand of the neck that follows the music, left or right, any case (#100)', () => {
        expect(parseTabSource('tab', 'hand: Left\n:4 3.3').hand).toBe('left')
        expect(parseTabSource('tab', 'hand: right\n:4 3.3')).toMatchObject({
            hand: 'right',
            tex: ':4 3.3'
        })
        // A wrong hand changes only the neck: a message, and the music is still read.
        expect(parseTabSource('tab', 'hand: both\n:4 3.3')).toMatchObject({
            hand: null,
            tex: ':4 3.3',
            notes: ['hand: use left or right, got "both"']
        })
    })

    it('reads a text tab pasted from the web as the tab it shows (#71)', () => {
        // Before: alphaTab's "No alphaTex data found".
        const parsed = parseTabSource(
            'tab',
            'staves: both\n\ne|--0--3--|\nB|--1--0--|\nG|--0--0--|\nD|--2--0--|'
        )
        expect(parsed).toMatchObject({
            staves: 'both',
            tex: ':2 (0.1 1.2 0.3 2.4) (3.1 0.2 0.3 0.4)',
            fromText: true
        })
        // alphaTex stays as written.
        expect(parseTabSource('tab', ':4 0.6 2.5 | 3.4').fromText).toBe(false)
    })

    it('reads mute: and solo: for the track mixer (#96), and keeps the music for a wrong one', () => {
        const parsed = parseTabSource('tab', 'Mute: 2, 3\nsolo: 1\n:4 3.3')
        expect(parsed).toMatchObject({ mute: [2, 3], solo: [1], notes: [], tex: ':4 3.3' })
        // The last line wins, as for every setting.
        expect(parseTabSource('tab', 'mute: 1\nmute: 2\n:4 3.3').mute).toEqual([2])
        const wrong = parseTabSource('tab', 'mute: bass\nsolo: 0\n:4 3.3')
        expect(wrong).toMatchObject({ mute: null, solo: null, tex: ':4 3.3' })
        expect(wrong.notes).toEqual([
            'mute: use track numbers from 1, such as 2 3, got "bass"',
            'solo: use track numbers from 1, such as 2 3, got "0"'
        ])
        expect(withLanguage('fr', () => parseTabSource('tab', 'solo: x\n:4 3.3')).notes).toEqual([
            'solo: utilisez des numéros de piste à partir de 1, comme 2 3, reçu « x »'
        ])
    })

    it('keeps a Solo: line of a pasted text tab as part of the tab, with no message (#96)', () => {
        const strings = ['e|---5---7---|', 'B|-----------|', 'G|-----------|']
        const more = ['D|-----------|', 'A|-----------|', 'E|-----------|']
        for (const label of ['Solo:', 'Solo: (bars 9-16)', 'mute: the 2nd time']) {
            const text = [label, ...strings, ...more].join('\n')
            const parsed = parseTabSource('tab', text)
            // As before mute: and solo: existed: the whole text is the tab, label included.
            expect(parsed).toMatchObject({ solo: null, mute: null, notes: [], fromText: true })
            expect(parsed.tex).toBe(textTabToAlphaTex(text)!)
            expect(parsed.texLine).toBe(0)
        }
        // After settings, too.
        const after = parseTabSource('tab', ['tracks: 1', 'Solo:', ...strings, ...more].join('\n'))
        expect(after).toMatchObject({
            tracks: [1],
            solo: null,
            notes: [],
            fromText: true,
            texLine: 1
        })
        // Track numbers stay a setting, and a wrong value in alphaTex keeps its message.
        const numbers = parseTabSource('tab', ['solo: 1', ...strings, ...more].join('\n'))
        expect(numbers).toMatchObject({ solo: [1], notes: [], fromText: true })
        expect(parseTabSource('tab', 'Solo:\n:4 3.3').notes).toEqual([
            'solo: use track numbers from 1, such as 2 3, got ""'
        ])
        expect(parseTabSource('tab', 'solo: guitar\n:4 3.3').notes).toEqual([
            'solo: use track numbers from 1, such as 2 3, got "guitar"'
        ])
    })

    it('exports the keys it reads (#238): the same list, frozen, and its pattern, for an app that splits the settings from the music', () => {
        // A value each key takes as a setting, and a sign that it was read.
        const read: Record<
            TabSettingKey,
            [string, (p: ReturnType<typeof parseTabSource>) => unknown]
        > = {
            staves: ['both', (p) => p.stavesWritten],
            file: ['[[Song.gp]]', (p) => p.file],
            track: ['2', (p) => p.tracks],
            tracks: ['1 2', (p) => p.tracks],
            engine: ['sonivox', (p) => p.engine],
            layout: ['line', (p) => p.layout === 'line'],
            names: ['on', (p) => p.names],
            mute: ['2', (p) => p.mute],
            solo: ['1', (p) => p.solo],
            hand: ['left', (p) => p.hand],
            loop: ['5-8', (p) => p.loop]
        }
        expect<string[]>([...TAB_SETTING_KEYS].sort()).toEqual(Object.keys(read).sort())
        expect(Object.isFrozen(TAB_SETTING_KEYS)).toBe(true)
        for (const key of TAB_SETTING_KEYS) {
            const [value, sign] = read[key]
            for (const written of [
                key,
                key.toUpperCase(),
                `  ${key[0]!.toUpperCase()}${key.slice(1)}`
            ]) {
                const line = `${written} : ${value}`
                // The pattern and the parser: the same line is a setting for both.
                expect(TAB_SETTING_LINE.exec(line)?.slice(1)).toEqual([written.trim(), value])
                const parsed = parseTabSource('tab', `${line}\n:4 3.3`)
                expect(sign(parsed)).toBeTruthy()
                expect(parsed.texLine).toBe(1)
            }
        }
        // A word that is no key starts the music, for both.
        for (const line of ['tempo: 120', 'Loop x2', 'loops: 5-8', '\\track "Guitar"']) {
            expect(TAB_SETTING_LINE.test(line)).toBe(false)
            expect(() => parseTabSource('tab', `${line}\n:4 3.3`)).not.toThrow()
            expect(parseTabSource('tab', `${line}\n:4 3.3`).texLine).toBe(0)
        }
        // A line split on "\n" from a CRLF text keeps its "\r": still a setting, the value without it.
        expect(TAB_SETTING_LINE.exec('loop: 5-8\r')?.slice(1)).toEqual(['loop', '5-8'])
        expect(TAB_SETTING_LINE.exec('Solo: (bars 9-16)\r')?.slice(1)).toEqual([
            'Solo',
            '(bars 9-16)'
        ])
    })

    it('throws on a key with no branch of its own (#238): a key added to the list must get one', () => {
        // The pattern as if the list had one more key, `speed`, which the parser has no branch for.
        const exec = TAB_SETTING_LINE.exec.bind(TAB_SETTING_LINE)
        TAB_SETTING_LINE.exec = (line) => /^\s*(speed)\s*:\s*(.*)$/i.exec(line) ?? exec(line)
        try {
            // The parser throws: neither taken as `tracks:` nor skipped without a word.
            expect(() => parseTabSource('tab', 'speed: 2\n:4 3.3')).toThrow('speed')
        } finally {
            TAB_SETTING_LINE.exec = exec
        }
        expect(parseTabSource('tab', 'tracks: 2\n:4 3.3').tracks).toEqual([2])
    })

    it('says what to write', () => {
        expect(() => parseTabSource('tab', '')).toThrow('Write the music in alphaTex')
        expect(() => parseTabSource('tab', 'staves: piano')).toThrow(
            'staves: use tab, score or both'
        )
        expect(() => parseTabSource('tab', 'tracks: 0\n:4 3.3')).toThrow('tracks:')
    })
})

describe('import and export', () => {
    const at = alphaTab
    it('exports Guitar Pro 7 and MIDI, and reads a score file back as alphaTex', () => {
        const gp = exportGp7(at, ':4 3.3 0.2 1.2 0.1')
        expect(String.fromCharCode(gp[0]!, gp[1]!)).toBe('PK')
        const midi = exportMidi(at, ':4 3.3 0.2 1.2 0.1')
        expect(String.fromCharCode(...midi.slice(0, 4))).toBe('MThd')
        const tex = scoreToAlphaTex(at, gp)
        expect(tex).toContain('\\tuning')
        expect(tex).toContain('3.3')
    })

    it('turns a text tab into alphaTex that alphaTab reads', () => {
        const tex = textTabToAlphaTex(
            [
                'e|-----0---|---------3-|',
                'B|---1---1-|-----0----|',
                'G|-0-------|---0---0--|',
                'D|2--------|-0--------|',
                'A|---------|----------|',
                'E|---------|3---------|'
            ].join('\n')
        )!
        expect(tex).toBe(':8 2.4 0.3 1.2 0.1 1.2 r :4 r |\n:8 3.6 0.4 0.3 0.2 0.3 3.1 :4 r')
        const score = at.importer.ScoreLoader.loadAlphaTex(tex)
        expect(score.tracks[0]!.staves[0]!.bars).toHaveLength(2)
        expect(textTabToAlphaTex('no tab here')).toBeNull()
        expect(
            textTabToAlphaTex('e|--12--(10)--|\nB|-----------|\nG|-----------|\nD|-----------|')
        ).toContain('12.1')
    })

    it('turns a chord sheet into ChordPro', () => {
        expect(
            chordSheetToChordPro(
                '[Chorus]\nG         D/F#        Em\nHello there little world\nC   G\n'
            )
        ).toBe('{comment: Chorus}\n[G]Hello ther[D/F#]e little wor[Em]ld\n[C] [G]')
        expect(chordSheetToChordPro('Just words\nAnd more')).toBe('Just words\nAnd more')
    })

    it('knows where web pages load alphaTab from', () => {
        expect(alphaTabCdn().script).toContain(`@coderline/alphatab@${ALPHATAB_VERSION}/`)
    })
})

/** An alphaTab stand-in: draws nothing, reports success, or the error it's told to. */
function fakeAlphaTab(error?: unknown): AlphaTabModule {
    const emitter = () => {
        const handlers: ((e: unknown) => void)[] = []
        return {
            on: (h: (e: unknown) => void) => handlers.push(h),
            fire: (e?: unknown) => handlers.forEach((h) => h(e))
        }
    }
    class Api {
        renderFinished = emitter()
        postRenderFinished = emitter()
        error = emitter()
        playerStateChanged = emitter()
        playerPositionChanged = emitter()
        soundFontLoaded = emitter()
        playerReady = emitter()
        scoreLoaded = emitter()
        renderer = { partialRenderFinished: emitter() }
        settings = { player: {} as Record<string, unknown> }
        masterVolume = 1
        player: unknown = null
        updateSettings() {}
        playPause() {}
        loaded: unknown = null
        /** The score alphaTab would draw, after the scoreLoaded handlers ran. */
        score: alphaTab.model.Score | null = null
        tex(text: string, tracks?: number[] | 'all') {
            this.loaded = text
            queueMicrotask(() => {
                if (error) return this.error.fire(error)
                this.show(alphaTab.importer.ScoreLoader.loadAlphaTex(text), tracks)
            })
        }
        load(bytes: Uint8Array, tracks?: number[]) {
            this.loaded = bytes
            queueMicrotask(() => {
                // Not a real score file in most tests (no zip): only the drawing is faked then.
                const zip = bytes[0] === 0x50 && bytes[1] === 0x4b
                this.show(
                    zip ? alphaTab.importer.ScoreLoader.loadScoreFromBytes(bytes) : null,
                    tracks
                )
            })
            return true
        }
        show(score: alphaTab.model.Score | null, tracks?: number[] | 'all') {
            if (score) {
                // Like alphaTab: scoreLoaded fires before the drawing.
                this.score = score
                this.scoreLoaded.fire(score)
            }
            void tracks
            this.renderFinished.fire()
        }
        /** Redraws asked for after the first drawing (the view control). */
        renders = 0
        render() {
            this.renders++
            queueMicrotask(() => this.renderFinished.fire())
        }
        loadSoundFont() {}
        destroy() {}
    }
    return {
        AlphaTabApi: Api,
        FontFileFormat: { Woff2: 3 },
        LogLevel: { Warning: 2 },
        PlayerMode: { Disabled: 0, EnabledSynthesizer: 2 },
        ScrollMode: { Off: 0, Continuous: 1, OffScreen: 2 }
    } as unknown as AlphaTabModule
}

describe('createSoundfontPlayer', () => {
    it('loads a song with every diagram sound, so alphaTab loads the piano preset too', () => {
        const mod = fakeAlphaTab()
        const made: { loaded: unknown }[] = []
        const Base = mod.AlphaTabApi as unknown as new (...args: unknown[]) => { loaded: unknown }
        ;(mod as { AlphaTabApi: unknown }).AlphaTabApi = class extends Base {
            constructor(...args: unknown[]) {
                super(...args)
                made.push(this)
            }
        }
        const assets = {
            scriptFile: null,
            font: 'data:font/woff2;base64,',
            soundFont: new Uint8Array()
        }
        createSoundfontPlayer(mod, assets, document).play([{ midi: 60, time: 0, duration: 1 }], {
            sound: 'piano',
            volume: 1
        })
        const tex = made[0]!.loaded as string
        const real = alphaTab
        const score = real.importer.ScoreLoader.loadAlphaTex(tex)
        // The piano, the muted guitar, and every guitar a play may ask for (#103).
        expect(score.tracks.map((t) => t.playbackInfo.program).sort((a, b) => a - b)).toEqual([
            0, 24, 25, 27, 28, 29
        ])
    })
    // Its cursor follows what plays, and alphaTab scrolls the page to its cursor unless told not
    // to: the hidden host sits at the end of the page, so a click on a diagram scrolled the docs
    // page to the bottom (tens of thousands of pixels).
    it('never scrolls the page: its hidden instance has scrolling and the cursor off', () => {
        const mod = fakeAlphaTab()
        const settings: unknown[] = []
        const Base = mod.AlphaTabApi as unknown as new (...args: unknown[]) => object
        ;(mod as { AlphaTabApi: unknown }).AlphaTabApi = class extends Base {
            constructor(...args: unknown[]) {
                super(...args)
                settings.push(args[1])
            }
        }
        const assets = { scriptFile: null, font: 'data:font/woff2;base64,', soundFont: 'sf.sf2' }
        createSoundfontPlayer(mod, assets, document).play([{ midi: 60, time: 0, duration: 1 }], {
            sound: 'guitar',
            volume: 1
        })
        const player = (settings[0] as { player: { scrollMode?: unknown; enableCursor?: unknown } })
            .player
        expect(player.scrollMode).toBe(mod.ScrollMode.Off)
        expect(player.enableCursor).toBe(false)
    })
})

describe("destroy gives alphaTab's audio context back", () => {
    const assets = {
        scriptFile: null,
        font: 'data:font/woff2;base64,',
        soundFont: new Uint8Array()
    }
    /** A fake alphaTab whose player has a context already, and what `destroy` found on it. */
    const withContext = () => {
        const mod = fakeAlphaTab()
        const speakers = {}
        const context = Object.create({ destination: speakers }) as { destination: unknown }
        const taken = () => Object.getOwnPropertyDescriptor(context, 'destination') !== undefined
        const Base = mod.AlphaTabApi as unknown as new (...args: unknown[]) => object
        ;(mod as { AlphaTabApi: unknown }).AlphaTabApi = class extends Base {
            player = { output: { context } }
            destroy() {
                throw new Error('gone already')
            }
        }
        return { mod, taken }
    }

    it('a tab, also one that alphaTab fails to destroy', async () => {
        const { mod, taken } = withContext()
        const result = renderTab('tab', ':4 3.3', document.createElement('div'), {
            alphaTab: mod,
            assets
        })
        await result.ready
        expect(taken()).toBe(true)
        result.destroy()
        // Once alphaTab has let go of its output, which it does after its destroy returned.
        expect(taken()).toBe(true)
        await new Promise((r) => setTimeout(r, 0))
        expect(taken()).toBe(false)
        expect(() => result.destroy()).not.toThrow()
    })

    it("the diagrams' player", async () => {
        const { mod, taken } = withContext()
        const player = createSoundfontPlayer(mod, assets, document)
        player.play([{ midi: 60, time: 0, duration: 1 }], { sound: 'piano', volume: 1 }).stop()
        expect(taken()).toBe(true)
        player.destroy()
        expect(taken()).toBe(true)
        await new Promise((r) => setTimeout(r, 0))
        expect(taken()).toBe(false)
        expect(() => player.destroy()).not.toThrow()
    })

    it("the diagrams' player in the middle of a play with the app's click: it stops listening", async () => {
        const mod = fakeAlphaTab()
        type Fake = { soundFontLoaded: { fire(): void }; playerReady: { fire(): void } }
        const made: Fake[] = []
        const reports = new Set<unknown>()
        const gain = { gain: { value: 1 }, connect() {}, disconnect() {} }
        const context = Object.assign(
            Object.create({ destination: {} }) as { destination: unknown },
            {
                createGain: () => gain
            }
        )
        const worklet = {
            connect() {},
            disconnect() {},
            port: {
                addEventListener: (_: string, f: unknown) => reports.add(f),
                removeEventListener: (_: string, f: unknown) => reports.delete(f)
            }
        }
        const Base = mod.AlphaTabApi as unknown as new (...args: unknown[]) => Fake
        ;(mod as { AlphaTabApi: unknown }).AlphaTabApi = class extends Base {
            // alphaTab connects its output node to its context's destination at each play.
            player = {
                output: { context, worklet },
                playOneTimeMidiFile: () => void context.destination,
                setChannelVolume() {},
                stop() {}
            }
            constructor(...args: unknown[]) {
                super(...args)
                made.push(this)
            }
        }
        const real = { ...mod, midi: alphaTab.midi } as unknown as AlphaTabModule
        const player = createSoundfontPlayer(real, assets, document)
        player.play([{ midi: 84, time: 0.2, duration: 0.05, kind: 'click' }], {
            sound: 'guitar',
            volume: 1,
            clickSound: () => {}
        })
        made[0]!.soundFontLoaded.fire()
        made[0]!.playerReady.fire()
        await new Promise((r) => setTimeout(r, 0))
        expect(reports.size).toBe(1)
        player.destroy()
        expect(reports.size).toBe(0)
    })
})

describe('createSoundfontPlayer readiness (review)', () => {
    it('plays only once the soundfont is loaded and the player is ready', async () => {
        const mod = fakeAlphaTab()
        type Fake = { soundFontLoaded: { fire(): void }; playerReady: { fire(): void } }
        const made: Fake[] = []
        const Base = mod.AlphaTabApi as unknown as new (...args: unknown[]) => Fake
        ;(mod as { AlphaTabApi: unknown }).AlphaTabApi = class extends Base {
            constructor(...args: unknown[]) {
                super(...args)
                made.push(this)
            }
        }
        let fallbackPlays = 0
        const fallback = { play: () => (fallbackPlays++, { stop() {} }) }
        const assets = {
            scriptFile: null,
            font: 'data:font/woff2;base64,',
            soundFont: new Uint8Array()
        }
        createSoundfontPlayer(mod, assets, document, fallback).play(
            [{ midi: 60, time: 0, duration: 1 }],
            {
                sound: 'piano',
                volume: 1
            }
        )
        made[0]!.soundFontLoaded.fire()
        await new Promise((r) => setTimeout(r, 0))
        // The fake has no player, so a play falls back: it must not happen before playerReady.
        expect(fallbackPlays).toBe(0)
        made[0]!.playerReady.fire()
        await new Promise((r) => setTimeout(r, 0))
        expect(fallbackPlays).toBe(1)
    })
})

describe('soundfont players say when their notes start (#41)', () => {
    const assets = {
        scriptFile: null,
        font: 'data:font/woff2;base64,',
        soundFont: new Uint8Array()
    }
    const note = [{ midi: 60, time: 0, duration: 1 }]

    it('calls onStart right after the synthesizer starts the notes', async () => {
        const order: string[] = []
        const api = {
            masterVolume: 1,
            playbackSpeed: 1,
            player: { playOneTimeMidiFile: () => order.push('play'), stop() {} }
        }
        const player = soundfontPlayer(alphaTab, () => api as never)
        expect(player.reportsStart).toBe(true)
        player.play(note, { sound: 'guitar', volume: 1, onStart: () => order.push('start') })
        await Promise.resolve()
        expect(order).toEqual(['play', 'start'])
        const stopped = player.play(note, {
            sound: 'guitar',
            volume: 1,
            onStart: () => order.push('late')
        })
        stopped.stop()
        await Promise.resolve()
        expect(order).not.toContain('late')
    })

    it('waits for the soundfont, then lets a fallback that says nothing start now', async () => {
        const mod = fakeAlphaTab()
        type Fake = { soundFontLoaded: { fire(): void }; playerReady: { fire(): void } }
        const made: Fake[] = []
        const Base = mod.AlphaTabApi as unknown as new (...args: unknown[]) => Fake
        ;(mod as { AlphaTabApi: unknown }).AlphaTabApi = class extends Base {
            constructor(...args: unknown[]) {
                super(...args)
                made.push(this)
            }
        }
        let started = 0
        const player = createSoundfontPlayer(mod, assets, document, { play: () => ({ stop() {} }) })
        expect(player.reportsStart).toBe(true)
        player.play(note, { sound: 'piano', volume: 1, onStart: () => started++ })
        made[0]!.soundFontLoaded.fire()
        await new Promise((r) => setTimeout(r, 0))
        expect(started).toBe(0)
        made[0]!.playerReady.fire()
        await new Promise((r) => setTimeout(r, 0))
        expect(started).toBe(1)
        player.destroy()
    })
})

describe('renderTab', () => {
    const assets = {
        scriptFile: null,
        font: 'data:font/woff2;base64,',
        soundFont: new Uint8Array()
    }
    const host = () => document.createElement('div')

    it('draws alphaTex with its player bar', async () => {
        const h = host()
        const result = renderTab('tab', ':4 3.3', h, { alphaTab: fakeAlphaTab(), assets })
        expect(await result.ready).toEqual({ ok: true, error: null })
        const labels = [...h.querySelectorAll('.mn-tab-bar button')]
            .filter((b) => !b.closest('.mn-settings-panel'))
            .map((b) => b.getAttribute('aria-label') ?? b.textContent)
        expect(labels).toEqual([
            'Play',
            'Stop',
            'Loop',
            'Metronome',
            // The fretboard that follows the music (#100).
            'Fretboard',
            // The tempo (#114).
            'Slower',
            'Show the speed in percent',
            'Faster',
            'Back to 100 %',
            // The options you rarely change, in a panel (#185).
            'Settings',
            // And full screen (#113).
            'Full screen'
        ])
        // The view control (#83), Note names (#112), Follow the music (#97), Count-in, and what
        // the fretboard lights (#100).
        const rows = [...h.querySelectorAll('.mn-settings-panel .mn-settings-row')].map(
            (row) => row.querySelector('.mn-settings-label')?.textContent
        )
        expect(rows).toEqual(['View', 'Note names', 'Follow the music', 'Count-in', 'Lit notes'])
        expect(h.querySelector('.mn-tab-time')?.textContent).toBe('')
    })

    it('never scrolls the page while it plays', async () => {
        // alphaTab's default (Continuous) scrolled the docs page by 200-500 px at each Play;
        // OffScreen jumped tens of thousands of pixels.
        const mod = fakeAlphaTab()
        const made: unknown[][] = []
        const Base = mod.AlphaTabApi as unknown as new (...args: unknown[]) => object
        ;(mod as { AlphaTabApi: unknown }).AlphaTabApi = class extends Base {
            constructor(...args: unknown[]) {
                super(...args)
                made.push(args)
            }
        }
        const result = renderTab('tab', ':4 3.3', host(), { alphaTab: mod, assets })
        await result.ready
        const settings = made[0]![1] as { player: { scrollMode?: number } }
        expect(settings.player.scrollMode).toBe(0)
    })

    it('tells the speed set on its bar, before the player starts too (Music Practice #70)', async () => {
        const h = host()
        const result = renderTab('tab', ':4 3.3', h, { alphaTab: fakeAlphaTab(), assets })
        await result.ready
        expect(result.speed()).toBe(1)
        // The tempo control (#114), in percent here.
        const unit = h.querySelector<HTMLButtonElement>('.mn-tab-bar .mn-tempo-unit')!
        if (unit.textContent === 'BPM') unit.click()
        const speed = h.querySelector<HTMLInputElement>('.mn-tab-bar .mn-tempo-value')!
        speed.value = '125'
        speed.dispatchEvent(new Event('change'))
        // The player starts at the first Play: alphaTab's playbackSpeed is still 1.
        expect(result.speed()).toBe(1.25)
        result.destroy()
        expect(result.speed()).toBe(1.25)
    })

    it('tells a speed of 1 when it has no player bar', async () => {
        const result = renderTab('tab', ':4 3.3', host(), {
            alphaTab: fakeAlphaTab(),
            assets,
            player: false
        })
        await result.ready
        expect(result.speed()).toBe(1)
    })

    it('draws a file the app finds, and says when it does not', async () => {
        const found = renderTab('score', 'file: [[Blues.gp]]', host(), {
            alphaTab: fakeAlphaTab(),
            assets,
            resolveFile: (link) => Promise.resolve(link === 'Blues.gp' ? new Uint8Array([1]) : null)
        })
        expect((await found.ready).ok).toBe(true)
        const missing = renderTab('score', 'file: [[Nope.gp]]', host(), {
            alphaTab: fakeAlphaTab(),
            assets,
            resolveFile: () => Promise.resolve(null)
        })
        expect(await missing.ready).toEqual({
            ok: false,
            error: `Couldn't find the file "Nope.gp"`
        })
    })

    it("shows alphaTab's first mistake with its place in the block", async () => {
        const cause = {
            parserDiagnostics: {
                items: [{ severity: 2, message: 'Group not closed.', start: { line: 1, col: 4 } }]
            }
        }
        const h = host()
        const result = renderTab('tab', 'staves: both\n:4 (3.3', h, {
            alphaTab: fakeAlphaTab(Object.assign(new Error('Error parsing alphaTex'), { cause })),
            assets
        })
        expect((await result.ready).error).toBe('line 2, column 4: Group not closed.')
        expect(h.querySelector('.mn-error-message')?.textContent).toBe(
            'tab: line 2, column 4: Group not closed.'
        )
    })

    it('gives the place of the mistake as data, in every language (#136)', async () => {
        const cause = {
            parserDiagnostics: {
                items: [{ severity: 2, message: 'Group not closed.', start: { line: 1, col: 4 } }]
            }
        }
        const fails = (language?: string) =>
            renderTab('tab', 'staves: both\n:4 (3.3', host(), {
                alphaTab: fakeAlphaTab(
                    Object.assign(new Error('Error parsing alphaTex'), { cause })
                ),
                assets,
                ...(language ? { language } : {})
            }).ready
        expect(await fails()).toEqual({
            ok: false,
            error: 'line 2, column 4: Group not closed.',
            line: 2,
            column: 4
        })
        expect(await fails('fr-BE')).toEqual({
            ok: false,
            error: 'ligne 2, colonne 4 : Group not closed.',
            line: 2,
            column: 4
        })
    })

    it('draws the bar in the language asked, English by default and when invalid (#136)', async () => {
        const labelsOf = async (language?: string) => {
            const h = host()
            const result = renderTab('tab', 'staves: both\n:4 3.3', h, {
                alphaTab: fakeAlphaTab(),
                assets,
                ...(language ? { language } : {})
            })
            await result.ready
            return [...h.querySelectorAll('.mn-tab-bar button')].map((b) =>
                b.getAttribute('aria-label')
            )
        }
        const english = await labelsOf()
        expect(english).toContain('Play')
        expect(await labelsOf('de')).toEqual(english)
        const french = await labelsOf('fr')
        expect(french).toContain('Lecture')
        expect(french).not.toContain('Play')
    })

    it('says a French parse error in French, and keeps the keywords (#136)', async () => {
        const h = host()
        const result = renderTab('tab', 'staves: nope\n:4 3.3', h, {
            alphaTab: fakeAlphaTab(),
            assets,
            language: 'fr'
        })
        expect((await result.ready).error).toBe(
            'staves: utilisez tab, score ou both, reçu « nope »'
        )
    })

    it('keeps the block language for the Play button after the draw (#136)', async () => {
        const h = host()
        const result = renderTab('tab', ':4 3.3', h, {
            alphaTab: fakeAlphaTab(),
            assets,
            language: 'fr'
        })
        await result.ready
        // Another block of another language is drawn after: it must not change this one's.
        const other = host()
        await renderTab('tab', ':4 3.3', other, { alphaTab: fakeAlphaTab(), assets }).ready
        const play = h.querySelector<HTMLButtonElement>('.mn-tab-bar .mn-play-toggle')!
        expect(play.title).toBe('Lecture')
        expect(other.querySelector<HTMLButtonElement>('.mn-tab-bar .mn-play-toggle')!.title).toBe(
            'Play'
        )
    })

    it('draws every part right away, not only once an observer sees it (#82)', async () => {
        // Lazy loading drew a part only when an IntersectionObserver saw it: on a page that
        // isn't painted (an Obsidian window on another desktop, a PDF export) every part
        // stayed empty, with no error.
        for (const scriptFile of [null, 'blob:alphaTab']) {
            const mod = fakeAlphaTab()
            let core: Record<string, unknown> = {}
            const Base = mod.AlphaTabApi as unknown as new (...args: unknown[]) => object
            ;(mod as { AlphaTabApi: unknown }).AlphaTabApi = class extends Base {
                constructor(...args: unknown[]) {
                    super(...args)
                    core = (args[1] as { core: Record<string, unknown> }).core
                }
            }
            await renderTab('tab', ':8 0.6 0.3 0.2 0.1', host(), {
                alphaTab: mod,
                assets: { ...assets, scriptFile }
            }).ready
            expect(core['useWorkers']).toBe(Boolean(scriptFile))
            expect(core['enableLazyLoading']).toBe(false)
        }
    })
})

describe('tab blocks draw only what was written (#66)', () => {
    const at = alphaTab
    const hidden = (tex: string, file = false) => {
        const score = at.importer.ScoreLoader.loadAlphaTex(tex)
        hideDefaultDynamics(score, file ? null : tex)
        return score.stylesheet.hideDynamics
    }

    it('hides the forte alphaTab gives every beat, and keeps written dynamics', () => {
        expect(hidden(':4 3.3 0.2 1.2 0.1')).toBe(true)
        expect(hidden(':4 3.3{dy p} 0.2 1.2{dy f} 0.1')).toBe(false)
        // Written forte, or asked for.
        expect(hidden(':4 3.3{dy f} 0.2')).toBe(false)
        expect(hidden('\\showDynamics\n:4 3.3 0.2')).toBe(false)
        // A file: only its dynamics tell.
        expect(hidden(':4 3.3 0.2', true)).toBe(true)
        expect(hidden(':4 3.3{dy pp} 0.2', true)).toBe(false)
    })

    it('hides the "rendered by alphaTab" line, and shows a reused part again', async () => {
        const mod = fakeAlphaTab()
        let api: { renderer: { partialRenderFinished: { fire(e: unknown): void } } } | null = null
        const h = document.createElement('div')
        const result = renderTab('score', ':4 3.3', h, {
            alphaTab: mod,
            assets: {
                scriptFile: null,
                font: 'data:font/woff2;base64,',
                soundFont: new Uint8Array()
            },
            onApi: (a) => (api = a as never)
        })
        await result.ready
        expect(
            (api as unknown as { score: alphaTab.model.Score }).score.stylesheet.hideDynamics
        ).toBe(true)
        // alphaTab's drawing: one element per part, in .at-surface.
        const surface = h.querySelector('.mn-tab-surface')!
        const parts = surface.appendChild(document.createElement('div'))
        parts.className = 'at-surface'
        const part = parts.appendChild(document.createElement('div'))
        Object.assign(part, { layoutResultId: 'p1' })
        api!.renderer.partialRenderFinished.fire({
            id: 'p1',
            renderResult: '<svg><text>rendered by alphaTab</text></svg>'
        })
        expect(part.style.visibility).toBe('hidden')
        Object.assign(part, { layoutResultId: 'p2' })
        api!.renderer.partialRenderFinished.fire({ id: 'p2', renderResult: '<svg><g/></svg>' })
        expect(part.style.visibility).toBe('')
    })
})

describe('soundfontPlayer', () => {
    it('plays each note at its velocity, 100 when none is given', () => {
        let played: { tracks: { events: { noteKey?: number; noteVelocity?: number }[] }[] } | null =
            null
        const api = {
            masterVolume: 1,
            playbackSpeed: 1,
            player: { playOneTimeMidiFile: (midi: typeof played) => (played = midi), stop() {} }
        }
        const player = soundfontPlayer(alphaTab, () => api as never)
        player
            .play(
                [
                    { midi: 60, time: 0, duration: 0.5, velocity: 40 },
                    { midi: 64, time: 0, duration: 0.5 },
                    { midi: 67, time: 0, duration: 0.5, velocity: 300 }
                ],
                { sound: 'guitar', volume: 0.5 }
            )
            .stop()
        const noteOns = played!.tracks
            .flatMap((t) => t.events)
            .filter((e) => e.constructor.name === 'NoteOnEvent')
        expect(noteOns.map((e) => [e.noteKey, e.noteVelocity])).toEqual([
            [60, 40],
            [64, 100],
            [67, 127]
        ])
    })

    it('plays the guitar the play asks for, the steel-string one by default (#103)', () => {
        type Event = { program?: number; constructor: { name: string } }
        let played: { tracks: { events: Event[] }[] } | null = null
        const api = {
            masterVolume: 1,
            playbackSpeed: 1,
            player: { playOneTimeMidiFile: (midi: typeof played) => (played = midi), stop() {} }
        }
        const player = soundfontPlayer(alphaTab, () => api as never)
        const programOf = (options: Parameters<typeof player.play>[1]) => {
            player.play([{ midi: 60, time: 0, duration: 0.5 }], options).stop()
            return played!.tracks
                .flatMap((t) => t.events)
                .filter((e) => e.constructor.name === 'ProgramChangeEvent')
                .map((e) => e.program)
        }
        expect(programOf({ sound: 'guitar', volume: 1 })).toEqual([25])
        expect(programOf({ sound: 'guitar', volume: 1, guitar: 'nylon' })).toEqual([24])
        expect(programOf({ sound: 'guitar', volume: 1, guitar: 'clean' })).toEqual([27])
        expect(programOf({ sound: 'guitar', volume: 1, guitar: 'overdrive' })).toEqual([29])
        // A piano stays a piano.
        expect(programOf({ sound: 'piano', volume: 1, guitar: 'nylon' })).toEqual([0])
    })

    it('lets the last notes ring: the song ends half a second after them (#59)', () => {
        type Event = { tick: number; constructor: { name: string } }
        let played: { division: number; tracks: { events: Event[] }[] } | null = null
        const api = {
            masterVolume: 1,
            playbackSpeed: 1,
            player: { playOneTimeMidiFile: (midi: typeof played) => (played = midi), stop() {} }
        }
        const player = soundfontPlayer(alphaTab, () => api as never)
        player.play([{ midi: 60, time: 0, duration: 1 }], { sound: 'piano', volume: 1 }).stop()
        const events = played!.tracks.flatMap((t) => t.events)
        const last = Math.max(...events.map((e) => e.tick))
        const noteOff = events.find((e) => e.constructor.name === 'NoteOffEvent')!
        expect(noteOff.tick).toBe(played!.division)
        expect(last).toBe(played!.division * 1.5)
    })
})

describe('renderTab, drums (#37)', () => {
    const assets = {
        scriptFile: null,
        font: 'data:font/woff2;base64,',
        soundFont: new Uint8Array()
    }
    /** The stave profile renderTab asks alphaTab for, and what each staff shows. */
    async function stavesOf(language: 'tab' | 'score', source: string, bytes?: Uint8Array) {
        const mod = fakeAlphaTab()
        let profile: unknown
        const made: { score: alphaTab.model.Score | null }[] = []
        const Base = mod.AlphaTabApi as unknown as new (...args: unknown[]) => {
            score: alphaTab.model.Score | null
        }
        ;(mod as { AlphaTabApi: unknown }).AlphaTabApi = class extends Base {
            constructor(...args: unknown[]) {
                super(...args)
                profile = (args[1] as { display: { staveProfile: unknown } }).display.staveProfile
                made.push(this)
            }
        }
        const h = document.createElement('div')
        document.body.appendChild(h)
        await renderTab(language, source, h, {
            alphaTab: mod,
            assets,
            resolveFile: () => Promise.resolve(bytes ?? null)
        }).ready
        h.remove()
        const staves = made[0]!.score!.tracks.map((t) =>
            t.staves
                .map((s) =>
                    [
                        s.showStandardNotation ? 'score' : '',
                        s.showTablature ? 'tab' : '',
                        s.showSlash ? 'slash' : '',
                        s.showNumbered ? 'numbered' : ''
                    ]
                        .filter(Boolean)
                        .join('+')
                )
                .join(' ')
        )
        const clefs = made[0]!.score!.tracks.map((t) => t.staves[0]!.bars.map((b) => b.clef))
        return { profile, staves, clefs }
    }

    const drums = textTabToAlphaTex('HH|x-x-x-x-|\nS |--o---o-|\nB |o---o---|')!
    const band = `\\track "Guitar"\n:4 3.3 0.2 1.2 0.1\n\\track "Drums"\n${drums}`

    it('draws drums as notation in a tab block, staff by staff: drums have no tablature', async () => {
        // No stave profile: alphaTab's default leaves each staff to say what it shows.
        expect(await stavesOf('tab', drums)).toMatchObject({
            profile: undefined,
            staves: ['score']
        })
        expect((await stavesOf('tab', ':8 0.1 3.1')).staves).toEqual(['tab'])
        // The guitar keeps its tablature only; the drums get notation.
        expect((await stavesOf('tab', band)).staves).toEqual(['tab', 'score'])
        expect((await stavesOf('score', band)).staves).toEqual(['score', 'score'])
        expect((await stavesOf('tab', `staves: both\n${band}`)).staves).toEqual([
            'score+tab',
            'score'
        ])
    })

    it('gives drums the percussion clef, and leaves the guitar its own', async () => {
        const { clefs } = await stavesOf('tab', band)
        expect(clefs[1]!.every((c) => c === alphaTab.model.Clef.Neutral)).toBe(true)
        expect(clefs[0]!.every((c) => c !== alphaTab.model.Clef.Neutral)).toBe(true)
    })

    it('chooses the staves of a score file too (Guitar Pro drums in a tab block)', async () => {
        const gp = exportGp7(alphaTab, band)
        expect((await stavesOf('tab', 'file: [[Band.gp]]', gp)).staves).toEqual(['tab', 'score'])
        expect((await stavesOf('score', 'file: [[Band.gp]]', gp)).staves).toEqual([
            'score',
            'score'
        ])
    })
})

describe('renderTab, the view control (Music Practice #83)', () => {
    const assets = {
        scriptFile: null,
        font: 'data:font/woff2;base64,',
        soundFont: new Uint8Array()
    }
    type Made = { score: alphaTab.model.Score | null; renders: number }
    async function draw(
        language: 'tab' | 'score',
        source: string,
        options: Partial<Parameters<typeof renderTab>[3]> = {}
    ) {
        const mod = fakeAlphaTab()
        const made: Made[] = []
        const Base = mod.AlphaTabApi as unknown as new (...args: unknown[]) => Made
        ;(mod as { AlphaTabApi: unknown }).AlphaTabApi = class extends Base {
            constructor(...args: unknown[]) {
                super(...args)
                made.push(this)
            }
        }
        const h = document.createElement('div')
        const result = renderTab(language, source, h, { alphaTab: mod, assets, ...options })
        await result.ready
        const api = made[0]!
        const buttons = () =>
            [...h.querySelectorAll<HTMLButtonElement>('.mn-tab-views .mn-tab-view')].map(
                (b) => `${b.textContent}${b.getAttribute('aria-pressed') === 'true' ? '*' : ''}`
            )
        const click = (label: string) =>
            [...h.querySelectorAll<HTMLButtonElement>('.mn-tab-views button')]
                .find((b) => b.textContent === label)!
                .click()
        const keep = () => h.querySelector<HTMLButtonElement>('.mn-tab-keep')
        const staves = () =>
            api.score!.tracks.map((t) =>
                t.staves
                    .map((s) =>
                        [s.showStandardNotation ? 'score' : '', s.showTablature ? 'tab' : '']
                            .filter(Boolean)
                            .join('+')
                    )
                    .join(' ')
            )
        return { h, api, buttons, click, keep, staves }
    }

    const drums = textTabToAlphaTex('HH|x-x-x-x-|\nS |--o---o-|\nB |o---o---|')!
    const band = `\\track "Guitar"\n:4 3.3 0.2 1.2 0.1\n\\track "Drums"\n${drums}`

    it('shows Tab, Score and Both in the bar, the view drawn pressed', async () => {
        const tab = await draw('tab', ':4 3.3 0.2')
        expect(tab.buttons()).toEqual(['Tab*', 'Score', 'Both'])
        // No staves: line: the pressed button says it's the default.
        const title = tab.h.querySelector<HTMLButtonElement>('[data-staves="tab"]')!.title
        expect(title).toContain('the default')
        expect((await draw('score', ':4 3.3 0.2')).buttons()).toEqual(['Tab', 'Score*', 'Both'])
        const both = await draw('tab', 'staves: both\n:4 3.3 0.2')
        expect(both.buttons()).toEqual(['Tab', 'Score', 'Both*'])
        expect(both.h.querySelector<HTMLButtonElement>('[data-staves="both"]')!.title).toContain(
            "this block's staves: line"
        )
    })

    it('draws the loaded score again in the view clicked, without loading it again', async () => {
        const { api, buttons, click, staves } = await draw('tab', ':4 3.3 0.2')
        const score = api.score
        click('Score')
        expect(buttons()).toEqual(['Tab', 'Score*', 'Both'])
        expect(staves()).toEqual(['score'])
        expect(api.renders).toBe(1)
        expect(api.score).toBe(score)
        click('Both')
        expect(staves()).toEqual(['score+tab'])
        click('Both')
        expect(api.renders).toBe(2)
    })

    it('shows slash staves again in Both after another view hid them', async () => {
        const { api, click } = await draw('tab', 'staves: both\n\\staff {slash tabs}\n:4 3.3 0.2')
        const staff = () => api.score!.tracks[0]!.staves[0]!
        expect(staff().showSlash).toBe(true)
        click('Tab')
        expect(staff().showSlash).toBe(false)
        click('Both')
        expect(staff().showSlash).toBe(true)
    })

    it('has no view control for drums or piano alone, and keeps it for a band', async () => {
        expect((await draw('tab', drums)).buttons()).toEqual([])
        expect((await draw('score', ':4 C4 E4 G4')).buttons()).toEqual([])
        // Only the drums drawn (tracks: 2): one view.
        expect((await draw('tab', `tracks: 2\n${band}`)).buttons()).toEqual([])
        const mixed = await draw('score', band)
        expect(mixed.buttons()).toEqual(['Tab', 'Score*', 'Both'])
        mixed.click('Tab')
        expect(mixed.staves()).toEqual(['tab', 'score'])
    })

    it('offers Keep this view only with onKeepView, once the view differs', async () => {
        expect((await draw('tab', ':4 3.3')).keep()).toBeNull()
        const kept: string[] = []
        const block = await draw('tab', ':4 3.3', { onKeepView: (s) => kept.push(s) })
        expect(block.keep()!.hidden).toBe(true)
        block.click('Score')
        expect(block.keep()!.hidden).toBe(false)
        block.keep()!.click()
        expect(kept).toEqual(['score'])
        block.click('Tab')
        expect(block.keep()!.hidden).toBe(true)
    })

    it('leaves the control out with views: false, and takes the app default view', async () => {
        expect((await draw('tab', ':4 3.3', { views: false })).buttons()).toEqual([])
        const text = await draw('score', ':4 3.3', { defaultStaves: 'tab' })
        expect(text.buttons()).toEqual(['Tab*', 'Score', 'Both'])
        expect(text.staves()).toEqual(['tab'])
        // A staves: line wins over the app default.
        const written = await draw('score', 'staves: score\n:4 3.3', { defaultStaves: 'tab' })
        expect(written.buttons()).toEqual(['Tab', 'Score*', 'Both'])
    })
})

describe('the tab and score bar looks and works like the other bars (#82)', () => {
    const assets = {
        scriptFile: null,
        font: 'data:font/woff2;base64,',
        soundFont: new Uint8Array()
    }
    const host = () => document.createElement('div')

    it('is a play bar below the score, always shown, with the shared icons and parts', async () => {
        const h = host()
        const result = renderTab('tab', ':4 3.3', h, { alphaTab: fakeAlphaTab(), assets })
        await result.ready
        const bar = h.querySelector('.mn-tab-bar')!
        expect(bar.classList.contains('mn-play')).toBe(true)
        expect(bar.classList.contains('mn-play-static')).toBe(true)
        expect(bar.getAttribute('aria-label')).toBe('Playback')
        const iconOf = (label: string) =>
            bar.querySelector(`button[aria-label="${label}"] svg`)!.getAttribute('class')
        // Count-in is a row of the settings panel (#185): a choice since #98 (decision 11).
        expect(bar.querySelector('.mn-settings-panel [role="group"].mn-tab-count')).not.toBeNull()
        expect(iconOf('Metronome')).toContain('mn-play-icon-click')
        expect(iconOf('Loop')).toContain('mn-play-icon-loop')
        // The tempo shows in BPM, with the speed in percent next to it (#114).
        expect(bar.querySelector<HTMLInputElement>('.mn-tempo-value')?.value).toBe(
            String(Math.round(result.api!.score!.tempo))
        )
        expect(bar.querySelector('.mn-tempo-unit')?.textContent).toBe('BPM')
        expect(bar.querySelector('.mn-tempo-other')?.textContent).toBe('· 100 %')
        // No volume on the bar: it is the app's.
        expect(bar.querySelector('input[aria-label="Volume"]')).toBeNull()
        result.destroy()
    })

    it("sits in a full-width area of the block, the container its narrow rules read (#185), after the neck and the position bar: the block's width still comes from the score", async () => {
        const h = host()
        const result = renderTab('tab', ':4 3.3', h, { alphaTab: fakeAlphaTab(), assets })
        await result.ready
        const bar = h.querySelector<HTMLElement>('.mn-tab-bar')!
        const area = bar.parentElement!
        expect(area.classList.contains('mn-tab-bar-area')).toBe(true)
        expect(area.parentElement).toBe(result.el)
        // The fretboard that follows the music (#100) goes above the bar, hidden until shown. The
        // position bar (#99) goes between them (see position-bar.spec.ts): none for a short riff,
        // nor for an alphaTab that makes no tick lookup, as this stand-in.
        expect(area.querySelector('.mn-tab-position')).toBeNull()
        const neck = area.querySelector<HTMLElement>('.mn-neck')!
        expect([...area.children].map((c) => c === bar || c === neck)).toEqual([true, true])
        expect(area.firstElementChild === neck && neck.hidden).toBe(true)
        // The panel and the app's buttons stay in the bar.
        expect(bar.querySelector('.mn-settings-panel')).not.toBeNull()
        expect(bar.querySelector('.mn-tab-views')).not.toBeNull()
        result.destroy()
    })

    it("plays at the app's volume, and follows it while it plays", async () => {
        const mod = fakeAlphaTab()
        const made: { masterVolume: number; player: unknown; playerReady: { fire(): void } }[] = []
        const Base = mod.AlphaTabApi as unknown as new (...args: unknown[]) => (typeof made)[0]
        ;(mod as { AlphaTabApi: unknown }).AlphaTabApi = class extends Base {
            constructor(...args: unknown[]) {
                super(...args)
                made.push(this)
            }
        }
        let volume = 0.3
        const h = host()
        const result = renderTab('tab', ':4 3.3', h, {
            alphaTab: mod,
            assets,
            volume: () => volume
        })
        await result.ready
        h.querySelector<HTMLButtonElement>('.mn-tab-bar button[aria-label="Play"]')!.click()
        // alphaTab has its player once it is ready.
        made[0]!.player = {}
        made[0]!.playerReady.fire()
        await new Promise((r) => setTimeout(r, 0))
        expect(made[0]!.masterVolume).toBe(0.3)
        volume = 0.6
        volumeChanged()
        expect(made[0]!.masterVolume).toBe(0.6)
        result.destroy()
        volume = 0.1
        volumeChanged()
        expect(made[0]!.masterVolume).toBe(0.6)
    })
})

describe('renderTab, full screen (#113)', () => {
    const assets = {
        scriptFile: null,
        font: 'data:font/woff2;base64,',
        soundFont: new Uint8Array()
    }
    type Made = {
        settings: { player: Record<string, unknown> }
        playerStateChanged: { fire(e: unknown): void }
        playerPositionChanged: { fire(e: unknown): void }
        updates: number
        options: { player: Record<string, unknown> }
    }
    /** A fake alphaTab that keeps the APIs it makes, the settings they got, and their updates. */
    const tracked = () => {
        const mod = fakeAlphaTab()
        const made: Made[] = []
        const Base = mod.AlphaTabApi as unknown as new (...args: unknown[]) => Made
        ;(mod as { AlphaTabApi: unknown }).AlphaTabApi = class extends Base {
            override updates = 0
            override options: Made['options']
            constructor(...args: unknown[]) {
                super(...args)
                this.options = args[1] as Made['options']
                made.push(this)
            }
            updateSettings() {
                this.updates++
            }
        }
        ;(mod as unknown as { synth: unknown }).synth = { PlayerState: { Paused: 0, Playing: 1 } }
        return { mod, made }
    }
    const full = (h: HTMLElement) =>
        h.querySelector<HTMLButtonElement>('.mn-tab-bar button[aria-label="Full screen"]')

    it('has a Full screen button at the end of the bar, unless the app turns it off', async () => {
        const h = document.createElement('div')
        const result = renderTab('tab', ':4 3.3', h, { alphaTab: fakeAlphaTab(), assets })
        await result.ready
        const buttons = [...h.querySelectorAll('.mn-tab-bar button')]
        expect(buttons.at(-1)).toBe(full(h)!)
        result.destroy()
        const off = document.createElement('div')
        const none = renderTab('tab', ':4 3.3', off, {
            alphaTab: fakeAlphaTab(),
            assets,
            fullScreen: false
        })
        await none.ready
        expect(full(off)).toBeNull()
        none.destroy()
    })

    it("scrolls only the score's own area, and only in full screen", async () => {
        const { mod, made } = tracked()
        const h = document.createElement('div')
        document.body.appendChild(h)
        const result = renderTab('tab', ':4 3.3', h, { alphaTab: mod, assets })
        await result.ready
        const api = made[0]!
        const surface = h.querySelector('.mn-tab-surface')!
        // The page is never what alphaTab scrolls (its default), and nothing follows at first (#89).
        expect(api.settings.player['scrollElement']).toBe(surface)
        // Not among the settings alphaTab starts with: those go to its workers, and an element
        // there broke the drawing's width.
        expect(api.options.player['scrollElement']).toBeUndefined()
        expect(api.options.player['scrollMode']).toBe(0)
        full(h)!.click()
        expect(result.el.classList.contains('mn-fullscreen')).toBe(true)
        expect(api.settings.player['scrollMode']).toBe(2)
        expect(api.updates).toBe(1)
        // A scroll by hand stops it; the music playing starts it again.
        surface.dispatchEvent(new Event('wheel'))
        expect(api.settings.player['scrollMode']).toBe(0)
        api.playerStateChanged.fire({ state: 0 })
        expect(api.settings.player['scrollMode']).toBe(0)
        api.playerStateChanged.fire({ state: 1 })
        expect(api.settings.player['scrollMode']).toBe(2)
        full(h)!.click()
        expect(result.el.classList.contains('mn-fullscreen')).toBe(false)
        expect(api.settings.player['scrollMode']).toBe(0)
        // Out of full screen, playing never turns it on.
        api.playerStateChanged.fire({ state: 1 })
        expect(api.settings.player['scrollMode']).toBe(0)
        result.destroy()
        h.remove()
    })

    const followOf = (h: HTMLElement) =>
        h.querySelector<HTMLButtonElement>('.mn-tab-bar .mn-tab-follow')!

    it('Follow is off at first, and never makes alphaTab scroll the page (#97, #89)', async () => {
        const { mod, made } = tracked()
        const h = document.createElement('div')
        document.body.appendChild(h)
        const result = renderTab('tab', ':4 3.3', h, { alphaTab: mod, assets })
        await result.ready
        const api = made[0]!
        const follow = followOf(h)
        expect(follow.getAttribute('aria-checked')).toBe('false')
        expect(api.updates).toBe(0)
        follow.click()
        expect(follow.getAttribute('aria-checked')).toBe('true')
        // The page is scrolled by the library's own steps: alphaTab's scrolling stays off.
        api.playerStateChanged.fire({ state: 1 })
        expect(api.settings.player['scrollMode'] ?? 0).toBe(0)
        // A scroll by hand pauses it; Play follows again.
        h.dispatchEvent(new Event('wheel', { bubbles: true }))
        expect(follow.classList.contains('mn-follow-paused')).toBe(true)
        expect(follow.getAttribute('aria-checked')).toBe('true')
        expect(follow.title).toContain('paused')
        // Said in words too, for touch screens (#185).
        expect(follow.textContent).toBe('Follow the music (paused)')
        api.playerStateChanged.fire({ state: 1 })
        expect(follow.classList.contains('mn-follow-paused')).toBe(false)
        expect(follow.hasAttribute('title')).toBe(false)
        expect(follow.textContent).toBe('Follow the music')
        // A click while paused follows again; the next one turns it off.
        h.dispatchEvent(new Event('wheel', { bubbles: true }))
        follow.click()
        expect(follow.classList.contains('mn-follow-paused')).toBe(false)
        expect(follow.getAttribute('aria-checked')).toBe('true')
        follow.click()
        expect(follow.getAttribute('aria-checked')).toBe('false')
        result.destroy()
        h.remove()
    })

    it('with Follow on, the page moves by the least that shows the system that plays', async () => {
        const { mod, made } = tracked()
        const h = document.createElement('div')
        document.body.appendChild(h)
        const result = renderTab('tab', ':4 3.3', h, { alphaTab: mod, assets })
        await result.ready
        const api = made[0]!
        const surface = h.querySelector<HTMLElement>('.mn-tab-surface')!
        const cursor = document.createElement('div')
        cursor.className = 'at-cursor-bar'
        let top = 100
        cursor.getBoundingClientRect = () => ({ top, bottom: top + 100 }) as DOMRect
        surface.appendChild(cursor)
        const win = h.ownerDocument.defaultView!
        const moves: number[] = []
        const scrollBy = win.scrollBy.bind(win)
        win.scrollBy = ((options: ScrollToOptions) => {
            moves.push(options.top ?? 0)
        }) as typeof win.scrollBy
        try {
            // Off: nothing moves.
            top = 5000
            api.playerPositionChanged.fire({ currentTime: 0, endTime: 1000, currentTick: 0 })
            expect(moves).toEqual([])
            followOf(h).click()
            api.playerPositionChanged.fire({ currentTime: 0, endTime: 1000, currentTick: 0 })
            expect(moves).toHaveLength(1)
            expect(moves[0]).toBeGreaterThan(0)
            // In view: no move.
            top = 100
            api.playerPositionChanged.fire({ currentTime: 0, endTime: 1000, currentTick: 0 })
            expect(moves).toHaveLength(1)
        } finally {
            win.scrollBy = scrollBy
        }
        result.destroy()
        h.remove()
    })

    it('with Follow on, leaves room for the bar and the neck above it, as tall as they are (#100)', async () => {
        const { mod, made } = tracked()
        const h = document.createElement('div')
        document.body.appendChild(h)
        const result = renderTab('tab', ':4 3.3', h, { alphaTab: mod, assets })
        await result.ready
        const api = made[0]!
        const surface = h.querySelector<HTMLElement>('.mn-tab-surface')!
        const cursor = document.createElement('div')
        cursor.className = 'at-cursor-bar'
        let top = 500
        cursor.getBoundingClientRect = () => ({ top, bottom: top + 100 }) as DOMRect
        surface.appendChild(cursor)
        // The bar 40 px tall; the area that stays at the bottom holds it and the neck above it.
        let area = 190
        const height = (el: Element, get: () => number) =>
            Object.defineProperty(el, 'offsetHeight', { configurable: true, get })
        height(h.querySelector('.mn-tab-bar')!, () => 40)
        height(h.querySelector('.mn-tab-bar-area')!, () => area)
        const win = h.ownerDocument.defaultView!
        const moves: number[] = []
        const scrollBy = win.scrollBy.bind(win)
        win.scrollBy = ((options: ScrollToOptions) => {
            moves.push(options.top ?? 0)
        }) as typeof win.scrollBy
        try {
            followOf(h).click()
            const view = win.innerHeight
            // The neck open: the system (and the next) shows above the whole area, 12 px apart.
            api.playerPositionChanged.fire({ currentTime: 0, endTime: 1000, currentTick: 0 })
            expect(moves).toEqual([top + 200 - (view - area - 12 - 16)])
            // The neck closed: the area is the bar alone, read again at the next system.
            area = 40
            top = 560
            api.playerPositionChanged.fire({ currentTime: 0, endTime: 1000, currentTick: 0 })
            expect(moves[1]).toBe(top + 200 - (view - area - 12 - 16))
        } finally {
            win.scrollBy = scrollBy
        }
        result.destroy()
        h.remove()
    })

    it('in full screen it follows by default; the button turns that off and on there', async () => {
        const { mod, made } = tracked()
        const h = document.createElement('div')
        document.body.appendChild(h)
        const result = renderTab('tab', ':4 3.3', h, { alphaTab: mod, assets })
        await result.ready
        const api = made[0]!
        const follow = followOf(h)
        full(h)!.click()
        expect(follow.getAttribute('aria-checked')).toBe('true')
        expect(api.settings.player['scrollMode']).toBe(2)
        follow.click()
        expect(follow.getAttribute('aria-checked')).toBe('false')
        expect(api.settings.player['scrollMode']).toBe(0)
        // Off by the reader's choice: the music playing doesn't turn it on again.
        api.playerStateChanged.fire({ state: 1 })
        expect(api.settings.player['scrollMode']).toBe(0)
        follow.click()
        expect(api.settings.player['scrollMode']).toBe(2)
        // Paused by a scroll there: a click follows again.
        h.querySelector('.mn-tab-surface')!.dispatchEvent(new Event('wheel'))
        expect(api.settings.player['scrollMode']).toBe(0)
        expect(follow.classList.contains('mn-follow-paused')).toBe(true)
        follow.click()
        expect(api.settings.player['scrollMode']).toBe(2)
        expect(follow.classList.contains('mn-follow-paused')).toBe(false)
        // Out of full screen: the button shows the page's own choice again (off).
        full(h)!.click()
        expect(follow.getAttribute('aria-checked')).toBe('false')
        expect(api.settings.player['scrollMode']).toBe(0)
        result.destroy()
        h.remove()
    })

    it('layout: line draws one line that follows the music in its own area', async () => {
        const { mod, made } = tracked()
        ;(mod as unknown as { LayoutMode: unknown }).LayoutMode = { Page: 0, Horizontal: 1 }
        const h = document.createElement('div')
        document.body.appendChild(h)
        const result = renderTab('tab', 'layout: line\n:4 3.3', h, { alphaTab: mod, assets })
        await result.ready
        const api = made[0]!
        expect(result.el.classList.contains('mn-tab-line')).toBe(true)
        expect(
            (api.options as unknown as { display: { layoutMode?: number } }).display.layoutMode
        ).toBe(1)
        // Only the score's own area scrolls (sideways): on from the start.
        expect(api.settings.player['scrollElement']).toBe(h.querySelector('.mn-tab-surface')!)
        expect(api.settings.player['scrollMode']).toBe(1)
        const follow = followOf(h)
        expect(follow.getAttribute('aria-checked')).toBe('true')
        follow.click()
        expect(api.settings.player['scrollMode']).toBe(0)
        result.destroy()
        // The default is the page layout.
        const page = renderTab('tab', ':4 3.3', h, { alphaTab: mod, assets })
        await page.ready
        expect(page.el.classList.contains('mn-tab-line')).toBe(false)
        expect(
            (made[1]!.options as unknown as { display: { layoutMode?: number } }).display.layoutMode
        ).toBeUndefined()
        page.destroy()
        h.remove()
    })

    const namesButton = (h: HTMLElement) =>
        h.querySelector<HTMLButtonElement>('.mn-tab-bar .mn-tab-names')!
    const lyricsOf = (api: Made) =>
        (
            api as unknown as {
                score: {
                    tracks: {
                        staves: { bars: { voices: { beats: { lyrics: string[] | null }[] }[] }[] }[]
                    }[]
                }
            }
        ).score.tracks[0]!.staves[0]!.bars[0]!.voices[0]!.beats.map((b) => b.lyrics)

    it('names: on writes the name of every note; the button turns them off and on (#112)', async () => {
        const { mod, made } = tracked()
        const h = document.createElement('div')
        document.body.appendChild(h)
        const result = renderTab('tab', 'names: on\n:4 0.6 3.6 (0.1 1.2 0.3).2', h, {
            alphaTab: mod,
            assets
        })
        await result.ready
        const api = made[0]! as Made & { renders: number }
        expect(lyricsOf(api)).toEqual([['E'], ['G'], ['E', 'C', 'G']])
        const button = namesButton(h)
        expect(button.getAttribute('aria-checked')).toBe('true')
        button.click()
        expect(lyricsOf(api)).toEqual([null, null, null])
        expect(api.renders).toBe(1)
        expect(button.getAttribute('aria-checked')).toBe('false')
        button.click()
        expect(lyricsOf(api)).toEqual([['E'], ['G'], ['E', 'C', 'G']])
        expect(api.renders).toBe(2)
        result.destroy()
        h.remove()
    })

    it('note names are off by default; the app sets the default and the naming', async () => {
        const { mod, made } = tracked()
        const h = document.createElement('div')
        document.body.appendChild(h)
        const plain = renderTab('tab', ':4 0.6 3.6', h, { alphaTab: mod, assets })
        await plain.ready
        expect(lyricsOf(made[0]!)).toEqual([null, null])
        expect(namesButton(h).getAttribute('aria-checked')).toBe('false')
        plain.destroy()
        const named = renderTab('tab', ':4 0.6 3.6', h, {
            alphaTab: mod,
            assets,
            names: true,
            naming: 'solfege'
        })
        await named.ready
        expect(lyricsOf(made[1]!)).toEqual([['Mi'], ['Sol']])
        named.destroy()
        // The block's own line wins over the app's default.
        const off = renderTab('tab', 'names: off\n:4 0.6 3.6', h, {
            alphaTab: mod,
            assets,
            names: true
        })
        await off.ready
        expect(lyricsOf(made[2]!)).toEqual([null, null])
        off.destroy()
        h.remove()
    })

    it('reads names: among the settings, and says what to write', () => {
        expect(parseTabSource('tab', 'names: on\n:4 3.3').names).toBe(true)
        expect(parseTabSource('tab', 'names: Off\n:4 3.3').names).toBe(false)
        expect(parseTabSource('tab', ':4 3.3').names).toBeNull()
        expect(() => parseTabSource('tab', 'names: maybe\n:4 3.3')).toThrow(
            'names: use on or off, got "maybe"'
        )
    })

    it('reads layout: among the settings, and says what to write', () => {
        expect(parseTabSource('tab', 'layout: Line\n:4 3.3').layout).toBe('line')
        expect(parseTabSource('tab', ':4 3.3').layout).toBe('page')
        expect(() => parseTabSource('tab', 'layout: wide\n:4 3.3')).toThrow(
            'layout: use page or line, got "wide"'
        )
    })

    it('a block removed in full screen leaves it', async () => {
        const { mod, made } = tracked()
        const h = document.createElement('div')
        document.body.appendChild(h)
        const result = renderTab('tab', ':4 3.3', h, { alphaTab: mod, assets })
        await result.ready
        full(h)!.click()
        const el = result.el
        result.destroy()
        expect(el.classList.contains('mn-fullscreen')).toBe(false)
        expect(made[0]!.settings.player['scrollMode']).toBe(0)
        h.remove()
    })
})

describe('renderTab, the settings panel (#185)', () => {
    const assets = {
        scriptFile: null,
        font: 'data:font/woff2;base64,',
        soundFont: new Uint8Array()
    }
    type Made = {
        countInVolume: number
        player: unknown
        playerReady: { fire(): void }
        playerStateChanged: { fire(e: unknown): void }
        settings: { player: Record<string, unknown> }
        renders: number
    }
    async function draw(source = ':4 3.3', options: Partial<Parameters<typeof renderTab>[3]> = {}) {
        const mod = fakeAlphaTab()
        ;(mod as unknown as { synth: unknown }).synth = { PlayerState: { Paused: 0, Playing: 1 } }
        const made: Made[] = []
        const Base = mod.AlphaTabApi as unknown as new (...args: unknown[]) => Made
        ;(mod as { AlphaTabApi: unknown }).AlphaTabApi = class extends Base {
            constructor(...args: unknown[]) {
                super(...args)
                made.push(this)
            }
        }
        const h = document.createElement('div')
        document.body.appendChild(h)
        const result = renderTab('tab', source, h, { alphaTab: mod, assets, ...options })
        await result.ready
        const q = <E extends Element>(selector: string) => h.querySelector<E>(selector)!
        const settings = q<HTMLButtonElement>('.mn-tab-bar .mn-settings-button')
        const panel = q<HTMLElement>('.mn-tab-bar .mn-settings-panel')
        const switchOf = (cls: string) => q<HTMLButtonElement>(`.mn-settings-panel .${cls}`)
        const view = (staves: string) =>
            q<HTMLButtonElement>(`.mn-settings-panel .mn-tab-view[data-staves="${staves}"]`)
        const marked = () => settings.classList.contains('mn-settings-changed')
        const done = () => {
            result.destroy()
            h.remove()
        }
        return { h, result, api: made[0]!, settings, panel, switchOf, view, marked, done }
    }

    it('puts the panel right after its button in the bar, before Full screen', async () => {
        const { h, settings, panel, done } = await draw()
        expect(settings.nextElementSibling).toBe(panel)
        expect(panel.nextElementSibling?.getAttribute('aria-label')).toBe('Full screen')
        expect(panel.hidden).toBe(true)
        // An app's buttons, added to the bar after the draw (Save BPM), stay on the bar.
        const own = h.querySelector('.mn-tab-bar')!.appendChild(document.createElement('button'))
        expect(own.closest('.mn-settings-panel')).toBeNull()
        done()
    })

    it('turns the count-in on and off from the panel, before and while it plays', async () => {
        const { api, switchOf, h, marked, done } = await draw()
        const count = switchOf('mn-tab-count')
        // One choice row (#98, decision 11); Every pass needs alphaTab's `playerFinished`,
        // which this stand-in lacks.
        expect(count.getAttribute('role')).toBe('group')
        const option = (value: string) =>
            count.querySelector<HTMLButtonElement>(`[data-value="${value}"]`)!
        expect([...count.querySelectorAll('button')].map((b) => b.textContent)).toEqual([
            'Off',
            'At the start'
        ])
        expect(option('off').getAttribute('aria-pressed')).toBe('true')
        option('start').click()
        expect(option('start').getAttribute('aria-pressed')).toBe('true')
        expect(marked()).toBe(true)
        h.querySelector<HTMLButtonElement>('.mn-tab-bar .mn-play-toggle')!.click()
        api.player = {}
        api.playerReady.fire()
        await new Promise((r) => setTimeout(r, 0))
        expect(api.countInVolume).toBe(1)
        option('off').click()
        expect(api.countInVolume).toBe(0)
        expect(marked()).toBe(false)
        done()
    })

    it("marks the button while a setting differs from the block's own, and Reset goes back", async () => {
        const kept: string[] = []
        const block = await draw('names: on\n:4 0.6 3.6', { onKeepView: (s) => kept.push(s) })
        const { api, settings, panel, switchOf, view, marked } = block
        expect(marked()).toBe(false)
        expect(settings.getAttribute('aria-label')).toBe('Settings')
        // Tab / Score / Both and Keep this view are in the panel only.
        view('score').click()
        expect(view('score').getAttribute('aria-pressed')).toBe('true')
        expect(api.renders).toBe(1)
        expect(marked()).toBe(true)
        expect(settings.getAttribute('aria-label')).toBe(
            "Settings (some differ from the block's own)"
        )
        const keep = panel.querySelector<HTMLButtonElement>('.mn-tab-views .mn-tab-keep')!
        expect(keep.hidden).toBe(false)
        keep.click()
        expect(kept).toEqual(['score'])
        // Note names: the block says on.
        switchOf('mn-tab-names').click()
        expect(switchOf('mn-tab-names').getAttribute('aria-checked')).toBe('false')
        switchOf('mn-tab-follow').click()
        switchOf('mn-tab-count [data-value="start"]').click()
        settings.click()
        panel.querySelector<HTMLButtonElement>('.mn-settings-reset')!.click()
        expect(view('tab').getAttribute('aria-pressed')).toBe('true')
        expect(keep.hidden).toBe(true)
        expect(switchOf('mn-tab-names').getAttribute('aria-checked')).toBe('true')
        expect(switchOf('mn-tab-follow').getAttribute('aria-checked')).toBe('false')
        expect(switchOf('mn-tab-count [data-value="off"]').getAttribute('aria-pressed')).toBe(
            'true'
        )
        expect(marked()).toBe(false)
        // Drawn again once for the view and once for the names.
        expect(api.renders).toBe(4)
        block.done()
    })

    it("follows the block's own wish: on with layout: line, and in full screen", async () => {
        const line = await draw('layout: line\n:4 3.3')
        expect(line.switchOf('mn-tab-follow').getAttribute('aria-checked')).toBe('true')
        expect(line.marked()).toBe(false)
        line.switchOf('mn-tab-follow').click()
        expect(line.marked()).toBe(true)
        line.done()
        const page = await draw()
        const full = page.h.querySelector<HTMLButtonElement>('.mn-tab-bar .mn-tab-full')!
        full.click()
        expect(page.switchOf('mn-tab-follow').getAttribute('aria-checked')).toBe('true')
        expect(page.marked()).toBe(false)
        page.switchOf('mn-tab-follow').click()
        expect(page.marked()).toBe(true)
        page.done()
    })

    it('opens inside the block in full screen; Escape closes the panel, not full screen', async () => {
        const { result, settings, panel, switchOf, view, h, done } = await draw()
        h.querySelector<HTMLButtonElement>('.mn-tab-bar .mn-tab-full')!.click()
        expect(result.el.classList.contains('mn-fullscreen')).toBe(true)
        settings.click()
        expect(panel.hidden).toBe(false)
        expect(result.el.contains(panel)).toBe(true)
        // The first row: the view.
        expect(document.activeElement).toBe(view('tab'))
        switchOf('mn-tab-follow').dispatchEvent(
            new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })
        )
        expect(panel.hidden).toBe(true)
        expect(document.activeElement).toBe(settings)
        expect(result.el.classList.contains('mn-fullscreen')).toBe(true)
        // Space on a switch of the panel is the switch's, not Play's.
        settings.click()
        const space = new KeyboardEvent('keydown', { key: ' ', bubbles: true, cancelable: true })
        switchOf('mn-tab-follow').dispatchEvent(space)
        expect(space.defaultPrevented).toBe(false)
        done()
    })

    it("closes when the browser's own full screen ends (Escape there is the browser's)", async () => {
        // The browser's full screen: the browser takes Escape, the page hears no key, and only
        // `fullscreenchange` tells that it ended.
        const fullscreen = (el: Element | null) => {
            Object.defineProperty(document, 'fullscreenElement', { value: el, configurable: true })
            document.dispatchEvent(new Event('fullscreenchange'))
        }
        const live = listeners(document)
        try {
            const { result, settings, panel, view, h, done } = await draw()
            result.el.requestFullscreen = () => {
                fullscreen(result.el)
                return Promise.resolve()
            }
            const button = h.querySelector<HTMLButtonElement>('.mn-tab-bar .mn-tab-full')!
            for (const focus of ['in the panel', 'on its button']) {
                button.click()
                expect(document.fullscreenElement).toBe(result.el)
                const before = live.now().length
                settings.click()
                expect(document.activeElement).toBe(view('tab'))
                // On its own button the panel stays open: the focus didn't leave it.
                if (focus === 'on its button') settings.focus()
                expect(panel.hidden).toBe(false)
                fullscreen(null)
                expect(result.el.classList.contains('mn-fullscreen')).toBe(false)
                expect(panel.hidden).toBe(true)
                expect(settings.getAttribute('aria-expanded')).toBe('false')
                // The focus is where leaving full screen puts it: its button.
                expect(document.activeElement).toBe(button)
                // The panel's listeners are gone.
                expect(live.now().length).toBe(before)
                expect(live.now()).not.toContain('document pointerdown capture')
            }
            done()
        } finally {
            live.stop()
            Reflect.deleteProperty(document, 'fullscreenElement')
        }
    })

    it('leaves Space and Enter on the Settings button to it in full screen, not to Play', async () => {
        const { settings, panel, h, done } = await draw()
        let plays = 0
        h.querySelector('.mn-tab-bar .mn-play-toggle')!.addEventListener('click', () => plays++)
        h.querySelector<HTMLButtonElement>('.mn-tab-bar .mn-tab-full')!.click()
        settings.focus()
        for (const name of [' ', 'Enter'])
            for (const type of ['keydown', 'keyup']) {
                const event = new KeyboardEvent(type, {
                    key: name,
                    bubbles: true,
                    cancelable: true
                })
                settings.dispatchEvent(event)
                // The browser makes it a click on the button.
                expect(event.defaultPrevented).toBe(false)
            }
        expect(plays).toBe(0)
        // A click (what the browser makes of both keys) opens and closes it.
        settings.click()
        expect(panel.hidden).toBe(false)
        settings.click()
        expect(panel.hidden).toBe(true)
        done()
    })

    it('shows the page again in the Follow row and the mark when full screen ends', async () => {
        const block = await draw()
        const { h, switchOf, marked } = block
        const full = h.querySelector<HTMLButtonElement>('.mn-tab-bar .mn-tab-full')!
        const surface = h.querySelector('.mn-tab-surface')!
        const follow = () => switchOf('mn-tab-follow')
        // Paused by a scroll by hand in full screen.
        full.click()
        surface.dispatchEvent(new Event('wheel'))
        expect(follow().textContent).toBe('Follow the music (paused)')
        full.click()
        // Out of it, the page's own: off, not paused, nothing differs.
        expect(follow().getAttribute('aria-checked')).toBe('false')
        expect(follow().textContent).toBe('Follow the music')
        expect(follow().classList.contains('mn-follow-paused')).toBe(false)
        expect(marked()).toBe(false)
        // Turned on on the page: the mark stays through full screen and after it.
        follow().click()
        expect(marked()).toBe(true)
        full.click()
        surface.dispatchEvent(new Event('wheel'))
        full.click()
        expect(follow().getAttribute('aria-checked')).toBe('true')
        expect(marked()).toBe(true)
        block.done()
    })

    it("Reset reaches both Follow choices, the page's and full screen's", async () => {
        const block = await draw()
        const { h, settings, panel, switchOf, marked } = block
        const full = h.querySelector<HTMLButtonElement>('.mn-tab-bar .mn-tab-full')!
        const reset = panel.querySelector<HTMLButtonElement>('.mn-settings-reset')!
        const follow = () => switchOf('mn-tab-follow')
        // Off in full screen, then a scroll by hand there, then out of it.
        full.click()
        follow().click()
        expect(follow().getAttribute('aria-checked')).toBe('false')
        h.querySelector('.mn-tab-surface')!.dispatchEvent(new Event('wheel'))
        full.click()
        // The page's switch is the block's own (off), but full screen's choice differs.
        expect(follow().getAttribute('aria-checked')).toBe('false')
        expect(marked()).toBe(true)
        expect(reset.disabled).toBe(false)
        settings.click()
        reset.click()
        expect(marked()).toBe(false)
        expect(reset.disabled).toBe(true)
        settings.click()
        // The next full screen follows again, as the block says.
        full.click()
        expect(follow().getAttribute('aria-checked')).toBe('true')
        expect(marked()).toBe(false)
        full.click()
        // In full screen, Reset reaches the page's choice too.
        follow().click()
        full.click()
        expect(follow().getAttribute('aria-checked')).toBe('true')
        expect(marked()).toBe(true)
        settings.click()
        reset.click()
        settings.click()
        full.click()
        expect(follow().getAttribute('aria-checked')).toBe('false')
        expect(marked()).toBe(false)
        block.done()
    })

    it('closeSettings() closes the panel and chooses no new place for the focus (#201)', async () => {
        const { h, result, settings, panel, done } = await draw()
        settings.click()
        expect(panel.hidden).toBe(false)
        result.closeSettings()
        expect(panel.hidden).toBe(true)
        expect(settings.getAttribute('aria-expanded')).toBe('false')
        // Not sent to the Settings button: the app moves the focus (a browser drops a focus
        // left in the hidden panel to the body a frame later; happy-dom doesn't).
        expect(document.activeElement).not.toBe(settings)
        // Closed already: nothing changes, the focus stays where the app put it.
        const own = h.appendChild(document.createElement('button'))
        own.focus()
        result.closeSettings()
        expect(panel.hidden).toBe(true)
        expect(document.activeElement).toBe(own)
        // It opens again as before.
        settings.click()
        expect(panel.hidden).toBe(false)
        done()
        // After destroy: nothing to close, no throw.
        expect(() => result.closeSettings()).not.toThrow()
    })

    it('closeSettings() does nothing without a bar, before the draw or after destroy (#201)', async () => {
        const none = await draw(':4 3.3', { player: false })
        expect(() => none.result.closeSettings()).not.toThrow()
        expect(none.result.focusSettings()).toBe(false)
        none.done()
        // Not drawn yet: no panel yet.
        const h = document.createElement('div')
        document.body.appendChild(h)
        const early = renderTab('tab', ':4 3.3', h, { alphaTab: fakeAlphaTab(), assets })
        expect(() => early.closeSettings()).not.toThrow()
        expect(early.focusSettings()).toBe(false)
        early.destroy()
        expect(() => early.closeSettings()).not.toThrow()
        h.remove()
        // An empty block draws nothing.
        const empty = renderTab('tab', '  ', h, { alphaTab: fakeAlphaTab(), assets })
        expect(() => empty.closeSettings()).not.toThrow()
        empty.destroy()
    })

    it('closes on a button of the app with data-mn-close-settings in the view row (#201)', async () => {
        const { h, settings, panel, done } = await draw()
        // Music Practice's Text, added to the view row after the draw; its handler keeps the click.
        const views = panel.querySelector('.mn-tab-views')!
        const text = views.appendChild(document.createElement('button'))
        text.setAttribute('data-mn-close-settings', '')
        /** Whether the panel was hidden when the app's handler ran. */
        const hiddenInHandler: boolean[] = []
        text.addEventListener('click', (event) => {
            event.stopPropagation()
            hiddenInHandler.push(panel.hidden)
        })
        // Another button of the app, without the attribute.
        const other = views.appendChild(document.createElement('button'))
        settings.click()
        other.click()
        expect(panel.hidden).toBe(false)
        text.click()
        // Closed before the app's handler, which ran although it stops the click.
        expect(hiddenInHandler).toEqual([true])
        expect(panel.hidden).toBe(true)
        expect(settings.getAttribute('aria-expanded')).toBe('false')
        // The panel no longer listens to presses on the page.
        h.dispatchEvent(new Event('pointerdown', { bubbles: true }))
        expect(panel.hidden).toBe(true)
        done()
    })

    it('focusSettings() gives the focus to the Settings button of the block drawn again after Keep this view (#201)', async () => {
        // The app writes `staves:` in the block (onKeepView); its editor draws the block again:
        // the old one is destroyed with the focus in its panel, and the new one gets it back.
        const next: { redraw?: ReturnType<typeof draw>; focusAtKeep?: Element | null } = {}
        const first = await draw('names: on\n:4 0.6 3.6', {
            onKeepView: () => {
                next.focusAtKeep = document.activeElement
                first.done()
                next.redraw = draw('staves: score\nnames: on\n:4 0.6 3.6')
            }
        })
        first.settings.click()
        first.view('score').click()
        const keep = first.panel.querySelector<HTMLButtonElement>('.mn-tab-keep')!
        keep.focus()
        keep.click()
        const redrawn = await next.redraw!
        // Keep had the focus when the app was called, in the block it then removed.
        expect(next.focusAtKeep).toBe(keep)
        expect(keep.isConnected).toBe(false)
        // The new block doesn't take the focus by itself: the app asks for it.
        expect(document.activeElement).not.toBe(redrawn.settings)
        expect(redrawn.result.focusSettings()).toBe(true)
        expect(document.activeElement).toBe(redrawn.settings)
        expect(redrawn.panel.hidden).toBe(true)
        redrawn.done()
        expect(redrawn.result.focusSettings()).toBe(false)
    })

    it('has no view row for drums alone, and no panel without the player bar', async () => {
        const drums = textTabToAlphaTex('HH|x-x-x-x-|\nS |--o---o-|\nB |o---o---|')!
        const block = await draw(drums)
        const rows = [...block.panel.querySelectorAll('.mn-settings-row .mn-settings-label')].map(
            (l) => l.textContent
        )
        expect(rows).toEqual(['Note names', 'Follow the music', 'Count-in'])
        block.done()
        const none = await draw(':4 3.3', { player: false })
        expect(none.h.querySelector('.mn-settings-button')).toBeNull()
        none.done()
    })

    it('says everything in French in a French block', async () => {
        const block = await draw(':4 3.3', { language: 'fr' })
        expect(block.settings.textContent).toBe('Réglages')
        const rows = [...block.panel.querySelectorAll('.mn-settings-row .mn-settings-label')].map(
            (l) => l.textContent
        )
        expect(rows).toEqual([
            'Vue',
            'Noms des notes',
            'Suivre la musique',
            'Décompte',
            'Notes allumées'
        ])
        expect(block.view('both').textContent).toBe('Les deux')
        expect(block.panel.querySelector('.mn-settings-reset')?.textContent).toBe('Réinitialiser')
        block.done()
    })
})

describe('renderTab, the track mixer (#96)', () => {
    const assets = {
        scriptFile: null,
        font: 'data:font/woff2;base64,',
        soundFont: new Uint8Array()
    }
    /** Three tracks: a guitar, a bass and drums. */
    const BAND = [
        '\\track "Lead guitar"',
        '\\instrument electricguitarclean',
        ':4 12.1 15.1 12.2 15.2',
        '\\track "Bass"',
        '\\instrument electricbassfinger',
        '\\staff {tabs}',
        '\\tuning (G2 D2 A1 E1)',
        ':4 0.4 0.4 0.4 0.4',
        '\\track "Drums"',
        '\\instrument percussion',
        '\\articulation defaults',
        ':4 KickHit SnareHit KickHit SnareHit'
    ].join('\n')
    type Made = {
        player: unknown
        playerReady: { fire(): void }
        settings: { player: Record<string, unknown> }
        score: alphaTab.model.Score | null
        tracks: alphaTab.model.Track[]
        calls: unknown[][]
        loads: number
        updates: number
    }
    /** A fake alphaTab with the mixer's calls, written down, and what would load sounds. */
    async function draw(source: string, options: Partial<Parameters<typeof renderTab>[3]> = {}) {
        const mod = fakeAlphaTab()
        ;(mod as unknown as { synth: unknown }).synth = { PlayerState: { Paused: 0, Playing: 1 } }
        const made: Made[] = []
        const Base = mod.AlphaTabApi as unknown as new (...args: unknown[]) => Made
        ;(mod as { AlphaTabApi: unknown }).AlphaTabApi = class extends Base {
            override calls: unknown[][] = []
            override loads = 0
            override updates = 0
            override tracks: alphaTab.model.Track[] = []
            constructor(...args: unknown[]) {
                super(...args)
                made.push(this)
            }
            show(score: alphaTab.model.Score | null, tracks?: number[] | 'all') {
                // Like alphaTab: every track for 'all', the ones named, else the first one (a
                // file: block without tracks:).
                if (score)
                    this.tracks =
                        tracks === 'all'
                            ? score.tracks.slice()
                            : Array.isArray(tracks)
                              ? score.tracks.filter((t) => tracks.includes(t.index))
                              : score.tracks.slice(0, 1)
                ;(Base.prototype as unknown as { show: (...a: unknown[]) => void }).show.call(
                    this,
                    score,
                    tracks
                )
            }
            updateSettings() {
                this.updates++
            }
            loadSoundFont() {
                this.loads++
            }
            changeTrackMute(list: alphaTab.model.Track[], on: boolean) {
                this.calls.push(['mute', list.map((t) => t.index), on])
            }
            changeTrackSolo(list: alphaTab.model.Track[], on: boolean) {
                this.calls.push(['solo', list.map((t) => t.index), on])
            }
            changeTrackVolume(list: alphaTab.model.Track[], v: number) {
                this.calls.push(['volume', list.map((t) => t.index), v])
            }
            renderTracks(list: alphaTab.model.Track[]) {
                this.calls.push(['render', list.map((t) => t.index)])
                this.tracks = list
                // Like alphaTab: drawn again, then it says so.
                queueMicrotask(() =>
                    (this as unknown as { renderFinished: { fire(): void } }).renderFinished.fire()
                )
            }
        }
        const h = document.createElement('div')
        document.body.appendChild(h)
        const result = renderTab('tab', source, h, { alphaTab: mod, assets, ...options })
        const drawn = await result.ready
        const q = <E extends Element>(selector: string) => h.querySelector<E>(selector)
        const done = () => {
            result.destroy()
            h.remove()
        }
        return { h, result, drawn, api: made[0]!, q, done }
    }

    it('has no Tracks button for one track, and the app still reads the track picked', async () => {
        const block = await draw(':4 3.3 0.2')
        expect(block.q('.mn-tab-tracks')).toBeNull()
        expect(block.result.mixer()).toMatchObject({ picked: 0, tracks: [{ shown: true }] })
        block.done()
    })

    it('puts the Tracks button after the metronome and its panel right after it', async () => {
        const block = await draw(BAND)
        const button = block.q<HTMLButtonElement>('.mn-tab-bar .mn-tab-tracks')!
        expect(button.previousElementSibling?.classList.contains('mn-tab-click')).toBe(true)
        expect(button.getAttribute('aria-label')).toBe('Tracks')
        const panel = block.q<HTMLElement>('.mn-tab-bar .mn-mixer-panel')!
        expect(button.nextElementSibling === panel).toBe(true)
        expect(panel.querySelectorAll('.mn-mixer-row')).toHaveLength(3)
        const state = block.result.mixer()!
        expect(state.tracks.map((t) => [t.name, t.instrument, t.percussion])).toEqual([
            ['Lead guitar', 'Electric guitar, clean', false],
            ['Bass', 'Electric bass, finger', false],
            ['Drums', 'Drums', true]
        ])
        // A copy: changing it changes nothing.
        state.tracks[0]!.muted = true
        expect(block.result.mixer()!.tracks[0]!.muted).toBe(false)
        block.done()
        expect(block.result.mixer()).toBeNull()
    })

    it('keeps each panel right after its button in the focus order, for the keyboard and screen readers', async () => {
        const block = await draw(BAND)
        const bar = block.q<HTMLElement>('.mn-tab-bar')!
        /** What Tab goes through, in order (the document order: no positive tabindex here). */
        const order = () =>
            [...bar.querySelectorAll<HTMLElement>('button, input, select, [tabindex]')].filter(
                (el) =>
                    !(el as HTMLButtonElement).disabled &&
                    el.getAttribute('tabindex') !== '-1' &&
                    el.closest('[hidden]') === null
            )
        expect(
            [...bar.querySelectorAll('[tabindex]')].some(
                (el) => Number(el.getAttribute('tabindex')) > 0
            )
        ).toBe(false)
        for (const [buttonOf, panelOf] of [
            ['.mn-tab-tracks', '.mn-mixer-panel'],
            ['.mn-settings-button', '.mn-settings-panel:not(.mn-mixer-panel)']
        ] as const) {
            const button = block.q<HTMLButtonElement>(buttonOf)!
            const panel = block.q<HTMLElement>(panelOf)!
            const before = order()
            const after = before[before.indexOf(button) + 1]
            button.click()
            expect(panel.hidden).toBe(false)
            const inside = order().filter((el) => panel.contains(el))
            expect(inside.length).toBeGreaterThan(1)
            const all = order()
            const at = all.indexOf(button)
            // Shift+Tab from the panel's first control reaches its button; Tab from its last one
            // reaches the control after the button, never the other panel or Full screen first.
            // Names, not elements: a failure prints no DOM tree.
            const name = (el: HTMLElement | undefined) =>
                el?.getAttribute('aria-label') ?? el?.className
            expect(all.slice(at + 1, at + 1 + inside.length).map(name)).toEqual(inside.map(name))
            expect(name(all[at + 1 + inside.length])).toBe(name(after))
            expect(after?.closest('.mn-settings-panel')).toBeNull()
            button.click()
            expect(panel.hidden).toBe(true)
        }
        block.done()
    })

    it('loads nothing for a mute, a solo, a level or a Show before the first Play, and applies them as it starts', async () => {
        const block = await draw(`mute: 2\n${BAND}`)
        const { api, q } = block
        const row = (i: number) => q<HTMLElement>(`.mn-mixer-row:nth-child(${i + 1})`)!
        q<HTMLButtonElement>('.mn-tab-tracks')!.click()
        row(0).querySelector<HTMLButtonElement>('.mn-mixer-solo')!.click()
        const level = row(2).querySelector<HTMLInputElement>('input')!
        level.value = '25'
        level.dispatchEvent(new Event('input', { bubbles: true }))
        row(1).querySelector<HTMLButtonElement>('.mn-mixer-show')!.click()
        // Show draws again (the drawing only), and nothing else reached alphaTab.
        expect(api.calls).toEqual([['render', [0, 2]]])
        // The player is still off: nothing to load, nothing made.
        expect(api.settings.player['playerMode']).not.toBe(2)
        expect(api.updates).toBe(0)
        expect(api.loads).toBe(0)
        expect(block.result.mixer()!.tracks.map((t) => [t.muted, t.solo, t.level])).toEqual([
            [false, true, 1],
            [true, false, 1],
            [false, false, 0.25]
        ])
        api.calls.length = 0
        q<HTMLButtonElement>('.mn-tab-bar .mn-play-toggle')!.click()
        api.player = {}
        api.playerReady.fire()
        await new Promise((r) => setTimeout(r, 0))
        expect(api.calls).toContainEqual(['mute', [1], true])
        expect(api.calls).toContainEqual(['solo', [0], true])
        expect(api.calls.find((c) => c[0] === 'volume' && (c[1] as number[])[0] === 2)).toEqual([
            'volume',
            [2],
            0.25 * (15 / 16)
        ])
        block.done()
    })

    it('keeps the score with a message for a wrong mute: or solo: line', async () => {
        const block = await draw(`mute: two\nsolo: 7\n${BAND}`)
        expect(block.drawn.ok).toBe(true)
        expect(block.q('.mn-tab-surface')).not.toBeNull()
        expect(block.q('.mn-tab-bar')).not.toBeNull()
        const messages = [...block.h.querySelectorAll('.mn-tab-message')].map((m) => m.textContent)
        expect(messages).toEqual([
            'mute: use track numbers from 1, such as 2 3, got "two"',
            'solo: this score has tracks 1 to 3, got "7"'
        ])
        // The wrong values are left out.
        expect(block.result.mixer()!.tracks.some((t) => t.muted || t.solo)).toBe(false)
        block.done()
    })

    it("keeps the score with a message for a wrong hand: line, the neck in the app's hand (#100)", async () => {
        const block = await draw(`hand: lefty\n${BAND}`, { hand: 'left' })
        expect(block.drawn.ok).toBe(true)
        expect(block.q('.mn-tab-surface')).not.toBeNull()
        expect(block.q('.mn-tab-bar')).not.toBeNull()
        const messages = [...block.h.querySelectorAll('.mn-tab-message')].map((m) => m.textContent)
        expect(messages).toEqual(['hand: use left or right, got "lefty"'])
        // The app's hand then, as without the line.
        block.q<HTMLButtonElement>('.mn-tab-neck')!.click()
        expect(block.q('.mn-neck svg')!.getAttribute('data-mn-hand')).toBe('left')
        block.done()
    })

    it('draws a text tab whose first line is Solo: with no message, as before the mixer', async () => {
        const tab = ['e|---5---7---|', 'B|-----------|', 'G|-----------|']
        const rest = ['D|-----------|', 'A|-----------|', 'E|-----------|']
        for (const label of ['Solo:', 'Solo: (bars 9-16)']) {
            const block = await draw([label, ...tab, ...rest].join('\n'))
            expect(block.drawn.ok).toBe(true)
            expect(block.h.querySelectorAll('.mn-tab-message')).toHaveLength(0)
            block.done()
        }
        // A wrong value in an alphaTex block still says so.
        const tex = await draw('solo: guitar\n:4 3.3')
        expect([...tex.h.querySelectorAll('.mn-tab-message')].map((m) => m.textContent)).toEqual([
            'solo: use track numbers from 1, such as 2 3, got "guitar"'
        ])
        tex.done()
    })

    it('closePanels() closes whichever panel of the bar is open; closeSettings() keeps to Settings', async () => {
        const block = await draw(BAND)
        const { h, result, q } = block
        const tracks = q<HTMLButtonElement>('.mn-tab-tracks')!
        const mixerPanel = q<HTMLElement>('.mn-mixer-panel')!
        const settings = q<HTMLButtonElement>('.mn-tab-bar .mn-settings-button')!
        const settingsPanel = q<HTMLElement>('.mn-settings-panel:not(.mn-mixer-panel)')!
        // closeSettings() keeps its meaning: the Tracks panel stays open.
        tracks.click()
        result.closeSettings()
        expect(mixerPanel.hidden).toBe(false)
        result.closePanels()
        expect(mixerPanel.hidden).toBe(true)
        expect(tracks.getAttribute('aria-expanded')).toBe('false')
        // No new place for the focus, as closeSettings().
        expect(document.activeElement === tracks).toBe(false)
        settings.click()
        result.closePanels()
        expect(settingsPanel.hidden).toBe(true)
        expect(document.activeElement === settings).toBe(false)
        // Both closed: nothing changes, the focus stays where the app put it.
        const own = h.appendChild(document.createElement('button'))
        own.focus()
        result.closePanels()
        expect(document.activeElement === own).toBe(true)
        // They open again as before.
        tracks.click()
        expect(mixerPanel.hidden).toBe(false)
        block.done()
        expect(() => result.closePanels()).not.toThrow()
    })

    it('closePanels() does nothing without a bar, before the draw, for one track or after destroy', async () => {
        const none = await draw(BAND, { player: false })
        expect(() => none.result.closePanels()).not.toThrow()
        none.done()
        const one = await draw(':4 3.3')
        one.q<HTMLButtonElement>('.mn-tab-bar .mn-settings-button')!.click()
        one.result.closePanels()
        expect(one.q<HTMLElement>('.mn-settings-panel')!.hidden).toBe(true)
        one.done()
        const h = document.createElement('div')
        document.body.appendChild(h)
        const early = renderTab('tab', BAND, h, { alphaTab: fakeAlphaTab(), assets })
        expect(() => early.closePanels()).not.toThrow()
        early.destroy()
        expect(() => early.closePanels()).not.toThrow()
        h.remove()
        const empty = renderTab('tab', '  ', h, { alphaTab: fakeAlphaTab(), assets })
        expect(() => empty.closePanels()).not.toThrow()
        empty.destroy()
    })

    it('closes the Tracks panel on a button of the app with data-mn-close-settings in it', async () => {
        const block = await draw(BAND)
        const { q } = block
        const tracks = q<HTMLButtonElement>('.mn-tab-tracks')!
        const panel = q<HTMLElement>('.mn-mixer-panel')!
        const settingsPanel = q<HTMLElement>('.mn-settings-panel:not(.mn-mixer-panel)')!
        const footer = panel.querySelector('.mn-settings-footer')!
        // Added after the draw; its handler keeps the click to itself.
        const app = footer.appendChild(document.createElement('button'))
        app.setAttribute('data-mn-close-settings', '')
        const hiddenInHandler: boolean[] = []
        app.addEventListener('click', (event) => {
            event.stopPropagation()
            hiddenInHandler.push(panel.hidden)
        })
        const other = footer.appendChild(document.createElement('button'))
        tracks.click()
        other.click()
        expect(panel.hidden).toBe(false)
        app.click()
        expect(panel.hidden).toBe(true)
        expect(hiddenInHandler).toEqual([true])
        expect(document.activeElement === tracks).toBe(false)
        // It closes the panel it sits in: the Settings panel open meanwhile is not its own.
        q<HTMLButtonElement>('.mn-tab-bar .mn-settings-button')!.click()
        expect(settingsPanel.hidden).toBe(false)
        app.click()
        expect(settingsPanel.hidden).toBe(false)
        block.done()
    })

    it('closes its panel when full screen ends, and leaves Space to its button there', async () => {
        const block = await draw(BAND)
        const button = block.q<HTMLButtonElement>('.mn-tab-tracks')!
        const panel = block.q<HTMLElement>('.mn-mixer-panel')!
        const full = block.q<HTMLButtonElement>('.mn-tab-bar .mn-tab-full')!
        full.click()
        button.focus()
        const space = new KeyboardEvent('keydown', { key: ' ', bubbles: true, cancelable: true })
        button.dispatchEvent(space)
        expect(space.defaultPrevented).toBe(false)
        button.click()
        expect(panel.hidden).toBe(false)
        full.click()
        expect(panel.hidden).toBe(true)
        block.done()
    })

    it('shows the tracks a file draws: its first one without tracks:, and Show draws exactly the set asked for', async () => {
        const bytes = exportGp7(alphaTab, BAND)
        const block = await draw('file: [[Band.gp]]', {
            resolveFile: () => Promise.resolve(bytes)
        })
        const { api, q } = block
        expect(block.drawn.ok).toBe(true)
        expect(api.tracks.map((t) => t.index)).toEqual([0])
        const shown = () => block.result.mixer()!.tracks.map((t) => t.shown)
        expect(shown()).toEqual([true, false, false])
        expect(q('.mn-tab-tracks')!.classList.contains('mn-settings-changed')).toBe(false)
        const show = (i: number) =>
            q<HTMLElement>(`.mn-mixer-row:nth-child(${i + 1})`)!.querySelector<HTMLButtonElement>(
                '.mn-mixer-show'
            )!
        q<HTMLButtonElement>('.mn-tab-tracks')!.click()
        expect(show(1).getAttribute('aria-pressed')).toBe('false')
        show(1).click()
        await new Promise((r) => setTimeout(r, 0))
        expect(api.calls).toEqual([['render', [0, 1]]])
        expect(api.tracks.map((t) => t.index)).toEqual([0, 1])
        expect(shown()).toEqual([true, true, false])
        show(0).click()
        await new Promise((r) => setTimeout(r, 0))
        expect(api.calls.at(-1)).toEqual(['render', [1]])
        expect(shown()).toEqual([false, true, false])
        // Reset goes back to what the file drew first.
        q<HTMLButtonElement>('.mn-mixer-reset')!.click()
        await new Promise((r) => setTimeout(r, 0))
        expect(api.calls.at(-1)).toEqual(['render', [0]])
        expect(shown()).toEqual([true, false, false])
        block.done()
    })

    it('follows a tracks: line with a number past the score: Show is what alphaTab draws', async () => {
        const block = await draw(`tracks: 2 7\n${BAND}`)
        expect(block.api.tracks.map((t) => t.index)).toEqual([1])
        expect(block.result.mixer()!.tracks.map((t) => t.shown)).toEqual([false, true, false])
        expect(block.result.mixer()!.picked).toBe(1)
        block.done()
    })

    it('names the tracks in French in a French block', async () => {
        const block = await draw(BAND, { language: 'fr' })
        expect(block.q('.mn-tab-tracks')!.getAttribute('aria-label')).toBe('Pistes')
        expect(block.result.mixer()!.tracks[1]!.instrument).toBe('Basse électrique, aux doigts')
        block.done()
    })

    // The fretboard that follows the music (#100) reads the mixer's pick.
    it('puts the Fretboard button after Tracks and its panel, and its drawing above the bar (#100)', async () => {
        const block = await draw(BAND)
        const neck = block.q<HTMLButtonElement>('.mn-tab-bar .mn-tab-neck')!
        expect(neck.previousElementSibling?.classList.contains('mn-mixer-panel')).toBe(true)
        expect(neck.getAttribute('aria-pressed')).toBe('false')
        const area = block.q<HTMLElement>('.mn-tab-bar-area')!
        expect(area.firstElementChild?.classList.contains('mn-neck')).toBe(true)
        expect(neck.getAttribute('aria-controls')).toBe(area.firstElementChild!.id)
        expect(block.result.neck()).toEqual({
            shown: false,
            track: 0,
            kind: 'fretboard',
            mode: 'beat'
        })
        neck.click()
        expect(block.result.neck()!.shown).toBe(true)
        expect(area.querySelectorAll('.mn-live-cell').length).toBe(6 * 16)
        // Nothing loads for it: no player, no sound file.
        expect(block.api.player).toBeNull()
        expect(block.api.loads).toBe(0)
        block.done()
        expect(block.result.neck()).toBeNull()
    })

    it("follows the track picked in the mixer, with that track's strings (#100)", async () => {
        const block = await draw(BAND)
        block.q<HTMLButtonElement>('.mn-tab-neck')!.click()
        const names = [...block.h.querySelectorAll<HTMLButtonElement>('.mn-mixer-name')]
        names[1]!.click()
        expect(block.result.neck()).toMatchObject({ shown: true, track: 1, kind: 'fretboard' })
        expect(block.h.querySelectorAll('.mn-neck .mn-live-dead')).toHaveLength(4)
        // Drums picked: the first drawn track with strings stays followed.
        names[2]!.click()
        await new Promise((r) => setTimeout(r, 0))
        expect(block.result.neck()).toMatchObject({ track: 0, kind: 'fretboard' })
        block.done()
    })

    it("mirrors the neck with the block's hand: line, else the app's hand (#100)", async () => {
        const left = await draw(`hand: left\n${BAND}`)
        left.q<HTMLButtonElement>('.mn-tab-neck')!.click()
        expect(left.q('.mn-neck svg')!.getAttribute('data-mn-hand')).toBe('left')
        left.done()
        const app = await draw(BAND, { hand: 'left' })
        app.q<HTMLButtonElement>('.mn-tab-neck')!.click()
        expect(app.q('.mn-neck svg')!.getAttribute('data-mn-hand')).toBe('left')
        app.done()
        const both = await draw(`hand: right\n${BAND}`, { hand: 'left' })
        both.q<HTMLButtonElement>('.mn-tab-neck')!.click()
        expect(both.q('.mn-neck svg')!.getAttribute('data-mn-hand')).toBe('right')
        both.done()
    })

    it('has no Fretboard button for drums alone, and says no neck (#100)', async () => {
        const block = await draw(
            '\\track "Drums"\n\\instrument percussion\n\\articulation defaults\n:4 KickHit SnareHit'
        )
        expect(block.q('.mn-tab-neck')).toBeNull()
        expect(block.result.neck()).toEqual({ shown: false, track: -1, kind: null, mode: 'beat' })
        block.done()
    })
})
