/**
 * The parts every play bar shares (#58): the bar itself (below its drawing, always shown), icons
 * drawn like each other, toggle buttons, sliders that show their value ("90 BPM", not a glyph),
 * selects, and the app's volume (a setting, never on the bar).
 */
import { html, svg } from '../render/dom.js'

/** Small icons, drawn on a 16 × 16 grid so they look the same in every font. */
export const ICONS = {
    play: 'M4 2.5v11l9-5.5z',
    pause: 'M4 3h3v10H4zM9 3h3v10H9z',
    stop: 'M4 4h8v8H4z',
    /** Two triangles: every diagram of the block, one after the other. */
    all: 'M1.5 2.5v11l6.5-5.5zM8 2.5v11l6.5-5.5z',
    loop: 'M3 8a5 5 0 0 1 8.5-3.5L13 6V2.5M13 8a5 5 0 0 1-8.5 3.5L3 10v3.5',
    /** A metronome, for the count-in. */
    count: 'M5.5 14h5L9 2.5H7zM8 11.5l4.5-7',
    /** Beats, for the click. */
    click: 'M3 5v6M8 5v6M13 5v6',
    /** A picture: Copy as image (#11). */
    copy: 'M2.5 3.5h11v9h-11zM2.5 11l3.5-3.5 3 3 2-2 2.5 2.5M10.5 6.5h.01',
    /** Four corners pointing out: full screen (#113); pointing in: leave it. */
    full: 'M2.5 6V2.5H6M10 2.5h3.5V6M13.5 10v3.5H10M6 13.5H2.5V10',
    /** The letter A: note names on a tab or a score (#112). */
    names: 'M3.5 13.5 8 2.5l4.5 11M5.3 9.5h5.4',
    /** A target: the score follows the music (#97). */
    follow: 'M8 5a3 3 0 1 0 0 6a3 3 0 0 0 0-6M8 1.5v2M8 12.5v2M1.5 8h2M12.5 8h2',
    /** Two sliders: the settings panel (#185). */
    settings:
        'M1.5 4.5h3.5M9 4.5h5.5M1.5 11.5h7.5M13 11.5h1.5M7 2.5a2 2 0 1 0 0 4a2 2 0 1 0 0-4M11 9.5a2 2 0 1 0 0 4a2 2 0 1 0 0-4',
    exit: 'M6 2.5V6H2.5M13.5 6H10V2.5M10 13.5V10h3.5M2.5 10H6v3.5',
    /** Three quarters of a circle that turns: the sounds load (#183). */
    busy: 'M8 2.5a5.5 5.5 0 1 1-5.5 5.5',
    /** Three faders: the track mixer of a tab (#96). */
    tracks: 'M4 2v12M8 2v12M12 2v12M2.5 10.5h3M6.5 5h3M10.5 8h3',
    /** An eye: a track drawn (#96). */
    eye: 'M1.5 8S4 3.5 8 3.5 14.5 8 14.5 8 12 12.5 8 12.5 1.5 8 1.5 8zM8 6.2a1.8 1.8 0 1 0 0 3.6a1.8 1.8 0 1 0 0-3.6',
    /** A speaker with a cross: a track muted (#96). */
    mute: 'M2 6h2.5L8 3v10L4.5 10H2zM10.5 6l4 4M14.5 6l-4 4',
    /** Headphones: a track alone (solo, #96). */
    solo: 'M3 10.5V8a5 5 0 0 1 10 0v2.5M2 10h3v4H2zM11 10h3v4h-3z',
    /** A guitar pick: you play this part, the others play along (#96). */
    along: 'M8 14.5C5 11.3 3 7.8 3 5.2 3 3 5.2 2 8 2s5 1 5 3.2c0 2.6-2 6.1-5 9.3z',
    /** Strings across frets with a dot: a fretboard that follows the music (#100). */
    neck: 'M1.5 4.5h13M1.5 8h13M1.5 11.5h13M4 3v10M8.5 3v10M13 3v10M6.25 6.75a1.25 1.25 0 1 0 0 2.5a1.25 1.25 0 1 0 0-2.5',
    /** Piano keys: a keyboard that follows the music (#100). */
    keys: 'M1.5 3.5h13v9h-13zM5.8 8.5v4M10.2 8.5v4M4.5 3.5v5h2.6v-5M8.9 3.5v5h2.6v-5'
} as const

export type IconName = keyof typeof ICONS

/** Icons drawn as lines; the others are filled shapes. */
const STROKED = new Set<IconName>([
    'loop',
    'count',
    'click',
    'copy',
    'full',
    'exit',
    'follow',
    'names',
    'busy',
    'settings',
    'tracks',
    'neck',
    'keys',
    'eye',
    'mute',
    'solo',
    'along'
])

export function icon(doc: Document, name: IconName): SVGElement {
    const root = svg(doc, 'svg', {
        'class': `mn-play-icon mn-play-icon-${name}${STROKED.has(name) ? ' mn-play-icon-line' : ''}`,
        'viewBox': '0 0 16 16',
        'width': 12,
        'height': 12,
        'aria-hidden': 'true'
    })
    root.appendChild(svg(doc, 'path', { d: ICONS[name] }))
    return root
}

