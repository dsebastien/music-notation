import { describe, expect, it } from 'bun:test'
import * as alphaTab from '@coderline/alphatab'
import { createSoundfontPlayer, renderTab, type AlphaTabModule } from './index.js'
import { renderBlock } from '../render/render-block.js'
import type { InstrumentSource } from './instruments.js'
import { LOADING_DELAY } from '../playback/loading.js'

const bytes = (value: string) => new TextEncoder().encode(value)
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))
const tick = () => sleep(0)
/** Past the delay: the loading state shows. */
const later = () => sleep(LOADING_DELAY + 60)

/** A fake alphaTab: each `loadSoundFont` is one `soundFontLoaded`, then the player is ready. */
function fake(throws = false): { mod: AlphaTabModule; plays: () => number } {
    let plays = 0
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
        settings = { player: {} as Record<string, unknown>, core: {} }
        masterVolume = 1
        playbackSpeed = 1
        score: alphaTab.model.Score | null = null
        player = { stop() {} }
        updateSettings() {
            if (throws) throw new Error('no audio here')
        }
        playPause() {
            plays++
        }
        stop() {}
        tex(source: string) {
            queueMicrotask(() => {
                this.score = alphaTab.importer.ScoreLoader.loadAlphaTex(source)
                this.scoreLoaded.fire(this.score)
                this.renderFinished.fire()
            })
        }
        loadSoundFont() {
            queueMicrotask(() => {
                this.soundFontLoaded.fire()
                this.playerReady.fire()
            })
            return true
        }
        destroy() {}
    }
    const mod = {
        AlphaTabApi: Api,
        FontFileFormat: { Woff2: 3 },
        LogLevel: { Warning: 2 },
        PlayerMode: { Disabled: 0, EnabledSynthesizer: 2 },
        ScrollMode: { Off: 0, Continuous: 1, OffScreen: 2 },
        midi: alphaTab.midi,
        synth: alphaTab.synth
    } as unknown as AlphaTabModule
    return { mod, plays: () => plays }
}

/** A folder of instrument files that answers when the spec lets it (`release`), as a slow network. */
function slowFolder(missing = false): { source: InstrumentSource; release: () => void } {
    const index = {
        programs: { '25': { file: 'p025.sf3' } },
        drums: { file: 'drums.sf3' },
        click: { file: 'click.sf3' }
    }
    let open: () => void = () => {}
    const gate = new Promise<void>((r) => (open = r))
    return {
        release: () => open(),
        source: async (file) => {
            await gate
            if (missing) return null
            return bytes(file === 'index.json' ? JSON.stringify(index) : file)
        }
    }
}

const font = 'data:font/woff2;base64,'
const whole = bytes('whole soundfont')

async function tab(
    source: InstrumentSource,
    soundFont: string | Uint8Array = whole,
    throws = false
) {
    const { mod, plays } = fake(throws)
    const host = document.body.appendChild(document.createElement('div'))
    const result = renderTab('tab', '\\instrument 25\n.\n:4 3.3', host, {
        alphaTab: mod,
        assets: { scriptFile: null, font, soundFont, instruments: source }
    })
    await result.ready
    const button = host.querySelector<HTMLButtonElement>('.mn-tab-bar .mn-play-toggle')!
    return { button, plays, result }
}

const busy = (button: Element) => button.getAttribute('aria-busy') === 'true'
/** Lets the files in and the player get ready. */
const settle = async () => {
    for (let i = 0; i < 6; i++) await tick()
}

