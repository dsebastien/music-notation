/**
 * The loading state of a Play button (#183): while the sounds of a first Play load, the button
 * shows a spinner in place of its icon, `aria-busy`, the title "Loading the sounds…" and a name
 * that says a click cancels, so a reader on a slow connection sees that the click was taken. Shown only after a short delay, so
 * sounds already loaded never flash it. What a click does meanwhile is the bar's: every bar makes
 * it cancel the start.
 */
import type { Translator } from '../i18n/translate.js'
import { icon } from './bar-parts.js'

/** How long a start waits before its button says the sounds load, in ms. */
export const LOADING_DELAY = 150

export interface LoadingState {
    /** Whether the loading state is on the button now. */
    readonly shown: boolean
    /**
     * `true`: the sounds load (shown after the delay); `false`: ready, failed or cancelled (the
     * button is given back through `restore` when the state was shown).
     */
    wait(on: boolean): void
    /** Draws the state again after the bar redrew its button (nothing when it isn't shown). */
    keep(): void
}

/** What the button says while it waits: its tooltip, and its name for screen readers. */
export interface LoadingLabels {
    title: string
    name: string
}

/** The labels in the bar's language. */
export const loadingLabels = (tr: Translator): LoadingLabels => ({
    title: tr('playback.loading'),
    name: tr('playback.loading.name')
})

/**
 * The loading state of `button`, with `labels`. `restore` draws the button as the bar wants it
 * once the wait is over. Timers run on the window the button is in now (popouts).
 */
export function loadingState(
    button: HTMLElement,
    labels: LoadingLabels,
    restore: () => void,
    delay = LOADING_DELAY
): LoadingState {
    let timer: { id: number; win: Window } | null = null
    let shown = false
    const draw = () => {
        button.replaceChildren(icon(button.ownerDocument, 'busy'))
        button.title = labels.title
        button.setAttribute('aria-label', labels.name)
        button.setAttribute('aria-busy', 'true')
        button.classList.add('mn-loading')
    }
    return {
        get shown() {
            return shown
        },
        wait(on) {
            if (on) {
                if (timer || shown) return
                const win = button.ownerDocument.defaultView
                if (!win) return
                timer = {
                    win,
                    id: win.setTimeout(() => {
                        timer = null
                        shown = true
                        draw()
                    }, delay)
                }
                return
            }
            if (timer) timer.win.clearTimeout(timer.id)
            timer = null
            if (!shown) return
            shown = false
            button.removeAttribute('aria-busy')
            button.classList.remove('mn-loading')
            restore()
        },
        keep() {
            if (shown) draw()
        }
    }
}

/** What lights a pass's notes: told when they are scheduled (when it can be) and heard. */
interface Heard {
    heard(): void
    ready?(): void
    stop(): void
}

/**
 * `follower`, which also ends the wait of `loading` once the pass is scheduled (its sounds are
 * in), or heard when the player doesn't say when it schedules: a start heard later (the output's
 * latency, alphaTab's lead for the app's click) doesn't show the loading state on a play whose
 * sounds are loaded.
 */
export function heardEnds(loading: LoadingState, follower: Heard): Required<Heard> {
    return {
        heard() {
            loading.wait(false)
            follower.heard()
        },
        ready() {
            loading.wait(false)
            follower.ready?.()
        },
        stop: () => follower.stop()
    }
}
