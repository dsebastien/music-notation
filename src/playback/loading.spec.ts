import { describe, expect, it } from 'bun:test'
import { renderBlock } from '../render/render-block.js'
import type { NotePlayer } from './player.js'
import { LOADING_DELAY, loadingState } from './loading.js'
import { iconButton } from './bar-parts.js'

const host = () => document.body.appendChild(document.createElement('div'))
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))
/** Past the delay: the loading state shows. */
const later = () => sleep(LOADING_DELAY + 60)

/**
 * A player that waits for its sounds (as the sample player does at a first play): its notes start
 * when the spec says so (`start`), or never.
 */
function waiting(reportsStart = true) {
    const plays: { onStart?: () => void; onEnd?: () => void; stopped: boolean }[] = []
    const player: NotePlayer = {
        reportsStart,
        play(_events, options) {
            const play = {
                ...(options.onStart ? { onStart: options.onStart } : {}),
                ...(options.onEnd ? { onEnd: options.onEnd } : {}),
                stopped: false
            }
            plays.push(play)
            return {
                stop() {
                    play.stopped = true
                }
            }
        }
    }
    return { player, plays }
}

const busy = (button: Element) => button.getAttribute('aria-busy') === 'true'
const LABELS = { title: 'Loading the sounds…', name: 'Loading the sounds… Click to cancel' }

describe('the loading state of a Play button (#183)', () => {
    it('shows only after the delay, so sounds already loaded never flash it', async () => {
        const button = iconButton(document, 'mn-play-toggle', 'Play', 'play')
        const restored: number[] = []
        const loading = loadingState(button, LABELS, () => restored.push(1))
        loading.wait(true)
        await sleep(LOADING_DELAY / 3)
        expect(busy(button)).toBe(false)
        expect(button.title).toBe('Play')
        // Ready before the delay: nothing was shown, nothing to give back.
        loading.wait(false)
        await later()
        expect(busy(button)).toBe(false)
        expect(button.classList.contains('mn-loading')).toBe(false)
        expect(restored).toEqual([])
    })

    it('shows a spinner, aria-busy and its title while it waits, and gives the button back', async () => {
        const button = iconButton(document, 'mn-play-toggle', 'Play', 'play')
        const restore = () => {
            button.title = 'Play'
            button.setAttribute('aria-label', 'Play')
        }
        const loading = loadingState(button, LABELS, restore)
        loading.wait(true)
        await later()
        expect(loading.shown).toBe(true)
        expect(busy(button)).toBe(true)
        expect(button.classList.contains('mn-loading')).toBe(true)
        expect(button.title).toBe('Loading the sounds…')
        // Its name says what a click does meanwhile.
        expect(button.getAttribute('aria-label')).toBe('Loading the sounds… Click to cancel')
        expect(button.querySelector('.mn-play-icon-busy')).not.toBeNull()
        loading.wait(false)
        expect(loading.shown).toBe(false)
        expect(button.hasAttribute('aria-busy')).toBe(false)
        expect(button.classList.contains('mn-loading')).toBe(false)
        expect(button.title).toBe('Play')
    })

    it('draws itself again after its button was redrawn (keep)', async () => {
        const button = iconButton(document, 'mn-play-toggle', 'Play', 'play')
        const loading = loadingState(button, LABELS, () => {})
        loading.wait(true)
        await later()
        button.title = 'Stop'
        button.replaceChildren()
        loading.keep()
        expect(button.title).toBe('Loading the sounds…')
        expect(button.querySelector('.mn-play-icon-busy')).not.toBeNull()
        loading.wait(false)
    })
})

