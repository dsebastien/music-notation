/**
 * The settings panel of the play bars (#185): a Settings button opens a small panel with the
 * options you rarely change, in words, as switches and choices; Reset goes back to what the
 * block and the app say, and the button shows a mark while a setting differs from them.
 */
import { afterEach, describe, expect, it } from 'bun:test'
import { translatorFor } from '../i18n/translate.js'
import { listeners } from './listeners.fixture.js'
import { settingsPanel, type SettingsPanel } from './settings-panel.js'

const made: SettingsPanel[] = []
afterEach(() => {
    for (const panel of made.splice(0)) panel.destroy()
    document.body.replaceChildren()
})

/** A bar on the page with a panel; `before` is a button before it, to see where focus goes. */
function bar(language: 'en' | 'fr' = 'en', doc: Document = document) {
    const el = doc.createElement('div')
    el.className = 'mn-play'
    const before = doc.createElement('button')
    el.appendChild(before)
    const panel = settingsPanel(doc, translatorFor(language))
    made.push(panel)
    el.append(panel.button, panel.panel)
    doc.body.appendChild(el)
    return { el, panel, before }
}

/** A switch row over a value of its own; the block's own value is `own`. */
function switchOf(panel: SettingsPanel, label: string, own = false) {
    const state = { on: own, presses: 0 }
    const row = panel.toggle({
        cls: `mn-test-${label.length}`,
        label,
        on: () => state.on,
        press: () => {
            state.presses++
            state.on = !state.on
        },
        changed: () => state.on !== own,
        reset: () => (state.on = own)
    })
    return { row, state, el: row.el.querySelector<HTMLButtonElement>('[role="switch"]')! }
}

const key = (target: Element, name: string) =>
    target.dispatchEvent(new KeyboardEvent('keydown', { key: name, bubbles: true }))

