/**
 * The ends of the loop range in the score (#98, slice 5 of the plan "v0.29 Sections and loop
 * range"): a grip at each end of the range drawn on the music, dragged with a mouse or a finger
 * (alphaTab gets taps only on a touch screen, prototype 6: the grips take their own pointer
 * events, `touch-action: none`). Near the edge of what shows the score, a drag scrolls it.
 *
 * Nothing here knows alphaTab or the range: `range.ts` places the grips and turns a point into
 * a tick. The keyboard has the position bar's two handles; the grips are for the pointer only.
 */
import { html } from '../render/dom.js'
import { scrollerOf } from './follow-scroll.js'

/** How far (px) a pointer goes before a press is a drag (a finger wobbles more), as on the lane. */
const MOVED = { mouse: 3, touch: 8 }
/** How long (ms) a finger holds still on a grip before its drag snaps to beats. */
export const LONG_PRESS = 450
/** The band (px) at each edge of the score's view where a drag scrolls it. */
export const EDGE = 48
/** The fastest edge scroll (px a ms), at the edge and past it. */
export const EDGE_SPEED = 1

/**
 * How fast a drag at `at` scrolls a view from `from` to `to` (px a ms, toward the end positive):
 * faster the deeper it goes into the band at either edge, the fastest at the edge and past it;
 * none in the middle, nor in a view too small for two bands.
 */
export function edgeSpeed(at: number, from: number, to: number, band = EDGE): number {
    if (to - from <= 2 * band) return 0
    const into = at < from + band ? at - from - band : at > to - band ? at - to + band : 0
    return (EDGE_SPEED * Math.max(-band, Math.min(band, into))) / band
}

/**
 * Where one end of a range goes for a point at `tick`, among the ends it snaps to (`list`, in
 * order): the start at the last one at or before it, the end at the first one after it, so the
 * bar (or the beat) under the pointer is in the range.
 */
export function snapAt(list: readonly number[], tick: number, end: boolean): number {
    return end
        ? (list.find((t) => t > tick) ?? list.at(-1)!)
        : (list.findLast((t) => t <= tick) ?? list[0]!)
}

/** Where a grip stands on the score: the left (x) of its line, its top and height, in px. */
export interface GripPlace {
    x: number
    y: number
    h: number
}

export interface GripHooks {
    /** A press begins (true) or ends (false): nothing may scroll the music under it. */
    pressed(on: boolean): void
    /** An end moves to a point of the screen (client px); `beats`: it snaps to beats. */
    move(end: boolean, x: number, y: number, beats: boolean): void
    /** A drag ends: `taken` false when the browser took the pointer (nothing changes). */
    done(taken: boolean): void
    /** A grip pressed and released in place: a click on the music at that point. */
    tap(x: number, y: number): void
    /** The top (client px) of what stays at the bottom of the screen over the music (the bar). */
    covered(): number
}

export interface Grips {
    /** Shows the grips at the start and the end of the range; null hides them. */
    place(at: [start: GripPlace, end: GripPlace] | null): void
    destroy(): void
}

/** Whether an element scrolls along an axis and has more than it shows. */
const scrolls = (el: HTMLElement, win: Window, x: boolean) =>
    /auto|scroll|overlay/.test(win.getComputedStyle(el)[x ? 'overflowX' : 'overflowY']) &&
    (x ? el.scrollWidth - el.clientWidth : el.scrollHeight - el.clientHeight) > 1

/**
 * The two grips of a range in `surface` (the score's area, where the range is drawn). A press
 * captures the pointer: its moves and its release come to the grip wherever it goes, and nothing
 * listens to the document or the window. A long-press timer and the frames of an edge scroll run
 * only while a press lasts.
 */
