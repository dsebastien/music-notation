import { describe, expect, it } from 'bun:test'
import { readFileSync } from 'node:fs'
import * as alphaTab from '@coderline/alphatab'
import { translatorFor } from '../i18n/translate.js'
import { listeners } from '../playback/listeners.fixture.js'
import { songTimes } from './before-play.js'
import { renderTab, type AlphaTabModule } from './index.js'
import { playedBars, positionBar, type PlayedBar } from './position-bar.js'
import { partAt, partName, songParts, tabParts, type Part } from './sections.js'

/** alphaTab's own score, MIDI and tick lookup of an alphaTex: what its API makes. */
function midiOf(tex: string) {
    const score = alphaTab.importer.ScoreLoader.loadAlphaTex(tex)
    const midi = new alphaTab.midi.MidiFile()
    const handler = new alphaTab.midi.AlphaSynthMidiFileHandler(midi)
    const generator = new alphaTab.midi.MidiFileGenerator(score, new alphaTab.Settings(), handler)
    generator.generate()
    return { score, midi, lookup: generator.tickLookup }
}

const BAR = ':4 0.6 0.6 0.6 0.6'
/** Bars of four quarters at 120 BPM (3840 ticks, 2 s each), each after its own heads. */
const song = (...heads: string[]) =>
    '\\tempo 120 .\n' + heads.map((head) => `${head} ${BAR}`.trim()).join(' | ')

/** Four parts over 16 bars: Intro 1-4, Verse 1 5-8, Chorus 9-12 (with a marker), Solo 13-16. */
const FOUR = song(
    ...Array.from({ length: 16 }, (_, i) =>
        i === 0
            ? '\\section "Intro"'
            : i === 4
              ? '\\section "Verse 1"'
              : i === 8
                ? '\\section "C" "Chorus"'
                : i === 12
                  ? '\\section "Solo"'
                  : ''
    )
)

const partsOf = (tex: string) => {
    const { score, lookup } = midiOf(tex)
    const bars = playedBars(lookup)
    return { bars, parts: songParts(bars, (i) => score.masterBars[i]?.section ?? null) }
}
const shape = (parts: Part[]) => parts.map((p) => [p.name, p.first, p.end])

describe('the parts of a song (#99)', () => {
    it('names a part by its text, else its marker, and "[A] Verse 1" with both (as alphaTab draws it)', () => {
        expect(partName({ marker: '', text: 'Verse 1' })).toBe('Verse 1')
        expect(partName({ marker: 'A', text: '' })).toBe('A')
        expect(partName({ marker: 'A', text: 'Verse 1' })).toBe('[A] Verse 1')
        expect(partName({ marker: ' ', text: ' ' })).toBe('')
        expect(partName(null)).toBe('')
    })

    it('runs each part from its first bar to the next part, the last to the end of the song', () => {
        const { bars, parts } = partsOf(FOUR)
        expect(shape(parts)).toEqual([
            ['Intro', 0, 4],
            ['Verse 1', 4, 8],
            ['[C] Chorus', 8, 12],
            ['Solo', 12, 16]
        ])
        expect(parts[1]!.start).toBe(4 * 3840)
        expect(parts[1]!.until).toBe(8 * 3840)
        expect(parts.at(-1)!.until).toBe(bars.at(-1)!.end)
    })

    it('makes a part played twice (a repeat) two segments with the same name', () => {
        const { parts } = partsOf(
            song('\\section "Intro"', '\\ro \\section "Verse"', '\\rc 2', '\\section "End"')
        )
        expect(shape(parts)).toEqual([
            ['Intro', 0, 1],
            ['Verse', 1, 3],
            ['Verse', 3, 5],
            ['End', 5, 6]
        ])
        expect(parts[2]!.start).toBe(3 * 3840)
    })

    it('keeps a repeat inside a part in that part', () => {
        const { parts } = partsOf(song('\\section "Verse"', '\\ro', '\\rc 2', '\\section "End"'))
        expect(shape(parts)).toEqual([
            ['Verse', 0, 5],
            ['End', 5, 6]
        ])
    })

    it('follows a jump: the parts in the order they play', () => {
        // Bar 3 sends back to the start (da capo al fine), bar 1 ends there the second time.
        const { bars, parts } = partsOf(
            song('\\section "A" \\jump Fine', '\\section "B"', '\\jump DaCapoAlFine')
        )
        expect(bars.map((b) => b.index)).toEqual([0, 1, 2, 0])
        expect(shape(parts)).toEqual([
            ['A', 0, 1],
            ['B', 1, 3],
            ['A', 3, 4]
        ])
    })

    it('has no parts without sections, or with sections without a name', () => {
        expect(partsOf(song('', '', '')).parts).toEqual([])
        expect(partsOf(song('\\section ""', '')).parts).toEqual([])
    })

    it('keeps the bars before a first part that starts late as one part without a name', () => {
        const { parts } = partsOf(song('', '', '\\section "Verse 1"', ''))
        expect(shape(parts)).toEqual([
            ['', 0, 2],
            ['Verse 1', 2, 4]
        ])
    })

    it('finds the part of a played bar', () => {
        const { parts } = partsOf(FOUR)
        expect(partAt(parts, 0)).toBe(0)
        expect(partAt(parts, 7)).toBe(1)
        expect(partAt(parts, 8)).toBe(2)
        expect(partAt(parts, 15)).toBe(3)
        expect(partAt([], 3)).toBe(-1)
    })
})

