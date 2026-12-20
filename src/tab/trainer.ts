/**
 * The speed trainer of a loop (#98, slice 6 of the plan "v0.29 Sections and loop range"): loop a
 * hard passage slowly, then raise the speed step by step. In the settings panel's Loop group: a
 * switch, then Start, Step, Passes per step and Up to, each with − and +, in the unit the bar
 * shows (BPM or percent; a factor of the written tempo inside, as the bar's speed).
 *
 * Turning it on presses Loop and starts at the speed now; after every `every` passes (alphaTab's
 * `playerFinished`, counted only while Loop is on) the speed goes up by the step, and stays at the
 * target. A speed set by hand restarts it from there; Stop takes it back to its start. The chip
 * shows the pass that plays ("Bars 5-8 · 3"); a step is said in the live region ("Speed 75 %").
 */
import { currentLanguage, type Translator } from '../i18n/translate.js'
import type { PanelSection } from '../playback/settings-panel.js'
import { html } from '../render/dom.js'
import { SPEED_MAX, SPEED_MIN, stepped, tempoButton, written, type TempoUnit } from './tempo.js'

/** Its start values (decision 7): plus 5 % every 2 passes, up to 100 %; Start is the speed now. */
export const TRAINER = { step: 0.05, every: 2, target: 1 }

/**
 * The speed after `passes` passes of a run from `start`: `step` more after every `every` passes,
 * never past `target`. A start at or above the target stays: the trainer never slows down.
 */
export function trainerSteps(
    start: number,
    step: number,
    every: number,
    target: number,
    passes: number
): number {
    if (start >= target) return start
    return round(Math.min(target, start + step * Math.floor(passes / every)))
}

/** A factor without float leftovers (0.5 + 4 × 0.05 is 0.7, not 0.7000000000000001). */
const round = (n: number) => Math.round(n * 1e6) / 1e6

/** What the trainer needs from the bar. */
export interface TrainerHooks {
    /** The speed set on the bar (a factor of the written tempo). */
    speed(): number
    /** Sets the bar's speed: the tempo control shows it, alphaTab gets it. */
    set(speed: number): void
    /** The unit the bar shows, and the tempo where the music is (null when not known). */
    unit(): TempoUnit
    tempo(): number | null
    /** Presses Loop when it is not pressed. */
    loop(): void
}

export interface Trainer {
    /** The pass on the chip (" · 3"), hidden while the trainer is off. */
    pass: HTMLElement
    /** Says a step in the position bar's live region (none without a position bar). */
    say: (text: string) => void
    /** A pass of the loop ended (Loop on). */
    passed(): void
    /** A speed set by hand: the run starts again from there. */
    hand(speed: number): void
    /** Stop: the run goes back to its start. */
    stop(): void
    /**
     * The loop range changed, or Loop (`looping`: Loop on with a range). A new range restarts the
     * run from the speed now; the pass shows only on a loop, not on a dashed selection.
     */
    range(range: string | null, looping: boolean): void
    /** Its switch and rows, in the settings panel's Loop group. */
    rows(section: PanelSection): void
}

/** A row of the trainer: its value, how − and + change it, its limits and its own value. */
interface Row {
    label: string
    get: () => number
    set: (value: number) => void
    next: (value: number, direction: 1 | -1) => number
    min: () => number
    max: number
    text: (value: number) => string
    /** The start value, for the Settings mark and Reset (Start has none: it is the speed now). */
    own?: number
}

