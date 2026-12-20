/**
 * The settings panel of the play bars (#185): the options you rarely change leave the bar for a
 * small panel, in words, as switches and choices. A Settings button opens it; Reset goes back to
 * what the block and the app say; the button shows a mark while a setting differs from them.
 *
 * One shared part: only the bar of a tab or a score uses it for now. A bar adds its rows with
 * `toggle`, `choice` or `row` (any control), and a group with a heading with `group`; each row
 * says whether it differs from the block's own value (`changed`) and how to go back (`reset`).
 *
 * The panel goes in the bar, after its button: it opens over the drawing, inside the block (so in
 * full screen too), and the bar keeps the presses an editor would take as a click on the block.
 * It closes with Escape, a press outside, or the focus leaving it, and gives the focus back to its
 * button. Escape goes no further, so full screen stays when the block covers the window; in the
 * browser's own full screen the browser takes Escape (the page hears no key) and leaves full
 * screen, and the bar closes the panel then. It only listens to its own document (popout
 * windows), and only while it is open.
 *
 * An app closes it too (#201): `close(false)`, which the tab's `closeSettings()` and
 * `closePanels()` call, or a click on a button it put in the panel with `data-mn-close-settings`
 * (`CLOSE_SETTINGS`), at any time after the draw; the attribute works the same in every panel made
 * with `barPanel` (a tab's Tracks panel, #96) and closes the panel it sits in. Neither chooses a new place for the focus. When the focus was in the panel, the
 * browser drops it to the page's body (about a frame after the panel hides) unless the app moves
 * it, for example to the Settings button or to its own control.
 */
import type { Translator } from '../i18n/translate.js'
import { html, uniqueId } from '../render/dom.js'
import { icon } from './bar-parts.js'

/** What every row tells the panel: for the button's mark, and for Reset. */
export interface RowHooks {
    /** Whether the value differs from the block's own (the block's line, else the app's). */
    changed: () => boolean
    /** Goes back to the block's own value. */
    reset: () => void
}

/** An on or off row: a switch named in words. */
export interface SwitchOptions extends RowHooks {
    /** A class for the switch (`mn-tab-follow`). */
    cls?: string
    label: string
    on: () => boolean
    /** The reader pressed the switch. */
    press: () => void
    /** A word after the label, while it applies ("paused"). */
    note?: () => string | null
    /** A tooltip, while it applies. */
    title?: () => string | null
}

/** A row of two or three words, one of them chosen (Auto, Sharp, Flat). */
export interface ChoiceOptions<T extends string> extends RowHooks {
    cls?: string
    label: string
    values: readonly T[]
    names: Record<T, string>
    value: () => T
    choose: (value: T) => void
}

export interface PanelRow {
    el: HTMLElement
    /** Shows the row's state again (it may change from outside the panel). */
    show: () => void
}

/** Adds rows to the panel, or to one of its groups. */
export interface PanelSection {
    toggle(options: SwitchOptions): PanelRow
    choice<T extends string>(options: ChoiceOptions<T>): PanelRow
    /**
     * Any control, after its label (the control is named by it unless it has a name); `show`
     * writes its state again when the panel opens.
     */
    row(label: string, control: HTMLElement, hooks: RowHooks & { show?: () => void }): PanelRow
}

export interface SettingsPanel extends PanelSection {
    /** The bar's Settings button. */
    button: HTMLButtonElement
    /** The panel: put it in the bar, right after the button. */
    panel: HTMLElement
    /** A group of rows with a heading (General, Tab, Chords), after the rows without one. */
    group(title: string): PanelSection
    /** Shows every row again, and the button's mark. */
    refresh(): void
    isOpen(): boolean
    open(): void
    /** Closes it; the focus goes back to the button unless `focusButton` is false. */
    close(focusButton?: boolean): void
    /** Closes it and stops listening to the page. */
    destroy(): void
}

/**
 * The attribute of a button an app puts in the panel (#201): a click on it closes the panel before
 * the button's own handlers run, with no new place for the focus (the app moves it). Any value;
 * read at each click, so a button added after the draw counts.
 */
export const CLOSE_SETTINGS = 'data-mn-close-settings'