/** The position bar of an alphaTex with its parts, in the test page. */
function made(tex = FOUR, language: 'en' | 'fr' = 'en', doc: Document = document) {
    const { score, midi, lookup } = midiOf(tex)
    const bars: PlayedBar[] = playedBars(lookup)
    const tr = translatorFor(language)
    const bar = positionBar(doc, tr, songTimes(midi), bars, score.masterBars.length, () => true)
    const plays: number[] = []
    const parts = tabParts(doc, tr, bar, score, (tick) => plays.push(tick))
    doc.body.appendChild(bar.el)
    const names = () => [...bar.el.querySelectorAll<HTMLButtonElement>('.mn-tab-part-names button')]
    return { bar, parts, plays, names, score }
}

describe('the parts on the position bar (#99)', () => {
    it('draws a segment for each part, placed by time, for the eye only', () => {
        const { bar, parts } = made()
        const segments = [...bar.parts.querySelectorAll<HTMLElement>('.mn-tab-part')]
        expect(segments).toHaveLength(4)
        expect(segments.map((s) => [s.style.left, s.style.width])).toEqual([
            ['0%', '25%'],
            ['25%', '25%'],
            ['50%', '25%'],
            ['75%', '25%']
        ])
        expect(bar.parts.getAttribute('aria-hidden')).toBe('true')
        expect(bar.el.classList.contains('mn-tab-with-parts')).toBe(true)
        parts!.destroy()
    })

    it('names the parts in a toolbar with one tab stop, each a button with its bars', () => {
        const { bar, parts, names } = made()
        const strip = bar.el.querySelector<HTMLElement>('.mn-tab-part-names')!
        expect(strip.getAttribute('role')).toBe('toolbar')
        expect(strip.getAttribute('aria-label')).toBe('Parts')
        expect(names().map((b) => b.textContent)).toEqual([
            'Intro',
            'Verse 1',
            '[C] Chorus',
            'Solo'
        ])
        expect(names()[1]!.getAttribute('aria-label')).toBe('Verse 1, bars 5 to 8')
        expect(names()[1]!.title).toBe('Verse 1')
        expect(names().map((b) => b.tabIndex)).toEqual([0, -1, -1, -1])
        // Each name as wide as its segment, in its own item (the loop icon of slice 4 joins it).
        const item = names()[2]!.parentElement!
        expect(item.classList.contains('mn-tab-part-item')).toBe(true)
        expect([item.style.left, item.style.width]).toEqual(['50%', '25%'])
        parts!.destroy()
    })

    it('says the names in French', () => {
        const { bar, parts, names } = made(FOUR, 'fr')
        expect(bar.el.querySelector('.mn-tab-part-names')!.getAttribute('aria-label')).toBe(
            'Parties'
        )
        expect(names()[1]!.getAttribute('aria-label')).toBe('Verse 1, mesures 5 à 8')
        const one = made(song('\\section "Intro"', '\\section "Fin"'), 'fr')
        expect(one.names()[0]!.getAttribute('aria-label')).toBe('Intro, mesure 1')
        parts!.destroy()
        one.parts!.destroy()
    })

    it('moves between the names with Left, Right, Home and End', () => {
        const { parts, names } = made()
        const key = (el: HTMLElement, k: string) => {
            const event = new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true })
            el.dispatchEvent(event)
            return event.defaultPrevented
        }
        names()[0]!.focus()
        expect(key(names()[0]!, 'ArrowRight')).toBe(true)
        expect(document.activeElement === names()[1]).toBe(true)
        expect(names().map((b) => b.tabIndex)).toEqual([-1, 0, -1, -1])
        key(names()[1]!, 'End')
        expect(document.activeElement === names()[3]).toBe(true)
        // No wrap at the ends.
        key(names()[3]!, 'ArrowRight')
        expect(document.activeElement === names()[3]).toBe(true)
        key(names()[3]!, 'ArrowLeft')
        expect(document.activeElement === names()[2]).toBe(true)
        key(names()[2]!, 'Home')
        expect(document.activeElement === names()[0]).toBe(true)
        // Other keys are not the toolbar's.
        expect(key(names()[0]!, 'Enter')).toBe(false)
        expect(key(names()[0]!, 'a')).toBe(false)
        parts!.destroy()
    })

    it('plays a part from its start on a click of its name', () => {
        const { parts, plays, names } = made()
        names()[2]!.click()
        expect(plays).toEqual([8 * 3840])
        parts!.destroy()
    })

    it('says the part after the bar, marks the active part, and Page Up and Page Down go by part', () => {
        const { bar, parts, names } = made()
        const track = bar.el.querySelector<HTMLElement>('[role="slider"]')!
        const segments = [...bar.parts.querySelectorAll<HTMLElement>('.mn-tab-part')]
        bar.show(5 * 3840 + 10, 10000, 32000)
        expect(track.getAttribute('aria-valuetext')).toBe('Bar 6 of 16, Verse 1')
        expect(names().map((b) => b.getAttribute('aria-current'))).toEqual([
            null,
            'true',
            null,
            null
        ])
        expect(segments.map((s) => s.classList.contains('mn-on'))).toEqual([
            false,
            true,
            false,
            false
        ])
        bar.show(12 * 3840, 24000, 32000)
        expect(track.getAttribute('aria-valuetext')).toBe('Bar 13 of 16, Solo')
        expect(names()[3]!.getAttribute('aria-current')).toBe('true')
        expect(names()[1]!.hasAttribute('aria-current')).toBe(false)
        expect(bar.stops).toEqual([0, 4, 8, 12])
        parts!.destroy()
    })

    it('has no parts layer for a song without parts', () => {
        const { bar, parts } = made(song('', '', '', '', '', '', '', ''))
        expect(parts).toBeNull()
        expect(bar.el.querySelector('.mn-tab-part-names')).toBeNull()
        expect(bar.el.classList.contains('mn-tab-with-parts')).toBe(false)
        expect(bar.stops).toEqual([])
    })

    it('says when the parts do not cover the song, and keeps the bars before as one segment', () => {
        const { bar, parts, names } = made(song('', '', '', '', '\\section "Verse 1"', '', ''))
        const note = bar.el.querySelector('.mn-tab-parts-note')!
        expect(note.textContent).toBe(
            'The parts do not cover the song: "Verse 1" starts at bar 5. Add a \\section at bar 1.'
        )
        expect(bar.parts.querySelectorAll('.mn-tab-part')).toHaveLength(2)
        expect(names().map((b) => b.textContent)).toEqual(['Verse 1'])
        bar.show(3840, 2000, 14000)
        const track = bar.el.querySelector<HTMLElement>('[role="slider"]')!
        expect(track.getAttribute('aria-valuetext')).toBe('Bar 2 of 7')
        parts!.destroy()
        const fr = made(song('', '\\section "Couplet"'), 'fr')
        expect(fr.bar.el.querySelector('.mn-tab-parts-note')!.textContent).toBe(
            'Les parties ne couvrent pas le morceau : « Couplet » commence à la mesure 2. Ajoutez un \\section à la mesure 1.'
        )
        fr.parts!.destroy()
    })

    it('has no message when the parts cover the song', () => {
        const { bar, parts } = made()
        expect(bar.el.querySelector('.mn-tab-parts-note')).toBeNull()
        parts!.destroy()
    })
})