describe('settingsPanel (#185)', () => {
    it('is a Settings button, named in words, with a closed panel it controls', () => {
        const { panel } = bar()
        const { button } = panel
        expect(button.getAttribute('aria-label')).toBe('Settings')
        expect(button.title).toBe('Settings')
        expect(button.textContent).toBe('Settings')
        expect(button.getAttribute('aria-expanded')).toBe('false')
        expect(button.getAttribute('aria-controls')).toBe(panel.panel.id)
        expect(panel.panel.id).not.toBe('')
        expect(panel.panel.hidden).toBe(true)
        expect(panel.panel.getAttribute('role')).toBe('dialog')
        expect(panel.panel.getAttribute('aria-label')).toBe('Settings')
        expect(panel.isOpen()).toBe(false)
    })

    it('opens on a click and puts the focus on its first control', () => {
        const { panel } = bar()
        const count = switchOf(panel, 'Count-in')
        switchOf(panel, 'Follow the music')
        panel.button.click()
        expect(panel.isOpen()).toBe(true)
        expect(panel.panel.hidden).toBe(false)
        expect(panel.button.getAttribute('aria-expanded')).toBe('true')
        expect(document.activeElement).toBe(count.el)
        // A second click closes it, the focus on the button.
        panel.button.click()
        expect(panel.isOpen()).toBe(false)
        expect(panel.panel.hidden).toBe(true)
        expect(panel.button.getAttribute('aria-expanded')).toBe('false')
        expect(document.activeElement).toBe(panel.button)
    })

    it('closes with Escape, gives the focus back to its button, and keeps the key', () => {
        const { el, panel } = bar()
        const count = switchOf(panel, 'Count-in')
        const heard: string[] = []
        // Full screen leaves on an Escape that reaches the block: this one must not.
        el.addEventListener('keydown', (event) => heard.push(event.key))
        panel.open()
        key(count.el, 'Escape')
        expect(panel.isOpen()).toBe(false)
        expect(document.activeElement).toBe(panel.button)
        expect(heard).toEqual([])
        // Closed, Escape is not the panel's.
        key(panel.button, 'Escape')
        expect(heard).toEqual(['Escape'])
    })

    it('closes on a press outside; a press inside keeps it open', () => {
        const { panel } = bar()
        const count = switchOf(panel, 'Count-in')
        panel.open()
        count.el.dispatchEvent(new Event('pointerdown', { bubbles: true }))
        expect(panel.isOpen()).toBe(true)
        const outside = document.body.appendChild(document.createElement('p'))
        outside.dispatchEvent(new Event('pointerdown', { bubbles: true }))
        expect(panel.isOpen()).toBe(false)
        // The focus was in the panel: it goes back to the button, not to nowhere.
        expect(document.activeElement).toBe(panel.button)
    })

    it('closes when the focus leaves it for another part of the page', () => {
        const { panel, before } = bar()
        const count = switchOf(panel, 'Count-in')
        panel.open()
        count.el.dispatchEvent(new FocusEvent('focusout', { bubbles: true, relatedTarget: before }))
        expect(panel.isOpen()).toBe(false)
        // To its own button: it stays (the button's click decides).
        panel.open()
        count.el.dispatchEvent(
            new FocusEvent('focusout', { bubbles: true, relatedTarget: panel.button })
        )
        expect(panel.isOpen()).toBe(true)
    })

    it('closes on a click on a button of the app with data-mn-close-settings, added later (#201)', () => {
        const { panel, before } = bar()
        switchOf(panel, 'Count-in')
        // Added after the panel was made, as an app adds its own view (Text) to a row; its
        // handler keeps the click to itself, as an app's button does in an editor.
        const row = panel.panel.querySelector('.mn-settings-row')!
        const text = row.appendChild(document.createElement('button'))
        text.setAttribute('data-mn-close-settings', '')
        const svg = 'http://www.w3.org/2000/svg'
        const icon = text.appendChild(document.createElementNS(svg, 'svg'))
        const path = icon.appendChild(document.createElementNS(svg, 'path'))
        /** Whether the panel was open when the app's handler ran, at each click. */
        const openInHandler: boolean[] = []
        text.addEventListener('click', (event) => {
            event.stopPropagation()
            openInHandler.push(panel.isOpen())
        })
        before.focus()
        panel.open()
        text.focus()
        // A click on a part of the button's icon counts too.
        path.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }))
        // Closed before the app's handler ran, and that handler ran even though it stops the click.
        expect(openInHandler).toEqual([false])
        expect(panel.isOpen()).toBe(false)
        expect(panel.panel.hidden).toBe(true)
        expect(panel.button.getAttribute('aria-expanded')).toBe('false')
        // The panel doesn't send the focus to the Settings button: the app moves it.
        expect(document.activeElement).not.toBe(panel.button)
        // Closed, a click on it changes nothing.
        text.click()
        expect(openInHandler).toEqual([false, false])
        expect(panel.isOpen()).toBe(false)
    })

    it('stays open on a click on a button of the app without data-mn-close-settings (#201)', () => {
        const { el, panel } = bar()
        switchOf(panel, 'Count-in')
        const own = panel.panel
            .querySelector('.mn-settings-row')!
            .appendChild(document.createElement('button'))
        panel.open()
        own.click()
        expect(panel.isOpen()).toBe(true)
        // Nor does the attribute on a button outside the panel close it.
        const outside = document.body.appendChild(document.createElement('button'))
        outside.setAttribute('data-mn-close-settings', '')
        outside.click()
        expect(panel.isOpen()).toBe(true)
        // Nor on an element around the panel (the bar): only the panel's own buttons count.
        el.setAttribute('data-mn-close-settings', '')
        own.click()
        expect(panel.isOpen()).toBe(true)
    })

    it('closes on data-mn-close-settings in another document it was made in (same realm: not a real popout window) (#201)', () => {
        const other = document.implementation.createHTMLDocument('popout')
        const { panel } = bar('en', other)
        switchOf(panel, 'Count-in')
        const text = panel.panel.appendChild(other.createElement('button'))
        text.setAttribute('data-mn-close-settings', '')
        panel.open()
        text.click()
        expect(panel.isOpen()).toBe(false)
    })

    it('listens to the document it is in, never another one (popout windows)', () => {
        const other = document.implementation.createHTMLDocument('popout')
        const { panel } = bar('en', other)
        switchOf(panel, 'Count-in')
        panel.open()
        document.body.dispatchEvent(new Event('pointerdown', { bubbles: true }))
        expect(panel.isOpen()).toBe(true)
        other.body.dispatchEvent(new Event('pointerdown', { bubbles: true }))
        expect(panel.isOpen()).toBe(false)
        expect(panel.button.ownerDocument).toBe(other)
        expect(panel.panel.ownerDocument).toBe(other)
    })

    it('a switch says its name in words and its state, and changes on a click', () => {
        const { panel } = bar()
        const count = switchOf(panel, 'Count-in')
        expect(count.el.tagName).toBe('BUTTON')
        expect(count.el.getAttribute('type')).toBe('button')
        expect(count.el.textContent).toBe('Count-in')
        expect(count.el.getAttribute('aria-checked')).toBe('false')
        expect(count.el.classList.contains('mn-test-8')).toBe(true)
        count.el.click()
        expect(count.state.presses).toBe(1)
        expect(count.el.getAttribute('aria-checked')).toBe('true')
    })

    it('a switch shows a note in words and a title when the caller gives them', () => {
        const { panel } = bar()
        let paused = false
        const row = panel.toggle({
            label: 'Follow the music',
            on: () => true,
            press: () => {},
            note: () => (paused ? 'paused' : null),
            title: () => (paused ? 'Paused while you scroll' : null),
            changed: () => false,
            reset: () => {}
        })
        const el = row.el.querySelector<HTMLElement>('[role="switch"]')!
        expect(el.textContent).toBe('Follow the music')
        paused = true
        row.show()
        expect(el.textContent).toBe('Follow the music (paused)')
        expect(el.title).toBe('Paused while you scroll')
        paused = false
        panel.refresh()
        expect(el.textContent).toBe('Follow the music')
        expect(el.hasAttribute('title')).toBe(false)
    })

    it('a choice is a named group of words, the value chosen pressed', () => {
        const { panel } = bar()
        let value: 'auto' | 'sharp' | 'flat' = 'auto'
        const row = panel.choice({
            label: 'Sharps and flats',
            values: ['auto', 'sharp', 'flat'] as const,
            names: { auto: 'Auto', sharp: 'Sharp', flat: 'Flat' },
            value: () => value,
            choose: (v) => (value = v),
            changed: () => value !== 'auto',
            reset: () => (value = 'auto')
        })
        const group = row.el.querySelector('[role="group"]')!
        const label = row.el.querySelector('.mn-settings-label')!
        expect(label.textContent).toBe('Sharps and flats')
        expect(group.getAttribute('aria-labelledby')).toBe(label.id)
        const pressed = () =>
            [...group.querySelectorAll('button')].map(
                (b) => `${b.textContent}${b.getAttribute('aria-pressed') === 'true' ? '*' : ''}`
            )
        expect(pressed()).toEqual(['Auto*', 'Sharp', 'Flat'])
        group.querySelectorAll('button')[2]!.click()
        expect(value as string).toBe('flat')
        expect(pressed()).toEqual(['Auto', 'Sharp', 'Flat*'])
        expect(panel.button.classList.contains('mn-settings-changed')).toBe(true)
    })

    it('marks the button while a setting differs from the block, and says so', () => {
        const { panel } = bar()
        const count = switchOf(panel, 'Count-in')
        expect(panel.button.classList.contains('mn-settings-changed')).toBe(false)
        count.el.click()
        expect(panel.button.classList.contains('mn-settings-changed')).toBe(true)
        expect(panel.button.getAttribute('aria-label')).toBe(
            "Settings (some differ from the block's own)"
        )
        expect(panel.button.title).toBe(panel.button.getAttribute('aria-label')!)
        // The state changed from outside: refresh() shows it.
        count.state.on = false
        panel.refresh()
        expect(panel.button.classList.contains('mn-settings-changed')).toBe(false)
        expect(panel.button.getAttribute('aria-label')).toBe('Settings')
    })

    it('Reset goes back to the block and the app, only for what differs', () => {
        const { panel } = bar()
        const resets: string[] = []
        const row = (name: string, changed: boolean) =>
            panel.toggle({
                label: name,
                on: () => changed,
                press: () => {},
                changed: () => changed,
                reset: () => {
                    resets.push(name)
                    changed = false
                }
            })
        row('Count-in', true)
        row('Note names', false)
        const reset = panel.panel.querySelector<HTMLButtonElement>('.mn-settings-reset')!
        expect(reset.textContent).toBe('Reset')
        expect(reset.title).toBe('Back to what the block and the app say')
        expect(reset.disabled).toBe(false)
        panel.open()
        reset.click()
        expect(resets).toEqual(['Count-in'])
        expect(panel.button.classList.contains('mn-settings-changed')).toBe(false)
        expect(reset.disabled).toBe(true)
        // The panel stays open, the focus on its first row (Reset can't keep it: disabled).
        expect(panel.isOpen()).toBe(true)
        expect(document.activeElement).toBe(panel.panel.querySelector('[role="switch"]'))
    })

    it('takes any control as a row, named by its label', () => {
        const { panel } = bar()
        const control = document.createElement('span')
        control.setAttribute('role', 'group')
        control.appendChild(document.createElement('button'))
        let changed = true
        const row = panel.row('View', control, {
            changed: () => changed,
            reset: () => (changed = false)
        })
        expect(row.el.contains(control)).toBe(true)
        expect(control.getAttribute('aria-labelledby')).toBe(
            row.el.querySelector('.mn-settings-label')!.id
        )
        panel.refresh()
        expect(panel.button.classList.contains('mn-settings-changed')).toBe(true)
        // A control named already keeps its name.
        const named = document.createElement('span')
        named.setAttribute('aria-label', 'Tempo')
        panel.row('Speed', named, { changed: () => false, reset: () => {} })
        expect(named.hasAttribute('aria-labelledby')).toBe(false)
    })

    it('adds a group with a heading in a few lines, after the rows without one', () => {
        const { panel } = bar()
        switchOf(panel, 'Count-in')
        const chords = panel.group('Chords')
        const left = chords.toggle({
            label: 'Left-handed',
            on: () => false,
            press: () => {},
            changed: () => false,
            reset: () => {}
        })
        const section = left.el.closest('.mn-settings-group')!
        expect(section.getAttribute('role')).toBe('group')
        const heading = section.querySelector('.mn-settings-heading')!
        expect(heading.textContent).toBe('Chords')
        expect(section.getAttribute('aria-labelledby')).toBe(heading.id)
        const rows = [...panel.panel.querySelectorAll('[role="switch"]')].map((b) => b.textContent)
        expect(rows).toEqual(['Count-in', 'Left-handed'])
        // Reset stays last.
        const last = [...panel.panel.querySelectorAll('button')].at(-1)
        expect(last?.classList.contains('mn-settings-reset')).toBe(true)
    })

    it('says everything in French in a French block', () => {
        const { panel } = bar('fr')
        switchOf(panel, 'Décompte').el.click()
        expect(panel.button.textContent).toBe('Réglages')
        expect(panel.panel.getAttribute('aria-label')).toBe('Réglages')
        expect(panel.button.getAttribute('aria-label')).toBe(
            'Réglages (certains diffèrent de ceux du bloc)'
        )
        const reset = panel.panel.querySelector<HTMLButtonElement>('.mn-settings-reset')!
        expect(reset.textContent).toBe('Réinitialiser')
        expect(reset.title).toBe("Revenir à ce que disent le bloc et l'application")
    })

    it('stops listening to the page once destroyed', () => {
        // The listeners on the document and the window, as added and removed.
        const live = listeners(document)
        try {
            const { panel } = bar()
            switchOf(panel, 'Count-in')
            expect(live.now()).toEqual([])
            panel.open()
            expect(live.now()).toEqual(['document pointerdown capture', 'window resize'])
            panel.destroy()
            expect(panel.isOpen()).toBe(false)
            expect(live.now()).toEqual([])
        } finally {
            live.stop()
        }
    })

    it("places itself again when a change in it makes it taller while open (the speed trainer's rows, #98)", () => {
        const { el, panel } = bar()
        const rect = (top: number, height: number) =>
            ({ left: 0, right: 300, top, bottom: top + height, width: 300, height }) as DOMRect
        // The bar 500 px down the window; the panel 300 px tall when it opens: it fits above.
        el.getBoundingClientRect = () => rect(500, 40)
        panel.panel.getBoundingClientRect = () => rect(0, 0)
        let tall = 300
        Object.defineProperty(panel.panel, 'scrollHeight', { get: () => tall, configurable: true })
        const rows = switchOf(panel, 'Speed trainer')
        panel.open()
        expect(panel.panel.style.maxHeight).toBe('')
        // A switch shows four more rows: 700 px, more than the room above the bar.
        tall = 700
        rows.el.click()
        expect(panel.panel.style.maxHeight).not.toBe('')
    })

    it("measures its room in the host's scroll area, not the window: a header over the note hides nothing of it", () => {
        const rect = (top: number, height: number) =>
            ({ left: 0, right: 300, top, bottom: top + height, width: 300, height }) as DOMRect
        // A host's scroll area 78 px down the window (a tab bar and a view header above it).
        const scroller = document.createElement('div')
        scroller.style.overflowY = 'auto'
        let area = rect(78, 768 - 78)
        scroller.getBoundingClientRect = () => area
        const block = document.createElement('div')
        block.className = 'mn-block'
        block.getBoundingClientRect = () => rect(200, 200)
        scroller.appendChild(block)
        document.body.appendChild(scroller)
        try {
            const { el, panel } = bar()
            block.appendChild(el)
            // The bar 283 px down the window, the panel 267 px tall: 275 px above the bar in the
            // window, 197 in the scroll area: it opens below, where it fits.
            el.getBoundingClientRect = () => rect(283, 40)
            panel.panel.getBoundingClientRect = () => rect(0, 0)
            Object.defineProperty(panel.panel, 'scrollHeight', { get: () => 267 })
            const p = panel.panel
            panel.open()
            expect([p.style.top, p.style.maxHeight]).toEqual(['calc(100% + 4px)', ''])
            panel.close()
            // A scroll area that ends 500 px down (a split pane): more room above, cut off there.
            area = rect(78, 500 - 78)
            panel.open()
            expect([p.style.top, p.style.maxHeight]).toEqual(['', '197px'])
            panel.close()
            // A block in full screen (fixed over the window): the window is its room.
            block.style.position = 'fixed'
            panel.open()
            expect([p.style.top, p.style.maxHeight]).toEqual(['', ''])
            panel.close()
        } finally {
            scroller.remove()
        }
    })

    it('keeps its scroll when a click inside places it again: the next tap lands on the same row (#98)', () => {
        const { el, panel } = bar()
        const rect = (top: number, height: number) =>
            ({ left: 0, right: 300, top, bottom: top + height, width: 300, height }) as DOMRect
        // The bar 300 px down the window, the panel 700 px tall: cut off, it scrolls.
        el.getBoundingClientRect = () => rect(300, 40)
        panel.panel.getBoundingClientRect = () => rect(0, 0)
        const p = panel.panel
        // As a browser does it: a layout of a panel that is not cut off takes its scroll to 0.
        let top = 0
        Object.defineProperty(p, 'scrollHeight', {
            get: () => {
                if (!p.style.maxHeight) top = 0
                return 700
            },
            configurable: true
        })
        Object.defineProperty(p, 'scrollTop', {
            get: () => top,
            set: (v: number) => (top = v),
            configurable: true
        })
        const rows = switchOf(panel, 'Speed trainer')
        panel.open()
        const cut = p.style.maxHeight
        expect(cut).not.toBe('')
        p.scrollTop = 259
        rows.el.click()
        expect(p.style.maxHeight).toBe(cut)
        expect(p.scrollTop).toBe(259)
    })
})