/** Room between the panel and the edges it must stay within. */
const MARGIN = 8

/**
 * A panel of a play bar opened by its button (the Settings panel, a tab's track mixer, #96): what
 * every such panel does, written once. It opens above the bar (below when there is more room),
 * within the block's width, and puts the focus on its first control; Escape, a press outside, the
 * button again or the focus leaving close it, and the focus goes back to the button (or to the
 * control that opened it, `open(from)`). It listens to its own document only, and only while
 * open (popout windows).
 */
export interface BarPanel {
    isOpen: () => boolean
    /**
     * Opens it; `from` is the control that asked (another panel's row) when it is not the button:
     * the focus goes back there on close.
     */
    open: (from?: HTMLElement) => void
    /** Closes it; the focus goes back unless `focusBack` is false. */
    close: (focusBack?: boolean) => void
    /** The panel's controls that take the focus, in order. */
    focusables: () => HTMLElement[]
    /** Places it again (its height changed while open). */
    place: () => void
}

/**
 * Makes `panel` (put in the bar, after `button`) a panel of `button`: the dialog's role, the
 * button's ARIA states, and the open and close handling. `opened` runs as it opens, before it is
 * placed (to show its state again): `onOpen`.
 */
export function barPanel(
    doc: Document,
    button: HTMLButtonElement,
    panel: HTMLElement,
    label: string,
    onOpen: () => void = () => {}
): BarPanel {
    const win = doc.defaultView
    button.setAttribute('aria-haspopup', 'dialog')
    button.setAttribute('aria-expanded', 'false')
    panel.id = uniqueId()
    panel.hidden = true
    panel.setAttribute('role', 'dialog')
    panel.setAttribute('aria-label', label)
    button.setAttribute('aria-controls', panel.id)

    const focusables = () =>
        [...panel.querySelectorAll<HTMLElement>('button, select, input, [tabindex]')].filter(
            (el) =>
                !(el as HTMLButtonElement).disabled &&
                el.getAttribute('tabindex') !== '-1' &&
                el.closest('[hidden]') === null
        )

    /**
     * Places it again and keeps its scroll: without its height limit for a moment, a panel that
     * scrolled would go back to its top at each click inside it (#98), and the next tap would
     * land on another row.
     */
    const place = () => {
        const top = panel.scrollTop
        fit()
        panel.scrollTop = top
    }
    /** Above the bar, or below it when there is more room there; within the block's width. */
    const fit = () => {
        const bar = panel.offsetParent ?? panel.parentElement
        const block = panel.closest<HTMLElement>('.mn-block') ?? bar
        for (const property of ['left', 'right', 'top', 'bottom', 'max-width', 'max-height'])
            panel.style.removeProperty(property)
        if (!win || !bar || !block) return
        const area = block.getBoundingClientRect()
        const from = bar.getBoundingClientRect()
        if (area.width <= 0) return
        // Never wider than the block (the stylesheet's own limit stays).
        panel.style.maxWidth = `min(22rem, ${area.width}px)`
        const own = panel.getBoundingClientRect()
        // Right under its button's end of the bar, unless it would leave the block on the left.
        if (own.left < area.left) panel.style.right = `${from.right - own.width - area.left}px`
        const tall = panel.scrollHeight
        if (!tall) return
        // The room it shows in: the window, within each scroll area the block is in (a host's
        // header over the note hides what is above its own, #98); a block in full screen is
        // fixed over the window.
        let top = 0
        let bottom = win.innerHeight
        for (let el: Element = block; win.getComputedStyle(el).position !== 'fixed';) {
            const up = el.parentElement
            if (!up || up === doc.body || up === doc.documentElement) break
            el = up
            if (win.getComputedStyle(el).overflowY !== 'visible') {
                const box = el.getBoundingClientRect()
                top = Math.max(top, box.top)
                bottom = Math.min(bottom, box.bottom)
            }
        }
        const above = from.top - top - MARGIN
        const below = bottom - from.bottom - MARGIN
        if (tall > above && below > above) {
            panel.style.bottom = 'auto'
            panel.style.top = `calc(100% + 4px)`
            if (tall > below) panel.style.maxHeight = `${below}px`
        } else if (tall > above) panel.style.maxHeight = `${Math.max(0, above)}px`
    }

    let opened = false
    /** Where the focus goes back on close: the button, or the control that opened the panel. */
    let back: HTMLElement = button
    /** A press outside the panel and its button closes it. */
    const outside = (event: Event) => {
        const target = event.target as Node | null
        if (target && (panel.contains(target) || button.contains(target))) return
        // The focus was in the panel: back to the button, not to nowhere.
        close(panel.contains(doc.activeElement))
    }
    const open = (from?: HTMLElement) => {
        if (opened) return
        opened = true
        back = from ?? button
        panel.hidden = false
        button.setAttribute('aria-expanded', 'true')
        onOpen()
        place()
        doc.addEventListener('pointerdown', outside, true)
        win?.addEventListener('resize', place)
        focusables()[0]?.focus({ preventScroll: true })
    }
    function close(focusBack = true) {
        if (!opened) return
        opened = false
        panel.hidden = true
        button.setAttribute('aria-expanded', 'false')
        doc.removeEventListener('pointerdown', outside, true)
        win?.removeEventListener('resize', place)
        // The button may be hidden (a narrow bar opens the panel from another one's row).
        if (focusBack)
            (back.isConnected && back.offsetParent !== null ? back : button).focus({
                preventScroll: true
            })
    }
    button.addEventListener('click', () => (opened ? close() : open()))
    const escape = (event: KeyboardEvent) => {
        if (!opened || event.key !== 'Escape') return
        // Full screen (the block covering the window) leaves on an Escape that reaches the block:
        // this one is the panel's. The browser's own full screen never lets the page hear it.
        event.preventDefault()
        event.stopPropagation()
        close()
    }
    panel.addEventListener('keydown', escape)
    button.addEventListener('keydown', escape)
    // The focus left for another part of the page (Tab past the last row): it closes.
    panel.addEventListener('focusout', (event) => {
        const to = event.relatedTarget as Node | null
        if (!opened || !to || panel.contains(to) || to === button) return
        close(false)
    })
    // A button of the app with `data-mn-close-settings` closes the panel it sits in (#201; the
    // Settings panel or a tab's Tracks panel, #96). On the way down (capture): an app's button
    // often keeps its click to itself (an editor takes a click on a block as a wish to edit it),
    // so it never comes back up to the panel.
    panel.addEventListener(
        'click',
        (event) => {
            const target = event.target as Element | null
            // `closest`, not `instanceof Element`: a popout window has its own Element.
            const closer =
                typeof target?.closest === 'function' ? target.closest(`[${CLOSE_SETTINGS}]`) : null
            if (closer && panel.contains(closer)) close(false)
        },
        true
    )
    return { isOpen: () => opened, open, close, focusables, place }
}

