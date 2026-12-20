import { afterEach, describe, expect, it } from 'bun:test'
import { listeners } from '../playback/listeners.fixture.js'
import { followScroll } from './follow-scroll.js'
import { EDGE, LONG_PRESS, edgeSpeed, rangeGrips, snapAt, type GripHooks } from './range-handles.js'

describe('the edge scroll of a drag (#98, slice 5)', () => {
    it('none in the middle; faster the deeper into the band at either edge; the fastest past it', () => {
        expect(edgeSpeed(300, 0, 600)).toBe(0)
        expect(edgeSpeed(EDGE, 0, 600)).toBe(0)
        expect(edgeSpeed(600 - EDGE, 0, 600)).toBe(0)
        expect(edgeSpeed(EDGE / 2, 0, 600)).toBeCloseTo(-1 / 2, 9)
        expect(edgeSpeed(600 - EDGE / 4, 0, 600)).toBeCloseTo(3 / 4, 9)
        expect(edgeSpeed(0, 0, 600)).toBe(-1)
        expect(edgeSpeed(-200, 0, 600)).toBe(-1)
        expect(edgeSpeed(900, 0, 600)).toBe(1)
        // A view too small for two bands never scrolls.
        expect(edgeSpeed(0, 0, 2 * EDGE)).toBe(0)
    })

    it('an end snaps so that the bar (or beat) under the pointer is in the range', () => {
        const list = [0, 100, 200, 300]
        expect(snapAt(list, 150, false)).toBe(100)
        expect(snapAt(list, 150, true)).toBe(200)
        expect(snapAt(list, 100, false)).toBe(100)
        expect(snapAt(list, 100, true)).toBe(200)
        expect(snapAt(list, 300, true)).toBe(300)
        expect(snapAt(list, -5, false)).toBe(0)
    })
})