describe('the Play button of a tab while the sounds load (#183)', () => {
    it('loading until the sounds are in, then it plays (ready)', async () => {
        const { source, release } = slowFolder()
        const { button, plays, result } = await tab(source)
        button.click()
        expect(busy(button)).toBe(false)
        await later()
        expect(busy(button)).toBe(true)
        expect(button.classList.contains('mn-loading')).toBe(true)
        expect(button.title).toBe('Loading the sounds…')
        expect(button.getAttribute('aria-label')).toBe('Loading the sounds… Click to cancel')
        expect(button.querySelector('.mn-play-icon-busy')).not.toBeNull()
        expect(plays()).toBe(0)
        release()
        await settle()
        expect(plays()).toBe(1)
        expect(busy(button)).toBe(false)
        expect(button.classList.contains('mn-loading')).toBe(false)
        expect(button.title).toBe('Play')
        expect(button.querySelector('.mn-play-icon-busy')).toBeNull()
        result.destroy()
    })

    it('sounds that come in fast never show it', async () => {
        const { source, release } = slowFolder()
        release()
        const { button, plays, result } = await tab(source)
        button.click()
        await settle()
        expect(plays()).toBe(1)
        await later()
        expect(busy(button)).toBe(false)
        expect(button.title).toBe('Play')
        result.destroy()
    })

    it('a click while it loads cancels the start (cancelled); the next Play plays', async () => {
        const { source, release } = slowFolder()
        const { button, plays, result } = await tab(source)
        button.click()
        await later()
        button.click()
        expect(busy(button)).toBe(false)
        expect(button.title).toBe('Play')
        release()
        await settle()
        // Never queued: the music did not start.
        expect(plays()).toBe(0)
        await later()
        expect(busy(button)).toBe(false)
        button.click()
        await settle()
        expect(plays()).toBe(1)
        result.destroy()
    })

    it('two quick clicks never start and pause the music', async () => {
        const { source, release } = slowFolder()
        const { button, plays, result } = await tab(source)
        button.click()
        button.click()
        release()
        await settle()
        expect(plays()).toBe(0)
        await later()
        expect(busy(button)).toBe(false)
        result.destroy()
    })

    it("says why it can't play when no sound loads (failed), no longer loading", async () => {
        const { source, release } = slowFolder(true)
        const original = window.fetch.bind(window)
        window.fetch = (() =>
            Promise.resolve(new Response('no', { status: 404 }))) as unknown as typeof window.fetch
        try {
            const { button, plays, result } = await tab(source, 'https://sounds.example/whole.sf3')
            button.click()
            await later()
            expect(busy(button)).toBe(true)
            release()
            await settle()
            expect(plays()).toBe(0)
            expect(busy(button)).toBe(false)
            expect(button.classList.contains('mn-loading')).toBe(false)
            expect(button.disabled).toBe(true)
            expect(button.title).toBe(
                "Can't play: Couldn't load the soundfont (https://sounds.example/whole.sf3)"
            )
            result.destroy()
        } finally {
            window.fetch = original
        }
    })
    it('Stop during the wait cancels the start too', async () => {
        const { source, release } = slowFolder()
        const { button, plays, result } = await tab(source)
        button.click()
        await later()
        button.parentElement!.querySelector<HTMLButtonElement>('.mn-tab-stop')!.click()
        expect(busy(button)).toBe(false)
        expect(button.title).toBe('Play')
        release()
        await settle()
        expect(plays()).toBe(0)
        // The next Play plays.
        button.click()
        await settle()
        expect(plays()).toBe(1)
        result.destroy()
    })

    it('a destroy during the wait ends it: no spinner later, nothing plays', async () => {
        const { source, release } = slowFolder()
        const { button, plays, result } = await tab(source)
        button.click()
        await sleep(20)
        result.destroy()
        await later()
        expect(busy(button)).toBe(false)
        expect(button.querySelector('.mn-play-icon-busy')).toBeNull()
        release()
        await settle()
        expect(plays()).toBe(0)
    })

    it('a start that throws says why on Play and is no longer loading', async () => {
        const { source } = slowFolder()
        const { button, plays, result } = await tab(source, whole, true)
        button.click()
        await settle()
        await later()
        expect(plays()).toBe(0)
        expect(busy(button)).toBe(false)
        expect(button.disabled).toBe(true)
        expect(button.title).toBe("Can't play: no audio here")
        result.destroy()
    })
})

describe("the diagrams' soundfont player when its sound can't load (#183)", () => {
    it('ends the play, so the bar is no longer loading', async () => {
        const { mod } = fake()
        const { source, release } = slowFolder(true)
        const original = window.fetch.bind(window)
        window.fetch = (() =>
            Promise.resolve(new Response('no', { status: 404 }))) as unknown as typeof window.fetch
        try {
            // No fallback: nothing plays, and the play must still end.
            const player = createSoundfontPlayer(
                mod,
                {
                    scriptFile: null,
                    font,
                    soundFont: 'https://sounds.example/whole.sf3',
                    instruments: source
                },
                document
            )
            const h = document.body.appendChild(document.createElement('div'))
            renderBlock('chord', 'A x02220', h, { play: { player } })
            const toggle = h.querySelector<HTMLButtonElement>('.mn-block-bar .mn-play-toggle')!
            toggle.click()
            await later()
            expect(busy(toggle)).toBe(true)
            release()
            await settle()
            await settle()
            expect(busy(toggle)).toBe(false)
            expect(toggle.getAttribute('aria-label')).toBe('Play')
            player.destroy()
        } finally {
            window.fetch = original
        }
    })
})
