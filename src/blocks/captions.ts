/** The `caption:` key of diagram blocks (#53, #52, #188). */
import type { BlockSource } from './block-source.js'
import { t } from '../i18n/translate.js'

type Caption = 'fingering' | 'formula' | 'tuning'

const NO_CAPTION = ['none', 'no', 'off', 'false']

/** What each kind of block takes: a fretboard with only a `tuning:` has no chord or scale. */
const ALLOWED: Record<CaptionKind, Caption[]> = {
    chord: ['fingering', 'formula'],
    keyboard: ['formula'],
    fretboard: ['formula', 'tuning'],
    tuning: ['tuning']
}

export type CaptionKind = 'chord' | 'keyboard' | 'fretboard' | 'tuning'

/** "formula, tuning or none": what a block's `caption:` may be, for its messages. */
const choices = (kind: CaptionKind) => {
    const all = [...ALLOWED[kind], 'none']
    return t('blocks.caption.or', { head: all.slice(0, -1).join(', '), last: all.at(-1)! })
}

/**
 * `caption:` (#53, #52, #188): `fingering` writes the fingering in words under the diagram (chord
 * blocks), `formula` the notes and intervals of its chord or scale, `tuning` what to change from
 * standard to play in the block's tuning (fretboard blocks), several with a list (`fingering,
 * formula`, in that order); `none` writes nothing. `kind` says which ones the block takes: a
 * fretboard with only a tuning (`tuning`) takes `tuning` alone.
 */
export function captionsOf(block: BlockSource, kind: CaptionKind = 'chord'): Caption[] {
    const written = block.fields.get('caption')?.trim()
    const text = written?.toLowerCase()
    if (!text || NO_CAPTION.includes(text)) return []
    const words = text.split(/[\s,]+/).filter(Boolean)
    const allowed = ALLOWED[kind]
    const known = words.every((w) => w === 'fingering' || w === 'formula' || w === 'tuning')
    if (known && kind !== 'chord' && words.includes('fingering')) {
        throw new Error(t('blocks.caption.fingeringChordOnly', { choices: choices(kind) }))
    }
    if (known && kind === 'tuning' && words.includes('formula')) {
        throw new Error(t('blocks.caption.formulaNeedsNotes'))
    }
    if (!known || words.some((w) => !(allowed as string[]).includes(w))) {
        throw new Error(
            kind === 'chord'
                ? t('blocks.caption.useAll', { written: written ?? '' })
                : kind === 'fretboard'
                  ? t('blocks.caption.useFretboard', { written: written ?? '' })
                  : kind === 'tuning'
                    ? t('blocks.caption.useTuning', { written: written ?? '' })
                    : t('blocks.caption.useFormula', { written: written ?? '' })
        )
    }
    return allowed.filter((c) => words.includes(c))
}
