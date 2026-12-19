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
import type { Translator } from '../i18n/translate.js'
import type { PanelSection } from '../playback/settings-panel.js'
import { html } from '../render/dom.js'
import { stepped, written, type TempoUnit } from './tempo.js'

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
    return Math.round(Math.min(target, start + step * Math.floor(passes / every)) * 1e6) / 1e6
}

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
    /** Its switch and rows, in the settings panel's Loop group. */
    rows(section: PanelSection): void
}

export function speedTrainer(doc: Document, tr: Translator, hooks: TrainerHooks): Trainer {
    let on = false
    let start = 1
    let { step, every, target } = TRAINER
    let passes = 0
    const pass = html(doc, 'span', 'mn-tab-pass')
    pass.setAttribute('aria-hidden', 'true')
    /** The rows and their values, written again at each change and when the panel opens. */
    const rows: [HTMLElement, HTMLElement, () => number][] = []
    /** A speed (or a step) as the bar shows it: "75 %", "66 BPM". */
    const text = (speed: number) => {
        const w = written(speed, hooks.unit(), hooks.tempo())
        return `${w.value} ${w.unit}`
    }
    const count = () => every
    const show = () => {
        pass.hidden = !on
        pass.textContent = ` · ${passes + 1}`
        pass.title = tr('tab.trainer.pass', { n: passes + 1 })
        for (const [row, out, value] of rows) {
            row.hidden = !on
            out.textContent = value === count ? String(every) : text(value())
        }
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
    /** One step of the unit shown: 1 BPM, or 1 %. */
    const unit = () => {
        const tempo = hooks.tempo()
        return hooks.unit() === 'bpm' && tempo ? 1 / tempo : 0.01
    }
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
        rows(section) {
            section.toggle({
                cls: 'mn-tab-trainer',
                label: tr('tab.trainer'),
                on: () => on,
                press() {
                    on = !on
                    if (on) {
                        restart(hooks.speed())
                        hooks.loop()
                    } else show()
                },
                changed: () => on,
                reset() {
                    on = false
                    show()
                }
            })
            /** A row: − value +, named by its label; `by` changes the value one step. */
            const row = (
                label: string,
                value: () => number,
                by: (direction: 1 | -1) => void,
                changed: () => boolean = () => false,
                reset: () => void = () => {}
            ) => {
                const group = html(doc, 'span', 'mn-tempo')
                group.setAttribute('role', 'group')
                const out = html(doc, 'span', 'mn-trainer-value')
                out.setAttribute('aria-live', 'polite')
                const button = (direction: 1 | -1) => {
                    const b = html(doc, 'button', '', direction > 0 ? '+' : '−')
                    b.type = 'button'
                    b.setAttribute(
                        'aria-label',
                        tr(direction > 0 ? 'tab.trainer.more' : 'tab.trainer.less')
                    )
                    b.addEventListener('click', () => {
                        by(direction)
                        show()
                    })
                    return b
                }
                group.append(button(-1), out, button(1))
                rows.push([section.row(label, group, { changed, reset, show }).el, out, value])
            }
            row(
                tr('tab.trainer.start'),
                () => start,
                (d) => go(stepped(start, d, hooks.unit(), hooks.tempo()))
            )
            row(
                tr('tab.trainer.step'),
                () => step,
                (d) => {
                    const u = unit()
                    step = Math.min(0.5, Math.max(u, (Math.round(step / u) + d) * u))
                    restart(hooks.speed())
                },
                () => step !== TRAINER.step,
                () => (step = TRAINER.step)
            )
            row(
                tr('tab.trainer.every'),
                count,
                (d) => {
                    every = Math.min(32, Math.max(1, every + d))
                    restart(hooks.speed())
                },
                () => every !== TRAINER.every,
                () => (every = TRAINER.every)
            )
            row(
                tr('tab.trainer.target'),
                () => target,
                (d) => {
                    target = stepped(target, d, hooks.unit(), hooks.tempo())
                    restart(hooks.speed())
                },
                () => target !== TRAINER.target,
                () => (target = TRAINER.target)
            )
            show()
        }
    }
    show()
    return trainer
}