export function speedTrainer(doc: Document, tr: Translator, hooks: TrainerHooks): Trainer {
    const language = currentLanguage()
    let on = false
    let looping = false
    let range: string | null = null
    let start = 1
    let { step, every, target } = TRAINER
    let passes = 0
    const pass = html(doc, 'span', 'mn-tab-pass')
    pass.setAttribute('aria-hidden', 'true')
    /** Writes each row again, at each change and when the panel opens. */
    const rows: (() => void)[] = []
    /** A speed as the bar shows it: "75 %", "66 BPM". */
    const text = (speed: number) => {
        const w = written(speed, hooks.unit(), hooks.tempo())
        return `${w.value} ${w.unit}`
    }
    /** The tempo when the bar shows BPM, else 0 (percent). */
    const bpm = () => (hooks.unit() === 'bpm' && hooks.tempo()) || 0
    const show = () => {
        pass.hidden = !on || !looping
        pass.textContent = ` · ${passes + 1}`
        for (const row of rows) row()
    }
    /** A new run from `from`, at the pass that plays now. */
    const restart = (from: number) => {
        start = from
        passes = 0
        show()
    }
    /** A new run from `from`, and the bar goes there. */
    const go = (from: number) => {
        restart(from)
        hooks.set(from)
    }
    /** A new run from the speed now. */
    const again = () => restart(hooks.speed())
    const trainer: Trainer = {
        pass,
        say: () => {},
        passed() {
            if (!on) return
            passes++
            const next = trainerSteps(start, step, every, target, passes)
            if (next !== hooks.speed()) {
                hooks.set(next)
                trainer.say(tr('tab.trainer.speed', { value: text(next) }))
            }
            show()
        },
        hand: (speed) => on && restart(speed),
        stop: () => on && go(start),
        range(to, loop) {
            looping = loop
            if (to !== range && on) again()
            range = to
            show()
        },
        rows(section) {
            section.toggle({
                cls: 'mn-tab-trainer',
                label: tr('tab.trainer'),
                on: () => on,
                press() {
                    on = !on
                    if (on) {
                        again()
                        hooks.loop()
                    } else show()
                },
                changed: () => on,
                reset() {
                    on = false
                    show()
                }
            })
            const list: Row[] = [
                {
                    label: tr('tab.trainer.start'),
                    get: () => start,
                    set: go,
                    next: (v, d) => stepped(v, d, hooks.unit(), hooks.tempo()),
                    min: () => SPEED_MIN,
                    max: SPEED_MAX,
                    text
                },
                {
                    // Kept as a factor: its size stays when the unit changes, and + then −
                    // gives it back. One unit at least (1 BPM or 1 %), said with a decimal.
                    label: tr('tab.trainer.step'),
                    get: () => step,
                    set: (v) => (step = v),
                    next: (v, d) => round(v + d / (bpm() || 100)),
                    min: () => 1 / (bpm() || 100),
                    max: 0.5,
                    text: (v) =>
                        `${(Math.round(v * (bpm() || 100) * 10) / 10).toLocaleString(language)} ${bpm() ? 'BPM' : '%'}`,
                    own: TRAINER.step
                },
                {
                    label: tr('tab.trainer.every'),
                    get: () => every,
                    set: (v) => (every = v),
                    next: (v, d) => v + d,
                    min: () => 1,
                    max: 32,
                    text: String,
                    own: TRAINER.every
                },
                {
                    label: tr('tab.trainer.target'),
                    get: () => target,
                    set: (v) => (target = v),
                    next: (v, d) => stepped(v, d, hooks.unit(), hooks.tempo()),
                    min: () => SPEED_MIN,
                    max: SPEED_MAX,
                    text,
                    own: TRAINER.target
                }
            ]
            for (const row of list) {
                // − value +, named by its label; off at its limits, as the tempo control.
                const group = html(doc, 'span', 'mn-tempo')
                group.setAttribute('role', 'group')
                const out = html(doc, 'span', 'mn-trainer-value')
                out.setAttribute('aria-live', 'polite')
                const [less, more] = ([-1, 1] as const).map((d) => {
                    const b = tempoButton(
                        doc,
                        '',
                        d > 0 ? '+' : '−',
                        tr(d > 0 ? 'tab.trainer.more' : 'tab.trainer.less')
                    )
                    b.addEventListener('click', () => {
                        row.set(Math.min(row.max, Math.max(row.min(), row.next(row.get(), d))))
                        // Start moves the bar there; the others restart at the speed now.
                        if (row.own !== undefined) again()
                        show()
                    })
                    return b
                })
                group.append(less!, out, more!)
                const { el } = section.row(row.label, group, {
                    changed: () => row.own !== undefined && row.get() !== row.own,
                    reset: () => row.own !== undefined && row.set(row.own),
                    show
                })
                rows.push(() => {
                    const value = row.get()
                    el.hidden = !on
                    out.textContent = row.text(value)
                    const had = doc.activeElement
                    less!.disabled = value <= row.min()
                    more!.disabled = value >= row.max
                    // Off under the focus: the other one of the row takes it, not the page's body.
                    if (had === less && less.disabled) more!.focus({ preventScroll: true })
                    if (had === more && more.disabled) less!.focus({ preventScroll: true })
                })
            }
            show()
        }
    }
    show()
    return trainer
}