describe('the grips of a range in the score (#98, slice 5)', () => {
    const win = window as unknown as Record<string, unknown>
    const saved = [
        'setTimeout',
        'clearTimeout',
        'requestAnimationFrame',
        'cancelAnimationFrame',
        'scrollBy',
        'innerHeight'
    ].map((name) => [name, win[name]] as const)
    afterEach(() => {
        for (const [name, fn] of saved) win[name] = fn
        document.body.innerHTML = ''
    })

    /** A surface with two grips; the hooks' calls in `log`; timers and frames run by hand. */
    function made(covered = Infinity) {
        const surface = document.createElement('div')
        document.body.appendChild(surface)
        surface.getBoundingClientRect = () =>
            ({ left: 0, right: 600, top: -1000, bottom: 2000, width: 600, height: 3000 }) as DOMRect
        const log: string[] = []
        /** The presses: true at the press, false at its end. */
        const presses: boolean[] = []
        const hooks: GripHooks = {
            pressed: (on) => void presses.push(on),
            move: (end, x, y, beats) =>
                log.push(`move ${end ? 'end' : 'start'} ${x},${y}${beats ? ' beats' : ''}`),
            done: (taken) => log.push(`done ${taken}`),
            tap: (end, x, y) => log.push(`tap ${end ? 'end' : 'start'} ${x},${y}`),
            covered: () => covered
        }
        const timers = new Map<number, () => void>()
        const frames = new Map<number, (t: number) => void>()
        let id = 0
        win['setTimeout'] = (fn: () => void) => (timers.set(++id, fn), id)
        win['clearTimeout'] = (n: number) => timers.delete(n)
        win['requestAnimationFrame'] = (fn: (t: number) => void) => (frames.set(++id, fn), id)
        win['cancelAnimationFrame'] = (n: number) => frames.delete(n)
        const grips = rangeGrips(surface, hooks)
        const [start, end] = [...surface.querySelectorAll<HTMLElement>('.mn-tab-grip')]
        const at = (
            el: HTMLElement,
            type: string,
            x: number,
            y: number,
            more: PointerEventInit = {}
        ) =>
            el.dispatchEvent(
                new PointerEvent(type, {
                    bubbles: true,
                    cancelable: true,
                    clientX: x,
                    clientY: y,
                    pointerId: 3,
                    pointerType: 'mouse',
                    ...more
                })
            )
        const runTimers = () => {
            const all = [...timers.values()]
            timers.clear()
            for (const fn of all) fn()
        }
        const runFrame = (t: number) => {
            const all = [...frames.values()]
            frames.clear()
            for (const fn of all) fn(t)
        }
        return {
            surface,
            grips,
            start: start!,
            end: end!,
            log,
            presses,
            at,
            timers,
            frames,
            runTimers,
            runFrame
        }
    }

    it('are hidden until placed, then stand where the range starts and ends; never for the keyboard', () => {
        const { grips, start, end } = made()
        expect(start.hidden && end.hidden).toBe(true)
        grips.place([
            { x: 10, y: 20, h: 30 },
            { x: 400, y: 120, h: 30 }
        ])
        expect([start.hidden, end.hidden]).toEqual([false, false])
        expect([start.style.left, start.style.top, start.style.height]).toEqual([
            '10px',
            '20px',
            '30px'
        ])
        expect([end.style.left, end.style.top]).toEqual(['400px', '120px'])
        expect(start.getAttribute('aria-hidden')).toBe('true')
        expect(start.tabIndex).toBe(-1)
        grips.place(null)
        expect(start.hidden && end.hidden).toBe(true)
    })

    it('a drag moves its end from the first move past 3 px (8 with a finger), Shift snaps to beats, the release takes it', () => {
        const { start, end, log, at } = made()
        at(end, 'pointerdown', 100, 100)
        at(end, 'pointermove', 102, 101)
        expect(log).toEqual([])
        at(end, 'pointermove', 104, 100)
        at(end, 'pointermove', 140, 100, { shiftKey: true })
        at(end, 'pointerup', 140, 100)
        expect(log).toEqual(['move end 104,100', 'move end 140,100 beats', 'done true'])
        log.length = 0
        at(start, 'pointerdown', 100, 100, { pointerType: 'touch' })
        at(start, 'pointermove', 105, 104, { pointerType: 'touch' })
        expect(log).toEqual([])
        at(start, 'pointermove', 110, 100, { pointerType: 'touch' })
        expect(log).toEqual(['move start 110,100'])
    })

    it('a press released in place is a tap; a cancel takes nothing; a second pointer is not a drag', () => {
        const { start, end, log, at } = made()
        at(end, 'pointerdown', 100, 100)
        at(end, 'pointermove', 101, 100)
        at(end, 'pointerup', 101, 100)
        // Which grip: a bar played twice goes to the pass nearest that end.
        at(start, 'pointerdown', 50, 100)
        at(start, 'pointerup', 50, 100)
        expect(log).toEqual(['tap end 101,100', 'tap start 50,100'])
        log.length = 0
        at(end, 'pointerdown', 100, 100)
        at(end, 'pointermove', 200, 100)
        at(end, 'pointerdown', 300, 100, { pointerId: 9 })
        at(end, 'pointermove', 300, 100, { pointerId: 9 })
        at(end, 'pointercancel', 200, 100)
        at(end, 'lostpointercapture', 200, 100)
        expect(log).toEqual(['move end 200,100', 'done false'])
    })

    it('while a grip is pressed Follow scrolls nothing: the music stays under the pointer (#98, slice 5)', () => {
        const { surface, end, at } = made()
        const view = document.createElement('div')
        view.style.overflowY = 'auto'
        Object.defineProperties(view, {
            scrollHeight: { value: 3000 },
            clientHeight: { value: 600 }
        })
        view.getBoundingClientRect = () => ({ top: 0, bottom: 600 }) as DOMRect
        const moves: number[] = []
        view.scrollBy = ((options: ScrollToOptions) =>
            void moves.push(options.top ?? 0)) as typeof view.scrollBy
        document.body.appendChild(view).appendChild(surface)
        const follow = followScroll(surface, { on: true, margin: 0 })
        for (const [up, more] of [
            ['pointerup', {}],
            ['pointercancel', {}],
            ['pointerup', { pointerType: 'touch' }]
        ] as const) {
            at(end, 'pointerdown', 100, 100, more)
            at(end, 'pointermove', 100, 140, more)
            follow.show({ top: 450, bottom: 550 })
            expect(moves).toEqual([])
            at(end, up, 100, 140, more)
            // Released (or cancelled): Follow goes on, unpaused.
            expect(follow.active()).toBe(true)
        }
        follow.show({ top: 450, bottom: 550 })
        expect(moves).toEqual([50])
        follow.destroy()
    })

    it('tells a press and its end: at the release, a cancel or a destroy; once for each', () => {
        const { grips, end, start, at, presses } = made()
        at(end, 'pointerdown', 100, 100)
        expect(presses).toEqual([true])
        at(end, 'pointermove', 200, 100)
        at(start, 'pointerdown', 300, 100, { pointerId: 9 })
        at(end, 'pointerup', 200, 100)
        at(end, 'lostpointercapture', 200, 100)
        expect(presses).toEqual([true, false])
        at(end, 'pointerdown', 100, 100, { pointerType: 'touch' })
        at(end, 'pointercancel', 100, 100, { pointerType: 'touch' })
        at(start, 'pointerdown', 100, 100)
        grips.destroy()
        grips.destroy()
        expect(presses).toEqual([true, false, true, false, true, false])
    })

    it('a right button is no press; a press takes the pointer: no text selection, no focus moved', () => {
        const { end, log, presses, at } = made()
        at(end, 'pointerdown', 100, 100, { button: 2 })
        at(end, 'pointermove', 200, 100)
        at(end, 'pointerup', 200, 100)
        expect(log).toEqual([])
        expect(presses).toEqual([])
        expect(end.classList.contains('mn-pressed')).toBe(false)
        // The browser's default for the press is stopped (`dispatchEvent` false).
        expect(at(end, 'pointerdown', 100, 100)).toBe(false)
        at(end, 'pointerup', 100, 100)
    })

    it('the pointer taken away (lost capture) ends the drag as a cancel; later moves change nothing', () => {
        const { end, log, at } = made()
        at(end, 'pointerdown', 100, 100)
        at(end, 'pointermove', 200, 100)
        at(end, 'lostpointercapture', 200, 100)
        at(end, 'pointermove', 300, 100)
        at(end, 'pointerup', 300, 100)
        expect(log).toEqual(['move end 200,100', 'done false'])
    })

    it('a finger that moves before the long press keeps bars when the timer comes', () => {
        const { end, log, at, runTimers } = made()
        const touch = { pointerType: 'touch' }
        at(end, 'pointerdown', 100, 100, touch)
        at(end, 'pointermove', 120, 100, touch)
        runTimers()
        expect(end.classList.contains('mn-on')).toBe(false)
        at(end, 'pointermove', 140, 100, touch)
        at(end, 'pointerup', 140, 100, touch)
        expect(log).toEqual(['move end 120,100', 'move end 140,100', 'done true'])
    })

    it('an edge scroll moves by the time of a frame, at most 50 ms of it; a new one starts afresh', () => {
        const { end, at, frames, runFrame } = made(700)
        const moved: number[] = []
        win['innerHeight'] = 800
        win['scrollBy'] = (_x: number, y: number) => void moved.push(y)
        at(end, 'pointerdown', 100, 600)
        // Past the bar's top: the fastest, 1 px a ms.
        at(end, 'pointermove', 100, 720)
        runFrame(1000)
        // A frame late by 2 s (a tab in the background): 50 ms of it, not 2,000.
        runFrame(3000)
        expect(moved).toEqual([16, 50])
        // Out of the band: the scroll stops; back in it, its first frame is a frame (16 ms).
        at(end, 'pointermove', 100, 300)
        runFrame(3016)
        expect(frames.size).toBe(0)
        at(end, 'pointermove', 100, 720)
        runFrame(9000)
        expect(moved).toEqual([16, 50, 16])
        at(end, 'pointerup', 100, 720)
    })

    it('in an area whose top lies above the screen, the band at the top of the screen scrolls it up', () => {
        const { surface, end, at, runFrame } = made()
        const view = document.createElement('div')
        view.style.overflowY = 'auto'
        Object.defineProperties(view, {
            scrollHeight: { value: 5000 },
            clientHeight: { value: 1100 }
        })
        view.getBoundingClientRect = () => ({ top: -500, bottom: 600 }) as DOMRect
        let top = 2000
        Object.defineProperty(view, 'scrollTop', {
            get: () => top,
            set: (v: number) => void (top = v)
        })
        document.body.appendChild(view).appendChild(surface)
        win['innerHeight'] = 800
        at(end, 'pointerdown', 100, 300)
        at(end, 'pointermove', 100, 5)
        runFrame(1000)
        expect(top).toBeLessThan(2000)
        at(end, 'pointerup', 100, 5)
    })

    it('a finger held still snaps to beats; held then let go without a move does nothing', () => {
        const { end, log, at, runTimers, timers } = made()
        const touch = { pointerType: 'touch' }
        at(end, 'pointerdown', 100, 100, touch)
        expect(timers.size).toBe(1)
        runTimers()
        expect(end.classList.contains('mn-on')).toBe(true)
        at(end, 'pointermove', 100, 160, touch)
        at(end, 'pointerup', 100, 160, touch)
        expect(log).toEqual(['move end 100,160 beats', 'done true'])
        expect(end.classList.contains('mn-on')).toBe(false)
        log.length = 0
        at(end, 'pointerdown', 100, 100, touch)
        runTimers()
        at(end, 'pointerup', 100, 100, touch)
        expect(log).toEqual([])
        // A finger that moved first keeps bars; its timer is gone at the release.
        at(end, 'pointerdown', 100, 100, touch)
        at(end, 'pointermove', 120, 100, touch)
        at(end, 'pointerup', 120, 100, touch)
        expect(timers.size).toBe(0)
        expect(log).toEqual(['move end 120,100', 'done true'])
        expect(LONG_PRESS).toBeLessThan(500)
    })

    it('near the bottom of the page the page scrolls while more of the score lies below, never into the bar', () => {
        const { end, log, at, frames, runFrame } = made(700)
        const moved: number[] = []
        win['innerHeight'] = 800
        win['scrollBy'] = (_x: number, y: number) => void moved.push(y)
        {
            at(end, 'pointerdown', 100, 600)
            at(end, 'pointermove', 100, 640)
            // 640 is above the bar's top (700) less the band: no scroll.
            expect(frames.size).toBe(0)
            at(end, 'pointermove', 100, 690)
            expect(frames.size).toBe(1)
            runFrame(1000)
            runFrame(1016)
            expect(moved.length).toBe(2)
            expect(moved.every((y) => y > 0)).toBe(true)
            // The end follows the music that moved under the pointer.
            expect(log.filter((l) => l === 'move end 100,690')).toHaveLength(3)
            at(end, 'pointerup', 100, 690)
            expect(frames.size).toBe(0)
        }
    })

    it('the page does not scroll once the end of the score shows, nor up once its start does', () => {
        const { surface, end, at, frames } = made(700)
        win['innerHeight'] = 800
        surface.getBoundingClientRect = () =>
            ({ left: 0, right: 600, top: 40, bottom: 650, width: 600, height: 610 }) as DOMRect
        at(end, 'pointerdown', 100, 300)
        at(end, 'pointermove', 100, 690)
        expect(frames.size).toBe(0)
        at(end, 'pointermove', 100, 5)
        expect(frames.size).toBe(0)
        at(end, 'pointerup', 100, 5)
    })

    it('in its own area (full screen) the score scrolls there, not the page; and up only while more lies above', () => {
        const { surface, end, at, frames, runFrame } = made()
        Object.defineProperties(surface, {
            scrollHeight: { value: 3000 },
            clientHeight: { value: 500 }
        })
        surface.style.overflowY = 'auto'
        surface.getBoundingClientRect = () =>
            ({ left: 0, right: 600, top: 100, bottom: 600, width: 600, height: 500 }) as DOMRect
        surface.scrollTop = 400
        let paged = 0
        win['scrollBy'] = () => void paged++
        {
            at(end, 'pointerdown', 100, 300)
            at(end, 'pointermove', 100, 110)
            runFrame(1000)
            expect(surface.scrollTop).toBeLessThan(400)
            expect(paged).toBe(0)
            at(end, 'pointerup', 100, 110)
            expect(frames.size).toBe(0)
        }
    })

    it('on one line the score scrolls sideways in its own area', () => {
        const { surface, end, at, runFrame } = made()
        Object.defineProperties(surface, {
            scrollWidth: { value: 5000 },
            clientWidth: { value: 600 }
        })
        surface.style.overflowX = 'auto'
        surface.getBoundingClientRect = () =>
            ({ left: 0, right: 600, top: 100, bottom: 300, width: 600, height: 200 }) as DOMRect
        at(end, 'pointerdown', 500, 200)
        at(end, 'pointermove', 590, 200)
        runFrame(1000)
        expect(surface.scrollLeft).toBeGreaterThan(0)
        at(end, 'pointerup', 590, 200)
    })

    it('listens to nothing of the document or the window, and leaves no timer or frame after a drag or a destroy', () => {
        const watch = listeners(document)
        try {
            const { grips, end, at, timers, frames } = made(700)
            win['innerHeight'] = 800
            const touch = { pointerType: 'touch' }
            at(end, 'pointerdown', 100, 600, touch)
            at(end, 'pointermove', 100, 695, touch)
            expect(watch.now()).toEqual([])
            at(end, 'pointerup', 100, 695, touch)
            expect([timers.size, frames.size]).toEqual([0, 0])
            at(end, 'pointerdown', 100, 600, touch)
            at(end, 'pointermove', 100, 695, touch)
            grips.destroy()
            expect([timers.size, frames.size]).toEqual([0, 0])
            expect(document.querySelectorAll('.mn-tab-grip')).toHaveLength(0)
            expect(watch.now()).toEqual([])
        } finally {
            watch.stop()
        }
    })

    it('a press is the grip’s: no editor opens the block’s source, no scroll by hand', () => {
        const { end } = made()
        const outside: string[] = []
        for (const type of ['mousedown', 'touchmove'])
            document.body.addEventListener(type, () => outside.push(type))
        end.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }))
        end.dispatchEvent(new Event('touchmove', { bubbles: true }))
        expect(outside).toEqual([])
    })

    it('a finger held on a grip opens no menu; a right click with a mouse keeps its menu', () => {
        const { end, at } = made()
        const menu = () => {
            const event = new MouseEvent('contextmenu', { bubbles: true, cancelable: true })
            end.dispatchEvent(event)
            return event.defaultPrevented
        }
        at(end, 'pointerdown', 100, 100, { pointerType: 'touch' })
        expect(menu()).toBe(true)
        at(end, 'pointerup', 100, 100, { pointerType: 'touch' })
        at(end, 'pointerdown', 100, 100, { pointerType: 'pen' })
        expect(menu()).toBe(true)
        at(end, 'pointerup', 100, 100, { pointerType: 'pen' })
        at(end, 'pointerdown', 100, 100, { button: 2 })
        expect(menu()).toBe(false)
        at(end, 'pointerup', 100, 100, { button: 2 })
        expect(menu()).toBe(false)
    })
})