/**
 * A Settings button and its panel, in `doc` (the block's document), with the texts of `tr` (the
 * block's language, kept for what changes after the draw). `cls` is added to the button.
 */
export function settingsPanel(doc: Document, tr: Translator, cls?: string): SettingsPanel {
    const label = tr('playback.settings')
    const button = html(doc, 'button', cls ? `mn-settings-button ${cls}` : 'mn-settings-button')
    button.type = 'button'
    button.append(icon(doc, 'settings'), html(doc, 'span', 'mn-settings-word', label))
    const panel = html(doc, 'div', 'mn-settings-panel')
    const plain = html(doc, 'div', 'mn-settings-rows')
    const footer = html(doc, 'div', 'mn-settings-footer')
    const reset = html(doc, 'button', 'mn-settings-reset', tr('playback.settings.reset'))
    reset.type = 'button'
    reset.title = tr('playback.settings.resetTitle')
    footer.appendChild(reset)
    panel.append(plain, footer)

    const rows: (RowHooks & { show(): void })[] = []
    const refresh = () => {
        for (const row of rows) row.show()
        const changed = rows.some((row) => row.changed())
        button.classList.toggle('mn-settings-changed', changed)
        const name = changed ? tr('playback.settings.changed') : label
        button.title = name
        button.setAttribute('aria-label', name)
        reset.disabled = !changed
        // A row shown or hidden while open (the speed trainer's, #98): the panel fits again.
        if (isOpen()) place()
    }
    const { isOpen, open, close, focusables, place } = barPanel(doc, button, panel, label, refresh)

    // A control of the caller's own (the view of a tab) changed something: the mark follows.
    panel.addEventListener('click', () => refresh())
    reset.addEventListener('click', () => {
        for (const row of rows) if (row.changed()) row.reset()
        refresh()
        // Reset is disabled now: the focus goes to the first row.
        if (isOpen()) focusables()[0]?.focus({ preventScroll: true })
    })

    /** A row with its label, named for screen readers by it. */
    const labelled = (text: string) => {
        const el = html(doc, 'div', 'mn-settings-row')
        const name = html(doc, 'span', 'mn-settings-label', text)
        name.id = uniqueId()
        el.appendChild(name)
        return { el, name }
    }
    const add = (into: HTMLElement, row: RowHooks & PanelRow): PanelRow => {
        into.appendChild(row.el)
        rows.push(row)
        refresh()
        return { el: row.el, show: row.show }
    }
    const section = (into: HTMLElement): PanelSection => ({
        toggle(options) {
            const el = html(doc, 'div', 'mn-settings-row')
            const control = html(
                doc,
                'button',
                options.cls ? `mn-settings-switch ${options.cls}` : 'mn-settings-switch'
            )
            control.type = 'button'
            control.setAttribute('role', 'switch')
            const text = html(doc, 'span', 'mn-settings-label')
            const track = html(doc, 'span', 'mn-settings-track')
            track.setAttribute('aria-hidden', 'true')
            control.append(text, track)
            el.appendChild(control)
            const show = () => {
                control.setAttribute('aria-checked', String(options.on()))
                const note = options.note?.() ?? null
                text.textContent = note ? `${options.label} (${note})` : options.label
                const title = options.title?.() ?? null
                if (title) control.title = title
                else control.removeAttribute('title')
            }
            control.addEventListener('click', () => {
                options.press()
                refresh()
            })
            return add(into, { el, show, changed: options.changed, reset: options.reset })
        },
        choice(options) {
            const { el, name } = labelled(options.label)
            const group = html(
                doc,
                'span',
                options.cls ? `mn-settings-choice ${options.cls}` : 'mn-settings-choice'
            )
            group.setAttribute('role', 'group')
            group.setAttribute('aria-labelledby', name.id)
            const buttons = options.values.map((value) => {
                const b = html(doc, 'button', 'mn-settings-option', options.names[value])
                b.type = 'button'
                b.dataset['value'] = value
                b.addEventListener('click', () => {
                    if (value !== options.value()) options.choose(value)
                    refresh()
                })
                group.appendChild(b)
                return { b, value }
            })
            el.appendChild(group)
            const show = () => {
                const chosen = options.value()
                for (const { b, value } of buttons) {
                    b.setAttribute('aria-pressed', String(value === chosen))
                    b.classList.toggle('mn-on', value === chosen)
                }
            }
            return add(into, { el, show, changed: options.changed, reset: options.reset })
        },
        row(text, control, hooks) {
            const { el, name } = labelled(text)
            if (!control.hasAttribute('aria-label') && !control.hasAttribute('aria-labelledby'))
                control.setAttribute('aria-labelledby', name.id)
            el.appendChild(control)
            return add(into, {
                el,
                show: hooks.show ?? (() => {}),
                changed: hooks.changed,
                reset: hooks.reset
            })
        }
    })

    refresh()
    return {
        button,
        panel,
        ...section(plain),
        group(title) {
            const el = html(doc, 'div', 'mn-settings-group')
            const heading = html(doc, 'div', 'mn-settings-heading', title)
            heading.id = uniqueId()
            el.setAttribute('role', 'group')
            el.setAttribute('aria-labelledby', heading.id)
            el.appendChild(heading)
            panel.insertBefore(el, footer)
            return section(el)
        },
        refresh,
        isOpen,
        open: () => open(),
        close,
        destroy: () => close(false)
    }
}