export function rangeGrips(surface: HTMLElement, hooks: GripHooks): Grips {
    const doc = surface.ownerDocument
    const win = doc.defaultView!
    /** The press: its pointer, its end, where it began and where it is. */
    let drag: {
        id: number
        end: boolean
        grip: HTMLElement
        x0: number
        y0: number
        x: number
        y: number
        touch: boolean
        moved: boolean
        /** A finger held still: the drag snaps to beats (Shift with a mouse). */
        held: boolean
        shift: boolean
        timer: number
        frame: number
        time: number
    } | null = null

    const stop = (event: Event) => event.stopPropagation()
    const grips = [false, true].map((end) => {
        const grip = html(doc, 'div', 'mn-tab-grip')
        grip.setAttribute('aria-hidden', 'true')
        grip.hidden = true
        grip.addEventListener('pointerdown', (event) => {
            if (drag || event.button > 0) return
            // No text selection, no focus moved, and no mouse events for alphaTab or an editor.
            event.preventDefault()
            // Follow scrolls nothing while it lasts (`followScroll`'s `show`), nor alphaTab.
            grip.classList.add('mn-pressed')
            hooks.pressed(true)
            const touch = event.pointerType !== 'mouse'
            const { clientX: x, clientY: y } = event
            drag = {
                id: event.pointerId,
                end,
                grip,
                x0: x,
                y0: y,
                x,
                y,
                touch,
                moved: false,
                held: false,
                shift: event.shiftKey,
                timer: touch
                    ? win.setTimeout(() => {
                          if (!drag || drag.moved) return
                          drag.held = true
                          grip.classList.add('mn-on')
                      }, LONG_PRESS)
                    : 0,
                frame: 0,
                time: 0
            }
            try {
                grip.setPointerCapture(event.pointerId)
            } catch {
                // A pointer the browser no longer knows: the moves over the grip still count.
            }
        })
        grip.addEventListener('pointermove', (event) => {
            if (drag?.id !== event.pointerId) return
            drag.x = event.clientX
            drag.y = event.clientY
            drag.shift = event.shiftKey
            drag.moved ||=
                Math.hypot(drag.x - drag.x0, drag.y - drag.y0) >=
                (drag.touch ? MOVED.touch : MOVED.mouse)
            if (!drag.moved) return
            follow()
            if (!drag.frame && edge(0)) drag.frame = win.requestAnimationFrame(step)
        })
        grip.addEventListener('pointerup', (event) => {
            const was = drag
            if (was?.id !== event.pointerId) return
            release()
            if (was.moved) hooks.done(true)
            // Held still, then let go: nothing (the reader changed their mind).
            else if (!was.held) hooks.tap(was.x, was.y)
        })
        const cancel = (event: PointerEvent) => {
            const was = drag
            if (was?.id !== event.pointerId) return
            release()
            if (was.moved) hooks.done(false)
        }
        grip.addEventListener('pointercancel', cancel)
        grip.addEventListener('lostpointercapture', cancel)
        // An editor must not take a press as a click on the block (`playBar`); a finger held
        // still opens no menu (a right click keeps it); a touch drag here is no scroll by hand
        // (Follow goes on).
        grip.addEventListener('mousedown', stop)
        grip.addEventListener('touchmove', stop, { passive: true })
        grip.addEventListener('contextmenu', (event) => drag?.touch && event.preventDefault())
        return grip
    })
    surface.append(...grips)

    const follow = () => {
        const d = drag!
        hooks.move(d.end, d.x, d.y, d.held || d.shift)
    }
    /**
     * Scrolls what shows the score by `ms` of the drag at its edge: sideways its own area (a
     * score on one line), up and down its own area (full screen), else the nearest area that
     * scrolls, else the page, as Follow does; only while more of the score lies past that edge.
     * With `ms` 0, only says whether it would scroll.
     */
    function edge(ms: number): boolean {
        const { x, y } = drag!
        const box = surface.getBoundingClientRect()
        const by = (speed: number) =>
            Math.sign(speed) * Math.max(1, Math.round(Math.abs(speed) * ms))
        const side = scrolls(surface, win, true) ? edgeSpeed(x, box.left, box.right) : 0
        if (side && ms) surface.scrollLeft += by(side)
        const own = scrolls(surface, win, false)
        const scroller = own ? surface : scrollerOf(surface)
        const view = scroller?.getBoundingClientRect()
        const top = Math.max(0, view?.top ?? 0)
        // The bar stays at the bottom of the screen, over the music: not part of the view.
        const bottom = Math.min(win.innerHeight, view?.bottom ?? Infinity, hooks.covered())
        let down = edgeSpeed(y, top, bottom)
        // More of the score past that edge: in its own area, what it hides; else its box.
        const below = own
            ? surface.scrollTop + surface.clientHeight < surface.scrollHeight
            : box.bottom > bottom
        const above = own ? surface.scrollTop > 0 : box.top < top
        if (down > 0 ? !below : !above) down = 0
        if (down && ms) {
            if (scroller) scroller.scrollTop += by(down)
            else win.scrollBy(0, by(down))
        }
        return Boolean(side || down)
    }
    /** A frame of an edge scroll: the music moved under the pointer, so the end follows it. */
    function step(time: number) {
        const d = drag
        if (!d) return
        d.frame = 0
        const ms = d.time ? Math.min(50, time - d.time) : 16
        d.time = time
        if (!edge(ms)) return void (d.time = 0)
        follow()
        d.frame = win.requestAnimationFrame(step)
    }
    function release() {
        if (!drag) return
        win.clearTimeout(drag.timer)
        win.cancelAnimationFrame(drag.frame)
        drag.grip.classList.remove('mn-on', 'mn-pressed')
        drag = null
        hooks.pressed(false)
    }
    return {
        place(at) {
            grips.forEach((grip, i) => {
                const p = at?.[i]
                if (grip.hidden !== !p) grip.hidden = !p
                if (!p) return
                grip.style.setProperty('left', `${p.x}px`)
                grip.style.setProperty('top', `${p.y}px`)
                grip.style.setProperty('height', `${p.h}px`)
            })
        },
        destroy() {
            release()
            for (const grip of grips) grip.remove()
        }
    }
}