/**
 * A play bar: a group named `label`, always shown, below what it plays. A press in it is the
 * bar's: an editor (Obsidian's live preview) must not take it as a click on the block, which
 * opens its source.
 */
export function playBar(doc: Document, cls: string, label: string): HTMLElement {
    const bar = html(doc, 'div', `mn-play mn-play-static ${cls}`)
    bar.addEventListener('mousedown', (event) => event.stopPropagation())
    bar.setAttribute('role', 'group')
    bar.setAttribute('aria-label', label)
    return bar
}

/**
 * Where the bar goes: below the element of the block that holds its diagrams (a row, a figure
 * with its caption), inside the block (never between a page's source `<pre>` and the block); in
 * a fretboard exercise, between the fretboard and its tab.
 */
export function placeBar(block: Element, last: Element, bar: HTMLElement): void {
    if (last.parentElement?.classList.contains('mn-exercise-block')) {
        last.after(bar)
        return
    }
    let node: Element = last
    while (node.parentElement && node.parentElement !== block) node = node.parentElement
    if (node.parentElement === block) node.after(bar)
    else block.appendChild(bar)
}

/** A button that shows an icon, named for screen readers and in its tooltip. */
export function iconButton(
    doc: Document,
    cls: string,
    label: string,
    name: IconName
): HTMLButtonElement {
    const button = html(doc, 'button', cls)
    button.type = 'button'
    button.appendChild(icon(doc, name))
    button.title = label
    button.setAttribute('aria-label', label)
    return button
}

/** Shows a pressed button's state (`aria-pressed` and `mn-on`), also when set from outside. */
export function showPressed(button: HTMLElement, on: boolean): void {
    button.setAttribute('aria-pressed', String(on))
    button.classList.toggle('mn-on', on)
}

/**
 * A button that stays pressed (loop, count-in, click); `set` hears each change. A click turns the
 * state shown over, so a state set from outside with `showPressed` (a mixer's Reset) holds.
 */
export function pressedButton(
    doc: Document,
    cls: string,
    label: string,
    name: IconName,
    on: boolean,
    set: (on: boolean) => void
): HTMLButtonElement {
    const button = iconButton(doc, cls, label, name)
    button.addEventListener('click', () => {
        const next = button.getAttribute('aria-pressed') !== 'true'
        set(next)
        showPressed(button, next)
    })
    showPressed(button, on)
    return button
}

export interface Slider {
    field: HTMLElement
    input: HTMLInputElement
    /** Shows a value set from outside (the strum of the other sound). */
    show(n: number): void
}

/**
 * A slider with its value written after it ("90 BPM", "12 ms"): the readable label every bar
 * shows instead of the glyphs it had (#58). The value is also the slider's `aria-valuetext`; a
 * `hint` (a 6/8 tempo counts dotted quarters) goes to its tooltip and `aria-description`.
 */
export function valueSlider(
    doc: Document,
    label: string,
    unit: string,
    min: number,
    max: number,
    value: number,
    set: (n: number) => void,
    hint?: string
): Slider {
    const field = html(doc, 'label', 'mn-play-field')
    const input = html(doc, 'input')
    input.type = 'range'
    input.min = String(min)
    input.max = String(max)
    input.setAttribute('aria-label', label)
    if (hint) input.setAttribute('aria-description', hint)
    const text = html(doc, 'span', 'mn-play-value')
    text.setAttribute('aria-hidden', 'true')
    const show = (n: number) => {
        input.value = String(n)
        const written = `${n} ${unit}`
        text.textContent = written
        input.setAttribute('aria-valuetext', written)
        field.title = `${label}: ${written}${hint ? ` (${hint})` : ''}`
    }
    input.addEventListener('input', () => {
        const n = Number(input.value)
        set(n)
        show(n)
    })
    show(value)
    field.append(input, text)
    return { field, input, show }
}

/** A select named `label`, with an option per value. */
export function choice<T extends string>(
    doc: Document,
    cls: string,
    label: string,
    values: readonly T[],
    chosen: T,
    names: Record<T, string>,
    set: (value: T) => void
): HTMLSelectElement {
    const el = html(doc, 'select', cls)
    el.setAttribute('aria-label', label)
    el.title = label
    for (const value of values) {
        const option = html(doc, 'option', undefined, names[value])
        option.value = value
        option.selected = value === chosen
        el.appendChild(option)
    }
    el.addEventListener('change', () => set(el.value as T))
    return el
}

/** The volume when the app doesn't give one. */
export const DEFAULT_VOLUME = 0.8

/**
 * The app's volume, 0 to 1: a number, or a function read at each play so a setting changed in
 * the app applies at once (#58: the volume left the bars). Out of range is clamped; anything else
 * (a function that throws, NaN) is the default.
 */
export function volumeOf(volume: number | (() => number) | undefined): number {
    let value: unknown = volume
    if (typeof volume === 'function') {
        try {
            value = volume()
        } catch {
            value = undefined
        }
    }
    return typeof value === 'number' && Number.isFinite(value)
        ? Math.min(1, Math.max(0, value))
        : DEFAULT_VOLUME
}