describe('the list of parts on a phone (#99)', () => {
    it('opens from the Parts button, the focus on its first row, and closes with Escape back to the button', () => {
        const { bar, parts } = made()
        const button = bar.el.querySelector<HTMLButtonElement>('.mn-tab-parts-button')!
        const list = bar.el.querySelector<HTMLElement>('.mn-tab-parts-list')!
        expect(button.textContent).toBe('Parts')
        expect(button.getAttribute('aria-expanded')).toBe('false')
        expect(list.hidden).toBe(true)
        expect(list.getAttribute('role')).toBe('dialog')
        expect(list.getAttribute('aria-label')).toBe('Parts')
        button.click()
        expect(list.hidden).toBe(false)
        expect(button.getAttribute('aria-expanded')).toBe('true')
        const rows = [...list.querySelectorAll<HTMLButtonElement>('button')]
        expect(rows.map((b) => b.textContent)).toEqual(['Intro', 'Verse 1', '[C] Chorus', 'Solo'])
        expect(rows.map((b) => b.closest('.mn-tab-parts-row') !== null)).toEqual([
            true,
            true,
            true,
            true
        ])
        expect(document.activeElement === rows[0]).toBe(true)
        rows[0]!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
        expect(list.hidden).toBe(true)
        expect(document.activeElement === button).toBe(true)
        parts!.destroy()
    })

    it('plays a part chosen in the list and closes it; marks the active part there too', () => {
        const { bar, parts, plays } = made()
        const button = bar.el.querySelector<HTMLButtonElement>('.mn-tab-parts-button')!
        const list = bar.el.querySelector<HTMLElement>('.mn-tab-parts-list')!
        bar.show(9 * 3840, 18000, 32000)
        button.click()
        const rows = [...list.querySelectorAll<HTMLButtonElement>('button')]
        expect(rows[2]!.getAttribute('aria-current')).toBe('true')
        rows[3]!.click()
        expect(plays).toEqual([12 * 3840])
        expect(list.hidden).toBe(true)
        parts!.destroy()
    })

    it('closes on a press outside, and listens to its own document only while open', () => {
        const other = document.implementation.createHTMLDocument('popout')
        const { bar, parts } = made(FOUR, 'en', other)
        const added: string[] = []
        const removed: string[] = []
        const add = other.addEventListener.bind(other)
        const remove = other.removeEventListener.bind(other)
        other.addEventListener = ((type: string, ...rest: unknown[]) => {
            added.push(type)
            return (add as (...a: unknown[]) => void)(type, ...rest)
        }) as typeof other.addEventListener
        other.removeEventListener = ((type: string, ...rest: unknown[]) => {
            removed.push(type)
            return (remove as (...a: unknown[]) => void)(type, ...rest)
        }) as typeof other.removeEventListener
        const button = bar.el.querySelector<HTMLButtonElement>('.mn-tab-parts-button')!
        const list = bar.el.querySelector<HTMLElement>('.mn-tab-parts-list')!
        expect(added).toEqual([])
        button.click()
        expect(added).toEqual(['pointerdown'])
        other.body.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))
        expect(list.hidden).toBe(true)
        expect(removed).toEqual(['pointerdown'])
        expect([...bar.el.querySelectorAll('*')].every((e) => e.ownerDocument === other)).toBe(true)
        // Destroyed while open: it stops listening.
        button.click()
        parts!.destroy()
        expect(removed).toEqual(['pointerdown', 'pointerdown'])
    })
})