describe("a block's bar while the sounds load (#183)", () => {
    const toggle = (h: HTMLElement) => h.querySelector('.mn-block-bar .mn-play-toggle')!

    it('is loading until the notes start, then ready', async () => {
        const { player, plays } = waiting()
        const h = host()
        renderBlock('chord', 'A x02220', h, { play: { player } })
        ;(toggle(h) as HTMLButtonElement).click()
        expect(busy(toggle(h))).toBe(false)
        await later()
        expect(busy(toggle(h))).toBe(true)
        expect(toggle(h).getAttribute('title')).toBe('Loading the sounds…')
        plays[0]!.onStart?.()
        expect(busy(toggle(h))).toBe(false)
        expect(toggle(h).getAttribute('aria-label')).toBe('Stop')
    })

    it('a click while it loads cancels the start: nothing plays, Play again', async () => {
        const { player, plays } = waiting()
        const h = host()
        renderBlock('chord', 'A x02220', h, { play: { player } })
        ;(toggle(h) as HTMLButtonElement).click()
        await later()
        ;(toggle(h) as HTMLButtonElement).click()
        expect(plays[0]!.stopped).toBe(true)
        expect(busy(toggle(h))).toBe(false)
        expect(toggle(h).getAttribute('aria-label')).toBe('Play')
        // The sounds come in late: the cancelled start stays cancelled.
        plays[0]!.onStart?.()
        await later()
        expect(busy(toggle(h))).toBe(false)
        expect(toggle(h).getAttribute('aria-label')).toBe('Play')
        expect(plays.length).toBe(1)
    })

    it('two quick clicks never start and pause the music', async () => {
        const { player, plays } = waiting()
        const h = host()
        renderBlock('chord', 'A x02220', h, { play: { player } })
        ;(toggle(h) as HTMLButtonElement).click()
        ;(toggle(h) as HTMLButtonElement).click()
        expect(plays.length).toBe(1)
        expect(plays[0]!.stopped).toBe(true)
        await later()
        expect(busy(toggle(h))).toBe(false)
        expect(toggle(h).getAttribute('aria-label')).toBe('Play')
    })

    it('a play that ends without starting (it failed) is no longer loading', async () => {
        const { player, plays } = waiting()
        const h = host()
        renderBlock('chord', 'A x02220', h, { play: { player } })
        ;(toggle(h) as HTMLButtonElement).click()
        await later()
        plays[0]!.onEnd?.()
        await sleep(0)
        expect(busy(toggle(h))).toBe(false)
        expect(toggle(h).getAttribute('aria-label')).toBe('Play')
    })

    it('says it in the block language', async () => {
        const { player } = waiting()
        const h = host()
        renderBlock('chord', 'A x02220', h, { play: { player }, language: 'fr' })
        ;(toggle(h) as HTMLButtonElement).click()
        await later()
        expect(toggle(h).getAttribute('title')).toBe('Chargement des sons…')
        expect(toggle(h).getAttribute('aria-label')).toBe(
            'Chargement des sons… Cliquer pour annuler'
        )
    })

    it('never shows it for a player that does not say when its notes start', async () => {
        const { player } = waiting(false)
        const h = host()
        renderBlock('chord', 'A x02220', h, { play: { player } })
        ;(toggle(h) as HTMLButtonElement).click()
        await later()
        expect(busy(toggle(h))).toBe(false)
        expect(toggle(h).getAttribute('aria-label')).toBe('Stop')
    })
})

describe('a play whose sounds are in, heard later (#212)', () => {
    /**
     * A player with its sounds loaded: it schedules its notes at once (`onScheduled`) and they're
     * heard 300 ms later (a high output latency, alphaTab's lead for the app's click).
     */
    function late() {
        const heard: (() => void)[] = []
        const player: NotePlayer = {
            reportsStart: true,
            play(_events, options) {
                queueMicrotask(() => options.onScheduled?.())
                const timer = setTimeout(() => options.onStart?.(), 300)
                heard.push(() => options.onStart?.())
                return {
                    stop() {
                        clearTimeout(timer)
                    }
                }
            }
        }
        return { player, heard }
    }
    const cases: [Parameters<typeof renderBlock>[0], string, string][] = [
        ['chord', 'A x02220', '.mn-block-bar'],
        ['strum', 'D DU UDU', '.mn-timed-bar'],
        ['picking', 'pattern: travis\nchord: C', '.mn-timed-bar'],
        ['progression', 'key: G\nI IV', '.mn-progression-play']
    ]
    for (const [language, source, bar] of cases)
        it(`${language}: never shows the loading state`, async () => {
            const { player } = late()
            const h = host()
            renderBlock(language, source, h, { play: { player } })
            const button = () => h.querySelector(`${bar} .mn-play-toggle`) as HTMLButtonElement
            button().click()
            await sleep(LOADING_DELAY + 100)
            expect(busy(button())).toBe(false)
            expect(button().getAttribute('aria-label')).toBe('Stop')
            button().click()
        })
})

describe('the bars in time while the sounds load (#183)', () => {
    const cases: [Parameters<typeof renderBlock>[0], string, string][] = [
        ['strum', 'D DU UDU', '.mn-timed-bar'],
        ['picking', 'pattern: travis\nchord: C', '.mn-timed-bar'],
        ['progression', 'key: G\nI IV', '.mn-progression-play']
    ]
    for (const [language, source, bar] of cases) {
        it(`${language}: loading until heard, ready, cancelled`, async () => {
            const { player, plays } = waiting()
            const h = host()
            renderBlock(language, source, h, { play: { player } })
            const button = () => h.querySelector(`${bar} .mn-play-toggle`) as HTMLButtonElement
            button().click()
            await later()
            expect(busy(button())).toBe(true)
            expect(button().title).toBe('Loading the sounds…')
            expect(button().getAttribute('aria-label')).toBe('Loading the sounds… Click to cancel')
            plays[0]!.onStart?.()
            expect(busy(button())).toBe(false)
            expect(button().getAttribute('aria-label')).toBe('Stop')
            button().click()
            // Again, cancelled while it loads.
            button().click()
            await later()
            expect(busy(button())).toBe(true)
            button().click()
            expect(plays[1]!.stopped).toBe(true)
            expect(busy(button())).toBe(false)
            expect(button().getAttribute('aria-label')).not.toBe('Stop')
            plays[1]!.onStart?.()
            await later()
            expect(busy(button())).toBe(false)
            expect(plays.length).toBe(2)
        })
    }
})
