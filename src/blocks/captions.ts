/** The `caption:` key of diagram blocks (#53, #52). */
import type { BlockSource } from './block-source.js'
import { t } from '../i18n/translate.js'

type Caption = 'fingering' | 'formula' | 'tuning'

const NO_CAPTION = ['none', 'no', 'off', 'false']

/**
 * `caption:` (#53, #52, #188): `fingering` writes the fingering in words under the diagram (chord
 * blocks), `formula` the notes and intervals of its chord or scale, `tuning` what to change from
 * standard to play in the block's tuning (fretboard blocks), several with a list (`fingering,
 * formula`, in that order); `none` writes nothing. `kind` says which ones the block takes.
 */
export function captionsOf(
    block: BlockSource,
    kind: 'chord' | 'keyboard' | 'fretboard' = 'chord'
): Caption[] {
    const written = block.fields.get('caption')?.trim()
    const text = written?.toLowerCase()
    if (!text || NO_CAPTION.includes(text)) return []
    const words = text.split(/[\s,]+/).filter(Boolean)
    const allowed: Caption[] =
        kind === 'chord'
            ? ['fingering', 'formula']
            : kind === 'fretboard'
              ? ['formula', 'tuning']
              : ['formula']
    const known = words.every((w) => w === 'fingering' || w === 'formula' || w === 'tuning')
    if (known && kind !== 'chord' && words.includes('fingering')) {
        throw new Error(t('blocks.caption.fingeringChordOnly'))
    }
    if (!known || words.some((w) => !(allowed as string[]).includes(w))) {
        throw new Error(
            kind === 'chord'
                ? t('blocks.caption.useAll', { written: written ?? '' })
                : kind === 'fretboard'
                  ? t('blocks.caption.useFretboard', { written: written ?? '' })
                  : t('blocks.caption.useFormula', { written: written ?? '' })
        )
    }
    return allowed.filter((c) => words.includes(c))
}
