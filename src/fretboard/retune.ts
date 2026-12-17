/**
 * What to change from standard to play in a tuning, in words (#188): the caption `caption: tuning`
 * writes. Apart from the tuning names, so that the words for strings stay out of the light entry
 * points that only read tunings.
 */
import { stringNames } from '../chord/fingering-words.js'
import { andList } from '../chord/words.js'
import { languageOf, t, withLanguage } from '../i18n/index.js'
import { currentNaming, namingOf, noteInNaming, type Naming } from '../theory/naming.js'
import {
    nameOfTuning,
    referencePitches,
    retuneSteps,
    tuningPitches,
    type TuningOptions
} from './tuning.js'

/** The options of `retuneInWords`. */
export interface RetuneOptions extends TuningOptions {
    /** The tuning to start from; the instrument's standard one by default. */
    from?: string | readonly (string | number)[]
    /**
     * The note names of the words (`letters`, `solfege`, `german`): "the low Mi string down 2
     * half steps to Ré". By default the naming of the drawing (letters outside one).
     */
    naming?: Naming
}

/**
 * What to change from standard (or `from`) to play in a tuning, in words, low string first:
 * "Start from Standard. The low E string down 4 half steps to C, the A string down 2 half steps
 * to G, …; the D string stays." Notes in the naming asked (the names of tunings stay as they
 * are). Null when a tuning doesn't read or the string counts differ.
 */
export function retuneInWords(
    tuning: string | readonly (string | number)[],
    options: RetuneOptions = {}
): string | null {
    return withLanguage(languageOf(options.language), () => {
        const steps = retuneSteps(tuning, options.from)
        if (!steps) return null
        const naming = namingOf(options.naming) ?? currentNaming()
        const note = (name: string) => noteInNaming(name, naming)
        const start =
            options.from === undefined ? referencePitches(tuning)! : tuningPitches(options.from)!
        const from =
            nameOfTuning(start) ??
            (typeof options.from === 'string'
                ? options.from.trim()
                : steps.map((s) => note(s.from)).join(' '))
        const names = stringNames(
            start,
            start.length,
            steps.map((s) => note(s.from))
        )
        const changes = steps.flatMap((step, s) => {
            const n = step.semitones
            if (n === 0) return []
            const params = { string: names[s]!, note: note(step.to), n: Math.abs(n) }
            if (n === 12) return [t('tuning.retune.octaveUp', params)]
            if (n === -12) return [t('tuning.retune.octaveDown', params)]
            if (n === 1) return [t('tuning.retune.upOne', params)]
            if (n === -1) return [t('tuning.retune.downOne', params)]
            return [t(n > 0 ? 'tuning.retune.up' : 'tuning.retune.down', params)]
        })
        if (!changes.length) return t('tuning.retune.none', { from })
        const kept = steps.flatMap((step, s) => (step.semitones === 0 ? [names[s]!] : []))
        const stays = kept.length
            ? t(kept.length === 1 ? 'tuning.retune.stays' : 'tuning.retune.stay', {
                  strings: andList(kept)
              })
            : ''
        const sentence = changes.join(', ') + stays
        return t('tuning.retune.caption', {
            from,
            changes: sentence.charAt(0).toUpperCase() + sentence.slice(1)
        })
    })
}