/** An alphaTab API stand-in with alphaTab's real score, MIDI and tick lookup; draws nothing. */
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
class FakeApi {
    static made: FakeApi[] = []
    static shape: (api: FakeApi) => void = () => {}
    calls: string[] = []
    renderFinished = emitter()
    postRenderFinished = emitter()
    error = emitter()
    playerStateChanged = emitter()
    playerPositionChanged = emitter({ currentTime: 0, endTime: 0, currentTick: 0 })
    soundFontLoaded = emitter()
    playerReady = emitter()
    scoreLoaded = emitter()
    midiLoad = emitter()
    beatMouseDown = emitter()
    beatMouseMove = emitter()
    beatMouseUp = emitter()
    renderer = { partialRenderFinished: emitter(), boundsLookup: null }
    settings: { player: Record<string, unknown>; core: Record<string, unknown> }
    masterVolume = 1
    player: unknown = null
    score: alphaTab.model.Score | null = null
    tickCache: alphaTab.midi.MidiTickLookup | null = null
    playbackSpeed = 1
    constructor(_el: HTMLElement, settings: { player: Record<string, unknown> }) {
        this.settings = { player: { ...settings.player }, core: {} }
        FakeApi.made.push(this)
        FakeApi.shape(this)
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
    updateSettings() {
        this.calls.push(`updateSettings ${String(this.settings.player['playerMode'])}`)
    }
    loadSoundFont() {
        this.calls.push('loadSoundFont')
    }
    set countInVolume(v: number) {
        if (this.player) this.calls.push(`countIn ${v}`)
    }
    set tickPosition(tick: number) {
        this.calls.push(`tickPosition ${tick}`)
        queueMicrotask(() =>
            this.playerPositionChanged.fire({
                currentTime: 0,
                endTime: 0,
                currentTick: tick,
                isSeek: true
            })
        )
    }
    playPause() {
        this.calls.push('playPause')
    }
    render() {}
    destroy() {}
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

describe('the parts of a tab (#99)', () => {
    const assets = { scriptFile: null, font: 'data:font/woff2;base64,', soundFont: 'sonivox.sf3' }
    async function drawn(source = FOUR, shape: (api: FakeApi) => void = () => {}) {
        FakeApi.made = []
        FakeApi.shape = shape
        const h = document.createElement('div')
        document.body.appendChild(h)
        const result = renderTab('tab', source, h, { alphaTab: fakeModule(), assets })
        const ready = await result.ready
        const api = FakeApi.made[0]!
        const names = () => [...h.querySelectorAll<HTMLButtonElement>('.mn-tab-part-names button')]
        const track = h.querySelector<HTMLElement>('.mn-tab-position [role="slider"]')
        const key = (el: HTMLElement, k: string) =>
            el.dispatchEvent(
                new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true })
            )
        const text = (cls: string) => h.querySelector(cls)?.textContent ?? null
        return { h, api, ready, result, names, track, key, text }
    }
    /** The first Play's player is ready. */
    const ready = async (api: FakeApi) => {
        api.player = {}
        api.playerReady.fire()
        await new Promise((r) => setTimeout(r, 0))
    }

    it('draws the names on the position bar, above the bar', async () => {
        const { h, ready: done, names, result } = await drawn()
        expect(done.ok).toBe(true)
        expect(names().map((b) => b.textContent)).toEqual([
            'Intro',
            'Verse 1',
            '[C] Chorus',
            'Solo'
        ])
        expect(
            h.querySelector('.mn-tab-bar-area .mn-tab-position .mn-tab-part-names')
        ).not.toBeNull()
        result.destroy()
    })

    it('before the first Play: Page Up and Page Down go by part, the list opens and closes, and nothing loads', async () => {
        const { h, api, names, track, key, text, result } = await drawn()
        key(track!, 'PageDown')
        expect(text('.mn-tab-elapsed')).toBe('0:08')
        key(track!, 'PageDown')
        expect(text('.mn-tab-elapsed')).toBe('0:16')
        expect(track!.getAttribute('aria-valuetext')).toBe('Bar 9 of 16, [C] Chorus')
        expect(names()[2]!.getAttribute('aria-current')).toBe('true')
        key(track!, 'ArrowRight')
        key(track!, 'PageUp')
        expect(text('.mn-tab-elapsed')).toBe('0:16')
        key(track!, 'PageUp')
        expect(text('.mn-tab-elapsed')).toBe('0:08')
        const button = h.querySelector<HTMLButtonElement>('.mn-tab-parts-button')!
        button.click()
        button.click()
        key(names()[0]!, 'ArrowRight')
        // Hard rule 1: the player stays off, no settings sent to it, no soundfont.
        expect(api.settings.player['playerMode']).toBe(0)
        expect(api.calls).toEqual([])
        result.destroy()
    })

    it("a part's name before the first Play starts the player at the part's start, with a count-in", async () => {
        const { api, names, text, result } = await drawn()
        names()[2]!.click()
        // A name is a Play: the only one that starts the player.
        expect(api.settings.player['playerMode']).toBe(2)
        expect(text('.mn-tab-elapsed')).toBe('0:16')
        await ready(api)
        // The hand-over of the start (#182) seeks there, then this Play alone counts in.
        expect(api.calls).toContain(`tickPosition ${8 * 3840}`)
        expect(api.calls.filter((c) => c.startsWith('tickPosition'))).not.toContain(
            'tickPosition 0'
        )
        expect(api.calls.slice(-3)).toEqual(['countIn 1', 'playPause', 'countIn 0'])
        result.destroy()
    })

    it("after the first Play: a part's name from a stop counts in; while playing it jumps there, no pause, no count-in", async () => {
        const { h, api, names, result } = await drawn()
        h.querySelector<HTMLButtonElement>('.mn-tab-bar .mn-play-toggle')!.click()
        await ready(api)
        api.calls.length = 0
        names()[1]!.click()
        await new Promise((r) => setTimeout(r, 0))
        expect(api.calls).toEqual([
            `tickPosition ${4 * 3840}`,
            'countIn 1',
            'playPause',
            'countIn 0'
        ])
        api.playerStateChanged.fire({ state: 1 })
        api.calls.length = 0
        names()[3]!.click()
        await new Promise((r) => setTimeout(r, 0))
        expect(api.calls).toEqual([`tickPosition ${12 * 3840}`])
        // Paused again: the Count-in switch on, it stays on after.
        api.playerStateChanged.fire({ state: 0 })
        h.querySelector<HTMLButtonElement>('.mn-tab-count')!.click()
        api.calls.length = 0
        names()[0]!.click()
        await new Promise((r) => setTimeout(r, 0))
        expect(api.calls).toEqual(['tickPosition 0', 'countIn 1', 'playPause', 'countIn 1'])
        result.destroy()
    })

    it('a Play that is cancelled forgets the count-in of a name: the next Play has none', async () => {
        const { h, api, names, result } = await drawn()
        names()[1]!.click()
        // Stop while the sounds load: the start is cancelled.
        h.querySelector<HTMLButtonElement>('.mn-tab-bar .mn-tab-stop')!.click()
        await ready(api)
        expect(api.calls).not.toContain('playPause')
        api.calls.length = 0
        h.querySelector<HTMLButtonElement>('.mn-tab-bar .mn-play-toggle')!.click()
        await new Promise((r) => setTimeout(r, 0))
        expect(api.calls).not.toContain('countIn 1')
        expect(api.calls).toContain('playPause')
        result.destroy()
    })

    it('draws a score whose parts do not cover the song, with its message under the position bar', async () => {
        const {
            h,
            ready: done,
            result
        } = await drawn(song('', '', '\\section "Verse 1"', '', '', '', '', ''))
        expect(done.ok).toBe(true)
        expect(h.querySelector('.mn-tab-position .mn-tab-parts-note')!.textContent).toBe(
            'The parts do not cover the song: "Verse 1" starts at bar 3. Add a \\section at bar 1.'
        )
        expect(h.querySelector('.mn-tab-surface')).not.toBeNull()
        result.destroy()
    })

    it("fails soft when alphaTab's shape differs: no section, a section that throws", async () => {
        const noSection = await drawn(FOUR, (api) => {
            api.scoreLoaded.on((score) => {
                for (const bar of (score as alphaTab.model.Score).masterBars)
                    delete (bar as { section?: unknown }).section
            })
        })
        expect(noSection.ready.ok).toBe(true)
        expect(noSection.h.querySelector('.mn-tab-part-names') === null).toBe(true)
        // The position bar alone (16 bars).
        expect(noSection.h.querySelector('.mn-tab-position') === null).toBe(false)
        noSection.result.destroy()
        const throwing = await drawn(FOUR, (api) => {
            api.scoreLoaded.on((score) => {
                for (const bar of (score as alphaTab.model.Score).masterBars)
                    Object.defineProperty(bar, 'section', {
                        get() {
                            throw new Error('another alphaTab')
                        }
                    })
            })
        })
        expect(throwing.ready.ok).toBe(true)
        // As in 0.28.0: no position bar, the time on the bar.
        expect(throwing.h.querySelector('.mn-tab-position') === null).toBe(true)
        expect(throwing.text('.mn-tab-bar .mn-tab-time')).toBe('0:00 / 0:32')
        throwing.result.destroy()
    })

    it('closePanels() closes the list; a destroy with the list open leaves nothing listening', async () => {
        const watch = listeners(document)
        const { h, result } = await drawn()
        const button = h.querySelector<HTMLButtonElement>('.mn-tab-parts-button')!
        const list = h.querySelector<HTMLElement>('.mn-tab-parts-list')!
        button.click()
        expect(list.hidden).toBe(false)
        result.closePanels()
        expect(list.hidden).toBe(true)
        button.click()
        result.destroy()
        expect(watch.now()).toEqual([])
        watch.stop()
    })

    it('a note full of tabs with parts costs nothing until one plays: no timer, frame or observer', async () => {
        const made: string[] = []
        const win = globalThis as unknown as Record<string, unknown>
        const saved = ['setTimeout', 'setInterval', 'requestAnimationFrame'].map(
            (name) => [name, win[name]] as const
        )
        const Observers = ['ResizeObserver', 'IntersectionObserver', 'MutationObserver'].map(
            (name) => [name, win[name]] as const
        )
        const results: { destroy(): void }[] = []
        try {
            for (const [name, fn] of saved)
                win[name] = (...args: unknown[]) => {
                    made.push(name)
                    return (fn as (...a: unknown[]) => unknown)(...args)
                }
            for (const [name] of Observers)
                win[name] = class {
                    constructor() {
                        made.push(name)
                    }
                    observe() {}
                    disconnect() {}
                }
            for (let i = 0; i < 12; i++) {
                const { result } = await drawn()
                results.push(result)
            }
        } finally {
            for (const [name, fn] of [...saved, ...Observers]) win[name] = fn
        }
        expect(document.querySelectorAll('.mn-tab-part-names').length).toBeGreaterThanOrEqual(12)
        expect(made).toEqual([])
        for (const result of results) result.destroy()
    })
})

describe('the alphaTab the library is built with (#99)', () => {
    it('still reads the count-in as it starts, and names a part with a marker as "[A] text"', () => {
        // A name counts in by setting the count-in just around its Play: alphaTab reads it when
        // the player starts (from a stop only), never later. A part with both values is named as
        // alphaTab draws it. When this fails after an alphaTab update, read `AlphaSynth.play` and
        // the section glyph again.
        const core = readFileSync(
            new URL(
                '../../node_modules/@coderline/alphatab/dist/alphaTab.core.mjs',
                import.meta.url
            ),
            'utf8'
        )
        expect(core).toMatch(
            /play\(\) \{\n\t\tif \(this\.state !== 0 \|\| !this\._isMidiLoaded\) return false;[^}]*if \(this\._countInVolume > 0\) \{[^}]*this\.sequencer\.startCountIn\(\);/
        )
        expect(core).toContain(
            '!beat.voice.bar.masterBar.section.marker ? beat.voice.bar.masterBar.section.text : `[${beat.voice.bar.masterBar.section.marker}] ${beat.voice.bar.masterBar.section.text}`'
        )
    })
})
